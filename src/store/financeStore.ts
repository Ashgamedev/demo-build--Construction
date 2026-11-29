// @ts-nocheck
import { create } from 'zustand';
import { db } from '../lib/firebase';
import {
  collection, doc, deleteDoc, getDoc, onSnapshot, query, orderBy, serverTimestamp, writeBatch } from 'firebase/firestore';
import { setDocSafe as setDoc, updateDocSafe as updateDoc } from '../lib/firestoreSafe';
import { Expense, CustomerPayment } from '../types';
import { currentActor } from '../lib/audit';
import { useBillStore } from './billStore';
import { useContractorStore } from './contractorStore';
import { useAttendanceStore } from './attendanceStore';

interface FinanceState {
  expenses: Expense[];
  payments: CustomerPayment[];
  loading: boolean;
  error: string | null;
  subscribeFinance: () => () => void;
  addExpense: (expense: Omit<Expense, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => Promise<void>;
  /** Correct a mistyped expense. Without this a wrong amount was permanent. */
  updateExpense: (id: string, data: Partial<Expense>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  addPayment: (payment: Omit<CustomerPayment, 'id' | 'createdAt' | 'createdBy'>) => Promise<void>;
  /**
   * Void a customer payment (money never edited/deleted — see types.ts:Voidable).
   * Keeps the record, marks it voided with a reason, and zeroes the amount so
   * every collected-total drops it automatically. To correct, re-enter a fresh payment.
   */
  voidPayment: (payment: CustomerPayment, reason: string) => Promise<void>;
  /** Void an expense (money never edited/deleted — see types.ts:Voidable). Keeps
   *  the record, marks it voided with a reason, zeroes the amount so every total
   *  drops it automatically. To correct, re-enter a fresh expense. */
  voidExpense: (expense: Expense, reason: string) => Promise<void>;
}

export const useFinanceStore = create<FinanceState>((set) => ({
  expenses: [],
  payments: [],
  loading: true,
  error: null,

  subscribeFinance: () => {
    set({ loading: true });
    // "loaded" only when EVERY list below has arrived. It used to clear on the first,
    // so a screen adding them up showed half-added figures (site cost, 13 Nov 2026).
    const got = new Set<string>();
    const arrived = (k: string) => { got.add(k); return got.size >= 2 ? { loading: false } : {}; };
    const fail = (error: Error) => {
      console.error('Error reading money records:', error);
      set({ error: error.message, loading: false });
    };

    // In a real app we might combine these or use a composite store,
    // but for simplicity we subscribe to both here
    const qExpenses = query(collection(db, 'expenses'), orderBy('date', 'desc'));
    const unsubExpenses = onSnapshot(qExpenses, (snapshot) => {
      const expenses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Expense[];
      set({ expenses, ...arrived('expenses') });
    }, fail);

    const qPayments = query(collection(db, 'payments'), orderBy('date', 'desc'));
    const unsubPayments = onSnapshot(qPayments, (snapshot) => {
      const payments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as CustomerPayment[];
      set({ payments, ...arrived('payments') });
    }, fail);

    return () => {
      unsubExpenses();
      unsubPayments();
    };
  },

  addExpense: async (expenseData) => {
    try {
      const actor = currentActor();
      const newRef = doc(collection(db, 'expenses'));
      await setDoc(newRef, {
        ...expenseData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actor.id,
        createdByName: actor.name,
        updatedBy: actor.id,
        updatedByName: actor.name,
      });
    } catch (error: any) {
      console.error('Error adding expense:', error);
      throw new Error(error.message);
    }
  },

  updateExpense: async (id, data) => {
    try {
      const actor = currentActor();
      await updateDoc(doc(db, 'expenses', id), {
        ...data,
        updatedAt: serverTimestamp(),
        updatedBy: actor.id,
        updatedByName: actor.name,
      });
    } catch (error: any) {
      console.error('Error updating expense:', error);
      throw new Error(error.message);
    }
  },

  deleteExpense: async (id) => {
    try {
      await deleteDoc(doc(db, 'expenses', id));
    } catch (error: any) {
      console.error('Error deleting expense:', error);
      throw new Error(error.message);
    }
  },

  addPayment: async (paymentData) => {
    try {
      const actor = currentActor();
      const newRef = doc(collection(db, 'payments'));
      await setDoc(newRef, {
        ...paymentData,
        createdAt: serverTimestamp(),
        createdBy: actor.id,
        createdByName: actor.name,
      });
      // Here we would also generate the receipt transactionally
    } catch (error: any) {
      console.error('Error adding payment:', error);
      throw new Error(error.message);
    }
  },

  voidPayment: async (payment, reason) => {
    if (!reason || !reason.trim()) throw new Error('Say why this income is being deleted.');
    try {
      const actor = currentActor();
      // "Delete" on screen: the income stops counting everywhere, and it and its
      // receipt stay on record, marked deleted with the reason - together.
      const batch = writeBatch(db);
      batch.update(doc(db, 'payments', payment.id), {
        voided: true,
        voidReason: reason.trim(),
        voidedAt: Date.now(),
        voidedBy: actor.id,
        voidedByName: actor.name,
        originalAmount: payment.originalAmount ?? payment.amount,
        amount: 0,
      });
      if (payment.receiptId) {
        batch.update(doc(db, 'receipts', payment.receiptId), { isVoided: true, voidReason: reason.trim(), voidedAt: Date.now(), voidedBy: actor.id });
      }
      await batch.commit();
    } catch (error: any) {
      console.error('Error voiding payment:', error);
      throw new Error(error.message);
    }
  },

  voidExpense: async (expense, reason) => {
    if (!reason || !reason.trim()) throw new Error('A reason is required to void an expense');
    // A payment to a SHOP lives on two sides - the bill's paid amount and this
    // expense. Voiding only the expense left the bill claiming it was paid while
    // this screen said it was not (checklist L4b). So it is cancelled as a whole:
    // every bill it touched goes back, and every expense of that handover is voided.
    if (expense.paymentBatchId) {
      await useBillStore.getState().voidVendorPayment(expense.paymentBatchId, reason);
      return;
    }
    if (expense.billId) {
      await useBillStore.getState().voidLegacyBillPayment(expense, reason);
      return;
    }
    // Same for a contractor payment (from 31 Oct 2026): the payment and the
    // contract's total paid go back with the expense, in one write.
    if (expense.contractorPaymentId) {
      await useContractorStore.getState().voidContractorPayment(expense, reason);
      return;
    }
    // And a WAGE payment (found 29 Nov 2026): deleting only its expense here left the
    // payment standing, so the man still showed paid - his days stayed paid and his
    // balance stayed down - while Payments said no money had left. It is cancelled
    // as a whole: the payment, this expense, and any "To Pay Back" it cleared go back
    // to owed (attendanceStore.voidWagePayment, the same as Wages Owed → History).
    if (expense.wagePaymentId) {
      const snap = await getDoc(doc(db, 'wagePayments', expense.wagePaymentId));
      if (snap.exists() && !snap.data().voided) {
        await useAttendanceStore.getState().voidWagePayment({ id: snap.id, ...snap.data(), expenseId: snap.data().expenseId || expense.id }, reason);
        return;
      }
    }
    try {
      const actor = currentActor();
      await updateDoc(doc(db, 'expenses', expense.id), {
        voided: true,
        voidReason: reason.trim(),
        voidedAt: Date.now(),
        voidedBy: actor.id,
        voidedByName: actor.name,
        originalAmount: expense.originalAmount ?? expense.amount,
        amount: 0,
        updatedAt: serverTimestamp(),
        updatedBy: actor.id,
        updatedByName: actor.name,
      });
    } catch (error: any) {
      console.error('Error voiding expense:', error);
      throw new Error(error.message);
    }
  }
}));

