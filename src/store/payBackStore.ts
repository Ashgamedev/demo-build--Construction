/**
 * "To Pay Back" — money a worker spent for us, which we owe him at the settle-up.
 *
 * See the PayBack type for why this is NOT an expense. The short version: an
 * expense is money already gone; this is a debt to a man, created the day he
 * spent it and cleared the day he is paid.
 */
import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, doc, onSnapshot, query, orderBy, serverTimestamp, writeBatch } from 'firebase/firestore';
import { stripUndefined } from '../lib/firestoreSafe';
import { setDocSafe as setDoc, updateDocSafe as updateDoc } from '../lib/firestoreSafe';
import { Expense, PayBack } from '../types';
import { currentActor } from '../lib/audit';

interface State {
  payBacks: PayBack[];
  loading: boolean;
  error: string | null;
  subscribe: () => () => void;
  add: (data: Omit<PayBack, 'id' | 'status' | 'createdAt' | 'createdBy' | 'createdByName'>) => Promise<string>;
  /** Edit an entry that has not been paid yet. */
  edit: (id: string, data: Partial<Pick<PayBack, 'amount' | 'reason' | 'date' | 'projectId' | 'projectName' | 'workforceId' | 'workforceName'>>) => Promise<void>;
  /** Money is never erased: voiding keeps the record and removes its effect. */
  voidEntry: (id: string, reason: string) => Promise<void>;
  /**
   * "These were company expenses, not money owed to him" (Alpha, 27 Nov 2026: the client
   * typed his expenses into To Pay Back). Each entry becomes an expense with the same date,
   * site, amount and words, and the entry is cancelled with a link to it - in ONE write per
   * group, so an entry can never be both owed and spent. The site's total does not change:
   * the money moves from "to pay back" to "paid" on the same site.
   */
  moveToExpenses: (
    entries: PayBack[],
    how: { paidBy: Expense['paidBy']; paymentMethod: string; category: string },
  ) => Promise<number>;
}

/** What a man is still owed — voided and already-paid entries never count. */
export function owedTo(payBacks: PayBack[], workforceId: string): number {
  return payBacks
    .filter(p => p.workforceId === workforceId && p.status === 'owed' && !p.voided)
    .reduce((sum, p) => sum + p.amount, 0);
}

/** Everything still owed to anyone, for the Saturday screen's headline figure. */
export function totalOwed(payBacks: PayBack[]): number {
  return payBacks.filter(p => p.status === 'owed' && !p.voided).reduce((s, p) => s + p.amount, 0);
}

/**
 * What a SITE cost in pay-backs between two days. Dated by the day it HAPPENED,
 * which is the whole point: the site's Tuesday shows Tuesday's auto fare even
 * though the cash leaves on Saturday. Paid or still owed makes no difference
 * here — the site consumed it either way. Voided entries never count.
 */
export function payBacksForSite(payBacks: PayBack[], projectId: string, from?: number, to?: number): PayBack[] {
  return payBacks.filter(p =>
    !p.voided &&
    p.projectId === projectId &&
    (from === undefined || p.date >= from) &&
    (to === undefined || p.date <= to));
}

export const usePayBackStore = create<State>((set) => ({
  payBacks: [],
  loading: true,
  error: null,

  subscribe: () => {
    set({ loading: true });
    const q = query(collection(db, 'payBacks'), orderBy('date', 'desc'));
    return onSnapshot(
      q,
      (snap) => set({ payBacks: snap.docs.map(d => ({ id: d.id, ...d.data() })) as PayBack[], loading: false }),
      (error) => {
        // The real reason, never a bare "failed to load".
        console.error('To Pay Back could not be loaded:', error);
        set({ error: error.message, loading: false });
      },
    );
  },

  add: async (data) => {
    if (!data.amount || data.amount <= 0) throw new Error('Enter how much he spent.');
    if (!data.reason?.trim()) throw new Error('Say what it was for — "auto up-down for 3 men".');
    if (!data.workforceId) throw new Error('Choose who spent it.');
    const actor = currentActor();
    const ref = doc(collection(db, 'payBacks'));
    await setDoc(ref, {
      ...data,
      reason: data.reason.trim(),
      status: 'owed',
      createdAt: Date.now(),
      createdBy: actor.id,
      createdByName: actor.name,
    });
    return ref.id;
  },

  edit: async (id, data) => {
    const actor = currentActor();
    await updateDoc(doc(db, 'payBacks', id), {
      ...data,
      updatedAt: Date.now(),
      updatedBy: actor.id,
    });
  },

  moveToExpenses: async (entries, how) => {
    const actor = currentActor();
    const open = entries.filter((p) => p.status === 'owed' && !p.voided);
    // Two writes per entry; Firestore takes 500 in one batch.
    for (let i = 0; i < open.length; i += 200) {
      const batch = writeBatch(db);
      for (const p of open.slice(i, i + 200)) {
        const expRef = doc(collection(db, 'expenses'));
        batch.set(expRef, stripUndefined({
          category: how.category,
          description: p.reason,
          amount: p.amount,
          date: p.date,
          projectId: p.projectId || undefined,
          payeeType: 'other',
          payeeName: '',
          paidBy: how.paidBy,
          paymentMethod: how.paymentMethod,
          notes: 'Moved from To Pay Back - had been recorded as owed to ' + p.workforceName,
          movedFromPayBackId: p.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actor.id,
          createdByName: actor.name,
          updatedBy: actor.id,
          updatedByName: actor.name,
        }));
        batch.update(doc(db, 'payBacks', p.id), {
          voided: true,
          voidReason: 'Moved to Payments - a company expense, not money owed to ' + p.workforceName,
          voidedAt: Date.now(),
          voidedBy: actor.id,
          voidedByName: actor.name,
          movedToExpenseId: expRef.id,
        });
      }
      await batch.commit();
    }
    return open.length;
  },

  voidEntry: async (id, reason) => {
    if (!reason?.trim()) throw new Error('Say why it is being cancelled.');
    const actor = currentActor();
    await updateDoc(doc(db, 'payBacks', id), {
      voided: true,
      voidReason: reason.trim(),
      voidedAt: Date.now(),
      voidedBy: actor.id,
      voidedByName: actor.name,
    });
  },
}));
