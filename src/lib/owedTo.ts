/**
 * WHAT IS OWED TO ONE PERSON OR SHOP — the choices a payment can be put against.
 *
 * Ashwath, 19 Nov 2026, after his client tried it on delivery day: a contractor was
 * agreed Rs 10,000 for a site, then Rs 5,000 was recorded in Payments as paid to
 * him. "There was no option for him to choose which amount this 5,000 rupees gets
 * subtracted from", it did not come off the 10,000, and the site's cost showed
 * Rs 15,000. The same with a shop: paying it from Payments made a new expense
 * instead of reducing its unpaid bills.
 *
 * So a payment to someone who is owed money must say WHAT it pays. These are the
 * choices, each with what is left on it. Paying it then goes through the proper
 * route (contract payment / shop bills / wages), which reduces what is owed and
 * writes the one Finance expense in the same step. A genuine extra (tea money, a
 * gift) is the separate "not part of what is owed" choice, never the default.
 *
 * Pure: no Firebase. `npm run test:owed` proves it.
 */
import type { ContractorAssignment, VendorBill } from '../types';
import { openBills } from './vendorLedger';

export type OwedItem =
  | { kind: 'contract'; key: string; assignmentId: string; projectId: string; label: string; detail: string; left: number }
  | { kind: 'wages'; key: 'wages'; label: string; detail: string; left: number }
  | { kind: 'bills'; key: 'bills'; label: string; detail: string; left: number }
  | { kind: 'bill'; key: string; billId: string; projectId?: string; label: string; detail: string; left: number };

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** A worker: each live contract with money left on it, then his wages owed. */
export function owedToWorker(params: {
  workforceId: string;
  assignments: ContractorAssignment[];
  siteName: (projectId?: string) => string;
  /** His own wage balance (positive = owed to him). */
  wagesOwed?: number;
}): OwedItem[] {
  const { workforceId, assignments, siteName, wagesOwed = 0 } = params;
  const items: OwedItem[] = assignments
    .filter((a) => a.workforceId === workforceId && a.status !== 'terminated')
    .map((a) => ({ a, left: Math.max(0, (a.agreedValue || 0) - (a.totalPaid || 0)) }))
    .filter(({ left }) => left > 0)
    .sort((x, y) => (x.a.createdAt || 0) - (y.a.createdAt || 0))
    .map(({ a, left }) => ({
      kind: 'contract' as const,
      key: 'contract:' + a.id,
      assignmentId: a.id,
      projectId: a.projectId,
      label: siteName(a.projectId) + (a.assignedScope ? ' — ' + a.assignedScope : ''),
      detail: inr(a.agreedValue || 0) + ' agreed · ' + inr(a.totalPaid || 0) + ' paid',
      left,
    }));
  if (wagesOwed > 0) {
    items.push({ kind: 'wages', key: 'wages', label: 'Wages owed', detail: 'for the days he has worked', left: wagesOwed });
  }
  return items;
}

/** A shop: "oldest bills first" across everything, then each unpaid bill on its own. */
export function owedToShop(params: {
  vendorId: string;
  vendorName: string;
  bills: VendorBill[];
  siteName: (projectId?: string) => string;
  formatDate: (ms: number) => string;
}): OwedItem[] {
  const open = openBills(params.bills, params.vendorId, params.vendorName);
  if (!open.length) return [];
  const total = open.reduce((s, o) => s + o.balance, 0);
  const items: OwedItem[] = [];
  if (open.length > 1) {
    items.push({ kind: 'bills', key: 'bills', label: 'Unpaid bills, oldest first', detail: open.length + ' bills', left: total });
  }
  for (const { bill, balance } of open) {
    items.push({
      kind: 'bill',
      key: 'bill:' + bill.id,
      billId: bill.id,
      projectId: bill.projectId,
      label: (bill.description || 'Bill') + ' — ' + params.siteName(bill.projectId),
      detail: 'bill of ' + params.formatDate(bill.date) + (bill.paidAmount ? ' · ' + inr(bill.paidAmount) + ' paid' : ''),
      left: balance,
    });
  }
  return items;
}

/** Why this amount cannot be put against this choice - or null when it can. */
export function owedProblem(item: OwedItem | undefined, amount: number): string | null {
  if (!item) return null;
  if (!(amount > 0)) return 'Enter how much is being paid.';
  if (amount > item.left) {
    return 'That is ' + inr(amount - item.left) + ' more than is owed on this (' + inr(item.left) + '). '
      + 'Lower the amount, or pay the extra as "Something extra".';
  }
  return null;
}
