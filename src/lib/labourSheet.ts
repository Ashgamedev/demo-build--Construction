/**
 * THE LABOUR SHEET — the week laid out the way a builder's office actually
 * writes it, and the one place the numbers are worked out.
 *
 * Ashwath gave the client's own Excel (28 Sep 2026). It is a grid:
 *
 *   SLNO | NAME | CATEGORY | 13/09 Sun | 14/09 MON | ... | 19/09 SAT | Calculation | balance
 *     1  | rajan| c.mason  |     -     | X Thamaraikulam | ... | X Thamaraikulam | 1300x6 = 7800 | 7,800
 *
 * Three things in that sheet were missing from our report and are the whole
 * point of it:
 *
 *   1. **One column per DAY.** Not "6 days" — which six, and was it a half day.
 *   2. **The SITE inside the day's box.** That is how one mason running two
 *      teams at two sites is read off a single line.
 *   3. **The CALCULATION spelled out** — `1300 × 6 = 7800`. The owner checks the
 *      arithmetic himself. A bare total is not something he can check.
 *
 * And one thing their Excel cannot do, which is why they are buying software:
 * the men a mason brings with him and whose names nobody wrote down. In the
 * Excel they collapse into a single "Helper" line. Here each of them gets his
 * OWN ROW, because they are not all paid the same (Ashwath, 25 Sep 2026 — "some
 * of them will be helpers and some of them will be experienced and main people").
 *
 * MONEY IS COUNTED ONCE. A head's row carries only his own days. The men he
 * brought carry their own rows. Adding every row's `amount` therefore gives the
 * true labour cost with nothing counted twice — while `paid` and `balance` stay
 * on the head's row, because that is the man the cash is handed to. A helper row
 * says "paid with <head>" instead of repeating his money.
 */
import { eachDayOfInterval, format } from 'date-fns';
import {
  AttendanceRecord,
  PayBack,
  Project,
  WagePayment,
  Workforce,
} from '../types';
import { shareOfPayment } from './ledger';
import { amountAt, fractionLabel, isAtSite, partsLabel, partsOf, shareAt, splitAmount } from './siteParts';
import { personSites, type PaymentSplit } from './wageSplit';

/** "Akhas Vethanager ₹2,250 · Rajiv Nagar ₹1,950" - the sites of HIS days a payment paid. */
function paymentSitesText(split: PaymentSplit | undefined, personId: string, own: number, titleOf: (id?: string) => string): string {
  const mine = personSites(split, personId);
  const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
  const bits = mine.map((x) => (x.projectId ? titleOf(x.projectId) : 'No site') + ' ' + inr(x.amount));
  const ahead = own - mine.reduce((t, x) => t + x.amount, 0);
  if (ahead > 0) bits.push('paid ahead ' + inr(ahead));
  return bits.join(' · ') || 'Paid ahead';
}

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
   * Wednesday is information — but its column only ever holds a dash, so it is
   * given a narrow one and the width goes to the days that carry figures.
   */
  worked: boolean;
}

/** One box in the grid. */
export interface LabourSheetCell {
  worked: boolean;
  /** 1 for a full day, 0.5 for a half day. On a category row, the number of men. */
  units: number;
  amount: number;
  siteId?: string;
  siteName: string;
  /**
   * The site's SHORT tag, at most four letters, which is what actually goes in
   * the box. "Kariyamanikkapuram" written out is eighteen characters and forces
   * the day column three times wider than the numbers in it need, shrinking the
   * type until an owner cannot read the printout. The tag plus a legend under
   * the grid says the same thing in the space of a wage figure.
   */
  siteTag: string;
  /** Cash handed over on this very day, so the owner can see why the balance dropped. */
  advance: number;
  overtime: number;
  /** A day split between sites (27 Nov 2026): each site's part of it. The box shows
   *  every part's tag with its fraction; the per-site split adds each part to its site. */
  parts?: { siteId: string; siteName: string; siteTag: string; share: number; units: number; amount: number }[];
}

export type LabourSheetRowKind = 'person' | 'helper' | 'category';

export interface LabourSheetRow {
  key: string;
  kind: LabourSheetRowKind;
  name: string;
  category: string;
  personId?: string;
  /** The head this man turns up under, shown under his name. */
  headName?: string;
  /** Helper rows only: the head the money is handed to. */
  payWith?: string;
  /**
   * Which team block this row belongs to. A head, his men, and every unnamed
   * helper any of them brought all carry the SAME key, so the owner's sheet can
   * print one block per team without re-deriving who works under whom.
   */
  groupKey: string;
  /**
   * Where this row sits in its team block. Helper 1 must print ABOVE Helper 2
   * whatever they are paid — sorting them by amount was the first thing this
   * module got wrong, and it made "Helper 1" point at a different man than the
   * attendance screen does.
   */
  order: number;
  cells: LabourSheetCell[];
  /** Days worked, half days counted as half. */
  days: number;
  /** `1,300 × 6 = 7,800`, or `1,300 × 4 + 1,200 × 2 = 7,600` when the rate moved. */
  calculation: string;
  /** This row's labour money only. Never includes anybody else's. */
  amount: number;
  /** A head only: what the men he brought came to. Sits on their own rows too,
   *  so never add this to `amount` — it is here for the "incl." note. */
  helperAmount: number;
  /** What this man paid out of his own pocket for us, in the window. */
  spent: number;
  /** Money actually handed over in the window — direct or through his head. */
  paid: number;
  /** What is still owed for this window. Helper rows leave it at 0 on purpose. */
  balance: number;
  /** Every site this row touched, in the order they first appear. */
  sites: string[];
  /**
   * The same days split by site. A mason works Site A on Monday and Tuesday and
   * Site B on Wednesday; "where he worked" listing both names tells the owner
   * nothing about which money belongs to which job. This is what the summary
   * and the printout show instead.
   */
  bySite: { name: string; tag: string; days: number; amount: number }[];
  /** Days marked with no amount against them — "owes nothing" would be a lie. */
  unrated: boolean;
}

/** A dated cost that is not a day's wage — the rows under the client's grid:
 *  "15-09-2026 concrete 6 labour — 8,000", "bus 100*21 — 2,100". */
export interface LabourSheetExtra {
  id: string;
  workforceId: string;
  /** The team block this cost belongs to — same rule as a row's `groupKey`. */
  groupKey: string;
  date: number;
  dateLabel: string;
  reason: string;
  who: string;
  siteName: string;
  amount: number;
  status: 'owed' | 'paid';
}

export interface LabourSheetTotals {
  days: number;
  /** Every row's labour money added up. */
  labour: number;
  /** The dated extras added up. */
  extras: number;
  /** labour + extras — the figure at the bottom of the client's sheet. */
  grand: number;
  paid: number;
  balance: number;
}

export interface LabourSheet {
  days: LabourSheetDay[];
  /** People and their unnamed helpers, in grid order. */
  rows: LabourSheetRow[];
  /** The same days summed by line of work — the client's per-site sheet, where
   *  a box holds how many MEN of that trade were on site that day. */
  categoryRows: LabourSheetRow[];
  extras: LabourSheetExtra[];
  totals: LabourSheetTotals;
  /** True when more than one site appears, so the grid knows to print site
   *  tags inside the boxes. */
  multiSite: boolean;
  /** `KARI = Kariyamanikkapuram`, printed under the grid whenever tags are used. */
  siteLegend: { tag: string; name: string }[];
}

const money = (n: number) => n.toLocaleString('en-IN');

/**
 * `1,300 × 6 = 7,800`. Amounts that differ are kept apart rather than averaged,
 * because a day paid at a different rate is exactly the thing an owner queries.
 */
export function calculationText(amounts: number[]): string {
  const real = amounts.filter((a) => a > 0);
  if (!real.length) return '—';
  const groups = new Map<number, number>();
  real.forEach((a) => groups.set(a, (groups.get(a) || 0) + 1));
  // The client writes `1200X1 = 1200` even for a single day, so the full form is
  // kept always — it is the arithmetic the owner checks, not a label.
  const parts = [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([amount, count]) => money(amount) + ' × ' + count);
  const total = real.reduce((s, a) => s + a, 0);
  return parts.join(' + ') + ' = ' + money(total);
}

/**
 * The week's balance in words. Paid and balance on this sheet are FOR THE WEEK
 * ONLY, so a man given an advance this week for days worked last week comes out
 * below zero - which printed as "-1,300" under "Balance" and read as a
 * contradiction of the Wages screen. Below zero now says what it means.
 * (Found in Deepthi, 19 Oct 2026; ported to JVJ 23 Oct 2026.)
 */
export function weekBalanceText(n: number, money: (v: number) => string): string {
  const r = Math.round(n);
  return r < 0 ? `${money(-r)} paid ahead` : money(r);
}

/** What each of the men a head brought was paid on one day, one entry per man. */
export function helperAmounts(record: AttendanceRecord): number[] {
  const h = record.unnamedHelpers;
  if (!h || !h.count) return [];
  return h.amounts && h.amounts.length
    ? h.amounts.slice(0, h.count).map((a) => a || 0)
    : Array.from({ length: h.count }, () => h.rate || 0);
}

/**
 * A short, stable tag for a site name — at most four letters, so a day box is
 * only as wide as the wage figure in it.
 *
 * "VIP Garden" -> VG (initials, when the name has more than one word)
 * "Kariyamanikkapuram" -> KARI (first four letters, when it is one word)
 *
 * Two sites that would collide get a number appended, so a tag always points at
 * exactly one site. The full names are always printed as a legend underneath;
 * the tag is never the only place a site is named.
 */
export function siteTags(names: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const name of names) {
    if (out.has(name)) continue;
    // Only real words count. "Selvakumar Residence — G+1" must not turn the dash
    // into a letter and read "SR—G"; it is SRG. (Found in Jimmy, 1 Oct 2026.)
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
  payBacks: PayBack[];
  projects: Project[];
  /** How to name a man's line of work — the caller owns the category list. */
  categoryOf: (person: Workforce) => string;
  /** Filters, all optional. */
  siteId?: string;
  personId?: string;
  categoryId?: string;
  /**
   * Which sites each wage payment paid (lib/wageSplit.ts). With a site chosen, a man's
   * "paid" is only what reached his days at THAT site - not his whole payment, which
   * may have paid three sites (29 Nov 2026).
   */
  wageSplit?: Map<string, PaymentSplit>;
}

export function buildLabourSheet(params: BuildLabourSheetParams): LabourSheet {
  const {
    from, to, workforce, records, wagePayments, payBacks, projects,
    categoryOf, siteId, personId, categoryId, wageSplit,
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

  const siteTitle = (id?: string) =>
    id ? (projects.find((p) => p.id === id)?.title || 'Site removed') : '';

  const inWindow = (ts: number) => ts >= from && ts <= to;
  const onSite = (id?: string) => !siteId || id === siteId;

  const emptyCells = (): LabourSheetCell[] =>
    days.map(() => ({ worked: false, units: 0, amount: 0, siteName: '', siteTag: '', advance: 0, overtime: 0 }));

  const sitesSeen = new Set<string>();
  const rows: LabourSheetRow[] = [];
  const groupKeyByPerson = new Map<string, string>();
  let seq = 0;

  const people = workforce
    .filter((w) => !personId || w.id === personId)
    .filter((w) => !categoryId || w.categoryId === categoryId);

  for (const person of people) {
    // A job-price contractor's day records that he came - it is not wages, so it
    // has no place on the labour sheet (19 Nov 2026).
    const myDays = records.filter(
      (r) => r.workforceId === person.id
        && r.status !== 'Absent'
        && !r.paidByJob
        && inWindow(r.date)
        && (!siteId || isAtSite(r, siteId)),
    );
    const spends = payBacks.filter(
      (p) => p.workforceId === person.id && !p.voided && inWindow(p.date) && onSite(p.projectId),
    );

    // Money handed over in this window. A payment to a head carries his men's
    // shares and any pay-back inside it, so those come off before it counts as
    // HIS wages — otherwise the head looks paid for work that was not his.
    // One site's sheet, with the split known: what his payments in the window paid
    // for his days at this site.
    const paidHere = siteId && wageSplit
      ? wagePayments
        .filter((p) => !p.voided && inWindow(p.date))
        .reduce((sum, p) => sum + personSites(wageSplit.get(p.id), person.id)
          .filter((x) => x.projectId === siteId).reduce((t, x) => t + x.amount, 0), 0)
      : null;
    const paidDirect = paidHere !== null ? paidHere : wagePayments
      .filter((p) => p.workforceId === person.id && !p.voided && inWindow(p.date))
      .reduce(
        (sum, p) => sum + p.amount - (p.payBackAmount || 0)
          - (p.teamAllocations || []).reduce((t, a) => t + a.amount, 0),
        0,
      );
    const paidThroughHead = paidHere !== null ? 0 : wagePayments
      .filter((p) => p.workforceId !== person.id && !p.voided && inWindow(p.date))
      .flatMap((p) => p.teamAllocations || [])
      .filter((a) => a.workforceId === person.id)
      .reduce((sum, a) => sum + a.amount, 0);
    const spentPaid = spends.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0);

    const advancesByDay = new Map<string, number>();
    wagePayments
      .filter((p) => p.workforceId === person.id && !p.voided && p.isAdvance && inWindow(p.date))
      .forEach((p) => {
        const k = format(p.date, 'yyyy-MM-dd');
        advancesByDay.set(k, (advancesByDay.get(k) || 0) + p.amount);
      });

    const cells = emptyCells();
    const ownAmounts: number[] = [];
    const mySites: string[] = [];
    let ownAmount = 0;
    let daysWorked = 0;
    let unrated = false;

    for (const r of myDays) {
      const i = dayIndex.get(format(r.date, 'yyyy-MM-dd'));
      if (i === undefined) continue;
      const ownFull = (r.wagesEarned || 0) + (r.overtimeAmount || 0);
      const unitsFull = r.status === 'Present' ? 1 : 0.5;
      // A sheet for ONE site shows only that site's part of a split day; the all-sites
      // sheet shows the whole day with every part in the box (lib/siteParts.ts).
      const own = siteId ? amountAt(r, siteId, ownFull) : ownFull;
      const units = siteId ? unitsFull * shareAt(r, siteId) : unitsFull;
      const dayParts = siteId ? [] : partsOf(r);
      const title = siteId ? siteTitle(siteId) : partsLabel(r, (id) => siteTitle(id));
      const partTitles = dayParts.length > 1 ? dayParts.map((p) => siteTitle(p.projectId)) : [siteId ? siteTitle(siteId) : siteTitle(r.projectId)];
      for (const t of partTitles) if (t) { sitesSeen.add(t); if (!mySites.includes(t)) mySites.push(t); }
      const ownParts = dayParts.length > 1 ? splitAmount(ownFull, dayParts) : [];
      cells[i] = {
        worked: true,
        units,
        amount: own,
        siteId: siteId || r.projectId,
        siteName: r.projectId || siteId ? title : '',
        siteTag: '',
        advance: cells[i].advance,
        overtime: r.overtimeAmount || 0,
        parts: dayParts.length > 1
          ? dayParts.map((p, k) => ({ siteId: p.projectId, siteName: siteTitle(p.projectId), siteTag: '', share: p.share, units: unitsFull * p.share, amount: ownParts[k] }))
          : undefined,
      };
      ownAmount += own;
      ownAmounts.push(own);
      daysWorked += units;
      if (own === 0) unrated = true;
    }

    advancesByDay.forEach((amount, key) => {
      const i = dayIndex.get(key);
      if (i !== undefined) cells[i].advance += amount;
    });

    // The men he brought, one ROW EACH. The row count is the most men he brought
    // on any single day in the window, so a Monday with three and a Tuesday with
    // one still line up in the same three rows.
    const helperRowsFor: { cells: LabourSheetCell[]; amounts: number[]; total: number }[] = [];
    let helperAmount = 0;
    for (const r of myDays) {
      const amounts = helperAmounts(r);
      if (!amounts.length) continue;
      const i = dayIndex.get(format(r.date, 'yyyy-MM-dd'));
      if (i === undefined) continue;
      const hParts = siteId ? [] : partsOf(r);
      const title = siteId ? siteTitle(siteId) : partsLabel(r, (id) => siteTitle(id));
      amounts.forEach((full, slot) => {
        while (helperRowsFor.length <= slot) {
          helperRowsFor.push({ cells: emptyCells(), amounts: [], total: 0 });
        }
        // The men he brought were where he was: the same parts of the day.
        const amount = siteId ? amountAt(r, siteId, full) : full;
        const hAmounts = hParts.length > 1 ? splitAmount(full, hParts) : [];
        const row = helperRowsFor[slot];
        row.cells[i] = {
          worked: true,
          units: siteId ? shareAt(r, siteId) : 1,
          amount,
          siteId: siteId || r.projectId,
          siteName: r.projectId || siteId ? title : '',
          siteTag: '',
          advance: 0,
          overtime: 0,
          parts: hParts.length > 1
            ? hParts.map((p, k) => ({ siteId: p.projectId, siteName: siteTitle(p.projectId), siteTag: '', share: p.share, units: p.share, amount: hAmounts[k] }))
            : undefined,
        };
        row.amounts.push(amount);
        row.total += amount;
        helperAmount += amount;
      });
    }

    const spent = spends.reduce((s, p) => s + p.amount, 0);
    const paid = paidDirect + paidThroughHead + spentPaid;
    // Everything this man is the payee for: his own days, the men he brought,
    // and what he laid out of pocket.
    const due = ownAmount + helperAmount + spent;

    if (daysWorked === 0 && spent === 0 && paid === 0) continue;

    const headName = workforce.find((w) => w.id === person.worksUnderId)?.name || undefined;
    const groupKey = headName || person.name;
    groupKeyByPerson.set(person.id, groupKey);

    rows.push({
      key: person.id,
      kind: 'person',
      name: person.name,
      groupKey,
      category: categoryOf(person),
      personId: person.id,
      headName,
      order: (seq += 100),
      cells,
      days: daysWorked,
      calculation: calculationText(ownAmounts),
      amount: ownAmount,
      helperAmount,
      spent,
      paid,
      balance: due - paid,
      sites: mySites,
      bySite: [],
      unrated,
    });

    helperRowsFor.forEach((h, slot) => {
      rows.push({
        key: person.id + '::helper' + slot,
        kind: 'helper',
        name: 'Helper ' + (slot + 1),
        groupKey,
        category: 'no name recorded',
        headName: person.name,
        payWith: person.name,
        // Keeps him under the man he came with, in the order he was entered —
        // never re-ordered by what he is worth.
        order: seq + slot + 1,
        cells: h.cells,
        days: h.cells.filter((c) => c.worked).length,
        calculation: calculationText(h.amounts),
        amount: h.total,
        helperAmount: 0,
        spent: 0,
        paid: 0,
        // His money is inside what the head is handed, so leaving a balance here
        // would ask the owner to pay the same man twice.
        balance: 0,
        sites: [...new Set(h.cells.filter((c) => c.siteName).map((c) => c.siteName))],
        bySite: [],
        unrated: h.amounts.some((a) => a === 0),
      });
    });
  }

  // Keep a team together: the head, then his men, then their helper rows.
  // The head first, then his men, and every unnamed helper directly under the man
  // who brought him — never re-ordered by money.
  const headRank = (r: LabourSheetRow) =>
    (r.kind === 'helper' ? r.headName : r.name) === r.groupKey ? 0 : 1;
  rows.sort((a, b) => {
    if (a.groupKey !== b.groupKey) return a.groupKey.localeCompare(b.groupKey);
    const ra = headRank(a); const rb = headRank(b);
    if (ra !== rb) return ra - rb;
    return a.order - b.order;
  });

  // ---- Short site tags, the per-site split, and which days anyone worked ---
  // All three are derived from the finished rows, in one pass, so the boxes, the
  // "where he worked" column and the legend can never name a site differently.
  const tags = siteTags([...sitesSeen]);
  for (const r of rows) {
    const split = new Map<string, { name: string; tag: string; days: number; amount: number }>();
    r.cells.forEach((c) => {
      if (c.parts && c.parts.length > 1) {
        // "AKH ½ RAJ ½" in the box; each part is added to its own site below.
        c.parts.forEach((p) => { p.siteTag = tags.get(p.siteName) || ''; });
        c.siteTag = c.parts.map((p) => (p.siteTag || '?') + ' ' + fractionLabel(p.share)).join(' ');
      } else if (c.siteName) c.siteTag = tags.get(c.siteName) || '';
      if (!c.worked) return;
      const pieces = c.parts && c.parts.length > 1
        ? c.parts.map((p) => ({ name: p.siteName, tag: p.siteTag, units: p.units, amount: p.amount }))
        : [{ name: c.siteName || 'No site chosen', tag: c.siteTag, units: c.units, amount: c.amount }];
      for (const piece of pieces) {
        const prev = split.get(piece.name) || { name: piece.name, tag: piece.tag, days: 0, amount: 0 };
        prev.days += piece.units;
        prev.amount += piece.amount;
        split.set(piece.name, prev);
      }
    });
    r.bySite = [...split.values()];
  }
  days.forEach((d, i) => { d.worked = rows.some((r) => r.cells[i].worked); });

  // ---- The per-trade summary: the client's own per-site sheet -------------
  // A box holds how many MEN of that line of work were on site that day, which
  // is how they read "was the concrete crew here on Tuesday".
  const catMap = new Map<string, LabourSheetRow>();
  for (const r of rows) {
    // A man whose trade IS "Helper" is a different thing from the nameless men a
    // mason brings, so they must not merge into one line.
    const name = r.kind === 'helper' ? 'Helper (no name)' : r.category;
    let row = catMap.get(name);
    if (!row) {
      row = {
        key: 'cat::' + name, kind: 'category', name: '', category: name, groupKey: name, order: 0,
        cells: emptyCells(), days: 0, calculation: '', amount: 0, helperAmount: 0,
        spent: 0, paid: 0, balance: 0, sites: [], bySite: [], unrated: false,
      };
      catMap.set(name, row);
    }
    r.cells.forEach((c, i) => {
      if (!c.worked) return;
      const cell = row!.cells[i];
      cell.worked = true;
      cell.units += c.units;
      cell.amount += c.amount;
      if (!cell.siteName) { cell.siteName = c.siteName; cell.siteTag = c.siteTag; }
      else if (c.siteName && cell.siteName !== c.siteName) { cell.siteName = 'several sites'; cell.siteTag = '…'; }
    });
    row.days += r.days;
    row.amount += r.amount;
  }
  // A trade row is many men at many rates, so "1,300 x 6" would be a lie. What
  // the owner wants off this row is man-days against money.
  const categoryRows = [...catMap.values()].map((row) => {
    const manDays = row.cells.reduce((s2, c) => s2 + c.units, 0);
    return {
      ...row,
      days: manDays,
      calculation: manDays + (manDays === 1 ? ' man-day' : ' man-days') + ' = ' + money(row.amount),
    };
  }).sort((a, b) => b.amount - a.amount);

  // ---- The dated extras under the grid -----------------------------------
  const extras: LabourSheetExtra[] = payBacks
    .filter((p) => !p.voided && inWindow(p.date) && onSite(p.projectId))
    .filter((p) => !personId || p.workforceId === personId)
    .sort((a, b) => a.date - b.date)
    .map((p) => ({
      id: p.id,
      workforceId: p.workforceId,
      groupKey: groupKeyByPerson.get(p.workforceId) || p.workforceName,
      date: p.date,
      dateLabel: format(p.date, 'dd-MM-yyyy'),
      reason: p.reason,
      who: p.workforceName,
      siteName: p.projectName || siteTitle(p.projectId),
      amount: p.amount,
      status: p.status,
    }));

  const labour = rows.reduce((s, r) => s + r.amount, 0);
  const extrasTotal = extras.reduce((s, e) => s + e.amount, 0);
  const paid = rows.reduce((s, r) => s + r.paid, 0);

  return {
    days,
    rows,
    categoryRows,
    extras,
    multiSite: sitesSeen.size > 1,
    siteLegend: [...tags.entries()].map(([name, tag]) => ({ tag, name })),
    totals: {
      days: rows.filter((r) => r.kind === 'person').reduce((s, r) => s + r.days, 0),
      labour,
      extras: extrasTotal,
      grand: labour + extrasTotal,
      paid,
      balance: rows.reduce((s, r) => s + r.balance, 0),
    },
  };
}

/**
 * ONE MAN'S DAYS, spelled out — what the owner wants when he taps a name on the
 * Saturday settle-up and asks "yes, but how much of that is Rajan's and how much
 * is the men he brought?".
 */
export interface PersonDayLine {
  date: number;
  dateLabel: string;
  dayName: string;
  siteName: string;
  /** 'Full day', 'Half day', or the helper's slot. */
  what: string;
  /** Owed to him (a day, a helper, money he spent) is positive; a payment is negative
   *  and is ONLY his own share of it (see shareOfPayment). */
  amount: number;
  kind: 'own' | 'helper' | 'advance' | 'spent';
  /** A day: its attendance key, so the screen can say whether it is paid (dayPayments). */
  dayKey?: string;
  /** A payment: the record behind it, so the line can open it and say what it was. */
  payment?: {
    id: string;
    expenseId?: string;
    method: string;
    note?: string;
    byName?: string;
    isAdvance: boolean;
    /** The cash handed over in total, when more than his own share. */
    handedOver: number;
    forOthers: { workforceName: string; amount: number }[];
    payBack: number;
    /** Paid through his head rather than to him. */
    viaHead?: string;
  };
}

export function personDayLines(params: {
  personId: string;
  from?: number;
  to?: number;
  records: AttendanceRecord[];
  wagePayments: WagePayment[];
  payBacks: PayBack[];
  projects: Project[];
  siteId?: string;
  /**
   * Which sites each wage payment paid (lib/wageSplit.ts). When given, a payment line
   * names the sites of HIS days it paid ("Akhas ₹2,250 · Rajiv Nagar ₹1,950") instead
   * of the site typed on it (29 Nov 2026).
   */
  wageSplit?: Map<string, PaymentSplit>;
}): PersonDayLine[] {
  const { personId, from, to, records, wagePayments, payBacks, projects, siteId, wageSplit } = params;
  const inWindow = (ts: number) =>
    (from === undefined || ts >= from) && (to === undefined || ts <= to);
  const siteTitle = (id?: string) =>
    id ? (projects.find((p) => p.id === id)?.title || 'Site removed') : 'No site chosen';

  const lines: PersonDayLine[] = [];

  records
    .filter((r) => r.workforceId === personId && r.status !== 'Absent' && inWindow(r.date))
    .filter((r) => !siteId || isAtSite(r, siteId))
    .forEach((r) => {
      const base = {
        date: r.date,
        dateLabel: format(r.date, 'dd MMM'),
        dayName: format(r.date, 'EEE'),
        // "Akhas Vethanager ½ · Rajiv Nagar ½" for a day split between sites.
        siteName: siteId ? siteTitle(siteId) : partsLabel(r, (id) => siteTitle(id)),
      };
      const ownFull = (r.wagesEarned || 0) + (r.overtimeAmount || 0);
      const own = siteId ? amountAt(r, siteId, ownFull) : ownFull;
      lines.push({
        ...base,
        what: (r.status === 'Present' ? 'Full day' : 'Half day')
          + (r.overtimeAmount ? ' + overtime' : ''),
        amount: own,
        kind: 'own',
        dayKey: r.workforceId + '_' + r.date,
      });
      helperAmounts(r).forEach((full, i) => {
        const amount = siteId ? amountAt(r, siteId, full) : full;
        lines.push({ ...base, what: 'Helper ' + (i + 1) + ' he brought', amount, kind: 'helper' });
      });
    });

  payBacks
    .filter((p) => p.workforceId === personId && !p.voided && inWindow(p.date))
    .filter((p) => !siteId || p.projectId === siteId)
    .forEach((p) => lines.push({
      date: p.date,
      dateLabel: format(p.date, 'dd MMM'),
      dayName: format(p.date, 'EEE'),
      siteName: p.projectName || siteTitle(p.projectId),
      what: p.reason + (p.status === 'paid' ? ' (already repaid)' : ''),
      amount: p.amount,
      kind: 'spent',
    }));

  // Payments: ONLY his own share counts against his days. A team payment's other
  // parts (his men's shares, money repaid for what he spent) are named on the line, and
  // a payment made through his head shows on HIS list too (27 Nov 2026).
  wagePayments
    .filter((p) => !p.voided && inWindow(p.date))
    .forEach((p) => {
      const share = shareOfPayment(p, personId);
      if (!share.own && !share.handedOver) return;
      lines.push({
        date: p.date,
        dateLabel: format(p.date, 'dd MMM'),
        dayName: format(p.date, 'EEE'),
        siteName: wageSplit ? paymentSitesText(wageSplit.get(p.id), personId, share.own, siteTitle) : siteTitle(p.projectId),
        what: share.viaHead
          ? 'Paid through ' + share.viaHead
          : p.isAdvance ? 'Advance paid' : 'Paid',
        amount: -share.own,
        kind: 'advance',
        payment: {
          id: p.id,
          expenseId: p.expenseId,
          method: p.paymentMethod,
          note: p.notes,
          byName: (p as { createdByName?: string }).createdByName,
          isAdvance: !!p.isAdvance,
          handedOver: share.handedOver,
          forOthers: share.forOthers.map((a) => ({ workforceName: a.workforceName, amount: a.amount })),
          payBack: share.payBack,
          viaHead: share.viaHead,
        },
      });
    });

  return lines.sort((a, b) => a.date - b.date);
}
