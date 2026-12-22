/**
 * THE WEEK'S LABOUR SHEET — what the staff hands the owner.
 *
 * Rebuilt 28 Sep 2026 against the client's own Excel (Ashwath sent two photos of
 * it). The old version answered "how many days and how much" in one line per
 * man. The owner's actual question is narrower and harder: **which day, at which
 * site, at what rate** — and he checks the arithmetic himself, so the sum has to
 * be printed the way he writes it: `1300 × 6 = 7800`.
 *
 * So the sheet is now a grid: a column per day, the site inside the day's box,
 * and every unnamed helper a mason brought on a row of his own with his own
 * amount. The maths lives in `lib/labourSheet.ts` so the screen, the PDF and the
 * settle-up screen can never disagree about a number.
 */
import { useEffect, useMemo, useState } from 'react';
import { format, startOfWeek, endOfWeek, startOfDay, endOfDay, parseISO } from 'date-fns';
import { Printer, Loader2 } from 'lucide-react';
import { useWorkforceStore } from '../../store/workforceStore';
import { useWorkforceCategoryStore, categoryLabel } from '../../store/workforceCategoryStore';
import { useAttendanceStore } from '../../store/attendanceStore';
import { usePayBackStore } from '../../store/payBackStore';
import { useProjectStore } from '../../store/projectStore';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { buildLabourPdf, labourPdfName } from '../../lib/labourPdf';
import { buildLabourSheet, LabourSheetCell, LabourSheetRow, weekBalanceText } from '../../lib/labourSheet';
import { DEFAULT_COMPANY_NAME } from '../../lib/companyDefaults';
import { daysText, fmtDays } from '../../lib/labourFormat';
import { useWageSplit } from '../../hooks/useWageSplit';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

export function LabourWeek() {
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { categories, subscribe: subscribeCategories } = useWorkforceCategoryStore();
  const { records, wagePayments, subscribeByDateRange, subscribeWagePayments } = useAttendanceStore();
  const { payBacks, subscribe: subscribePayBacks } = usePayBackStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { settings } = useCompanySettingsStore();

  const [from, setFrom] = useState(format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'));
  const [to, setTo] = useState(format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'));
  const [siteId, setSiteId] = useState('');
  const [personId, setPersonId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsubs = [
      subscribeWorkforce(),
      subscribeCategories(),
      subscribeProjects(),
      subscribePayBacks(),
      subscribeWagePayments(),
      subscribeByDateRange(0, Date.now() + 86400000),
    ];
    return () => unsubs.forEach(u => typeof u === 'function' && u());
  }, [subscribeWorkforce, subscribeCategories, subscribeProjects, subscribePayBacks, subscribeWagePayments, subscribeByDateRange]);

  // `new Date('2026-10-04')` is parsed as UTC MIDNIGHT, which in India is half
  // past five the following morning — so the range quietly ran a day long and
  // the grid grew an empty eighth column. parseISO reads it as a local date.
  const fromTs = startOfDay(parseISO(from)).getTime();
  // The whole of the last day counts, not up to midnight at its start.
  const toTs = endOfDay(parseISO(to)).getTime();

  // Which sites each payment paid, from the days (29 Nov 2026): a site's sheet counts
  // only what reached the days at that site.
  const { split: wageSplit } = useWageSplit();
  const sheet = useMemo(() => buildLabourSheet({
    from: fromTs,
    to: toTs,
    workforce,
    records,
    wagePayments,
    payBacks,
    projects,
    categoryOf: p => categoryLabel(categories, p.categoryId, p.trade),
    siteId: siteId || undefined,
    personId: personId || undefined,
    categoryId: categoryId || undefined,
    wageSplit,
  }), [fromTs, toTs, workforce, records, wagePayments, payBacks, projects, categories, siteId, personId, categoryId, wageSplit]);

  /** Print the site inside each box only when there is more than one to tell apart. */
  const showSiteInCell = !siteId && sheet.multiSite;

  /**
   * The owner's second sheet: one block per team, labour kept apart from the
   * other costs, each with its own subtotal (his own way of doing it, 25 Sep).
   * Built from the same rows as the grid, so the two can never disagree.
   */
  const groups = useMemo(() => {
    const keys = [...new Set(sheet.rows.map(r => r.groupKey))];
    return keys.map(key => {
      const mine = sheet.rows.filter(r => r.groupKey === key);
      const isTeam = mine.some(r => r.kind === 'helper') || mine.filter(r => r.kind === 'person').length > 1;
      const labour = mine.map(r => ({
        label: r.kind === 'helper' ? r.name + ' with ' + r.headName : r.name,
        detail: r.kind === 'helper'
          ? r.calculation + ' · no name recorded'
          : daysText(r.days) + ' · ' + r.category + ' · ' + r.calculation,
        amount: r.amount,
      }));
      const other = sheet.extras.filter(e => e.groupKey === key).map(e => ({
        label: e.reason,
        detail: e.who + ' · ' + format(e.date, 'dd MMM') + (e.status === 'paid' ? '' : ' · still owed'),
        amount: e.amount,
      }));
      const labourTotal = labour.reduce((s, l) => s + l.amount, 0);
      const otherTotal = other.reduce((s, l) => s + l.amount, 0);
      return {
        key,
        title: isTeam ? key + "'s team" : key,
        labour,
        other,
        labourTotal,
        otherTotal,
        total: labourTotal + otherTotal,
        paid: mine.reduce((s, r) => s + r.paid, 0),
        owed: mine.reduce((s, r) => s + r.balance, 0),
      };
    }).filter(b => b.total > 0 || b.paid > 0).sort((a, b) => b.total - a.total);
  }, [sheet]);

  const siteName = projects.find(p => p.id === siteId)?.title || 'All sites';

  const makePdf = () => {
    setBusy(true);
    try {
      const companyName = settings?.name || DEFAULT_COMPANY_NAME;
      const doc = buildLabourPdf({
        companyName,
        companyAddress: settings?.address,
        from: fromTs,
        to: toTs,
        siteName,
        showSiteInCell,
        sheet,
        groups,
      });
      doc.save(labourPdfName(companyName, fromTs, toTs));
    } finally {
      setBusy(false);
    }
  };

  const field = 'mt-1 border border-gray-300 rounded p-2 text-sm';
  const dayCols = sheet.days.length;

  /** One box of the grid — the client's `X` with the site under it. */
  const Box = ({ cell, mode }: { cell: LabourSheetCell; mode: 'person' | 'category' }) => {
    if (!cell.worked && !cell.advance) return <span className="text-gray-300">–</span>;
    return (
      <div className="leading-tight">
        {cell.worked && (
          <div className="font-bold text-gray-900">
            {mode === 'category'
              ? cell.units
              : (cell.units === 1 ? 'X' : 'X ' + fmtDays(cell.units))}
          </div>
        )}
        {cell.worked && showSiteInCell && cell.siteTag && (
          <div className="text-[10px] font-semibold text-navy-700" title={cell.siteName}>{cell.siteTag}</div>
        )}
        {cell.worked && cell.amount > 0 && (
          <div className="text-[10px] text-gray-500">{cell.amount.toLocaleString('en-IN')}</div>
        )}
        {cell.advance > 0 && (
          <div className="text-[10px] text-red-600 font-medium" title="Cash handed over on this day">
            adv {cell.advance.toLocaleString('en-IN')}
          </div>
        )}
      </div>
    );
  };

  const GridRow = ({ row, n, mode }: { row: LabourSheetRow; n: number; mode: 'person' | 'category' }) => (
    <tr className={row.kind === 'helper' ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
      <td className="px-2 py-2 text-center text-xs text-gray-400 border-r border-gray-100">{n}</td>
      <td className="px-3 py-2 border-r border-gray-100 min-w-[130px]">
        {mode === 'category' ? (
          <span className="text-gray-400">—</span>
        ) : (
          <>
            <div className={`font-medium ${row.kind === 'helper' ? 'text-amber-900 pl-3 text-xs' : 'text-gray-900'}`}>
              {row.kind === 'helper' ? '↳ ' + row.name : row.name}
            </div>
            {row.kind === 'helper'
              ? <div className="text-[10px] text-amber-700 pl-3">paid with {row.payWith}</div>
              : row.headName && <div className="text-[10px] text-gray-500">under {row.headName}</div>}
            {/* Which site, for how many days, for how much — a list of site names
                never said which money belonged to which job. */}
            {row.bySite.length > 1 && (
              <div className="text-[10px] text-navy-700 mt-0.5 leading-tight">
                {row.bySite.map(b => (
                  <div key={b.name}>{b.name} — {fmtDays(b.days)}d, {inr(b.amount)}</div>
                ))}
              </div>
            )}
          </>
        )}
      </td>
      <td className="px-3 py-2 text-gray-700 text-xs border-r border-gray-100 min-w-[90px]">{row.category}</td>
      {row.cells.map((c, i) => (
        <td
          key={i}
          className={`py-2 text-center border-r border-gray-100 align-top ${sheet.days[i].isSunday ? 'bg-slate-50' : ''} ${sheet.days[i].worked ? 'px-2' : 'px-1 w-8'}`}
        >
          <Box cell={c} mode={mode} />
        </td>
      ))}
      <td className="px-3 py-2 text-xs text-gray-700 whitespace-nowrap border-r border-gray-100">
        {row.calculation}
        {row.unrated && <div className="text-[10px] text-amber-700">some days have no amount</div>}
      </td>
      <td className="px-3 py-2 text-right font-semibold text-gray-900 whitespace-nowrap">{inr(row.amount)}</td>
      {mode === 'person' && (
        <>
          <td className="px-3 py-2 text-right text-gray-600 whitespace-nowrap">
            {row.kind === 'helper' ? <span className="text-[10px] text-amber-700">with {row.payWith}</span> : inr(row.paid)}
          </td>
          <td className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${row.balance > 0 ? 'text-orange-600' : 'text-green-700'}`}>
            {row.kind === 'helper' ? <span className="text-gray-300">–</span> : weekBalanceText(row.balance, inr)}
            {row.kind === 'person' && row.spent > 0 && (
              <div className="text-[10px] font-normal text-gray-500">incl. {inr(row.spent)} spent for us</div>
            )}
          </td>
        </>
      )}
    </tr>
  );

  const headCell = 'px-2 py-2 text-center text-[11px] font-semibold border-r border-navy-500/40 whitespace-nowrap';

  const DayHeaders = () => (
    <>
      {sheet.days.map(d => (
        <th key={d.key} className={headCell + (d.worked ? '' : ' opacity-60 w-8')}>
          <div>{d.dateLabel}</div>
          <div className="font-normal opacity-70">{d.dayName}</div>
        </th>
      ))}
    </>
  );

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-500">From</label>
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} className={field} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">To</label>
          <input type="date" value={to} onChange={e => setTo(e.target.value)} className={field} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">Site</label>
          <select value={siteId} onChange={e => setSiteId(e.target.value)} className={field}>
            <option value="">All sites</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">Line of work</label>
          <select value={categoryId} onChange={e => setCategoryId(e.target.value)} className={field}>
            <option value="">All</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">Person</label>
          <select value={personId} onChange={e => setPersonId(e.target.value)} className={field}>
            <option value="">Everyone</option>
            {workforce.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        <button
          onClick={makePdf}
          disabled={busy || sheet.rows.length === 0}
          className="ml-auto inline-flex items-center gap-2 bg-navy-600 text-white px-4 py-2 rounded-md hover:bg-navy-700 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
          PDF for the owner
        </button>
      </div>

      {/* ── THE SHEET ─────────────────────────────────────────────────────
          A column per day, the site inside the box, the sum spelled out. */}
      <div className="border border-gray-200 rounded-lg bg-white">
        <div className="px-4 py-2.5 border-b border-gray-200 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-bold text-gray-900">
            {siteName}
            <span className="ml-2 text-sm font-normal text-gray-500">
              {format(fromTs, 'dd MMM')} – {format(toTs, 'dd MMM yyyy')}
            </span>
          </h3>
          <span className="text-xs text-gray-500">
            X = worked that day · X ½ = half day
            {showSiteInCell && ' · the letters in each box are the site'}
          </span>
        </div>

        {/* The legend. The short tag in a box is only readable because of this. */}
        {showSiteInCell && sheet.siteLegend.length > 0 && (
          <div className="px-4 py-2 border-b border-gray-200 bg-slate-50 flex flex-wrap gap-x-5 gap-y-1 text-xs">
            {sheet.siteLegend.map(l => (
              <span key={l.tag} className="text-gray-600">
                <strong className="text-navy-700">{l.tag}</strong> = {l.name}
              </span>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead className="bg-navy-700 text-white">
              <tr>
                <th className={headCell}>SL</th>
                <th className={headCell + ' text-left'}>NAME</th>
                <th className={headCell + ' text-left'}>CATEGORY</th>
                <DayHeaders />
                <th className={headCell}>Calculation</th>
                <th className={headCell + ' text-right'}>Amount</th>
                <th className={headCell + ' text-right'}>Paid</th>
                <th className={headCell + ' text-right'} title="For this week only - what each man is owed in total is on the Wages screen">Balance this week</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sheet.rows.length === 0 ? (
                <tr>
                  <td colSpan={dayCols + 7} className="p-8 text-center text-gray-500">
                    Nobody was marked present in these days, with these filters.
                  </td>
                </tr>
              ) : sheet.rows.map((r, i) => (
                <GridRow key={r.key} row={r} n={i + 1} mode="person" />
              ))}
            </tbody>
            {sheet.rows.length > 0 && (
              <tfoot className="bg-slate-100 font-bold text-gray-900">
                <tr>
                  <td className="px-3 py-2" colSpan={3}>Labour total — {fmtDays(sheet.totals.days)} days worked</td>
                  {sheet.days.map((d, i) => {
                    const men = sheet.rows.reduce((n, r) => n + (r.cells[i].worked ? 1 : 0), 0);
                    return (
                      <td key={d.key} className="px-2 py-2 text-center text-xs font-semibold text-gray-600">
                        {men > 0 ? men + (men === 1 ? ' man' : ' men') : '–'}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-right whitespace-nowrap">{inr(sheet.totals.labour)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{inr(sheet.totals.paid)}</td>
                  <td className="px-3 py-2 text-right text-orange-700 whitespace-nowrap">{weekBalanceText(sheet.totals.balance, inr)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* The dated lines under the client's own grid: "17-09-2026 5 kg binding
            wire + 10 plade — 650". His words, his date, never rolled up. */}
        {sheet.extras.length > 0 && (
          <div className="border-t border-gray-200">
            <table className="stack-table w-full text-sm">
              <tbody>
                <tr className="bg-slate-50">
                  <td className="px-4 py-1.5 font-semibold text-gray-700" colSpan={3}>
                    Other costs on these days — travel, food, materials, rent
                  </td>
                </tr>
                {sheet.extras.map(e => (
                  <tr key={e.id} className="border-t border-gray-100">
                    <td className="px-4 py-2 text-gray-900 whitespace-nowrap">{e.dateLabel}</td>
                    <td className="px-4 py-2 text-gray-900">
                      {e.reason}
                      <span className="text-xs text-gray-500">
                        {' '}· {e.who}{e.siteName ? ' · ' + e.siteName : ''}
                        {e.status === 'paid' ? '' : ' · still owed'}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right text-gray-900 whitespace-nowrap">{inr(e.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t border-gray-200 bg-slate-50/70">
                  <td className="px-4 py-1.5 font-medium text-gray-700" colSpan={2}>Other costs subtotal</td>
                  <td className="px-4 py-1.5 text-right font-semibold text-gray-900">{inr(sheet.totals.extras)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t-2 border-navy-200 bg-navy-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-gray-900">
            TOTAL — labour {inr(sheet.totals.labour)}
            {sheet.totals.extras > 0 && <> + other costs {inr(sheet.totals.extras)}</>}
          </span>
          <span className="text-xl font-bold text-gray-900">{inr(sheet.totals.grand)}</span>
        </div>
      </div>

      {/* The per-trade view of the same days: how many MEN of each line of work
          were on site each day. This is the client's own per-site summary. */}
      {sheet.categoryRows.length > 0 && (
        <details className="border border-gray-200 rounded-lg bg-white">
          <summary className="px-4 py-2 cursor-pointer text-sm font-medium text-gray-700">
            Summary by line of work — how many men each day
          </summary>
          <div className="overflow-x-auto border-t border-gray-200">
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-200 text-gray-700">
                <tr>
                  <th className={headCell}>SL</th>
                  <th className={headCell + ' text-left'}>NAME</th>
                  <th className={headCell + ' text-left'}>CATEGORY</th>
                  <DayHeaders />
                  <th className={headCell}>Calculation</th>
                  <th className={headCell + ' text-right'}>Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sheet.categoryRows.map((r, i) => (
                  <GridRow key={r.key} row={r} n={i + 1} mode="category" />
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {/* THE OWNER'S OTHER SHEET — one block per team, labour and other costs
          kept apart, each with its own subtotal. */}
      {groups.length > 0 && (
        <details className="border border-gray-200 rounded-lg bg-white" open>
          <summary className="px-4 py-2 cursor-pointer text-sm font-medium text-gray-700">
            Team by team — what each head is owed
          </summary>
          <div className="p-4 space-y-4 border-t border-gray-200">
            {groups.map(g => (
              <div key={g.key} className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2 bg-navy-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-gray-900">{g.title}</h3>
                  <span className="text-sm text-gray-700">
                    Total <strong className="text-gray-900">{inr(g.total)}</strong>
                    {g.owed > 0 && <span className="text-orange-700"> · {inr(g.owed)} still owed</span>}
                  </span>
                </div>

                <table className="w-full text-sm">
                  <tbody>
                    <tr className="bg-slate-50">
                      <td className="px-4 py-1.5 font-semibold text-gray-700" colSpan={2}>Labour</td>
                      <td className="px-4 py-1.5" />
                    </tr>
                    {g.labour.length === 0 ? (
                      <tr><td className="px-4 py-2 pl-8 text-gray-500" colSpan={3}>No days in this period</td></tr>
                    ) : g.labour.map((l, i) => (
                      <tr key={'l' + i} className="border-t border-gray-100">
                        <td className="px-4 py-2 pl-8 text-gray-900">{l.label}</td>
                        <td className="px-4 py-2 text-gray-500 text-xs">{l.detail}</td>
                        <td className="px-4 py-2 text-right text-gray-900 whitespace-nowrap">{inr(l.amount)}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-gray-200 bg-slate-50/70">
                      <td className="px-4 py-1.5 text-gray-700 font-medium" colSpan={2}>Labour subtotal</td>
                      <td className="px-4 py-1.5 text-right font-semibold text-gray-900">{inr(g.labourTotal)}</td>
                    </tr>

                    <tr className="bg-slate-50">
                      <td className="px-4 py-1.5 font-semibold text-gray-700" colSpan={2}>
                        Other costs — travel, food, materials, rent
                      </td>
                      <td className="px-4 py-1.5" />
                    </tr>
                    {g.other.length === 0 ? (
                      <tr><td className="px-4 py-2 pl-8 text-gray-500" colSpan={3}>None</td></tr>
                    ) : g.other.map((l, i) => (
                      <tr key={'o' + i} className="border-t border-gray-100">
                        <td className="px-4 py-2 pl-8 text-gray-900">{l.label}</td>
                        <td className="px-4 py-2 text-gray-500 text-xs">{l.detail}</td>
                        <td className="px-4 py-2 text-right text-gray-900 whitespace-nowrap">{inr(l.amount)}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-gray-200 bg-slate-50/70">
                      <td className="px-4 py-1.5 text-gray-700 font-medium" colSpan={2}>Other costs subtotal</td>
                      <td className="px-4 py-1.5 text-right font-semibold text-gray-900">{inr(g.otherTotal)}</td>
                    </tr>

                    <tr className="border-t-2 border-navy-200 bg-navy-50">
                      <td className="px-4 py-2 font-bold text-gray-900" colSpan={2}>
                        {g.title} — total for this period
                      </td>
                      <td className="px-4 py-2 text-right font-bold text-gray-900">{inr(g.total)}</td>
                    </tr>
                    <tr className="border-t border-gray-100 text-xs">
                      <td className="px-4 py-1.5 text-gray-500" colSpan={2}>Already paid</td>
                      <td className="px-4 py-1.5 text-right text-gray-700">{inr(g.paid)}</td>
                    </tr>
                    <tr className="text-xs">
                      <td className="px-4 py-1.5 text-gray-500" colSpan={2}>Still to pay</td>
                      <td className={`px-4 py-1.5 text-right font-semibold ${g.owed > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                        {weekBalanceText(g.owed, inr)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
