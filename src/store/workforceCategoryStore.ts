/**
 * The owner's own list of work categories — mason, electrician, painter, doors,
 * windows, centring, plumbing, whatever this builder actually uses.
 *
 * Why a list and not a text box: the weekly report the staff hands the owner is
 * filtered BY category ("what did the electricians cost me on this site?"). Text
 * typed per person gives three spellings of the same trade and no total.
 *
 * It lives in `workforceCategories`, deliberately not under `settings/`, because
 * settings became owner-only on 25 Sep and the staff must be able to add a category
 * while entering a new man.
 */
import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { setDocSafe as setDoc, updateDocSafe as updateDoc } from '../lib/firestoreSafe';
import { WorkforceCategory } from '../types';

interface State {
  categories: WorkforceCategory[];
  loading: boolean;
  error: string | null;
  subscribe: () => () => void;
  /** Adds a category, or returns the existing one if that name is already there
   *  (case-insensitively) — two people typing "Painter" and "painter" must not
   *  create two categories. Returns the id either way. */
  addCategory: (name: string) => Promise<string>;
  renameCategory: (id: string, name: string) => Promise<void>;
  /** Categories are never deleted, only switched off: people already recorded
   *  under one must keep reading correctly. */
  setActive: (id: string, isActive: boolean) => Promise<void>;
}

export const useWorkforceCategoryStore = create<State>((set, get) => ({
  categories: [],
  loading: true,
  error: null,

  subscribe: () => {
    set({ loading: true });
    const q = query(collection(db, 'workforceCategories'), orderBy('name', 'asc'));
    return onSnapshot(
      q,
      (snap) => set({
        categories: snap.docs.map((d) => ({ id: d.id, ...d.data() })) as WorkforceCategory[],
        loading: false,
      }),
      (error) => {
        // The real reason reaches the screen and the console - never a bare
        // "failed to load".
        console.error('Work categories could not be loaded:', error);
        set({ error: error.message, loading: false });
      },
    );
  },

  addCategory: async (rawName) => {
    const name = rawName.trim();
    if (!name) throw new Error('A category needs a name.');
    const existing = get().categories.find(
      (c) => c.name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      if (!existing.isActive) await get().setActive(existing.id, true);
      return existing.id;
    }
    const ref = doc(collection(db, 'workforceCategories'));
    const now = Date.now();
    await setDoc(ref, { name, isActive: true, createdAt: now, updatedAt: now });
    return ref.id;
  },

  renameCategory: async (id, name) => {
    if (!name.trim()) throw new Error('A category needs a name.');
    await updateDoc(doc(db, 'workforceCategories', id), { name: name.trim(), updatedAt: Date.now() });
  },

  setActive: async (id, isActive) => {
    await updateDoc(doc(db, 'workforceCategories', id), { isActive, updatedAt: Date.now() });
  },
}));

/** What to show for a person's line of work: his category, or the old typed trade. */
export function categoryLabel(
  categories: WorkforceCategory[],
  categoryId?: string,
  fallbackTrade?: string,
): string {
  const hit = categories.find((c) => c.id === categoryId);
  return hit ? hit.name : (fallbackTrade || '—');
}
