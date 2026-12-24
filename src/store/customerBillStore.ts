/**
 * Saving bills to the customer (rules: lib/customerBill.ts, plan: BILLING-PLAN.md).
 *
 *   customerBills/{id}                 the number, the links, and the current version's figures
 *   customerBills/{id}/versions/{n}    each version, frozen as it was printed
 *   settings/customerBillCounter       the last number used, per series and financial year
 *
 * Nothing here writes an income or an expense: raising a bill moves no money.
 */
import { create } from 'zustand';
import { collection, doc, getDoc, getDocs, onSnapshot, query, runTransaction, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { stripUndefined } from '../lib/firestoreSafe';
import { currentActor } from '../lib/audit';
import { monogramOf } from '../lib/companyDefaults';
import {
  billNumber, billSeries, billState, billTotals, financialYear, whyNotCancel, whyNotTotal,
} from '../lib/customerBill';
import type {
  CompanySettings, Customer, CustomerBill, CustomerBillGst, CustomerBillLine, CustomerBillSource, CustomerBillVersion,
  CustomerPayment, Project,
} from '../types';

/** What the form hands over; the figures are worked out here, never taken from the screen. */
export interface BillInput {
  title: string;
  date: number;
  lines: CustomerBillLine[];
  gstMode: CustomerBillGst;
  gstRate: number;
  notes: string;
  customer: Customer;
  project: Project;
  company: CompanySettings;
}

interface CustomerBillState {
  bills: CustomerBill[];
  loading: boolean;
  error: string | null;
  subscribeCustomerBills: () => () => void;
  createBill: (input: BillInput, source: CustomerBillSource) => Promise<string>;
  /** Saves the change as the next version under the same number. */
  changeBill: (billId: string, input: BillInput, reason: string, basedOn: number) => Promise<void>;
  cancelBill: (billId: string, reason: string) => Promise<void>;
  subscribeVersions: (billId: string, onData: (v: CustomerBillVersion[]) => void, onError: (message: string) => void) => () => void;
}

const CHANGED = 'This bill was changed on another screen a moment ago. Open it again and try once more.';

/**
 * The bill and the money received against it, read fresh from the database. Every save that
 * depends on "how much is still due" starts here, then checks inside its transaction that
 * `lastPaymentAt` has not moved since - so two phones cannot both pay the same balance, and a
 * bill cannot be cancelled while its money is being recorded.
 */
export async function readBillStanding(billId: string) {
  const snap = await getDoc(doc(db, 'customerBills', billId));
  if (!snap.exists()) throw new Error('This bill no longer exists. Reload the page.');
  const bill = { ...snap.data(), id: snap.id } as CustomerBill;
  const paid = await getDocs(query(collection(db, 'payments'), where('customerBillId', '==', billId)));
  const payments = paid.docs.map((d) => ({ ...d.data(), id: d.id })) as CustomerPayment[];
  return { bill, payments, ...billState(bill, payments) };
}

/** Inside a transaction: the bill as it is now, refused if money moved on it since `seen`. */
export function assertBillUnmoved(now: Partial<CustomerBill> | undefined, seen: CustomerBill): void {
  if (!now) throw new Error('This bill no longer exists. Reload the page.');
  if (now.cancelled && !seen.cancelled) throw new Error('This bill was cancelled on another screen.');
  if ((now.lastPaymentAt || 0) !== (seen.lastPaymentAt || 0) || now.currentVersion !== seen.currentVersion) throw new Error(CHANGED);
}

function versionOf(input: BillInput, version: number, reason?: string): Omit<CustomerBillVersion, 'id'> {
  const actor = currentActor();
  return {
    version,
    title: input.title.trim(),
    date: input.date,
    lines: input.lines,
    gstMode: input.gstMode,
    gstRate: input.gstMode === 'none' ? 0 : input.gstRate,
    ...billTotals(input.lines, input.gstMode, input.gstRate),
    notes: input.notes.trim(),
    reason: reason?.trim() || undefined,
    // Frozen: a bill the customer holds never changes because an address was edited later.
    customer: { name: input.customer.name, phone: input.customer.phone || '', address: input.customer.billingAddress || '' },
    site: { title: input.project.title, address: input.project.siteAddress || '' },
    company: input.company,
    createdAt: Date.now(),
    createdBy: actor.id,
    createdByName: actor.name,
  };
}

const headOf = (v: Omit<CustomerBillVersion, 'id'>) => ({
  currentVersion: v.version, title: v.title, date: v.date, gstMode: v.gstMode, total: v.total, updatedAt: v.createdAt,
});

export const useCustomerBillStore = create<CustomerBillState>((set) => ({
  bills: [],
  loading: true,
  error: null,

  subscribeCustomerBills: () => onSnapshot(
    query(collection(db, 'customerBills')),
    (snap) => {
      const bills = snap.docs.map((d) => ({ ...d.data(), id: d.id })) as CustomerBill[];
      bills.sort((a, b) => b.date - a.date || b.createdAt - a.createdAt);
      set({ bills, loading: false, error: null });
    },
    (error) => {
      console.error('Error reading customer bills:', error);
      set({ error: error.message, loading: false });
    },
  ),

  createBill: async (input, source) => {
    const version = versionOf(input, 1);
    const problem = whyNotTotal(version.total, 0);
    if (problem) throw new Error(problem);
    const ref = doc(collection(db, 'customerBills'));
    const counterRef = doc(db, 'settings', 'customerBillCounter');
    await runTransaction(db, async (tx) => {
      const counter = await tx.get(counterRef);
      const series = billSeries(input.gstMode);
      const fy = financialYear(input.date);
      const key = `${series}-${fy}`;
      const sequence = (counter.exists() ? Number(counter.data()[key]) || 0 : 0) + 1;
      tx.set(counterRef, { [key]: sequence }, { merge: true });
      tx.set(ref, stripUndefined({
        number: billNumber(monogramOf(input.company.name || '') || 'B', series, fy, sequence),
        series,
        customerId: input.customer.id,
        projectId: input.project.id,
        source,
        ...headOf(version),
        createdAt: version.createdAt,
        createdBy: version.createdBy,
        createdByName: version.createdByName,
      }));
      tx.set(doc(db, `customerBills/${ref.id}/versions`, '1'), stripUndefined(version));
    });
    return ref.id;
  },

  changeBill: async (billId, input, reason, basedOn) => {
    if (!reason.trim()) throw new Error('Say why the bill is being changed.');
    const seen = await readBillStanding(billId);
    if (seen.bill.cancelled) throw new Error('This bill is cancelled, so it cannot be changed.');
    if (seen.bill.currentVersion !== basedOn) throw new Error(CHANGED);
    if (billSeries(input.gstMode) !== seen.bill.series) {
      throw new Error('A bill with GST and a bill without GST are numbered separately. Cancel this bill and make a new one.');
    }
    const version = versionOf(input, seen.bill.currentVersion + 1, reason);
    const problem = whyNotTotal(version.total, seen.received);
    if (problem) throw new Error(problem);
    const ref = doc(db, 'customerBills', billId);
    await runTransaction(db, async (tx) => {
      const now = await tx.get(ref);
      assertBillUnmoved(now.exists() ? (now.data() as CustomerBill) : undefined, seen.bill);
      tx.set(doc(db, `customerBills/${billId}/versions`, String(version.version)), stripUndefined(version));
      tx.update(ref, headOf(version));
    });
  },

  cancelBill: async (billId, reason) => {
    if (!reason.trim()) throw new Error('Say why the bill is being cancelled.');
    const seen = await readBillStanding(billId);
    const problem = whyNotCancel(seen.received);
    if (problem) throw new Error(problem);
    const actor = currentActor();
    const ref = doc(db, 'customerBills', billId);
    await runTransaction(db, async (tx) => {
      const now = await tx.get(ref);
      assertBillUnmoved(now.exists() ? (now.data() as CustomerBill) : undefined, seen.bill);
      tx.update(ref, {
        cancelled: true, cancelReason: reason.trim(), cancelledAt: Date.now(), cancelledByName: actor.name, updatedAt: Date.now(),
      });
    });
  },

  subscribeVersions: (billId, onData, onError) => onSnapshot(
    query(collection(db, `customerBills/${billId}/versions`)),
    (snap) => onData((snap.docs.map((d) => ({ ...d.data(), id: d.id })) as CustomerBillVersion[]).sort((a, b) => b.version - a.version)),
    (error) => {
      console.error('Error reading bill versions:', error);
      onError(error.message);
    },
  ),
}));
