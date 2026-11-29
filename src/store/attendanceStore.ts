// @ts-nocheck
import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, doc, getDocs, onSnapshot, query, where, orderBy, serverTimestamp, writeBatch, deleteDoc, deleteField } from 'firebase/firestore';
import { setDocSafe as setDoc, updateDocSafe as updateDoc, stripUndefined } from '../lib/firestoreSafe';
import { AttendanceRecord, WagePayment } from '../types';
import { useAuthStore } from './authStore';
import { currentActor, replacedExpenseFields } from '../lib/audit';

interface AttendanceState {
  records: AttendanceRecord[];
  loading: boolean;
  error: string | null;
  subscribeByProjectAndDate: (projectId: string, dateTimestamp: number) => () => void;
  subscribeByDateRange: (startDate: number, endDate: number) => () => void;
  /** One-off fetch of every attendance record for one worker, across all projects and dates. */
  fetchByWorkforce: (workforceId: string) => Promise<AttendanceRecord[]>;
  saveRecord: (data: Omit<AttendanceRecord, 'id' | 'createdAt' | 'createdBy'>, payeeName: string) => Promise<void>;
  /**
   * Takes a day back to "not marked" - the mark, its wage, overtime and helpers
   * all go. A day ticked by mistake used to be permanent: the only way out was
   * Absent, which left a record behind (Ashwath, 13 Nov 2026).
   */
  clearRecord: (workforceId: string, date: number) => Promise<void>;
  /**
   * Puts days that were saved with NO site onto a site - nothing else on the day changes
   * (wage, overtime, helpers, who he came under). For the "Days with no site" list
   * (27 Nov 2026). Written together, so a group of days moves as one.
   */
  setDaysSite: (days: { id?: string; workforceId: string; date: number }[], projectId: string) => Promise<void>;
  /**
   * The parts of one day at several sites (27 Nov 2026, lib/siteParts.ts). Two or more
   * parts split the day; one part (or none) puts the whole day back on that site.
   * The pay is not touched.
   */
  setDayParts: (record: AttendanceRecord, parts: { projectId: string; share: number }[]) => Promise<void>;
  /** Every wage payment made, company-wide. Balances are earned minus this. */
  wagePayments: WagePayment[];
  subscribeWagePayments: () => () => void;
  /** True once the wage payments have arrived (screens that add them up wait for it). */
  wagePaymentsLoaded: boolean;
  /**
   * Pays a worker any amount against what they've earned. Creates the wage
   * payment and its matching Expense together, so the money shows once in
   * finance. Whatever isn't covered simply stays owed - no day is marked
   * "settled", because a partial payment can't be expressed that way.
   */
  payWages: (params: {
    workforceId: string;
    workforceName: string;
    amount: number;
    paymentMethod: string;
    notes?: string;
    /** Mid-week cash rather than a settle-up. Still reduces the balance. */
    isAdvance?: boolean;
    /** Defaults to now; advances are dated to the day the cash was handed over. */
    date?: number;
    /** Paying a team through its head: each man's share of this one payment. */
    teamAllocations?: { workforceId: string; workforceName: string; amount: number }[];
    /** "To Pay Back" entries cleared by this payment. */
    payBackIds?: string[];
    /** How much of `amount` was repaying what he had spent, not wages. */
    payBackAmount?: number;
    /** A loose expense this payment re-records - voided in the same write. */
    replacesExpense?: { id: string; amount: number; originalAmount?: number };
  }) => Promise<void>;
  /**
   * Void a wage/advance payment. Money is corrected by void + re-enter, never
   * edited or deleted. Voids the payment AND its linked expense together (batch)
   * and zeroes both amounts, so the balance owed goes back up and finance drops
   * it — automatically, everywhere.
   */
  voidWagePayment: (wagePayment: WagePayment, reason: string) => Promise<void>;
}

export const useAttendanceStore = create<AttendanceState>((set) => ({
  records: [],
  wagePayments: [],
  wagePaymentsLoaded: false,
  loading: false,
  error: null,

  subscribeByProjectAndDate: (projectId, dateTimestamp) => {
    set({ loading: true, error: null });

    // We expect dateTimestamp to be a normalized start-of-day timestamp
    const q = query(
      collection(db, 'attendance'),
      where('projectId', '==', projectId),
      where('date', '==', dateTimestamp)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as AttendanceRecord[];
      set({ records, loading: false });
    }, (error) => {
      console.error("Error subscribing to attendance:", error);
      set({ error: error.message, loading: false });
    });

    return unsubscribe;
  },

  subscribeByDateRange: (startDate, endDate) => {
    set({ loading: true, error: null });

    const q = query(
      collection(db, 'attendance'),
      where('date', '>=', startDate),
      where('date', '<=', endDate)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as AttendanceRecord[];
      set({ records, loading: false });
    }, (error) => {
      console.error("Error subscribing to global attendance:", error);
      set({ error: error.message, loading: false });
    });

    return unsubscribe;
  },

  fetchByWorkforce: async (workforceId) => {
    const snap = await getDocs(query(collection(db, 'attendance'), where('workforceId', '==', workforceId)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as AttendanceRecord[];
  },

  saveRecord: async (data, _payeeName) => {
    set({ loading: true, error: null });
    try {
      const auth = useAuthStore.getState();
      const user = auth.user;
      const createdBy = user ? user.id : 'system';

      // One record per worker per day. The site is stored as a field rather
      // than baked into the id on purpose: if the wrong site is picked and
      // corrected, re-marking updates the same record instead of creating a
      // second one and paying the person twice for the same day.
      const recordId = `${data.workforceId}_${data.date}`;
      const docRef = doc(db, 'attendance', recordId);

      // The save MERGES into the day, and a blank value is stripped before it is
      // written - so "no helpers" or "no overtime" used to change nothing at all:
      // the old figure stayed on the record and stayed in the man's wages. A head
      // marked Absent was still owed his helpers, and a helper count set back to
      // zero kept the men it had before (found 13 Nov 2026). A caller that passes
      // one of these as undefined means "remove it", so remove it.
      const payload: any = { ...data };
      for (const key of ['unnamedHelpers', 'overtimeAmount', 'menCount', 'paidByJob', 'siteParts']) {
        if (key in data && (data as any)[key] === undefined) payload[key] = deleteField();
      }

      await setDoc(docRef, {
        ...payload,
        id: recordId, // keep id in doc as well
        createdAt: serverTimestamp(),
        createdBy
      }, { merge: true });

      // Advances are NOT handled here any more. They used to create an Expense
      // without reducing what the worker was owed, so the same money would be
      // handed over mid-week and then paid again at the week-end settle-up.
      // They now go through payWages({ isAdvance: true }), which records the
      // payment against the balance and creates exactly one Expense.

      set({ loading: false });
    } catch (error: any) {
      console.error('Error saving attendance record:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  setDaysSite: async (days, projectId) => {
    if (!projectId) throw new Error('Choose the site');
    const actor = currentActor();
    // Firestore takes at most 500 writes in one batch.
    for (let i = 0; i < days.length; i += 450) {
      const batch = writeBatch(db);
      for (const d of days.slice(i, i + 450)) {
        // The record's own id: the app writes <worker>_<date>, but older or imported
        // days may carry another id, and a rebuilt id would miss them.
        batch.update(doc(db, 'attendance', d.id || `${d.workforceId}_${d.date}`), {
          projectId,
          siteSetLater: true,
          siteSetAt: Date.now(),
          siteSetBy: actor.id,
          siteSetByName: actor.name,
        });
      }
      await batch.commit();
    }
  },

  setDayParts: async (record, parts) => {
    const actor = currentActor();
    const ref = doc(db, 'attendance', record.id || `${record.workforceId}_${record.date}`);
    const split = parts.filter((p) => p.projectId && p.share > 0);
    await updateDoc(ref, split.length > 1
      ? { siteParts: split, projectId: split[0].projectId, updatedAt: Date.now(), updatedBy: actor.id }
      : { siteParts: deleteField(), projectId: split[0]?.projectId || record.projectId || deleteField(), updatedAt: Date.now(), updatedBy: actor.id });
  },

  clearRecord: async (workforceId, date) => {
    set({ loading: true, error: null });
    try {
      await deleteDoc(doc(db, 'attendance', `${workforceId}_${date}`));
      set({ loading: false });
    } catch (error: any) {
      console.error('Error clearing attendance record:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  subscribeWagePayments: () => {
    const q = query(collection(db, 'wagePayments'), orderBy('date', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        set({ wagePayments: snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as WagePayment[], wagePaymentsLoaded: true });
      },
      (error) => console.error('Error subscribing to wage payments:', error)
    );
  },

  payWages: async ({ workforceId, workforceName, amount, paymentMethod, notes, isAdvance, date, teamAllocations, payBackIds, payBackAmount, replacesExpense }) => {
    if (!amount || amount <= 0) throw new Error('Enter a valid amount');
    set({ loading: true, error: null });
    try {
      const actor = currentActor();
      const batch = writeBatch(db);
      const now = date ?? Date.now();

      // The expense is what makes this money visible in finance; the wage
      // payment is what reduces the balance owed. Written together so the two
      // can never disagree.
      const expenseRef = doc(collection(db, 'expenses'));
      const wageRef = doc(collection(db, 'wagePayments'));

      const expensePayload: any = {
        category: isAdvance ? 'Labour Advance' : 'Labour/Contractor',
        description: notes?.trim() || (isAdvance
          ? `Advance to ${workforceName}`
          : `Wages paid to ${workforceName}`),
        amount,
        date: now,
        payeeType: 'workforce',
        payeeId: workforceId,
        payeeName: workforceName,
        paidBy: 'Company cash',
        paymentMethod,
        wagePaymentId: wageRef.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actor.id,
        createdByName: actor.name,
        updatedBy: actor.id,
        updatedByName: actor.name,
      };
      // NO site on the payment (29 Nov 2026): which sites it paid is worked out from
      // the days it pays, oldest first, each day by its sites (lib/wageSplit.ts).
      // A site saved here would put the whole amount on one site.
      batch.set(expenseRef, stripUndefined(expensePayload));

      const wagePayload: any = {
        id: wageRef.id,
        workforceId,
        workforceName,
        amount,
        date: now,
        paymentMethod,
        expenseId: expenseRef.id,
        createdAt: now,
        createdBy: actor.id,
        createdByName: actor.name,
      };
      if (notes?.trim()) wagePayload.notes = notes.trim();
      if (isAdvance) wagePayload.isAdvance = true;
      // Paid through the head: who this covers, and how much of it was repaying
      // what he had already spent. Kept ON the payment so a statement printed
      // months later still breaks down the way the money was actually handed over.
      if (teamAllocations && teamAllocations.length) wagePayload.teamAllocations = teamAllocations;
      if (payBackIds && payBackIds.length) wagePayload.payBackIds = payBackIds;
      if (payBackAmount) wagePayload.payBackAmount = payBackAmount;
      batch.set(wageRef, stripUndefined(wagePayload));

      // The "To Pay Back" entries this settles, marked paid IN THE SAME WRITE.
      // If this were a second step it could fail on its own and the man would be
      // owed money he had already been given.
      (payBackIds || []).forEach((id) => {
        batch.update(doc(db, 'payBacks', id), {
          status: 'paid',
          paidByPaymentId: wageRef.id,
          paidOn: now,
          updatedAt: now,
          updatedBy: actor.id,
        });
      });

      if (replacesExpense) batch.update(doc(db, 'expenses', replacesExpense.id), replacedExpenseFields(replacesExpense, actor));
      await batch.commit();
      set({ loading: false });
    } catch (error: any) {
      console.error('Error paying wages:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  voidWagePayment: async (wagePayment, reason) => {
    if (!reason?.trim()) throw new Error('A reason is required to void a payment');
    const actor = currentActor();
    const batch = writeBatch(db);
    // Cancelling the payment must also put back what it cleared: any "To Pay
    // Back" entries go to owed again, otherwise the man silently loses money he
    // spent out of his own pocket.
    (wagePayment.payBackIds || []).forEach((id: string) => {
      batch.update(doc(db, 'payBacks', id), {
        status: 'owed',
        paidByPaymentId: null,
        paidOn: null,
        updatedAt: Date.now(),
        updatedBy: actor.id,
      });
    });
    const voidFields = {
      voided: true,
      voidReason: reason.trim(),
      voidedAt: Date.now(),
      voidedBy: actor.id,
      voidedByName: actor.name,
      originalAmount: wagePayment.originalAmount ?? wagePayment.amount,
      amount: 0,
    };
    batch.update(doc(db, 'wagePayments', wagePayment.id), voidFields);
    // The expense written alongside this payment must be voided too, or the
    // money would still show as spent in finance.
    if (wagePayment.expenseId) {
      batch.update(doc(db, 'expenses', wagePayment.expenseId), {
        ...voidFields,
        updatedAt: serverTimestamp(),
        updatedBy: actor.id,
        updatedByName: actor.name,
      });
    }
    await batch.commit();
  }
}));
