/**
 * A SITE'S LABOUR RECORDS - who worked at a site, on which days, what each day
 * earned, and whether that day has been paid.
 *
 * Ashwath, 26 Nov 2026, from his client: putting every man into the workforce AND
 * then onto each site is a step nobody needs. The attendance marked against a site
 * IS the record of who worked there. So a site's labour is read from its
 * attendance alone - this file - and the site page shows it as rows and columns
 * (SiteLabourTab, SiteLabourPerson).
 *
 * ── ONE RULE FOR "IS THIS DAY PAID" (dayPayments) ──────────────────────────────
 * A man's wages are ONE balance across every site he works at (buildWageBalances).
 * To say which of his days that money covers: ALL of it pays his OLDEST unpaid day
 * first, then the next, to the newest - wherever the days were.
 *
 * Until 29 Nov 2026 a payment "booked to a site" paid that site's days first. The
 * site box on the pay sheet is gone (Ashwath, 29 Nov 2026: "900 should reduce from
 * the oldest to the recent one ... and it should properly get divided between the
 * sites he worked in for that day based on the attendance"), so the site saved on an
 * old payment no longer decides anything. Which SITES a payment paid is worked out
 * from these same days in lib/wageSplit.ts.
 *
 * So every day is paid, part paid or unpaid, and his unpaid days always add up to
 * exactly what the wages screen says he is owed (the same arithmetic: his own
 * payments less what he passed on to his men or was repaid for, plus his share of
 * payments made through his head). The site's cost uses the same map
 * (buildSiteCost), so the Money card, the Labour tab and the person's page can
 * never show three different "still to pay" figures.
 *
 * Before this, a site's share of what a man was owed was split by what he earned
 * at each site - a figure no single day could be matched to.
 *
 * Pure functions, no Firebase: `npm run test:sitelabour` proves the arithmetic.
 */
import type { AttendanceRecord, ContractorAssignment, WagePayment, Workforce } from '../types';
import { dayEarnings, paysByTheDay } from './ledger';
import { amountAt, isAtSite, shareAt } from './siteParts';

export interface DayPay {
  /** What the day earned: wage + overtime + the unnamed helpers he brought. */
  amount: number;
  paid: number;
  unpaid: number;
}

/** One record per man per day - the same key the attendance documents use. */
export const dayKey = (r: { workforceId: string; date: number }) => r.workforceId + '_' + r.date;

/** A day that is wages. A job-price contractor's day records that he came, never money. */
export const isWageDay = (a: AttendanceRecord) => a.status !== 'Absent' && !a.paidByJob;

const byDate = (a: AttendanceRecord, b: AttendanceRecord) => a.date - b.date || dayKey(a).localeCompare(dayKey(b));

/**
 * Every wage day, keyed by dayKey, with how much of it has been paid.
 * Days of people who are not paid by the day are not in the map (their money is
 * a contract); callers treat a missing day as owing nothing, as the wages screen does.
 */
export function dayPayments(params: {
  workforce: Workforce[];
  attendance: AttendanceRecord[];
  wagePayments: WagePayment[];
}): Map<string, DayPay> {
  const { workforce, attendance, wagePayments } = params;
  const result = new Map<string, DayPay>();
  const people = new Set(workforce.filter(paysByTheDay).map((w) => w.id));

  const daysOf = new Map<string, AttendanceRecord[]>();
  for (const a of attendance) {
    if (!people.has(a.workforceId) || !isWageDay(a)) continue;
    const list = daysOf.get(a.workforceId) || [];
    list.push(a);
    daysOf.set(a.workforceId, list);
  }

  // Money each man has had FOR HIS OWN DAYS. Exactly buildWageBalances' sum: his
  // payments less team shares and pay-backs he passed on, plus his share of payments
  // made through his head (ownMoneyEvents, shared with lib/wageSplit.ts).
  const pools = new Map<string, number>();
  for (const ev of ownMoneyEvents(wagePayments)) {
    if (!people.has(ev.workforceId) || !ev.amount) continue;
    pools.set(ev.workforceId, (pools.get(ev.workforceId) || 0) + ev.amount);
  }

  for (const [workforceId, days] of daysOf) {
    const rows = days.sort(byDate).map((rec) => ({ rec, amount: dayEarnings(rec), paid: 0 }));
    // Never pay out more than he has actually had.
    let left = Math.max(0, pools.get(workforceId) || 0);
    // His oldest unpaid days first, wherever they were.
    for (const r of rows) {
      if (left <= 0) break;
      const take = Math.min(left, r.amount);
      if (take <= 0) continue;
      r.paid = take;
      left -= take;
    }
    for (const r of rows) result.set(dayKey(r.rec), { amount: r.amount, paid: r.paid, unpaid: r.amount - r.paid });
  }
  return result;
}

/**
 * Every payment, as the money each man got from it FOR HIS OWN DAYS: the man paid
 * gets the amount less his men's shares and the pay-backs inside it; each man paid
 * through him gets his share. A deleted payment (amount 0) passed nothing on - see
 * ledger.ts buildWageBalances. Oldest first (date, then id), the order the money
 * pays his days in.
 */
export interface OwnMoneyEvent { paymentId: string; workforceId: string; amount: number; date: number }
export function ownMoneyEvents(wagePayments: WagePayment[]): OwnMoneyEvent[] {
  const out: OwnMoneyEvent[] = [];
  const sorted = [...wagePayments].sort((a, b) => a.date - b.date || a.id.localeCompare(b.id));
  for (const p of sorted) {
    const passedOn = p.voided ? 0 : (p.teamAllocations || []).reduce((s, t) => s + (t.amount || 0), 0) + (p.payBackAmount || 0);
    out.push({ paymentId: p.id, workforceId: p.workforceId, amount: (p.amount || 0) - passedOn, date: p.date });
    if (!p.voided) {
      for (const t of p.teamAllocations || []) {
        if (t.workforceId !== p.workforceId) out.push({ paymentId: p.id, workforceId: t.workforceId, amount: t.amount || 0, date: p.date });
      }
    }
  }
  return out;
}

// ─── One site's records ─────────────────────────────────────────────────────

export interface SiteLabourDay {
  record: AttendanceRecord;
  /** 1, 0.5 or 0 (absent). */
  dayCount: number;
  amount: number;
  paid: number;
  unpaid: number;
}

/** A man paid by the day, at this site. */
export interface SiteLabourRow {
  workforceId: string;
  name: string;
  type?: string;
  categoryId?: string;
  trade?: string;
  /** Present = 1, half-day = 0.5. */
  days: number;
  earned: number;
  paid: number;
  unpaid: number;
  lastWorked: number;
  /** Every day marked here in the period, newest first - absent days included. */
  dayList: SiteLabourDay[];
}

/** A contractor on a job price, at this site: who came, how many men, the contract. */
export interface SiteJobRow {
  workforceId: string;
  name: string;
  type?: string;
  categoryId?: string;
  trade?: string;
  days: number;
  /** The men he brought, added over the days (he himself not included). */
  menDays: number;
  /** His contracts AT THIS SITE - all time, not just the period. */
  agreed: number;
  paid: number;
  left: number;
  lastWorked: number;
  dayList: SiteLabourDay[];
}

export interface SiteLabourDateEntry {
  workforceId: string;
  name: string;
  status: AttendanceRecord['status'];
  paidByJob: boolean;
  menCount: number;
  amount: number;
  unpaid: number;
}

/** One date at this site - the register read across. */
export interface SiteLabourDate {
  date: number;
  present: number;
  half: number;
  absent: number;
  /** Men brought by job-price contractors that day. */
  men: number;
  wages: number;
  unpaid: number;
  entries: SiteLabourDateEntry[];
}

export interface SiteLabour {
  people: SiteLabourRow[];
  jobs: SiteJobRow[];
  dates: SiteLabourDate[];
  totals: { people: number; days: number; earned: number; paid: number; unpaid: number };
}

const dayCountOf = (a: AttendanceRecord) => (a.status === 'Present' ? 1 : a.status === 'Half-day' ? 0.5 : 0);

/**
 * Everything marked against one site, optionally inside a date range (inclusive,
 * start-of-day values). `dayPay` is dayPayments() over ALL attendance - a day's
 * paid status depends on every site the man worked at, not only this one.
 */
export function buildSiteLabour(params: {
  projectId: string;
  workforce: Workforce[];
  attendance: AttendanceRecord[];
  assignments: ContractorAssignment[];
  dayPay: Map<string, DayPay>;
  from?: number;
  to?: number;
}): SiteLabour {
  const { projectId, workforce, attendance, assignments, dayPay, from, to } = params;
  const inRange = (d: number) => (from === undefined || d >= from) && (to === undefined || d <= to);
  const here = attendance
    .filter((a) => isAtSite(a, projectId) && inRange(a.date))
    .sort((a, b) => b.date - a.date || dayKey(a).localeCompare(dayKey(b)));
  const personOf = new Map(workforce.map((w) => [w.id, w]));
  const nameOf = (id: string) => personOf.get(id)?.name || 'Removed worker';

  const toDay = (a: AttendanceRecord): SiteLabourDay => {
    const isWage = isWageDay(a);
    const pay = isWage ? dayPay.get(dayKey(a)) : undefined;
    // A day split between sites: this site carries only its part of the day, its
    // money and what is unpaid of it (27 Nov 2026, lib/siteParts.ts).
    const amount = isWage ? amountAt(a, projectId, dayEarnings(a)) : 0;
    // A wage day missing from the map belongs to someone whose money is not daily:
    // owing nothing, the same as the wages screen.
    const unpaid = pay ? amountAt(a, projectId, pay.unpaid) : 0;
    return { record: a, dayCount: dayCountOf(a) * shareAt(a, projectId), amount, paid: amount - unpaid, unpaid };
  };

  const people = new Map<string, SiteLabourRow>();
  const jobs = new Map<string, SiteJobRow>();
  const dates = new Map<number, SiteLabourDate>();

  for (const a of here) {
    const d = toDay(a);
    const w = personOf.get(a.workforceId);
    const base = {
      workforceId: a.workforceId, name: nameOf(a.workforceId),
      type: w?.type, categoryId: w?.categoryId, trade: w?.trade,
    };

    if (a.paidByJob) {
      const row = jobs.get(a.workforceId) || {
        ...base, days: 0, menDays: 0, agreed: 0, paid: 0, left: 0, lastWorked: 0, dayList: [],
      };
      row.days += d.dayCount;
      if (d.dayCount > 0) row.menDays += a.menCount || 0;
      if (d.dayCount > 0) row.lastWorked = Math.max(row.lastWorked, a.date);
      row.dayList.push(d);
      jobs.set(a.workforceId, row);
    } else {
      const row = people.get(a.workforceId) || {
        ...base, days: 0, earned: 0, paid: 0, unpaid: 0, lastWorked: 0, dayList: [],
      };
      row.days += d.dayCount;
      row.earned += d.amount;
      row.paid += d.paid;
      row.unpaid += d.unpaid;
      if (d.dayCount > 0) row.lastWorked = Math.max(row.lastWorked, a.date);
      row.dayList.push(d);
      people.set(a.workforceId, row);
    }

    const day = dates.get(a.date) || { date: a.date, present: 0, half: 0, absent: 0, men: 0, wages: 0, unpaid: 0, entries: [] };
    if (a.status === 'Present') day.present += 1;
    else if (a.status === 'Half-day') day.half += 1;
    else day.absent += 1;
    if (a.paidByJob && d.dayCount > 0) day.men += a.menCount || 0;
    day.wages += d.amount;
    day.unpaid += d.unpaid;
    day.entries.push({
      workforceId: a.workforceId, name: base.name, status: a.status,
      paidByJob: !!a.paidByJob, menCount: a.menCount || 0, amount: d.amount, unpaid: d.unpaid,
    });
    dates.set(a.date, day);
  }

  // A contractor's money is his contract here, not his days.
  for (const row of jobs.values()) {
    for (const c of assignments) {
      if (c.projectId !== projectId || c.workforceId !== row.workforceId) continue;
      const paid = c.totalPaid || 0;
      row.paid += paid;
      if (c.status === 'terminated') { row.agreed += paid; continue; }
      row.agreed += Math.max(c.agreedValue || 0, paid);
      row.left += Math.max(0, (c.agreedValue || 0) - paid);
    }
  }

  const peopleRows = [...people.values()];
  for (const d of dates.values()) d.entries.sort((x, y) => x.name.localeCompare(y.name));
  return {
    people: peopleRows,
    jobs: [...jobs.values()],
    dates: [...dates.values()].sort((x, y) => y.date - x.date),
    totals: {
      people: new Set([...people.keys(), ...jobs.keys()]).size,
      days: peopleRows.reduce((s, r) => s + r.days, 0),
      earned: peopleRows.reduce((s, r) => s + r.earned, 0),
      paid: peopleRows.reduce((s, r) => s + r.paid, 0),
      unpaid: peopleRows.reduce((s, r) => s + r.unpaid, 0),
    },
  };
}
