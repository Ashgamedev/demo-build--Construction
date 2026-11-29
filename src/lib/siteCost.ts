/**
 * WHAT A SITE HAS COST — one rule, used everywhere a site's cost is shown.
 *
 * Why this exists (Ashwath, 13 Nov 2026: "the labour cost is not visible inside
 * the sites"). A site's "Total spend" used to be the cash expenses tagged to it,
 * and nothing else. That is money that has already LEFT, not what the job has
 * cost, so it missed:
 *
 *   - wages earned at the site but not paid yet (the whole week, until Saturday);
 *   - wages that WERE paid, when the one payment was booked to another site or to
 *     no site - a man who works at two sites is paid once;
 *   - shop bills not paid yet (a bill only became an expense when it was paid);
 *   - what a contractor has been promised but not yet given;
 *   - money a mason spent out of his own pocket and is still owed;
 *   - what a supervisor spent from his advance.
 *
 * The site looked profitable until the money physically moved. Here cost is
 * counted the day it is INCURRED: labour on the day worked, materials on the day
 * the bill is raised, a contract when it is agreed.
 *
 * ⚠ THE DOUBLE-COUNT THIS MUST NEVER MAKE (checklist F2): once labour is counted
 * from attendance and materials from bills, the EXPENSES that record paying
 * those same wages and bills must NOT be added again. They are recognised by
 * their links - `wagePaymentId`, `billId` / `paymentBatchId`, `contractorPaymentId`,
 * `advanceId` - and left out of "other". Only a plain expense is "other".
 *
 * Pure functions, no Firebase: `npm run test:sitecost` proves the arithmetic.
 */
import type {
  AttendanceRecord, ContractorAssignment, Expense, MaterialTransfer, PayBack,
  SupervisorSpend, VendorBill, WagePayment, Workforce,
} from '../types';
import { dayEarnings } from './ledger';
import { dayPayments, dayKey, isWageDay, type DayPay } from './siteLabour';
import { amountAt, isAtSite, shareAt } from './siteParts';
import { expenseParts, type PaymentSplit } from './wageSplit';

export interface CostHead {
  /** What this has cost the site so far. */
  cost: number;
  /** The part of it not yet paid out. */
  toPay: number;
  /** cost - toPay, never below zero. */
  paid: number;
}

export interface SiteLabourPerson {
  workforceId: string;
  name: string;
  /** Present = 1, half-day = 0.5. */
  days: number;
  /** Wage + overtime + the unnamed helpers he brought, at THIS site. */
  earned: number;
  /** His share of what he is still owed that belongs to this site. */
  toPay: number;
  lastWorked: number;
}

export interface SiteCost {
  labour: CostHead & { days: number; people: SiteLabourPerson[] };
  materials: CostHead & { billed: number; movedIn: number; movedOut: number };
  contractors: CostHead;
  /** Money workers spent for the company at this site ("To Pay Back"). */
  payBacks: CostHead;
  /** What supervisors spent here out of their advances. Already cash out. */
  siteCash: number;
  /** Plain expenses booked to the site - transport, food, rent, anything else. */
  other: number;
  total: CostHead;
}

/**
 * `paid` is cash that actually left for this head. It is cost less what is still
 * owed EXCEPT for materials, where a move to another site changes the cost but
 * pays nobody (found on screen 13 Nov 2026: moving 10 bags out lowered "Paid" by
 * ₹4,000). Materials pass their real paid figure in.
 */
const head = (cost: number, toPay: number, paid?: number): CostHead => {
  const due = Math.max(0, toPay);
  return { cost, toPay: due, paid: paid ?? Math.max(0, cost - due) };
};

/** An expense that only RECORDS PAYING something already counted elsewhere. */
export function isSettlementExpense(e: Expense): boolean {
  if (e.wagePaymentId || e.billId || e.paymentBatchId || e.contractorPaymentId || e.advanceId) return true;
  // Older bill payments were saved with the category and no link to the bill.
  // They are still the payment of a bill, never a new cost.
  return e.category === 'Purchases / Bills';
}

/** What a payment settled, in words, so wages and bills in a money list read as
 *  what they are. Null for a plain expense. */
export function settlementLabel(e: Expense): string | null {
  if (e.wagePaymentId) return 'Wages';
  if (e.billId || e.paymentBatchId || e.category === 'Purchases / Bills') return 'Shop bill';
  if (e.contractorPaymentId) return 'Contractor';
  if (e.advanceId) return 'Advance';
  return null;
}

/**
 * Which head a payment that LEFT for a site belongs to (UPGRADES 16): one rule,
 * used by the site money card, the Money tab's tiles and the Other page,
 * so the three can never show two different "paid" figures for one site.
 */
export type PaidHead = 'labour' | 'materials' | 'contractors' | 'other';
export function paidHead(e: Expense): PaidHead {
  if (e.contractorPaymentId) return 'contractors';
  if (e.billId || e.paymentBatchId || e.category === 'Purchases / Bills') return 'materials';
  if (e.wagePaymentId) return 'labour';
  return 'other';
}

/**
 * THE "OTHER" TILE, LINE BY LINE (Ashwath, 18 Nov 2026: "there is no way for me
 * to find what that other is"). Every rupee in Other is one of three things:
 *
 *   - expense      a plain expense typed in against the site (transport, food,
 *                  rent...). Payments of wages, bills, contractors and advances
 *                  are NOT here - they are already counted as labour, materials,
 *                  contractors (see isSettlementExpense).
 *   - supervisor   what a supervisor spent here out of his advance.
 *   - payback      money a worker spent for the company here ("To Pay Back").
 *
 * A voided expense or pay-back counts for nothing.
 *
 * Since UPGRADES 16 (22 Nov 2026 here) the tile reads in the "paid / to pay" way:
 *   paid      = the expense lines - money that LEFT for this site (in Paid out)
 *   to pay    = pay-backs not yet paid back (in Still to pay)
 *   supervisor cash is shown beside them: it was spent here, but the money left
 *   the company as his advance, which belongs to no site, so it is in neither.
 *   A pay-back already paid back went out with his wages (labour), so it is
 *   listed but not added again.
 * An advance booked to a site by hand is money paid out there, so it is an
 * expense line too (it would otherwise be in Paid out and on no list).
 */
export type OtherCostKind = 'expense' | 'supervisor' | 'payback';

export interface OtherCostLine {
  id: string;
  kind: OtherCostKind;
  date: number;
  amount: number;
  /** The part still owed - only a pay-back not yet paid back. */
  toPay: number;
  /** Paid to (expense), the supervisor, or the worker owed. */
  who: string;
  /** The person's workforce id, when there is one. */
  whoId?: string;
  what: string;
  /** Expenses only. */
  category?: string;
}

export interface SiteOtherCosts {
  /** Newest first. */
  lines: OtherCostLine[];
  /** Sum of the plain expenses = the Other tile's "paid" (paidParts.other). */
  expenses: number;
  /** Sum of the supervisors' spends. */
  siteCash: number;
  payBacks: CostHead;
  /** expenses + siteCash + payBacks.cost - everything listed on the page. */
  total: number;
}

export function buildSiteOtherCosts(params: {
  projectId: string;
  payBacks: PayBack[];
  supervisorSpends?: SupervisorSpend[];
  expenses: Expense[];
  /** For the supervisor's name; a spend carries only his id. */
  workforce?: Workforce[];
}): SiteOtherCosts {
  const { projectId, payBacks, supervisorSpends = [], expenses, workforce = [] } = params;
  const lines: OtherCostLine[] = [];

  for (const e of expenses) {
    if (e.projectId !== projectId || e.voided || paidHead(e) !== 'other') continue;
    lines.push({
      id: e.id, kind: 'expense', date: e.date, amount: e.amount || 0, toPay: 0,
      who: e.payeeName || '', whoId: e.payeeType === 'workforce' ? e.payeeId : undefined,
      what: e.description || '', category: e.category,
    });
  }
  for (const s of supervisorSpends) {
    if (s.projectId !== projectId) continue;
    lines.push({
      id: s.id, kind: 'supervisor', date: s.date, amount: s.amount || 0, toPay: 0,
      who: workforce.find((w) => w.id === s.workforceId)?.name || s.createdByName || 'Supervisor',
      whoId: s.workforceId, what: s.description || '',
    });
  }
  for (const p of payBacks) {
    if (p.projectId !== projectId || p.voided) continue;
    lines.push({
      id: p.id, kind: 'payback', date: p.date, amount: p.amount || 0,
      toPay: p.status === 'paid' ? 0 : p.amount || 0,
      who: p.workforceName || workforce.find((w) => w.id === p.workforceId)?.name || 'Unknown',
      whoId: p.workforceId, what: p.reason || '',
    });
  }
  lines.sort((a, b) => b.date - a.date);

  const sum = (kind: OtherCostKind, f: (l: OtherCostLine) => number) =>
    lines.filter((l) => l.kind === kind).reduce((s, l) => s + f(l), 0);
  const expenseTotal = sum('expense', (l) => l.amount);
  const siteCash = sum('supervisor', (l) => l.amount);
  const payBackHead = head(sum('payback', (l) => l.amount), sum('payback', (l) => l.toPay));
  return {
    lines,
    expenses: expenseTotal,
    siteCash,
    payBacks: payBackHead,
    total: expenseTotal + siteCash + payBackHead.cost,
  };
}

export function buildSiteCost(params: {
  projectId: string;
  /** ALL attendance, every site - a man's unpaid balance spans the sites he worked. */
  attendance: AttendanceRecord[];
  wagePayments: WagePayment[];
  workforce: Workforce[];
  bills: VendorBill[];
  transfers?: MaterialTransfer[];
  assignments: ContractorAssignment[];
  payBacks: PayBack[];
  supervisorSpends?: SupervisorSpend[];
  expenses: Expense[];
  /** dayPayments() already worked out by the caller (the site page shares it). */
  dayPay?: Map<string, DayPay>;
}): SiteCost {
  const {
    projectId, attendance, wagePayments, workforce, bills, transfers = [],
    assignments, payBacks, supervisorSpends = [], expenses,
  } = params;

  // ---- Labour: the days worked HERE --------------------------------------
  // A job-price contractor's day is a record that he came, not wages (19 Nov 2026).
  // A day split between sites counts here only for this site's part (lib/siteParts.ts).
  const worked = attendance.filter((a) => isAtSite(a, projectId) && isWageDay(a));
  // Which of his days are still unpaid. One payment covers all his sites, so this
  // is worked out over ALL his days (lib/siteLabour.ts): a payment booked to a
  // site pays that site's oldest days first, the rest pays his oldest days
  // anywhere. Until 26 Nov 2026 the unpaid part was shared by earnings instead,
  // which no single day could be matched to.
  const pay = params.dayPay || dayPayments({ workforce, attendance, wagePayments });

  const byPerson = new Map<string, SiteLabourPerson>();
  for (const a of worked) {
    const row = byPerson.get(a.workforceId) || {
      workforceId: a.workforceId,
      name: workforce.find((w) => w.id === a.workforceId)?.name || 'Unknown',
      days: 0, earned: 0, toPay: 0, lastWorked: 0,
    };
    row.days += (a.status === 'Present' ? 1 : 0.5) * shareAt(a, projectId);
    row.earned += amountAt(a, projectId, dayEarnings(a));
    row.toPay += amountAt(a, projectId, pay.get(dayKey(a))?.unpaid || 0);
    row.lastWorked = Math.max(row.lastWorked, a.date);
    byPerson.set(a.workforceId, row);
  }
  const people = [...byPerson.values()].sort((a, b) => b.earned - a.earned);
  const labourCost = people.reduce((s, p) => s + p.earned, 0);
  const labourToPay = people.reduce((s, p) => s + p.toPay, 0);

  // ---- Materials: bills raised for this site, +/- what moved --------------
  const siteBills = bills.filter((b) => b.projectId === projectId);
  const billed = siteBills.reduce((s, b) => s + (b.amount || 0), 0);
  const billsToPay = siteBills.reduce((s, b) => s + Math.max(0, (b.amount || 0) - (b.paidAmount || 0)), 0);
  const live = transfers.filter((t) => !t.voided);
  const movedIn = live.filter((t) => t.toSite === projectId).reduce((s, t) => s + (t.amount || 0), 0);
  const movedOut = live.filter((t) => t.fromSite === projectId).reduce((s, t) => s + (t.amount || 0), 0);
  const materialsCost = billed + movedIn - movedOut;

  // ---- Contractors: what has been agreed for this site --------------------
  const siteAssignments = assignments.filter((a) => a.projectId === projectId);
  const contractorCost = siteAssignments.reduce(
    (s, a) => s + (a.status === 'terminated' ? (a.totalPaid || 0) : Math.max(a.agreedValue || 0, a.totalPaid || 0)), 0);
  const contractorToPay = siteAssignments
    .filter((a) => a.status !== 'terminated')
    .reduce((s, a) => s + Math.max(0, (a.agreedValue || 0) - (a.totalPaid || 0)), 0);

  // ---- To Pay Back, supervisors' cash, plain expenses ("Other") -----------
  // Built line by line by the same function the "Other" page lists, so the tile
  // and the page behind it can never disagree.
  const otherCosts = buildSiteOtherCosts({ projectId, payBacks, supervisorSpends, expenses });
  const siteCash = otherCosts.siteCash;
  // An advance booked to a site is counted here through what was spent from it.
  const advanceIds = new Set(expenses.filter((e) => e.advanceId).map((e) => e.id));
  const other = otherCosts.lines
    .filter((l) => l.kind === 'expense' && !advanceIds.has(l.id))
    .reduce((s, l) => s + l.amount, 0);

  const labour = head(labourCost, labourToPay);
  const materials = head(materialsCost, billsToPay, Math.max(0, billed - billsToPay));
  const contractors = head(contractorCost, contractorToPay);
  const payBackHead = otherCosts.payBacks;
  const cost = labour.cost + materials.cost + contractors.cost + payBackHead.cost + siteCash + other;
  const toPay = labour.toPay + materials.toPay + contractors.toPay + payBackHead.toPay;

  return {
    labour: { ...labour, days: people.reduce((s, p) => s + p.days, 0), people },
    materials: { ...materials, billed, movedIn, movedOut },
    contractors,
    payBacks: payBackHead,
    siteCash,
    other,
    // Cash out = what each head has paid + cash spent on site. Cost can differ from
    // paid + to pay by the material moved in/out (shown on the screen when it does).
    total: { cost, toPay, paid: labour.paid + materials.paid + contractors.paid + payBackHead.paid + siteCash + other },
  };
}

export interface SiteProfit {
  contract: number;
  /** What he set aside to build the job. 0 = no budget set. */
  budget: number;
  /** contract - budget. Only meaningful when a budget is set. */
  plannedProfit: number;
  cost: number;
  /** budget - cost. Negative = the job has gone past its budget. */
  budgetLeft: number;
  /** How far past the budget. This is the money coming out of his profit. */
  overBudget: number;
  /** plannedProfit - overBudget when a budget is set; contract - cost otherwise. */
  profitNow: number;
  hasBudget: boolean;
}

export function siteProfit(params: { contract?: number; budget?: number; cost: number }): SiteProfit {
  const contract = params.contract || 0;
  const budget = params.budget || 0;
  const hasBudget = budget > 0;
  const plannedProfit = contract - budget;
  const overBudget = hasBudget ? Math.max(0, params.cost - budget) : 0;
  return {
    contract, budget, plannedProfit, cost: params.cost,
    budgetLeft: budget - params.cost,
    overBudget,
    profitNow: hasBudget ? plannedProfit - overBudget : contract - params.cost,
    hasBudget,
  };
}

/**
 * THE SITE'S MONEY AS THE OWNER READS IT — Ashwath, 19 Nov 2026, after his client
 * checked it on delivery day: "we have officially spent that much amount of money,
 * but we have not spent that much amount of money ... the money that we have not
 * yet given, how is it considered as a cost?" and "how much do we have in hand?"
 *
 *   received     = money in from the customer for this site
 *   paid out     = money that has actually LEFT for this site (its expenses - the
 *                  same list as the Money tab and the Payments screen, so the
 *                  three never disagree)
 *   cash in hand = received - paid out
 *   still to pay = what is owed and not paid yet: wages, shop bills, what is left
 *                  on each contractor's agreed amount, money to pay back. It is a
 *                  promise, not a cost already spent, so it is NEVER in paid out.
 *
 * "Cost so far", which added the whole contract the day it was agreed plus every
 * unpaid wage and bill, is gone from the screens.
 */
export interface SiteMoney {
  contract: number;
  received: number;
  /** contract - received, never below zero. */
  toCollect: number;
  paidOut: number;
  /** paidOut split by what each payment paid - adds up to paidOut exactly. */
  paidParts: { labour: number; materials: number; contractors: number; other: number };
  cashInHand: number;
  toPay: number;
  toPayParts: { key: 'wages' | 'bills' | 'contractors' | 'payBacks'; label: string; amount: number }[];
  /** paidOut + toPay: what the job has used up so far, paid or promised. */
  committed: number;
}

export function siteMoney(params: {
  projectId: string;
  contract?: number;
  /** Customer payments - voided ones carry amount 0, so they add nothing. */
  payments: { projectId?: string; amount?: number; voided?: boolean }[];
  expenses: Expense[];
  cost: SiteCost;
  /**
   * Which sites each wage payment paid (lib/wageSplit.ts). A wage payment counts at
   * this site only for the days it paid here (and the pay-backs spent here) - never by
   * the site saved on its expense (29 Nov 2026).
   */
  wageSplit: Map<string, PaymentSplit>;
}): SiteMoney {
  const { projectId, cost, wageSplit } = params;
  const contract = params.contract || 0;
  const received = params.payments
    .filter((p) => p.projectId === projectId && !p.voided)
    .reduce((s, p) => s + (p.amount || 0), 0);
  // The SAME payments, split by what they paid, so the Money tab's tiles and
  // this card can never show two different "paid" figures for one site. Wages go
  // to Labour; money repaid inside a wage payment goes to Other, where the pay-back
  // itself is counted (so Labour's paid + to pay is exactly its days).
  const paidParts = { labour: 0, materials: 0, contractors: 0, other: 0 };
  let paidOut = 0;
  for (const e of params.expenses) {
    for (const part of expenseParts(e, wageSplit)) {
      if (part.projectId !== projectId || !part.amount) continue;
      paidOut += part.amount;
      if (part.kind === 'labour') paidParts.labour += part.amount;
      else if (part.kind === 'payback') paidParts.other += part.amount;
      else paidParts[paidHead(e)] += part.amount;
    }
  }
  const toPayParts = ([
    { key: 'wages', label: 'Wages owed', amount: cost.labour.toPay },
    { key: 'bills', label: 'Shop bills unpaid', amount: cost.materials.toPay },
    { key: 'contractors', label: 'Left on contractors', amount: cost.contractors.toPay },
    { key: 'payBacks', label: 'To pay back', amount: cost.payBacks.toPay },
  ] as SiteMoney['toPayParts']).filter((p) => p.amount > 0);
  const toPay = toPayParts.reduce((s, p) => s + p.amount, 0);
  return {
    contract,
    received,
    toCollect: Math.max(0, contract - received),
    paidOut,
    paidParts,
    cashInHand: received - paidOut,
    toPay,
    toPayParts,
    committed: paidOut + toPay,
  };
}
