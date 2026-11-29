// @ts-nocheck
import { create } from 'zustand';
import { db } from '../lib/firebase';
import { 
  collection, doc, getDoc, getDocs, query, where, serverTimestamp, runTransaction } from 'firebase/firestore';
import { stripUndefined } from '../lib/firestoreSafe';
import { CustomerPayment, PaymentReceipt, ReceiptSnapshot } from '../types';
import { useCompanySettingsStore } from './companySettingsStore';
import { monogramOf } from '../lib/companyDefaults';
import { currentActor } from '../lib/audit';

interface PaymentState {
  payments: CustomerPayment[];
  receipts: PaymentReceipt[];
  loading: boolean;
  error: string | null;
  recordPaymentAndGenerateReceipt: (
    paymentData: Omit<CustomerPayment, 'id' | 'createdAt' | 'receiptGenerated' | 'receiptId'>,
    clientName: string,
    projectName: string,
    receiptAllocations?: NonNullable<ReceiptSnapshot['allocations']>
  ) => Promise<{ paymentId: string; receiptId: string; receiptNumber: string }>;
  /** Every payment on one site, read fresh (receipts list the earlier ones). */
  fetchProjectPayments: (projectId?: string) => Promise<CustomerPayment[]>;
  /**
   * Correct a recorded income (Ashwath, 19 Nov 2026: "there should be an option to
   * edit the received income as well and the receipts as well"). The payment and
   * its receipt change together; the receipt keeps its number; what it was before
   * is kept in `editHistory`, with who changed it and when.
   */
  updatePayment: (
    payment: CustomerPayment,
    changes: { amount: number; date: number; paymentMode: CustomerPayment['paymentMode']; notes?: string; allocations?: CustomerPayment['allocations'] },
  ) => Promise<void>;
  /** An already-saved receipt: its printed number, and the balance as it stood
   *  when it was issued (what the customer's own copy says). */
  getReceiptInfo: (receiptId: string) => Promise<{ receiptNumber: string; remainingBalance: number | null }>;
}

export const usePaymentStore = create<PaymentState>(() => ({
  payments: [],
  receipts: [],
  loading: false,
  error: null,

  recordPaymentAndGenerateReceipt: async (paymentData, clientName, projectName, receiptAllocations) => {
    try {
      const paymentRef = doc(collection(db, 'payments'));
      const receiptRef = doc(collection(db, 'receipts'));

      const companySettings = useCompanySettingsStore.getState().settings;
      if (!companySettings) throw new Error("Company settings not loaded. Cannot generate receipt.");

      // No balance is worked out here any more: a receipt never shows the contract
      // value or a balance (Ashwath, 19 Nov 2026) - it lists the earlier payments,
      // which utils/receiptDocument.ts reads when the PDF is built.

      const now = serverTimestamp();
      
      let receiptNumber = '';
      
      await runTransaction(db, async (transaction) => {
        // 1. Generate receipt number
        const counterRef = doc(db, 'settings', 'receiptCounter');
        const counterDoc = await transaction.get(counterRef);
        
        let seq = 1;
        if (counterDoc.exists()) {
          seq = counterDoc.data().current + 1;
          transaction.update(counterRef, { current: seq });
        } else {
          transaction.set(counterRef, { current: 1 });
        }
        
        const year = new Date().getFullYear();
        // Prefix = the company's own initials ("Thiran Builders & Developers" -> TB/R/2026/0001).
        // It was once hardcoded with another client's initials, carried in by the clone,
        // so every receipt would have been numbered with another company's letters.
        const prefix = monogramOf(companySettings.name || '') || 'R';
        receiptNumber = `${prefix}/R/${year}/${seq.toString().padStart(4, '0')}`;
        
        // 2. Prepare Payment
        const payment: Partial<CustomerPayment> = {
          ...paymentData,
          id: paymentRef.id,
          receiptGenerated: true,
          receiptId: receiptRef.id,
          // The printed number on the payment too, so a list of payments can show
          // it without reading every receipt.
          receiptNumber,
          createdAt: now as any,
        } as Partial<CustomerPayment>;
        
        // 3. Prepare Receipt
        const snapshot: ReceiptSnapshot = {
          clientName,
          projectName,
          amountReceived: paymentData.amount,
          paymentMode: paymentData.paymentMode,
          date: paymentData.date,
          allocations: receiptAllocations,
          companySettings
        };
        
        const receipt: Partial<PaymentReceipt> = {
          id: receiptRef.id,
          receiptNumber,
          paymentId: paymentRef.id,
          snapshot,
          isVoided: false,
          createdAt: now as any,
          createdBy: paymentData.createdBy,
        };
        
        transaction.set(paymentRef, stripUndefined(payment));
        transaction.set(receiptRef, stripUndefined(receipt));
      });
      
      return { paymentId: paymentRef.id, receiptId: receiptRef.id, receiptNumber };
    } catch (error: any) {
      console.error('Error recording payment:', error);
      throw new Error(error.message);
    }
  },

  fetchProjectPayments: async (projectId) => {
    if (!projectId) return [];
    const snap = await getDocs(query(collection(db, 'payments'), where('projectId', '==', projectId)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as CustomerPayment[];
  },

  updatePayment: async (payment, changes) => {
    if (payment.voided) throw new Error('This income was deleted, so it cannot be edited.');
    if (!(changes.amount > 0)) throw new Error('Enter the amount received.');
    const actor = currentActor();
    const at = Date.now();
    const before = { amount: payment.amount, date: payment.date, paymentMode: payment.paymentMode };
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'payments', payment.id);
      const snap = await tx.get(payRef);
      if (!snap.exists()) throw new Error('This income no longer exists. Reload the page.');
      if (snap.data().voided) throw new Error('This income was deleted on another screen, so it cannot be edited.');
      const receiptRef = payment.receiptId ? doc(db, 'receipts', payment.receiptId) : null;
      const rSnap = receiptRef ? await tx.get(receiptRef) : null;
      tx.update(payRef, stripUndefined({
        amount: changes.amount,
        date: changes.date,
        paymentMode: changes.paymentMode,
        notes: changes.notes,
        allocations: changes.allocations,
        editedAt: at,
        editedBy: actor.id,
        editedByName: actor.name,
        editHistory: [...(snap.data().editHistory || []), { at, by: actor.id, byName: actor.name, before }],
      }) as never);
      if (receiptRef && rSnap?.exists()) {
        const snapshot = rSnap.data().snapshot || {};
        tx.update(receiptRef, stripUndefined({
          snapshot: {
            ...snapshot,
            amountReceived: changes.amount,
            date: changes.date,
            paymentMode: changes.paymentMode,
            allocations: changes.allocations
              ? changes.allocations.map((a) => ({ amount: a.amount, purpose: a.purpose, description: a.description }))
              : snapshot.allocations,
          },
          editedAt: at,
          editedBy: actor.id,
        }) as never);
      }
    });
  },

  // A receipt's number AND the balance printed on it both live on the receipt
  // document, not on the payment. Re-printing has to read them back, or the copy the
  // customer already holds and the copy printed a month later disagree - on the
  // reference number, and worse, on how much he still owes.
  getReceiptInfo: async (receiptId) => {
    if (!receiptId) return { receiptNumber: '', remainingBalance: null };
    try {
      const snap = await getDoc(doc(db, 'receipts', receiptId));
      if (!snap.exists()) return { receiptNumber: '', remainingBalance: null };
      const data = snap.data();
      const stored = data.snapshot?.remainingBalance;
      return {
        receiptNumber: data.receiptNumber || '',
        remainingBalance: typeof stored === 'number' ? stored : null,
      };
    } catch (error) {
      // Never swallow it: the receipt still prints, from the computed fallback.
      console.error('Could not read receipt', receiptId, error);
      return { receiptNumber: '', remainingBalance: null };
    }
  },
}));

