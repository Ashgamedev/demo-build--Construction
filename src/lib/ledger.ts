import {
  Expense,
  ContractorPayment,
  ContractorAssignment,
  ContractorActivity,
  AttendanceRecord,
  VendorBill,
  Project,
  Workforce,
  WagePayment,
  SupervisorAdvance,
  SupervisorSpend,
  PayBack,
} from '../types';

/**
 * Rollup calculations across the existing money collections (expenses, vendor
 * bills, contractor payments, attendance).
 *
 * This is deliberately a computed layer, not a new physical ledger table. The
 * four underlying collections were each rebuilt and verified this session;
 * merging them into one new collection now would risk breaking working flows
 * for a benefit nobody would see on screen. These functions give the single
 * source of truth for "how much is pending" and "how much have we paid X"
 * everywhere those questions come up, without moving any data.
 */

// ---- Money we still owe out (payable side) ----------------------------

export function vendorBillsPending(bills: VendorBill[]): number {
  return bills.reduce((sum, b) => sum + Math.max(0, (b.amount || 0) - (b.paidAmount || 0)), 0);
}

export function contractorAssignmentsPending(assignments: ContractorAssignment[]): number {
  return assignments
    .filter((a) => a.status !== 'terminated')
    .reduce((sum, a) => sum + Math.max(0, (a.agreedValue || 0) - (a.totalPaid || 0)), 0);
}

/**
 * Total the business still needs to pay out: shops, contractors, and wages
 * owed to its own day-paid workers.
 *
 * Wages must be included - leaving them out made the dashboard's "Pending to
 * Pay" figure disagree with its own breakdown page, and understated what the
 * business actually owes.
 */
export function companyWidePayablePending(
  bills: VendorBill[],
  assignments: ContractorAssignment[],
  wageBalances: WageBalance[] = [],
  /** Money people spent for us and are still owed back (To Pay Back). It is in every
   *  team's figure on the settle-up, so it must be in the total too (27 Nov 2026: Alpha's
   *  settle-up said "Our people ₹27,000" above a team row of ₹72,434). */
  payBacks: PayBack[] = [],
): number {
  return (
    vendorBillsPending(bills) +
    contractorAssignmentsPending(assignments) +
    totalWagesOwed(wageBalances) +
    payBacksOwed(payBacks)
  );
}

/** The "To Pay Back" entries still owed: not repaid, not deleted. */
export function openPayBacks(payBacks: PayBack[]): PayBack[] {
  return payBacks.filter((p) => p.status === 'owed' && !p.voided);
}

/** What is still owed back, in rupees. */
export function payBacksOwed(payBacks: PayBack[]): number {
  return openPayBacks(payBacks).reduce((sum, p) => sum + (p.amount || 0), 0);
}

// ---- Bill due-date reminders --------------------------------------------

export type BillReminderThreshold = 'due_3d' | 'due_1d' | 'due_today' | 'overdue';

export interface BillReminderCandidate {
  bill: VendorBill;
  threshold: BillReminderThreshold;
  /** Unique per bill+threshold, used to avoid ever creating the same reminder twice. */
  key: string;
  title: string;
  message: string;
}

const DAY = 86400000;

/**
 * Which reminders should exist right now for a set of unpaid bills, checked
 * against the current time.
 *
 * This only fires while someone has the CRM open - there is no server
 * running in the background, so a bill due at 2am will not page anyone at
 * 1am. What this DOES guarantee: the moment anyone opens the CRM on or
 * after a threshold, the reminder appears and stays until the bill is paid.
 * A reminder that must reach a phone even with the CRM closed needs a
 * scheduled server job plus a messaging channel (WhatsApp/SMS) - real
 * infrastructure with its own setup and running cost, not built here.
 */
export function billReminderCandidates(bills: VendorBill[], now: number = Date.now()): BillReminderCandidate[] {
  const candidates: BillReminderCandidate[] = [];

  for (const bill of bills) {
    if (bill.status === 'Paid' || !bill.dueDate) continue;
    const balance = bill.amount - bill.paidAmount;
    if (balance <= 0) continue;

    const msUntilDue = bill.dueDate - now;
    const dueDateStr = new Date(bill.dueDate).toLocaleDateString('en-IN');
    const amountStr = `₹${balance.toLocaleString('en-IN')}`;

    if (msUntilDue < 0) {
      candidates.push({
        bill,
        threshold: 'overdue',
        key: `${bill.id}::overdue`,
        title: `Payment Overdue: ${bill.vendorName}`,
        message: `${amountStr} was due ${dueDateStr} and is still unpaid.`,
      });
    } else if (msUntilDue < DAY) {
      candidates.push({
        bill,
        threshold: 'due_today',
        key: `${bill.id}::due_today`,
        title: `Payment Due Today: ${bill.vendorName}`,
        message: `${amountStr} is due today (${dueDateStr}).`,
      });
    } else if (msUntilDue < 2 * DAY) {
      candidates.push({
        bill,
        threshold: 'due_1d',
        key: `${bill.id}::due_1d`,
        title: `Payment Due Tomorrow: ${bill.vendorName}`,
        message: `${amountStr} is due tomorrow (${dueDateStr}).`,
      });
    } else if (msUntilDue < 4 * DAY) {
      candidates.push({
        bill,
        threshold: 'due_3d',
        key: `${bill.id}::due_3d`,
        title: `Payment Due in 3 Days: ${bill.vendorName}`,
        message: `${amountStr} is due ${dueDateStr}.`,
      });
    }
  }

  return candidates;
}

// ---- Advances given vs accounted for ----------------------------------

export interface AdvanceAccountability {
  workforceId: string;
  name: string;
  /** Total cash handed to this person as advances. */
  given: number;
  /** Total they have accounted for with logged, site-tagged spends. */
  accounted: number;
  /** given − accounted. The money handed over that has not come back tagged
   *  to a site yet — "where is the ₹6,000?". Never negative here. */
  unaccounted: number;
  /** How the accounted spending splits across sites, so a per-site view can
   *  show what this person spent here. Keyed by projectId. */
  spendByProject: Record<string, number>;
}

/**
 * For every person who has been given an advance, how much is given, how much
 * they have accounted for, and what is still floating. This is arguably the
 * single most valuable number in the system — money handed over that has not
 * been explained yet.
 *
 * The unaccounted figure is inherently per-person, not per-site: an advance is
 * given to a person, and only their spends carry a site. spendByProject lets a
 * per-site view show what landed on that site.
 */
export function buildAdvanceAccountability(params: {
  advances: SupervisorAdvance[];
  spends: SupervisorSpend[];
  workforce: Workforce[];
}): AdvanceAccountability[] {
  const { advances, spends, workforce } = params;
  const ids = new Set<string>([...advances.map((a) => a.workforceId), ...spends.map((s) => s.workforceId)]);

  return [...ids]
    .map((workforceId) => {
      const given = advances.filter((a) => a.workforceId === workforceId).reduce((s, a) => s + (a.amount || 0), 0);
      const theirSpends = spends.filter((s) => s.workforceId === workforceId);
      const accounted = theirSpends.reduce((s, x) => s + (x.amount || 0), 0);
      const spendByProject: Record<string, number> = {};
      for (const s of theirSpends) {
        if (!s.projectId) continue;
        spendByProject[s.projectId] = (spendByProject[s.projectId] || 0) + (s.amount || 0);
      }
      return {
        workforceId,
        name: workforce.find((w) => w.id === workforceId)?.name || 'Unknown',
        given,
        accounted,
        unaccounted: Math.max(0, given - accounted),
        spendByProject,
      };
    })
    .filter((a) => a.given > 0)
    .sort((a, b) => b.unaccounted - a.unaccounted);
}

/** Company-wide total of advance money not yet accounted for. */
export function totalUnaccountedAdvances(rows: AdvanceAccountability[]): number {
  return rows.reduce((s, r) => s + r.unaccounted, 0);
}

// ---- Wages owed to day-paid workers -----------------------------------

/** What one day of attendance is worth, wage plus any overtime. */
/**
 * What the men who came with the head cost that day. Per-man amounts win when
 * they are there; otherwise it is the old count × one rate.
 */
export function helperTotal(record: AttendanceRecord): number {
  const h = record.unnamedHelpers;
  if (!h || !h.count) return 0;
  if (h.amounts && h.amounts.length) {
    // Only as many amounts as there are men, so deleting a man cannot leave his
    // money behind in the total.
    return h.amounts.slice(0, h.count).reduce((sum, a) => sum + (a || 0), 0);
  }
  return (h.count || 0) * (h.rate || 0);
}

export function dayEarnings(record: AttendanceRecord): number {
  // Unnamed helpers are part of what the HEAD is owed: the owner hands him the
  // money for the men he brought. Leaving them out made a team's total smaller
  // than what was actually paid out (client's way of working, 25 Sep 2026).
  const helpers = helperTotal(record);
  return (record.wagesEarned || 0) + (record.overtimeAmount || 0) + helpers;
}

/**
 * Everyone whose money comes from the days he works. Subcontractors were
 * missing here once, so a painting team counted daily never appeared on the
 * "who is owed what" screen at all. A man on an agreed job price is still
 * excluded - his money comes from the contract, not from days.
 * Shared with lib/siteLabour.ts, so "is this day paid" and "what is he owed"
 * can never be worked out for two different sets of people.
 */
export function paysByTheDay(w: Pick<Workforce, 'type' | 'payBasis'>): boolean {
  if (w.payBasis === 'contract') return false;
  return w.type === 'Coolie' || w.type === 'Site Staff' || w.type === 'Permanent Employee'
    || w.type === 'Subcontractor' || w.type === 'Contractor';
}

export interface WageBalance {
  workforceId: string;
  name: string;
  type: string;
  trade: string;
  totalEarned: number;
  /** Everything paid, advances included - this is what reduces the balance. */
  totalPaid: number;
  /** The advance portion of totalPaid, shown separately so the client can see
   *  why the amount owed is lower than the days worked would suggest. */
  totalAdvances: number;
  /** Positive means the company still owes this person. */
  owed: number;
  daysWorked: number;
  /** True when days were worked but no amount is recorded against them, so
   *  "owed nothing" would be a lie rather than a fact. */
  hasUnratedDays: boolean;
  lastWorked?: number;
  projectIds: string[];
  /** Every payment made to this person in the window, newest first. */
  payments: WagePayment[];
}

/**
 * HOW MUCH OF ONE PAYMENT WAS FOR THIS MAN'S OWN DAYS.
 *
 * A payment to a team head is one handful of cash covering his own days, each man's
 * share (teamAllocations) and anything he is repaid for spending (payBackAmount). Only
 * the first part is "paid" against his days. Showing the whole handful against his days
 * is what made Alpha's client ask what ₹40,050 was for: Hindi 900's own share was
 * ₹35,550 and ₹4,500 was HINDI 2's (27 Nov 2026). A deleted payment is nobody's money.
 * The same arithmetic as buildWageBalances and dayPayments - never a second version.
 */
export function shareOfPayment(p: WagePayment, personId: string): {
  /** Paid against THIS man's days. */
  own: number;
  /** For the payment's own person only: what the cash in his hand was in total. */
  handedOver: number;
  /** For the payment's own person only: each man's share he passed on. */
  forOthers: { workforceId: string; workforceName: string; amount: number }[];
  /** For the payment's own person only: repaid for what he had spent for us. */
  payBack: number;
  /** For a man paid through a head: that head's name. */
  viaHead?: string;
} {
  const none = { own: 0, handedOver: 0, forOthers: [], payBack: 0 };
  if (p.voided) return none;
  if (p.workforceId === personId) {
    const forOthers = (p.teamAllocations || []).filter((a) => a.workforceId !== personId && a.amount);
    const passed = forOthers.reduce((s, a) => s + a.amount, 0) + (p.payBackAmount || 0);
    return { own: (p.amount || 0) - passed, handedOver: p.amount || 0, forOthers, payBack: p.payBackAmount || 0 };
  }
  const mine = (p.teamAllocations || []).filter((a) => a.workforceId === personId).reduce((s, a) => s + (a.amount || 0), 0);
  return mine ? { ...none, own: mine, viaHead: p.workforceName } : none;
}

/**
 * A whole balance of nothing, for a person with no days and no payments - a team head
 * whose "team" is only money he spent for us. Every field is filled: the Pay sheet reads
 * Earned / Already paid / Owed off it, and a half-filled stand-in crashed the whole Wages
 * Owed page on Alpha's live site (27 Nov 2026, "Pay Engineer Vijay ₹72,434").
 */
export function emptyWageBalance(person: { id: string; name: string; type?: string; trade?: string }): WageBalance {
  return {
    workforceId: person.id,
    name: person.name,
    type: person.type || '',
    trade: person.trade || '',
    totalEarned: 0,
    totalPaid: 0,
    totalAdvances: 0,
    owed: 0,
    daysWorked: 0,
    hasUnratedDays: false,
    projectIds: [],
    payments: [],
  };
}

/**
 * The running balance for every day-paid worker: everything they have earned,
 * minus everything actually paid to them, regardless of which week either
 * happened in. This is the number to show when someone asks to be paid.
 */
export function buildWageBalances(params: {
  workforce: Workforce[];
  attendance: AttendanceRecord[];
  wagePayments: WagePayment[];
  /** Optional window. Omit for the true all-time balance. */
  from?: number;
  to?: number;
}): WageBalance[] {
  const { workforce, attendance, wagePayments, from, to } = params;

  const inWindow = (ts: number) =>
    (from === undefined || ts >= from) && (to === undefined || ts <= to);

  const dayPaid = workforce.filter(paysByTheDay);

  return dayPaid
    .map((person) => {
      // A job-price contractor's attendance records that he came; it is not wages
      // and never makes him "owed" anything here (19 Nov 2026).
      const days = attendance.filter(
        (a) => a.workforceId === person.id && a.status !== 'Absent' && !a.paidByJob && inWindow(a.date)
      );
      const payments = wagePayments
        .filter((p) => p.workforceId === person.id && inWindow(p.date))
        .sort((a, b) => b.date - a.date);

      const totalEarned = days.reduce((sum, d) => sum + dayEarnings(d), 0);

      // Money handed to a team head on this man's behalf. The payment itself
      // belongs to the head, so it is not in `payments` above - but this man's
      // share of it has genuinely been paid and must come off what he is owed,
      // or the same week would be paid to him twice.
      const throughHead = wagePayments
        .filter((p) => p.workforceId !== person.id && !p.voided && inWindow(p.date))
        .flatMap((p) => p.teamAllocations || [])
        .filter((a) => a.workforceId === person.id)
        .reduce((sum, a) => sum + a.amount, 0);

      const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0) + throughHead;
      const totalAdvances = payments.filter((p) => p.isAdvance).reduce((sum, p) => sum + p.amount, 0);

      // What he received but did not keep: his men's shares, and money repaid to
      // him for what he had already spent out of his own pocket. Neither is
      // wages, so neither may reduce what he is still owed for his own days.
      // A DELETED payment passed nothing on: deleting sets its amount to 0 but keeps the
      // record's team shares, and counting those made the head look owed his men's
      // money again (₹9,000 instead of ₹4,500 in the test; found 27 Nov 2026).
      const passedOn = payments.filter((p) => !p.voided).reduce(
        (sum, p) =>
          sum
          + (p.teamAllocations || []).reduce((t, a) => t + a.amount, 0)
          + (p.payBackAmount || 0),
        0,
      );

      return {
        workforceId: person.id,
        name: person.name,
        type: person.type,
        trade: person.trade,
        totalEarned,
        totalPaid,
        totalAdvances,
        owed: totalEarned - (totalPaid - passedOn),
        daysWorked: days.reduce((n, d) => n + (d.status === 'Present' ? 1 : 0.5), 0),
        hasUnratedDays: days.some((d) => dayEarnings(d) === 0),
        lastWorked: days.length ? Math.max(...days.map((d) => d.date)) : undefined,
        // Every site any part of his days was at (a day can be split, lib/siteParts.ts).
        projectIds: [...new Set(days.flatMap((d) => (d.siteParts && d.siteParts.length > 1 ? d.siteParts.map((p) => p.projectId) : [d.projectId])).filter(Boolean))] as string[],
        payments,
      };
    })
    .filter((b) => b.daysWorked > 0 || b.totalPaid > 0)
    .sort((a, b) => b.owed - a.owed);
}

/** Total still owed to all day-paid workers company-wide. */
export function totalWagesOwed(balances: WageBalance[]): number {
  return balances.reduce((sum, b) => sum + Math.max(0, b.owed), 0);
}

// ---- Per-person payment history (staff detail page) -------------------

export interface LedgerEntry {
  id: string;
  date: number;
  amount: number;
  kind: 'Expense' | 'Contractor Payment' | 'Advance';
  description: string;
  projectId?: string;
  projectTitle: string;
  /** A wage payment: the sites of the days it paid (lib/wageSplit.ts), never the site typed on it. */
  parts?: { projectId: string; amount: number }[];
}

export interface AttendanceDaySummary {
  date: number;
  status: AttendanceRecord['status'];
  wagesEarned: number;
  projectId?: string;
  projectTitle: string;
}

export interface WorkforceLedger {
  /** Real money movements only: expenses and contractor payments. */
  entries: LedgerEntry[];
  totalPaid: number;
  totalAdvances: number;
  /** Attendance is a work record, not a payment record, shown separately.
   *  Nothing links an attendance day to the expense that eventually settles
   *  it, so summing wagesEarned into totalPaid would double-count money
   *  already captured the day it's actually paid out via an expense. */
  attendanceDays: AttendanceDaySummary[];
  totalWagesAccrued: number;
  projectIds: string[];
}

/**
 * Every real payment ever made to one workforce member, across every
 * project, pulled together from expenses and contractor payments - plus
 * their attendance record, shown separately (see note above).
 */
export function buildWorkforceLedger(params: {
  workforceId: string;
  expenses: Expense[];
  contractorPayments: ContractorPayment[];
  attendance: AttendanceRecord[];
  projects: Project[];
  /** Which sites each wage payment paid (lib/wageSplit.ts). */
  partsOf?: (e: Expense) => { projectId: string; amount: number; kind: string }[] | null;
}): WorkforceLedger {
  const { workforceId, expenses, contractorPayments, attendance, projects, partsOf } = params;
  const projectTitle = (id?: string) =>
    (id && projects.find((p) => p.id === id)?.title) || 'General / Not project-specific';

  const entries: LedgerEntry[] = [];

  for (const e of expenses) {
    // payeeType is a recent addition - older expenses only have payeeId set.
    // Matching on payeeId alone is safe: vendor and workforce ids are never
    // shared, so there's no risk of pulling in a shop's payment by mistake.
    if (e.payeeId !== workforceId) continue;
    // A wage payment names the sites of the days it paid (29 Nov 2026).
    const parts = e.wagePaymentId && !e.voided && partsOf ? partsOf(e) : null;
    const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
    entries.push({
      id: e.id,
      date: e.date,
      amount: e.amount,
      kind: e.category === 'Labour Advance' ? 'Advance' : 'Expense',
      description: e.description,
      projectId: parts ? undefined : e.projectId,
      projectTitle: parts
        ? parts.filter((p) => p.amount).map((p) => (p.kind === 'ahead' ? 'Paid ahead' : p.projectId ? (projects.find((x) => x.id === p.projectId)?.title || 'Site removed') : 'No site') + ' ' + inr(p.amount)).join(' · ')
        : projectTitle(e.projectId),
      parts: parts ? parts.map((p) => ({ projectId: p.kind === 'ahead' ? '' : p.projectId, amount: p.amount })) : undefined,
    });
  }

  // From 31 Oct 2026 a contractor payment also writes an Expense (so it reaches
  // Finance). That expense is already in the loop above - counting the payment
  // too would show the money twice. Older payments have no expense and still
  // come in here, so nothing paid before then disappears from this ledger.
  const hasExpense = new Set(expenses.map((e) => e.contractorPaymentId).filter(Boolean));
  for (const p of contractorPayments) {
    if (p.workforceId !== workforceId) continue;
    if (hasExpense.has(p.id)) continue;
    entries.push({
      id: p.id,
      date: p.date,
      amount: p.amount,
      kind: 'Contractor Payment',
      description: p.notes || `Payment via ${p.paymentMode}`,
      projectId: p.projectId,
      projectTitle: projectTitle(p.projectId),
    });
  }

  entries.sort((a, b) => b.date - a.date);

  const totalAdvances = entries.filter((e) => e.kind === 'Advance').reduce((s, e) => s + e.amount, 0);
  const totalPaid = entries.reduce((sum, e) => sum + e.amount, 0);

  const attendanceDays: AttendanceDaySummary[] = attendance
    .filter((a) => a.workforceId === workforceId)
    .map((a) => ({
      date: a.date,
      status: a.status,
      wagesEarned: a.wagesEarned || 0,
      projectId: a.projectId,
      projectTitle: projectTitle(a.projectId),
    }))
    .sort((a, b) => b.date - a.date);

  const totalWagesAccrued = attendanceDays.reduce((s, d) => s + d.wagesEarned, 0);

  const projectIds = [
    ...new Set([
      ...entries.flatMap((e) => (e.parts ? e.parts.map((p) => p.projectId) : [e.projectId])),
      ...attendanceDays.map((d) => d.projectId),
    ].filter(Boolean)),
  ] as string[];

  return { entries, totalPaid, totalAdvances, attendanceDays, totalWagesAccrued, projectIds };
}

/** How much has actually been paid to a workforce member on one specific project. */
export function amountPaidOnProject(ledger: WorkforceLedger, projectId: string): number {
  return ledger.entries.reduce((s, e) => s + (e.parts
    ? e.parts.filter((p) => p.projectId === projectId).reduce((t, p) => t + p.amount, 0)
    : e.projectId === projectId ? e.amount : 0), 0);
}

export interface WorkforceActivitySummary {
  activities: ContractorActivity[];
  assignments: ContractorAssignment[];
}
