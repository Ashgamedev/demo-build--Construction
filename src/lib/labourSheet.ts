/**
 * THE LABOUR SHEET — the week laid out the way a builder's office actually
 * writes it, and the one place those numbers are worked out.
 *
 * The client's own Excel (Ashwath, 28 Sep 2026) is a grid:
 *
 *   SLNO | NAME  | CATEGORY | 13/09 SUN | 14/09 MON | ... | 19/09 SAT | Calculation   | Amount
 *     1  | Rajan | Mason    |     —     | X KARI    | ... | X SELV    | 1,300 × 6 = 7,800 | 7,800
 *
 * Three things in that sheet were missing from our report, and they are the
 * whole point of it:
 *
 *   1. **One column per DAY.** Not "6 days" — which six, and was one a half day.
 *   2. **The SITE inside the day's box.** That is how one mason working two
 *      sites in a week is read off a single line.
 *   3. **The CALCULATION spelled out** — `1,300 × 6 = 7,800`. The owner checks
 *      the arithmetic himself; a bare total is not something he can check.
 *
 * Ported from JB Builders (_core/UPGRADES.md entries 2 and 3), which is the
 * reference copy for this area. **M P Industries (like Jimmy's firm) has no team heads and no unnamed
 * helpers**, so — exactly as that entry instructs — this carries the grid, the
 * calculation column, the per-site split and the readability work, and leaves
 * out the helper rows and the pay-back lines, which have no data here.
 *
 * MONEY IS COUNTED ONCE: one row per man, his own days only, and the rows add
 * up to the labour cost.
 */
import { eachDayOfInterval, format } from 'date-fns';
import { AttendanceRecord, Project, WagePayment, Workforce } from '../types';

const money = (n: number) => n.toLocaleString('en-IN');

/** One column of the grid. */
export interface LabourSheetDay {
  ts: number;
  /** `yyyy-MM-dd`, used to bucket records onto the right column. */
  key: string;
  /** `13/09` — the client's own heading style. */
  dateLabel: string;
  /** `SUN` … `SAT`. Sunday is shown, not hidden: a Sunday worked is worth knowing. */
  dayName: string;
  isSunday: boolean;
  /**
   * Did ANYBODY work this day. A day nobody worked is still printed — a blank
   * Wednesday is information — but its column only ever holds a dash, so it gets
   * a narrow one and the width goes to the days that carry figures.
   */
  worked: boolean;
}

/** One box in the grid. */
export interface LabourSheetCell {
  worked: boolean;
  /** 1 for a full day, 0.5 for a half day. On a trade row, the number of men. */
  units: number;
  amount: number;
  siteId?: string;
  siteName: string;
  /**
   * The site's SHORT tag, at most four letters, which is what goes in the box.
   * "Kariyamanikkapuram" written out is eighteen characters and forces the day
   * column three times wider than the figures in it need, shrinking the type
   * until the owner cannot read the printout. The tag plus a legend underneath
   * says the same thing in the space of a wage figure.
   */
  siteTag: string;
  /** Cash handed over on this very day, so the owner sees why the balance moved. */
  advance: number;
  overtime: number;
}

export type LabourSheetRowKind = 'person' | 'trade';

export interface LabourSheetRow {
  key: string;
  kind: LabourSheetRowKind;
  name: string;
  category: string;
  personId?: string;
  cells: LabourSheetCell[];
  /** Days worked, a half day counted as half. */
  days: number;
  /** `1,300 × 6 = 7,800`, or `1,300 × 4 + 1,200 × 2 = 7,600` when the rate moved. */
  calculation: string;
  /** This man's wages for the window. */
  amount: number;
  /** Overtime, kept separate so it stays visible rather than buried in a total. */
  overtime: number;
  /** Money actually handed over in the window, advances included. */
  paid: number;
  /** What is still owed for this window. */
  balance: number;
  /** Every site this row touched, in the order they first appear. */
  sites: string[];
  /**
   * The same days split by site. A mason works Site A on Monday and Tuesday and
   * Site B on Wednesday; "where he worked" listing both names tells the owner
   * nothing about which money belongs to which job.
   */
  bySite: { name: string; tag: string; days: number; amount: number }[];
  /** Days marked with no amount against them — "owes nothing" would be a lie. */
  unrated: boolean;
}

/**
 * The week's balance in words. Paid and balance on this sheet are FOR THE WEEK
 * ONLY, so a man given an advance this week for days worked last week comes out
 * below zero - which printed as "Rs -1,300" and, labelled "Still owed", read as a
 * contradiction of the Wages screen (all-time owed Rs 1,500). Below zero now says
 * what it means. (Deepthi, 19 Oct 2026.)
 */
export function weekBalanceText(n: number, money: (v: number) => string): string {
  const r = Math.round(n);
  return r < 0 ? `${money(-r)} paid ahead` : money(r);
}

export interface LabourSheetTotals {
  labour: number;
  overtime: number;
  paid: number;
  balance: number;
  days: number;
  men: number;
}

export interface LabourSheet {
  from: number;
  to: number;
  days: LabourSheetDay[];
  rows: LabourSheetRow[];
  /** The same week counted by line of work: how many MEN of that trade each day. */
  trades: LabourSheetRow[];
  totals: LabourSheetTotals;
  /** Tag → full name, printed under the grid so a tag is never the only clue. */
  siteLegend: { name: string; tag: string }[];
}

/**
 * `1,300 × 6 = 7,800`, and `1,300 × 4 + 1,200 × 2 = 7,600` when the rate moved
 * mid-week. Rates are never averaged: a day paid differently is exactly what an
 * owner queries. Copied from JB Builders unchanged.
 */
export function calculationText(amounts: number[]): string {
  const real = amounts.filter((a) => a > 0);
  if (!real.length) return '—';
  const groups = new Map<number, number>();
  real.forEach((a) => groups.set(a, (groups.get(a) || 0) + 1));
  const parts = [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([amount, count]) => money(amount) + ' × ' + count);
  const total = real.reduce((s, a) => s + a, 0);
  return parts.join(' + ') + ' = ' + money(total);
}

/**
 * The same sum with the overtime written INTO it - `900 × 5 + 200 OT = 4,700`.
 * Without it the row read "900 × 5 = 4,500" beside an amount of 4,700, which
 * is exactly the unchecked figure K2 exists to stop (found on M P Industries'
 * printout, 13 Oct 2026: the Jimmy port kept overtime out of the sum).
 */
export function calculationWithOvertime(amounts: number[], overtime: number): string {
  const base = calculationText(amounts);
  if (!(overtime > 0)) return base;
  const wages = amounts.filter((a) => a > 0).reduce((s, a) => s + a, 0);
  if (base === '—') return money(overtime) + ' OT = ' + money(overtime);
  return base.slice(0, base.lastIndexOf(' = ')) + ' + ' + money(overtime) + ' OT = ' + money(wages + overtime);
}

/**
 * A short, stable tag for a site name — at most four letters, so a day box is
 * only as wide as the wage figure in it.
 *
 *   "Selvakumar Residence" -> SR   (initials, when the name has more than one word)
 *   "Kariyamanikkapuram"   -> KARI (first four letters, when it is one word)
 *
 * Two sites that would collide get a number appended, so a tag always points at
 * exactly one site. Copied from JB Builders unchanged.
 */
export function siteTags(names: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const name of names) {
    if (out.has(name)) continue;
    // Only real words count. "Selvakumar Residence — G+1" must not turn the dash
    // into a letter and read "SR—G"; it is SRG.
    const words = name.trim().split(/[^A-Za-z0-9]+/).filter(Boolean);
    let base = words.length > 1
      ? words.slice(0, 4).map((w) => w[0]).join('').toUpperCase()
      : (words[0] || '?').slice(0, 4).toUpperCase();
    if (!base) base = '?';
    let tag = base;
    let n = 2;
    while (used.has(tag)) tag = base + n++;
    used.add(tag);
    out.set(name, tag);
  }
  return out;
}

export interface BuildLabourSheetParams {
  from: number;
  to: number;
  workforce: Workforce[];
  records: AttendanceRecord[];
  wagePayments: WagePayment[];
  projects: Project[];
  /** How to name a man's line of work — the caller owns the wording. */
  categoryOf?: (person: Workforce) => string;
  /** Filters, all optional. */
  siteId?: string;
  personId?: string;
}

export function buildLabourSheet(params: BuildLabourSheetParams): LabourSheet {
  const {
    from, to, workforce, records, wagePayments, projects,
    categoryOf = (p: Workforce) => p.trade || p.type, siteId, personId,
  } = params;

  const days: LabourSheetDay[] = eachDayOfInterval({ start: from, end: to }).map((d) => ({
    ts: d.getTime(),
    key: format(d, 'yyyy-MM-dd'),
    dateLabel: format(d, 'dd/MM'),
    dayName: format(d, 'EEE').toUpperCase(),
    isSunday: d.getDay() === 0,
    worked: false,
  }));
  const dayIndex = new Map(days.map((d, i) => [d.key, i]));

  const siteTitle = (id?: string) => (id ? (projects.find((p) => p.id === id)?.title || 'Site removed') : '');
  const inWindow = (ts: number) => ts >= from && ts <= to;
  const onSite = (id?: string) => !siteId || id === siteId;
  const dayKey = (ts: number) => format(ts, 'yyyy-MM-dd');

  const emptyCells = (): LabourSheetCell[] =>
    days.map(() => ({ worked: false, units: 0, amount: 0, siteName: '', siteTag: '', advance: 0, overtime: 0 }));

  const sitesSeen = new Set<string>();
  const rows: LabourSheetRow[] = [];

  const people = workforce.filter((w) => !personId || w.id === personId);

  for (const person of people) {
    const myDays = records.filter(
      (r) => r.workforceId === person.id
        && r.status !== 'Absent'
        && inWindow(r.date)
        && onSite(r.projectId),
    );
    const myPayments = wagePayments.filter(
      // A voided payment was taken back (M P corrects money by void + re-enter).
      (p) => p.workforceId === person.id && !p.voided && inWindow(p.date) && onSite(p.projectId),
    );
    if (!myDays.length && !myPayments.length) continue;

    const cells = emptyCells();
    const amounts: number[] = [];
    const sites: string[] = [];
    const bySite = new Map<string, { name: string; tag: string; days: number; amount: number }>();
    let amount = 0;
    let overtime = 0;
    let daysWorked = 0;
    let unrated = false;

    for (const r of myDays) {
      const i = dayIndex.get(dayKey(r.date));
      if (i === undefined) continue;
      const units = r.status === 'Present' ? 1 : 0.5;
      const wage = r.wagesEarned || 0;
      const ot = r.overtimeAmount || 0;
      const name = siteTitle(r.projectId);
      if (name) { sitesSeen.add(name); if (!sites.includes(name)) sites.push(name); }
      if (wage <= 0) unrated = true;

      const cell = cells[i];
      cell.worked = true;
      cell.units += units;
      cell.amount += wage;
      cell.overtime += ot;
      cell.siteId = r.projectId;
      cell.siteName = name;
      days[i].worked = true;

      amounts.push(wage);
      amount += wage;
      overtime += ot;
      daysWorked += units;

      const row = bySite.get(name || '') || { name: name || 'No site', tag: '', days: 0, amount: 0 };
      row.days += units;
      row.amount += wage;
      bySite.set(name || '', row);
    }

    // Cash handed over lands on the day it was handed over, next to the day's X.
    let paid = 0;
    for (const p of myPayments) {
      paid += p.amount || 0;
      const i = dayIndex.get(dayKey(p.date));
      if (i !== undefined) cells[i].advance += p.amount || 0;
    }

    rows.push({
      key: 'p-' + person.id,
      kind: 'person',
      name: person.name,
      category: categoryOf(person),
      personId: person.id,
      cells,
      days: daysWorked,
      calculation: calculationWithOvertime(amounts, overtime),
      amount,
      overtime,
      paid,
      balance: amount + overtime - paid,
      sites,
      bySite: [...bySite.values()],
      unrated,
    });
  }

  // Tags are worked out once, over every site on the sheet, so one site always
  // carries the same tag wherever it appears.
  const tags = siteTags([...sitesSeen].sort());
  for (const row of rows) {
    for (const c of row.cells) c.siteTag = c.siteName ? (tags.get(c.siteName) || '') : '';
    for (const s of row.bySite) s.tag = tags.get(s.name) || '';
  }

  rows.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

  /** The same week by line of work: each box holds how many MEN were on site. */
  const trades: LabourSheetRow[] = [];
  const byTrade = new Map<string, LabourSheetRow>();
  for (const row of rows) {
    const t = byTrade.get(row.category) || {
      key: 't-' + row.category, kind: 'trade' as const, name: row.category, category: row.category,
      cells: emptyCells(), days: 0, calculation: '', amount: 0, overtime: 0, paid: 0, balance: 0,
      sites: [], bySite: [], unrated: false,
    };
    row.cells.forEach((c, i) => {
      if (!c.worked) return;
      t.cells[i].worked = true;
      t.cells[i].units += 1;           // one MAN, not one day
      t.cells[i].amount += c.amount;
      t.cells[i].siteName = t.cells[i].siteName && t.cells[i].siteName !== c.siteName ? 'several' : c.siteName;
      t.cells[i].siteTag = t.cells[i].siteName === 'several' ? '' : c.siteTag;
    });
    t.days += row.days;
    t.amount += row.amount;
    t.overtime += row.overtime;
    t.paid += row.paid;
    t.balance += row.balance;
    t.unrated = t.unrated || row.unrated;
    byTrade.set(row.category, t);
  }
  for (const t of byTrade.values()) {
    t.calculation = money(t.amount);
    trades.push(t);
  }
  trades.sort((a, b) => b.amount - a.amount);

  const totals: LabourSheetTotals = {
    labour: rows.reduce((s, r) => s + r.amount, 0),
    overtime: rows.reduce((s, r) => s + r.overtime, 0),
    paid: rows.reduce((s, r) => s + r.paid, 0),
    balance: rows.reduce((s, r) => s + r.balance, 0),
    days: rows.reduce((s, r) => s + r.days, 0),
    men: rows.length,
  };

  return {
    from,
    to,
    days,
    rows,
    trades,
    totals,
    siteLegend: [...tags.entries()].map(([name, tag]) => ({ name, tag })),
  };
}

/**
 * One man's dated lines, behind the drill-in on the settle-up screen.
 *
 * The owner is asked for a lump sum; this is what it is made of, day by day, in
 * the same words and from the same module as the printed sheet — so the screen
 * and the printout can never disagree.
 */
export interface PersonDayLine {
  date: number;
  /** `MON`, for the same reason the grid shows it: a Sunday is worth noticing. */
  dayName: string;
  /** `14/09`, the client's own heading style. */
  dateLabel: string;
  siteName: string;
  siteTag: string;
  units: number;
  amount: number;
  overtime: number;
  kind: 'day' | 'payment';
  /** What this line is, in plain words: "Full day", "Half day", "Advance paid". */
  what: string;
}

export function personDayLines(params: {
  personId: string;
  from: number;
  to: number;
  records: AttendanceRecord[];
  wagePayments: WagePayment[];
  projects: Project[];
}): PersonDayLine[] {
  const { personId, from, to, records, wagePayments, projects } = params;
  const siteTitle = (id?: string) => (id ? (projects.find((p) => p.id === id)?.title || 'Site removed') : 'No site');
  const inWindow = (ts: number) => ts >= from && ts <= to;

  const mine = records.filter((r) => r.workforceId === personId && r.status !== 'Absent' && inWindow(r.date));
  const tags = siteTags([...new Set(mine.map((r) => siteTitle(r.projectId)))].sort());
  const stamp = (ts: number) => ({ dayName: format(ts, 'EEE').toUpperCase(), dateLabel: format(ts, 'dd/MM') });

  const lines: PersonDayLine[] = [];
  for (const r of mine) {
    const siteName = siteTitle(r.projectId);
    const ot = r.overtimeAmount || 0;
    lines.push({
      date: r.date,
      ...stamp(r.date),
      siteName,
      siteTag: tags.get(siteName) || '',
      units: r.status === 'Present' ? 1 : 0.5,
      amount: (r.wagesEarned || 0) + ot,
      overtime: ot,
      kind: 'day',
      what: (r.status === 'Present' ? 'Full day' : 'Half day') + (ot > 0 ? ` + ${money(ot)} overtime` : ''),
    });
  }
  for (const p of wagePayments) {
    if (p.workforceId !== personId || p.voided || !inWindow(p.date)) continue;
    const siteName = siteTitle(p.projectId);
    lines.push({
      date: p.date,
      ...stamp(p.date),
      siteName,
      siteTag: tags.get(siteName) || '',
      units: 0,
      amount: -(p.amount || 0),
      overtime: 0,
      kind: 'payment',
      what: p.isAdvance ? 'Advance paid' : `Paid${p.paymentMethod ? ' by ' + p.paymentMethod.toLowerCase() : ''}`,
    });
  }
  return lines.sort((a, b) => a.date - b.date);
}
