/**
 * WHAT WE OWE A SHOP, AND WHAT HAPPENS WHEN WE PAY IT.
 *
 * The client's own way of working (Ashwath, 30 Sep 2026): nobody opens each bill
 * and ticks it off. The owner decides "SRK is owed about five lakhs, I will give
 * them three today" and hands over one amount. The shop applies it to the oldest
 * bills and tells him what is still open.
 *
 * So the system has to do the same: take ONE amount and work down the bills from
 * the oldest, filling each to the top before moving on, and then show exactly
 * which bill came down by how much. Everything on this page is that arithmetic,
 * kept in one place so the shop's page, the payment screen, the site page and
 * the printed statement can never disagree about a balance.
 *
 * MONEY IS COUNTED ONCE. One handover of three lakhs produces exactly three
 * lakhs of expense records - one per bill it touched, because bills belong to
 * different sites and a site's cost must stay right - all carrying the same
 * `paymentBatchId`, so the screens can show them as the single payment it was.
 */
import { MaterialReturn, VendorBill } from '../types';

/** A bill still carrying money, and how much. */
export interface OpenBill {
  bill: VendorBill;
  balance: number;
}

/** Newest-first is how bills are listed; money is applied OLDEST first. */
export function oldestFirst(a: VendorBill, b: VendorBill): number {
  if (a.date !== b.date) return a.date - b.date;
  // Two bills on the same day: the one due sooner is settled first, then
  // whichever was entered first, so the order is never arbitrary.
  const ad = a.dueDate ?? Infinity;
  const bd = b.dueDate ?? Infinity;
  if (ad !== bd) return ad - bd;
  return (a.createdAt || 0) - (b.createdAt || 0);
}

export function billBalance(bill: VendorBill): number {
  return Math.max(0, (bill.amount || 0) - (bill.paidAmount || 0));
}

/** Every bill from this shop that still has money on it, oldest first. */
export function openBills(bills: VendorBill[], vendorId?: string, vendorName?: string): OpenBill[] {
  return bills
    .filter((b) => matchesVendor(b, vendorId, vendorName))
    .filter((b) => billBalance(b) > 0)
    .sort(oldestFirst)
    .map((bill) => ({ bill, balance: billBalance(bill) }));
}

/**
 * Older bills were saved with a typed-in shop NAME and no id, so matching on the
 * id alone would hide a shop's own history from its page. Name is the fallback,
 * never the primary.
 */
export function matchesVendor(bill: VendorBill, vendorId?: string, vendorName?: string): boolean {
  if (vendorId && bill.vendorId) return bill.vendorId === vendorId;
  if (vendorId && !bill.vendorId && vendorName) return bill.vendorName === vendorName;
  if (!vendorId && vendorName) return bill.vendorName === vendorName;
  return false;
}

// ---- Allocating one payment across many bills ---------------------------

export interface Allocation {
  billId: string;
  /** Kept for the record so a statement still reads correctly if a bill is edited. */
  billDescription: string;
  billDate: number;
  projectId?: string;
  balanceBefore: number;
  applied: number;
  balanceAfter: number;
  /** True when this payment closes the bill completely. */
  closes: boolean;
}

export interface AllocationResult {
  allocations: Allocation[];
  /** How much of the amount actually landed on bills. */
  applied: number;
  /**
   * What is left over because the amount was more than everything outstanding.
   * The shop holds it; it is not a bill payment and must not be counted as one.
   */
  leftOver: number;
  /** Outstanding across all this shop's bills before the payment. */
  outstandingBefore: number;
  outstandingAfter: number;
}

/**
 * Work an amount down the open bills, oldest first, filling each to the top
 * before moving on. A bill already part-paid is topped up first - that is what
 * "oldest first" means to the person doing it.
 */
export function allocatePayment(open: OpenBill[], amount: number): AllocationResult {
  const outstandingBefore = open.reduce((s, o) => s + o.balance, 0);
  let remaining = Math.max(0, amount);
  const allocations: Allocation[] = [];

  for (const { bill, balance } of open) {
    if (remaining <= 0) break;
    const applied = Math.min(remaining, balance);
    if (applied <= 0) continue;
    remaining -= applied;
    allocations.push({
      billId: bill.id,
      billDescription: bill.description,
      billDate: bill.date,
      projectId: bill.projectId,
      balanceBefore: balance,
      applied,
      balanceAfter: balance - applied,
      closes: balance - applied <= 0,
    });
  }

  const applied = allocations.reduce((s, a) => s + a.applied, 0);
  return {
    allocations,
    applied,
    leftOver: Math.max(0, amount - applied),
    outstandingBefore,
    outstandingAfter: outstandingBefore - applied,
  };
}

// ---- What a shop's page shows -------------------------------------------

export interface VendorTotals {
  /** Everything ever billed by this shop, in the window. */
  billed: number;
  /** Everything paid against those bills. */
  paid: number;
  /** billed - paid. What we still owe. */
  outstanding: number;
  /** The part of `outstanding` whose due date has passed. */
  overdue: number;
  /** Money the shop is holding for us - returns, and any overpayment. */
  creditWithThem: number;
  billCount: number;
  openBillCount: number;
}

export function vendorTotals(params: {
  bills: VendorBill[];
  returns?: MaterialReturn[];
  vendorId?: string;
  vendorName?: string;
  from?: number;
  to?: number;
  projectId?: string;
  now?: number;
}): VendorTotals {
  const { bills, returns = [], vendorId, vendorName, from, to, projectId, now = Date.now() } = params;
  const mine = bills
    .filter((b) => matchesVendor(b, vendorId, vendorName))
    .filter((b) => (from === undefined || b.date >= from) && (to === undefined || b.date <= to))
    .filter((b) => !projectId || b.projectId === projectId);

  const billed = mine.reduce((s, b) => s + (b.amount || 0), 0);
  const paid = mine.reduce((s, b) => s + (b.paidAmount || 0), 0);
  const overdue = mine
    .filter((b) => b.dueDate && b.dueDate < now)
    .reduce((s, b) => s + billBalance(b), 0);

  const creditWithThem = returns
    .filter((r) => !r.voided && r.settlement === 'shopCredit' && (!vendorId || r.vendorId === vendorId))
    .reduce((s, r) => s + (r.creditRemaining ?? r.amount), 0);

  return {
    billed,
    paid,
    outstanding: billed - paid,
    overdue,
    creditWithThem,
    billCount: mine.length,
    openBillCount: mine.filter((b) => billBalance(b) > 0).length,
  };
}

// ---- The statement: every bill and every payment, in order ---------------

export interface StatementRow {
  id: string;
  date: number;
  kind: 'bill' | 'payment';
  /** What it was for, in the words that were typed. */
  description: string;
  projectId?: string;
  siteName: string;
  /** A bill increases what we owe. */
  charged: number;
  /** A payment reduces it. */
  paid: number;
  /** What we owed this shop after this line. */
  runningBalance: number;
  /** Payments only: the one handover this line belonged to. */
  batchId?: string;
  paymentMode?: string;
  reference?: string;
  /** Bills only. */
  dueDate?: number;
  status?: VendorBill['status'];
  billId?: string;
}

/**
 * A shop's account, the way a shop writes one: every bill raised and every
 * payment made, oldest first, with the balance after each line. This is what the
 * owner checks against the shop's own book.
 */
export function vendorStatement(params: {
  bills: VendorBill[];
  vendorId?: string;
  vendorName?: string;
  from?: number;
  to?: number;
  projectId?: string;
  siteTitle: (id?: string) => string;
}): { rows: StatementRow[]; openingBalance: number; closingBalance: number } {
  const { bills, vendorId, vendorName, from, to, projectId, siteTitle } = params;
  const mine = bills
    .filter((b) => matchesVendor(b, vendorId, vendorName))
    .filter((b) => !projectId || b.projectId === projectId);

  type Raw = Omit<StatementRow, 'runningBalance'>;
  const raw: Raw[] = [];

  for (const b of mine) {
    raw.push({
      id: b.id,
      date: b.date,
      kind: 'bill',
      description: b.description || 'Purchase',
      projectId: b.projectId,
      siteName: siteTitle(b.projectId),
      charged: b.amount || 0,
      paid: 0,
      dueDate: b.dueDate,
      status: b.status,
      billId: b.id,
    });
    for (const p of b.payments || []) {
      raw.push({
        id: p.id,
        date: p.date,
        kind: 'payment',
        description: 'Paid against ' + (b.description || 'purchase'),
        projectId: b.projectId,
        siteName: siteTitle(b.projectId),
        charged: 0,
        paid: p.amount || 0,
        batchId: (p as { batchId?: string }).batchId,
        paymentMode: p.paymentMode,
        reference: p.referenceNumber,
        billId: b.id,
      });
    }
  }

  raw.sort((a, b) => (a.date - b.date) || (a.kind === 'bill' ? -1 : 1));

  // Anything before the window is folded into one opening figure, so a period
  // statement still starts from the truth rather than from zero.
  let balance = 0;
  const rows: StatementRow[] = [];
  let openingBalance = 0;
  for (const r of raw) {
    balance += r.charged - r.paid;
    if (from !== undefined && r.date < from) { openingBalance = balance; continue; }
    if (to !== undefined && r.date > to) continue;
    rows.push({ ...r, runningBalance: balance });
  }

  return { rows, openingBalance, closingBalance: balance };
}

/** Payments grouped back into the single handover they belonged to. */
export interface PaymentBatch {
  batchId: string;
  date: number;
  total: number;
  paymentMode?: string;
  reference?: string;
  lines: { billId: string; description: string; amount: number; siteName: string }[];
}

export function paymentBatches(rows: StatementRow[]): PaymentBatch[] {
  const map = new Map<string, PaymentBatch>();
  for (const r of rows) {
    if (r.kind !== 'payment') continue;
    // A payment made before batches existed stands on its own.
    const key = r.batchId || 'single::' + r.id;
    const prev = map.get(key) || {
      batchId: key, date: r.date, total: 0,
      paymentMode: r.paymentMode, reference: r.reference, lines: [],
    };
    prev.total += r.paid;
    prev.lines.push({
      billId: r.billId || '',
      description: r.description,
      amount: r.paid,
      siteName: r.siteName,
    });
    map.set(key, prev);
  }
  return [...map.values()].sort((a, b) => b.date - a.date);
}
