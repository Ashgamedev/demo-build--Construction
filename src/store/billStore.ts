import { create } from 'zustand';
import { db } from '../lib/firebase';
import {
  collection, doc, onSnapshot, query, orderBy, serverTimestamp, deleteDoc,
  writeBatch, getDocs, where,
} from 'firebase/firestore';
import { setDocSafe as setDoc, updateDocSafe as updateDoc } from '../lib/firestoreSafe';
import { stripUndefined } from '../lib/firestoreSafe';
import { currentActor, replacedExpenseFields } from '../lib/audit';
import { Expense, VendorBill } from '../types';
import { Allocation } from '../lib/vendorLedger';

interface BillState {
  bills: VendorBill[];
  loading: boolean;
  error: string | null;
  subscribeBills: () => () => void;
  createBill: (data: Omit<VendorBill, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateBill: (id: string, data: Partial<VendorBill>) => Promise<void>;
  addPayment: (billId: string, payment: Omit<VendorBill['payments'][0], 'id'>) => Promise<void>;
  /** Pay a shop ONE amount, spread across its bills oldest first. */
  payVendorBulk: (params: PayVendorBulkParams) => Promise<string>;
  /** Undo one whole handover: put every bill back, and void its expenses. */
  voidVendorPayment: (batchId: string, reason: string) => Promise<void>;
  /**
   * Undo a bill payment made BEFORE batch ids existed (one bill, one expense
   * with `billId` and no `paymentBatchId`). Takes that payment line off the
   * bill and voids the expense together, so the two never disagree.
   */
  voidLegacyBillPayment: (expense: Expense, reason: string) => Promise<void>;
  deleteBill: (id: string) => Promise<void>;
}

export interface PayVendorBulkParams {
  vendorId?: string;
  vendorName: string;
  /** What actually landed on bills. Any excess is NOT passed here. */
  allocations: Allocation[];
  date: number;
  paymentMode: string;
  paidBy: string;
  referenceNumber?: string;
  notes?: string;
  /** A loose expense this payment re-records - voided in the same write. */
  replacesExpense?: { id: string; amount: number; originalAmount?: number };
}

export const useBillStore = create<BillState>((set, get) => ({
  bills: [],
  loading: false,
  error: null,
  
  subscribeBills: () => {
    set({ loading: true, error: null });
    const q = query(collection(db, 'vendor_bills'), orderBy('date', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const bills = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as VendorBill[];
      set({ bills, loading: false });
    }, (error) => {
      console.error("Error subscribing to bills:", error);
      set({ error: error.message, loading: false });
    });

    return unsubscribe;
  },

  createBill: async (data) => {
    set({ loading: true });
    try {
      const newRef = doc(collection(db, 'vendor_bills'));
      await setDoc(newRef, {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      set({ loading: false });
      return newRef.id;
    } catch (error: any) {
      console.error('Error creating bill:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  updateBill: async (id, data) => {
    set({ loading: true });
    try {
      const docRef = doc(db, 'vendor_bills', id);
      await updateDoc(docRef, {
        ...data,
        updatedAt: serverTimestamp(),
      });
      set({ loading: false });
    } catch (error: any) {
      console.error('Error updating bill:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  addPayment: async (billId, paymentData) => {
    set({ loading: true });
    try {
      const currentBills = get().bills;
      const bill = currentBills.find(b => b.id === billId);
      if (!bill) throw new Error("Bill not found");

      const newPayment = {
        id: crypto.randomUUID(),
        ...paymentData
      };
      
      const payments = [...(bill.payments || []), newPayment];
      const paidAmount = bill.paidAmount + paymentData.amount;
      const status = paidAmount >= bill.amount ? 'Paid' : 'Partial';

      const docRef = doc(db, 'vendor_bills', billId);
      await updateDoc(docRef, {
        payments,
        paidAmount,
        status,
        updatedAt: serverTimestamp(),
      });
      
      set({ loading: false });
    } catch (error: any) {
      console.error('Error adding payment to bill:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  /**
   * ONE handover of money to a shop, applied across several bills.
   *
   * Everything is written in a SINGLE batch: each bill's payment line and new
   * balance, and one expense per bill it touched. Half of this succeeding would
   * leave the bills and the money screens disagreeing about what was paid, which
   * is the one thing that must never happen.
   *
   * An expense PER BILL rather than one for the whole amount is deliberate: bills
   * belong to different sites, and a site's material cost has to stay right. They
   * all carry the same `paymentBatchId`, so the screens still show it as the one
   * payment it was, and the amounts add up to exactly what was handed over.
   */
  payVendorBulk: async ({ vendorId, vendorName, allocations, date, paymentMode, paidBy, referenceNumber, notes, replacesExpense }) => {
    if (!allocations.length) throw new Error('Nothing to pay - no bill had a balance.');
    const actor = currentActor();
    const batchId = crypto.randomUUID();
    const bills = get().bills;
    const batch = writeBatch(db);

    for (const a of allocations) {
      const bill = bills.find(b => b.id === a.billId);
      if (!bill) throw new Error('A bill in this payment no longer exists. Reload and try again.');
      const live = Math.max(0, (bill.amount || 0) - (bill.paidAmount || 0));
      if (a.applied > live) {
        throw new Error(
          'The bill "' + bill.description + '" only has ₹' + live.toLocaleString('en-IN')
          + ' left on it, but this payment tries to put ₹' + a.applied.toLocaleString('en-IN')
          + ' against it. Somebody else may have paid it. Reload and try again.',
        );
      }

      const payment = {
        id: crypto.randomUUID(),
        amount: a.applied,
        date,
        paymentMode,
        referenceNumber,
        recordedBy: actor.id,
        recordedByName: actor.name,
        batchId,
      };
      const paidAmount = (bill.paidAmount || 0) + a.applied;
      batch.update(doc(db, 'vendor_bills', bill.id), stripUndefined({
        payments: [...(bill.payments || []), payment],
        paidAmount,
        status: paidAmount >= bill.amount ? 'Paid' : 'Partial',
        updatedAt: serverTimestamp(),
        updatedBy: actor.id,
        updatedByName: actor.name,
      }) as never);

      batch.set(doc(collection(db, 'expenses')), stripUndefined({
        category: 'Purchases / Bills',
        description: 'Paid ' + vendorName + ' - ' + (bill.description || 'purchase'),
        amount: a.applied,
        date,
        payeeType: 'vendor',
        payeeId: vendorId,
        payeeName: vendorName,
        paidBy,
        paymentMethod: paymentMode,
        referenceNumber,
        notes,
        billId: bill.id,
        paymentBatchId: batchId,
        projectId: bill.projectId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actor.id,
        createdByName: actor.name,
        updatedBy: actor.id,
        updatedByName: actor.name,
      }) as never);
    }

    if (replacesExpense) batch.update(doc(db, 'expenses', replacesExpense.id), replacedExpenseFields(replacesExpense, actor));
    await batch.commit();
    return batchId;
  },

  /**
   * UNDO ONE HANDOVER.
   *
   * A payment that cannot be corrected is the oldest complaint in this system -
   * "an expense that could never be corrected" (checklist G1). It matters more
   * here than anywhere else, because one wrong entry moved money across several
   * bills at once.
   *
   * Voiding the expense on the Money screen was never enough: nothing there
   * touches `paidAmount`, so the bill went on claiming it was paid while the
   * money screen said it was not. This puts BOTH sides back in one batch -
   * every bill's payment line and balance removed, and every expense of that
   * batch voided, so they cannot end up disagreeing.
   *
   * The bill's history keeps the void (money is never deleted, only voided -
   * see types.ts:Voidable).
   */
  voidVendorPayment: async (batchId, reason) => {
    if (!reason || !reason.trim()) throw new Error('Say why this payment is being cancelled.');
    const actor = currentActor();
    const affected = get().bills.filter(b => (b.payments || []).some(p => p.batchId === batchId));
    if (!affected.length) throw new Error('That payment is no longer on any bill. Reload and try again.');

    const batch = writeBatch(db);
    for (const bill of affected) {
      const removing = (bill.payments || []).filter(p => p.batchId === batchId);
      const taken = removing.reduce((sum, p) => sum + (p.amount || 0), 0);
      const paidAmount = Math.max(0, (bill.paidAmount || 0) - taken);
      batch.update(doc(db, 'vendor_bills', bill.id), stripUndefined({
        payments: (bill.payments || []).filter(p => p.batchId !== batchId),
        paidAmount,
        status: paidAmount >= bill.amount ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid',
        updatedAt: serverTimestamp(),
        updatedBy: actor.id,
        updatedByName: actor.name,
      }) as never);
    }

    // The expenses this payment created, found by the batch it belongs to.
    const expenses = await getDocs(
      query(collection(db, 'expenses'), where('paymentBatchId', '==', batchId)),
    );
    expenses.forEach((d) => {
      const e = d.data() as { amount?: number; originalAmount?: number };
      batch.update(d.ref, {
        voided: true,
        voidReason: reason.trim(),
        voidedAt: Date.now(),
        voidedBy: actor.id,
        voidedByName: actor.name,
        originalAmount: e.originalAmount ?? e.amount ?? 0,
        amount: 0,
        updatedAt: serverTimestamp(),
        updatedBy: actor.id,
        updatedByName: actor.name,
      });
    });

    await batch.commit();
  },

  voidLegacyBillPayment: async (expense, reason) => {
    if (!reason || !reason.trim()) throw new Error('Say why this payment is being cancelled.');
    if (!expense.billId) throw new Error('This expense is not a bill payment.');
    const actor = currentActor();
    const amount = expense.originalAmount ?? expense.amount ?? 0;
    const batch = writeBatch(db);

    // The payment line on the bill this expense came from: same amount and day.
    // (Before 13 Oct 2026 the line and the expense were written separately and
    // carried no shared id, so this is the only way to pair them.)
    const bill = get().bills.find(b => b.id === expense.billId);
    if (bill) {
      const payments = bill.payments || [];
      const idx = payments.findIndex(p => !p.batchId && p.amount === amount && p.date === expense.date);
      if (idx >= 0) {
        const remaining = payments.filter((_, i) => i !== idx);
        const paidAmount = Math.max(0, (bill.paidAmount || 0) - payments[idx].amount);
        batch.update(doc(db, 'vendor_bills', bill.id), stripUndefined({
          payments: remaining,
          paidAmount,
          status: paidAmount >= bill.amount ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid',
          updatedAt: serverTimestamp(),
          updatedBy: actor.id,
          updatedByName: actor.name,
        }) as never);
      }
    }

    batch.update(doc(db, 'expenses', expense.id), {
      voided: true,
      voidReason: reason.trim(),
      voidedAt: Date.now(),
      voidedBy: actor.id,
      voidedByName: actor.name,
      originalAmount: amount,
      amount: 0,
      updatedAt: serverTimestamp(),
      updatedBy: actor.id,
      updatedByName: actor.name,
    });
    await batch.commit();
  },

  deleteBill: async (id) => {
    set({ loading: true });
    try {
      await deleteDoc(doc(db, 'vendor_bills', id));
      set({ loading: false });
    } catch (error: any) {
      console.error('Error deleting bill:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  }
}));
