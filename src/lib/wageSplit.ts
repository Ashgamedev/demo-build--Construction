/**
 * WHICH SITES A WAGE PAYMENT PAID - worked out from the days it paid, never asked.
 *
 * Ashwath, 29 Nov 2026, for Alpha's client: "the money, even if we are paying it in
 * bulk, it should divide properly between the sites that the specific coolie have
 * worked in ... 900 should reduce from the oldest to the recent one ... and it should
 * properly get divided between the sites he worked in for that day based on the
 * attendance. That's how my client will exactly know how much money he is spending
 * for a specific site and how much he's able to profit."
 *
 * Until then the pay sheet asked "Against project" and put the WHOLE payment on that
 * one site (or on none), though the man had worked at three.
 *
 * THE RULE
 *   1. A man's money pays his oldest unpaid day first, then the next (dayPayments in
 *      lib/siteLabour.ts - the same map every "paid / unpaid" on screen uses).
 *   2. Each day it paid is divided between that day's sites by the attendance
 *      (½ + ½, ⅓ each ...): the site's part of the paid money is its part of what the
 *      day earned less its part of what is still unpaid - exactly what the site's
 *      Labour tile counts, so the two can never disagree.
 *   3. The days are handed to the payments in the order they were made: the first
 *      payment pays the oldest days, the next one the days after.
 *   4. A team payment does this for each man in it; money repaid inside it for what he
 *      spent (To Pay Back) goes to the site where it was spent.
 *   5. What has not reached a day yet (paid ahead of the work) is `ahead` - no site
 *      until he works the days, then it moves onto them by itself. A day saved with no
 *      site carries '' until it is put on a site.
 *
 * Nothing here is stored: it is worked out each time, so a corrected day, a split
 * added later or a no-site day fixed later always moves the money with it.
 *
 * Pure functions, no Firebase: `npm run test:wagesplit` proves the arithmetic.
 */
import type { AttendanceRecord, Expense, PayBack, WagePayment, Workforce } from '../types';
import { paysByTheDay } from './ledger';
import { dayKey, dayPayments, isWageDay, ownMoneyEvents, type DayPay } from './siteLabour';
import { amountAt, partsOf } from './siteParts';

/** '' = a day saved with no site (or money repaid for something spent at no site). */
export interface SiteAmount { projectId: string; amount: number }

export interface PaymentSplit {
  /** Wages, by the sites of the days this payment paid. */
  sites: SiteAmount[];
  /** Money repaid in it for what was spent, by the site it was spent at. */
  payBacks: SiteAmount[];
  /** Paid ahead of the work: on no site until he works the days. */
  ahead: number;
  /**
   * The days at each site this payment reached: how many (a half-day, or a site's ½ of
   * a split day, counts ½), the first and last, how many men, and whether the money ran
   * out part-way through one of them.
   */
  days: { projectId: string; days: number; from: number; to: number; men: number; partial: boolean }[];
  /** `sites` man by man - for a team payment, each man's own days. */
  people: { workforceId: string; projectId: string; amount: number }[];
}

const emptySplit = (): PaymentSplit => ({ sites: [], payBacks: [], ahead: 0, days: [], people: [] });

const addTo = (list: SiteAmount[], projectId: string, amount: number) => {
  if (!amount) return;
  const row = list.find((s) => s.projectId === projectId);
  if (row) row.amount += amount;
  else list.push({ projectId, amount });
};

export function buildWageSplit(params: {
  workforce: Workforce[];
  attendance: AttendanceRecord[];
  wagePayments: WagePayment[];
  payBacks: PayBack[];
  /** dayPayments() already worked out by the caller. */
  dayPay?: Map<string, DayPay>;
}): Map<string, PaymentSplit> {
  const { workforce, attendance, wagePayments, payBacks } = params;
  const pay = params.dayPay || dayPayments({ workforce, attendance, wagePayments });
  const out = new Map<string, PaymentSplit>();
  const splitOf = (id: string) => {
    let s = out.get(id);
    if (!s) { s = emptySplit(); out.set(id, s); }
    return s;
  };
  for (const p of wagePayments) splitOf(p.id);

  const people = new Set(workforce.filter(paysByTheDay).map((w) => w.id));

  // ---- Wages: each man's money, oldest payment first, against his oldest days ----
  const eventsOf = new Map<string, { paymentId: string; amount: number }[]>();
  for (const ev of ownMoneyEvents(wagePayments)) {
    if (!ev.amount) continue;
    if (!people.has(ev.workforceId)) {
      // Not paid by the day (a contract man): his money is never on a day.
      if (ev.amount > 0) splitOf(ev.paymentId).ahead += ev.amount;
      continue;
    }
    const list = eventsOf.get(ev.workforceId) || [];
    list.push({ paymentId: ev.paymentId, amount: ev.amount });
    eventsOf.set(ev.workforceId, list);
  }

  const daysOf = new Map<string, AttendanceRecord[]>();
  for (const a of attendance) {
    if (!people.has(a.workforceId) || !isWageDay(a)) continue;
    const list = daysOf.get(a.workforceId) || [];
    list.push(a);
    daysOf.set(a.workforceId, list);
  }

  const daysSeen = new Map<string, Set<string>>();
  const menSeen = new Set<string>();
  for (const [workforceId, events] of eventsOf) {
    // A payment that took money back off him (more passed on than handed over)
    // reduces what his EARLIER payments gave, newest first - the same net figure
    // dayPayments pays his days with.
    const queue: { paymentId: string; left: number }[] = [];
    let debt = 0;
    for (const ev of events) {
      if (ev.amount < 0) {
        let take = -ev.amount;
        for (let i = queue.length - 1; i >= 0 && take > 0; i--) {
          const t = Math.min(take, queue[i].left);
          queue[i].left -= t;
          take -= t;
        }
        debt += take;
        continue;
      }
      let amount = ev.amount;
      if (debt > 0) { const t = Math.min(debt, amount); debt -= t; amount -= t; }
      if (amount > 0) queue.push({ paymentId: ev.paymentId, left: amount });
    }

    // His paid days, oldest first, each cut into its sites' paid parts.
    const days = (daysOf.get(workforceId) || []).sort((a, b) => a.date - b.date || dayKey(a).localeCompare(dayKey(b)));
    let qi = 0;
    for (const rec of days) {
      const dp = pay.get(dayKey(rec));
      if (!dp || dp.paid <= 0) continue;
      const parts = partsOf(rec);
      const slices: (SiteAmount & { whole: number })[] = parts.length
        ? parts.map((pt) => ({ projectId: pt.projectId, amount: amountAt(rec, pt.projectId, dp.amount) - amountAt(rec, pt.projectId, dp.unpaid), whole: amountAt(rec, pt.projectId, dp.amount) }))
        : [{ projectId: '', amount: dp.paid, whole: dp.amount }];
      const unit = rec.status === 'Half-day' ? 0.5 : 1;
      for (const slice of slices) {
        let need = slice.amount;
        const share = parts.length ? (parts.find((pt) => pt.projectId === slice.projectId)?.share ?? 1) : 1;
        while (need > 0 && qi < queue.length) {
          const q = queue[qi];
          const take = Math.min(need, q.left);
          if (take > 0) {
            const s = splitOf(q.paymentId);
            addTo(s.sites, slice.projectId, take);
            const pp = s.people.find((x) => x.workforceId === workforceId && x.projectId === slice.projectId);
            if (pp) pp.amount += take; else s.people.push({ workforceId, projectId: slice.projectId, amount: take });
            // Each day counts once per payment (its site's ½ of a split day as ½), and
            // is marked part paid when this payment covered only some of it.
            let d = s.days.find((x) => x.projectId === slice.projectId);
            if (!d) { d = { projectId: slice.projectId, days: 0, from: rec.date, to: rec.date, men: 0, partial: false }; s.days.push(d); }
            const seenKey = q.paymentId + '|' + slice.projectId;
            const seen = daysSeen.get(seenKey) || new Set<string>();
            if (!seen.has(dayKey(rec))) {
              seen.add(dayKey(rec));
              daysSeen.set(seenKey, seen);
              d.days += unit * share;
              d.from = Math.min(d.from, rec.date);
              d.to = Math.max(d.to, rec.date);
            }
            const menKey = seenKey + '|' + workforceId;
            if (!menSeen.has(menKey)) { menSeen.add(menKey); d.men += 1; }
            if (take < slice.whole) d.partial = true;
          }
          q.left -= take;
          need -= take;
          if (q.left <= 0) qi++;
        }
      }
    }
    // Whatever no day has taken yet was paid ahead of the work.
    for (; qi < queue.length; qi++) if (queue[qi].left > 0) splitOf(queue[qi].paymentId).ahead += queue[qi].left;
  }

  // ---- Money repaid inside a payment: the site where it was spent ----------
  const payBackById = new Map(payBacks.map((b) => [b.id, b]));
  for (const p of wagePayments) {
    if (p.voided || !p.payBackAmount) continue;
    const s = splitOf(p.id);
    let left = p.payBackAmount;
    for (const id of p.payBackIds || []) {
      const b = payBackById.get(id);
      if (!b || left <= 0) continue;
      const amt = Math.min(left, b.amount || 0);
      addTo(s.payBacks, b.projectId || '', amt);
      left -= amt;
    }
    addTo(s.payBacks, '', left);
  }

  for (const s of out.values()) {
    const order = (a: SiteAmount, b: SiteAmount) => b.amount - a.amount || a.projectId.localeCompare(b.projectId);
    s.sites.sort(order);
    s.payBacks.sort(order);
    s.days.sort((a, b) => a.from - b.from);
  }
  return out;
}

/** One man's own wages in a payment, by site ('' = days with no site). */
export function personSites(s: PaymentSplit | undefined, workforceId: string): SiteAmount[] {
  return (s?.people || []).filter((p) => p.workforceId === workforceId && p.amount).map((p) => ({ projectId: p.projectId, amount: p.amount }));
}

/** What a split adds up to (wages + pay-backs + ahead). */
export const splitTotal = (s: PaymentSplit) =>
  s.sites.reduce((t, x) => t + x.amount, 0) + s.payBacks.reduce((t, x) => t + x.amount, 0) + s.ahead;

// ─── An expense, as the sites it paid ───────────────────────────────────────

/** 'labour' = wages, 'other' = money repaid for what was spent, null = paid ahead. */
export interface ExpensePart { projectId: string; amount: number; kind: 'labour' | 'payback' | 'ahead' | 'own' }

/**
 * Every expense as the sites its money went to. A wage payment's expense is cut by
 * its split (above) - the site saved on it is never used. Any other expense (a shop
 * bill, a contractor, a plain expense) is wholly at its own site.
 * A voided expense is nothing.
 */
export function expenseParts(e: Expense, split: Map<string, PaymentSplit> | undefined): ExpensePart[] {
  if (e.voided) return [];
  const s = e.wagePaymentId && split ? split.get(e.wagePaymentId) : undefined;
  if (!s) return [{ projectId: e.projectId || '', amount: e.amount || 0, kind: 'own' }];
  const parts: ExpensePart[] = [
    ...s.sites.map((x) => ({ projectId: x.projectId, amount: x.amount, kind: 'labour' as const })),
    ...s.payBacks.map((x) => ({ projectId: x.projectId, amount: x.amount, kind: 'payback' as const })),
  ];
  // The expense's amount always equals the payment's; whatever the days and pay-backs
  // have not taken is ahead (can be below zero only for a payment that took money back).
  const rest = (e.amount || 0) - parts.reduce((t, p) => t + p.amount, 0);
  if (rest) parts.push({ projectId: '', amount: rest, kind: 'ahead' });
  return parts;
}

/** How much of an expense went to one site (0 when none). */
export function expenseAtSite(e: Expense, projectId: string, split: Map<string, PaymentSplit> | undefined): number {
  return expenseParts(e, split).filter((p) => p.projectId === projectId).reduce((t, p) => t + p.amount, 0);
}

/** True when any of the expense's money went to this site. */
export function expenseTouchesSite(e: Expense, projectId: string, split: Map<string, PaymentSplit> | undefined): boolean {
  return expenseParts(e, split).some((p) => p.projectId === projectId && p.amount !== 0);
}

/**
 * An expense as one row of a money list filtered by site ('all' = every site), so the
 * Payments screen, the Finance report and the expenses list all cut it the same way:
 *   every site  -> the whole amount, and for a wage payment the sites it paid in words;
 *   one site    -> listed only if money went to that site, at that site's part.
 * A deleted expense stays listed under the site it was saved with (struck through).
 */
export function expenseRowForSite(
  e: Expense, siteId: string, split: Map<string, PaymentSplit> | undefined, titleOf: (id?: string) => string,
): { show: boolean; amount: number; siteName: string; partOf?: number } {
  const isWage = !!(e.wagePaymentId && split && split.get(e.wagePaymentId));
  if (siteId === 'all') {
    return {
      show: true,
      amount: e.amount || 0,
      siteName: isWage && !e.voided ? (partsText(expenseParts(e, split), (id) => titleOf(id)) || titleOf(undefined)) : titleOf(e.projectId),
    };
  }
  if (e.voided || !isWage) return { show: e.projectId === siteId, amount: e.amount || 0, siteName: titleOf(e.projectId) };
  const amount = expenseAtSite(e, siteId, split);
  return { show: expenseTouchesSite(e, siteId, split), amount, siteName: titleOf(siteId), partOf: amount !== e.amount ? e.amount : undefined };
}

/** "Akhas ₹450 · Rajiv Nagar ₹450 · paid ahead ₹200" - for a list row. */
export function partsText(parts: ExpensePart[], titleOf: (id: string) => string): string {
  const bySite = new Map<string, number>();
  let ahead = 0;
  for (const p of parts) {
    if (p.kind === 'ahead') { ahead += p.amount; continue; }
    bySite.set(p.projectId, (bySite.get(p.projectId) || 0) + p.amount);
  }
  const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
  const bits = [...bySite.entries()]
    .filter(([, a]) => a)
    .sort((a, b) => b[1] - a[1])
    .map(([id, a]) => (id ? titleOf(id) : 'No site') + ' ' + inr(a));
  if (ahead > 0) bits.push('paid ahead ' + inr(ahead));
  return bits.join(' · ');
}
