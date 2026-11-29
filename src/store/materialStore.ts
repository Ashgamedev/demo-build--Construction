/**
 * Materials at a site: the counts ("this much is left") and the moves between
 * places. The arithmetic is in lib/siteMaterials.ts; this file only reads and
 * writes the two record types.
 *
 * Nothing here is ever edited or deleted. A wrong count or a wrong move is
 * CANCELLED with a reason and entered again, the same way money is corrected
 * everywhere else in the system - so "who said 40 bags were left, and when" is
 * always answerable.
 */
import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { setDocSafe as setDoc, updateDocSafe as updateDoc } from '../lib/firestoreSafe';
import { MaterialCount, MaterialTransfer } from '../types';
import { currentActor } from '../lib/audit';

interface State {
  transfers: MaterialTransfer[];
  counts: MaterialCount[];
  loading: boolean;
  error: string | null;
  subscribe: () => () => void;
  /** "This much is left here." The newest count for a material at a place stands. */
  recordCount: (params: {
    projectId: string;
    productId: string;
    productName: string;
    unit?: string;
    quantityLeft: number;
    date: number;
    note?: string;
  }) => Promise<void>;
  /**
   * Moves material from one place to another. `rate` is the average cost of one
   * unit where it is leaving from, worked out by the caller from the same
   * figures the screen shows, and fixed on the record.
   */
  recordTransfer: (params: {
    productId: string;
    productName: string;
    unit?: string;
    fromSite: string;
    toSite: string;
    quantity: number;
    rate: number;
    /** What can actually leave - the move is refused if it asks for more. */
    available: number;
    date: number;
    note?: string;
  }) => Promise<void>;
  voidCount: (id: string, reason: string) => Promise<void>;
  voidTransfer: (id: string, reason: string) => Promise<void>;
}

export const useMaterialStore = create<State>((set) => ({
  transfers: [],
  counts: [],
  loading: true,
  error: null,

  subscribe: () => {
    set({ loading: true });
    // "loaded" only when EVERY list below has arrived. It used to clear on the first,
    // so a screen adding them up showed half-added figures (site cost, 13 Nov 2026).
    const got = new Set<string>();
    const arrived = (k: string) => { got.add(k); return got.size >= 2 ? { loading: false } : {}; };
    const fail = (error: Error) => {
      console.error('Error reading site materials:', error);
      set({ error: error.message, loading: false });
    };
    const unsubs = [
      onSnapshot(
        query(collection(db, 'materialTransfers'), orderBy('date', 'desc')),
        (snap) => set({ transfers: snap.docs.map((d) => ({ id: d.id, ...d.data() })) as MaterialTransfer[], ...arrived('transfers') }),
        fail,
      ),
      onSnapshot(
        query(collection(db, 'materialCounts'), orderBy('date', 'desc')),
        (snap) => set({ counts: snap.docs.map((d) => ({ id: d.id, ...d.data() })) as MaterialCount[], ...arrived('counts') }),
        fail,
      ),
    ];
    return () => unsubs.forEach((u) => u());
  },

  recordCount: async ({ projectId, productId, productName, unit, quantityLeft, date, note }) => {
    if (!projectId) throw new Error('Choose where this was counted.');
    if (!productId) throw new Error('Choose the material that was counted.');
    if (!(quantityLeft >= 0)) throw new Error('Enter how much is left - 0 if none.');
    const actor = currentActor();
    const ref = doc(collection(db, 'materialCounts'));
    await setDoc(ref, {
      id: ref.id,
      projectId, productId, productName, unit,
      quantityLeft,
      date,
      note: note?.trim() || undefined,
      createdAt: Date.now(),
      createdBy: actor.id,
      createdByName: actor.name,
    });
  },

  recordTransfer: async ({ productId, productName, unit, fromSite, toSite, quantity, rate, available, date, note }) => {
    if (!productId) throw new Error('Choose the material to move.');
    if (!fromSite || !toSite) throw new Error('Choose where it is going.');
    if (fromSite === toSite) throw new Error('It is already there - choose a different place.');
    if (!(quantity > 0)) throw new Error('Enter how much is moving.');
    if (quantity > available + 1e-9) {
      throw new Error('Only ' + available.toLocaleString('en-IN') + ' ' + (unit || '') + ' is there to move.');
    }
    const actor = currentActor();
    const ref = doc(collection(db, 'materialTransfers'));
    await setDoc(ref, {
      id: ref.id,
      productId, productName, unit,
      fromSite, toSite,
      quantity,
      rate,
      amount: Math.round(quantity * rate),
      date,
      note: note?.trim() || undefined,
      createdAt: Date.now(),
      createdBy: actor.id,
      createdByName: actor.name,
    });
  },

  voidCount: async (id, reason) => {
    if (!reason?.trim()) throw new Error('Say why this count is being cancelled.');
    const actor = currentActor();
    await updateDoc(doc(db, 'materialCounts', id), {
      voided: true, voidReason: reason.trim(), voidedAt: Date.now(), voidedBy: actor.id, voidedByName: actor.name,
    });
  },

  voidTransfer: async (id, reason) => {
    if (!reason?.trim()) throw new Error('Say why this move is being cancelled.');
    const actor = currentActor();
    await updateDoc(doc(db, 'materialTransfers', id), {
      voided: true, voidReason: reason.trim(), voidedAt: Date.now(), voidedBy: actor.id, voidedByName: actor.name,
    });
  },
}));
