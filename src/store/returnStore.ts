/**
 * Material sent back to the shop.
 *
 * Two real cases, both of which happen in this business:
 *   - the bill is not fully paid  -> the return reduces what is owed
 *   - the bill is already paid    -> the shop holds a credit for next time
 *
 * Both are written in ONE batch with the change to the bill, so a return can
 * never exist without its effect, or the other way round.
 */
import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, doc, onSnapshot, query, orderBy, writeBatch } from 'firebase/firestore';
import { updateDocSafe as updateDoc, stripUndefined } from '../lib/firestoreSafe';
import { MaterialReturn, VendorBill } from '../types';
import { currentActor } from '../lib/audit';

interface State {
  returns: MaterialReturn[];
  loading: boolean;
  error: string | null;
  subscribe: () => () => void;
  /**
   * Records the return and corrects the bill in the same write.
   * `settlement` is decided from what is actually outstanding, not guessed.
   */
  recordReturn: (params: {
    bill: VendorBill;
    amount: number;
    reason: string;
    date: number;
    projectId?: string;
    projectName?: string;
    /** What went back and how much - corrects the site's stock, not just the money. */
    productId?: string;
    productName?: string;
    quantity?: number;
    unit?: string;
  }) => Promise<MaterialReturn['settlement']>;
  /** Uses a shop credit against another bill. */
  useCredit: (params: { credit: MaterialReturn; billId: string; amount: number }) => Promise<void>;
  voidReturn: (id: string, reason: string) => Promise<void>;
}

/** What this shop still owes us back, as unused credit. */
export function creditWithShop(returns: MaterialReturn[], vendorId?: string): number {
  return returns
    .filter(r => !r.voided && r.settlement === 'shopCredit' && (!vendorId || r.vendorId === vendorId))
    .reduce((sum, r) => sum + (r.creditRemaining ?? r.amount), 0);
}

export const useReturnStore = create<State>((set) => ({
  returns: [],
  loading: true,
  error: null,

  subscribe: () => {
    set({ loading: true });
    const q = query(collection(db, 'materialReturns'), orderBy('date', 'desc'));
    return onSnapshot(
      q,
      (snap) => set({ returns: snap.docs.map(d => ({ id: d.id, ...d.data() })) as MaterialReturn[], loading: false }),
      (error) => {
        console.error('Returns could not be loaded:', error);
        set({ error: error.message, loading: false });
      },
    );
  },

  recordReturn: async ({ bill, amount, reason, date, projectId, projectName, productId, productName, quantity, unit }) => {
    if (!amount || amount <= 0) throw new Error('Enter the value of what went back.');
    if (!reason?.trim()) throw new Error('Say why it went back — damaged, extra, wrong item.');

    const outstanding = Math.max(0, bill.amount - (bill.paidAmount || 0));
    if (amount > bill.amount) {
      throw new Error(
        'That is more than the bill itself (₹' + bill.amount.toLocaleString('en-IN') + ').',
      );
    }

    // Unpaid money comes off first; only what is left over can become credit,
    // because the shop is only holding money it was actually given.
    const offBill = Math.min(amount, outstanding);
    const credit = amount - offBill;
    const settlement: MaterialReturn['settlement'] = credit > 0 ? 'shopCredit' : 'reduceBill';

    const actor = currentActor();
    const batch = writeBatch(db);
    const ref = doc(collection(db, 'materialReturns'));

    batch.set(ref, stripUndefined({
      billId: bill.id,
      vendorId: bill.vendorId,
      vendorName: bill.vendorName,
      projectId: projectId ?? bill.projectId,
      projectName,
      date,
      amount,
      // Only stored when the staff said what went back; a money-only return is still fine.
      productId: productId && quantity && quantity > 0 ? productId : undefined,
      productName: productId && quantity && quantity > 0 ? productName : undefined,
      quantity: productId && quantity && quantity > 0 ? quantity : undefined,
      unit: productId && quantity && quantity > 0 ? unit : undefined,
      reason: reason.trim(),
      settlement,
      // Only the part the shop is actually holding becomes credit.
      creditRemaining: credit > 0 ? credit : undefined,
      createdAt: Date.now(),
      createdBy: actor.id,
      createdByName: actor.name,
    }));

    // The bill's own value drops by what went back, so the site's material cost
    // is right and the shop is not paid for goods it took back.
    const newAmount = bill.amount - amount;
    const paid = bill.paidAmount || 0;
    batch.update(doc(db, 'vendor_bills', bill.id), {
      amount: newAmount,
      status: paid >= newAmount ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid',
      updatedAt: Date.now(),
      updatedBy: actor.id,
    });

    await batch.commit();
    return settlement;
  },

  useCredit: async ({ credit, billId, amount }) => {
    const left = credit.creditRemaining ?? credit.amount;
    if (amount <= 0) throw new Error('Enter how much of the credit to use.');
    if (amount > left) throw new Error('Only ₹' + left.toLocaleString('en-IN') + ' of credit is left with this shop.');

    const actor = currentActor();
    const batch = writeBatch(db);
    const useRef = doc(collection(db, 'creditUses'));
    batch.set(useRef, {
      returnId: credit.id,
      billId,
      vendorId: credit.vendorId || null,
      amount,
      date: Date.now(),
      createdAt: Date.now(),
      createdBy: actor.id,
    });
    // The credit shrinks in the same write as the use is recorded, so it can
    // never be spent twice.
    batch.update(doc(db, 'materialReturns', credit.id), {
      creditRemaining: left - amount,
      updatedAt: Date.now(),
      updatedBy: actor.id,
    });
    await batch.commit();
  },

  voidReturn: async (id, reason) => {
    if (!reason?.trim()) throw new Error('Say why this return is being cancelled.');
    const actor = currentActor();
    await updateDoc(doc(db, 'materialReturns', id), {
      voided: true,
      voidReason: reason.trim(),
      voidedAt: Date.now(),
      voidedBy: actor.id,
      voidedByName: actor.name,
    });
  },
}));
