/**
 * THE WEEK'S LABOUR, AS A GRID — the client's own sheet, on screen.
 *
 * A column per day, the site inside each box, the arithmetic written out, and a
 * per-site split under each name. Every figure comes from ONE `buildLabourSheet`
 * call, so no two panels on this page can disagree.
 *
 * Ported from JB Builders (_core/UPGRADES.md entries 2 and 3). M P Industries has
 * no team heads and no unnamed helpers (taken from Jimmy Builders' adaptation,
 * 13 Oct 2026), so the helper rows and the team blocks
 * are left out and the grid, the calculation column, the per-site split and the
 * readability work are what is here.
 */
import { useEffect, useMemo, useState } from 'react';
import { format, startOfWeek, endOfWeek, addDays } from 'date-fns';
import { ChevronLeft, ChevronRight, Download, Loader2, Printer, Users } from 'lucide-react';
import { useAttendanceStore } from '../../store/attendanceStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useProjectStore } from '../../store/projectStore';
import { buildLabourSheet, weekBalanceText, type LabourSheetRow } from '../../lib/labourSheet';
import { buildLabourPdf, labourPdfName } from '../../lib/labourPdf';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { DEFAULT_COMPANY_NAME } from '../../lib/companyDefaults';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export function LabourWeek() {
  const { records, wagePayments, loading, subscribeByDateRange, subscribeWagePayments } = useAttendanceStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { settings, fetchSettings } = useCompanySettingsStore();

  // Sunday to Saturday - Deepthi settles up on Saturday (Ashwath, 19 Oct 2026).
  // The Wages screen uses the same week, so the two never show different weeks.
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 0 }).getTime());
  const [siteId, setSiteId] = useState('');
  const from = weekStart;
  const to = endOfWeek(weekStart, { weekStartsOn: 0 }).getTime();

  useEffect(() => {
    const unsubs = [subscribeWorkforce(), subscribeProjects(), subscribeWagePayments()];
    return () => unsubs.forEach(u => typeof u === 'function' && u());
  }, [subscribeWorkforce, subscribeProjects, subscribeWagePayments]);

  // The letterhead on the printout comes from Company Settings.
  useEffect(() => { void fetchSettings(); }, [fetchSettings]);

  useEffect(() => subscribeByDateRange(from, to), [from, to, subscribeByDateRange]);

  const sheet = useMemo(
    () => buildLabourSheet({
      from, to, workforce, records, wagePayments, projects,
      siteId: siteId || undefined,
    }),
    [from, to, workforce, records, wagePayments, projects, siteId],
  );

  const sitesUsed = useMemo(() => {
    const ids = new Set(records.filter(r => r.date >= from && r.date <= to).map(r => r.projectId).filter(Boolean) as string[]);
    return projects.filter(p => ids.has(p.id));
  }, [records, projects, from, to]);

  if (loading && sheet.rows.length === 0) {
    return <div className="flex justify-center items-center h-64"><Loader2 className="w-8 h-8 animate-spin text-blue-600" /></div>;
  }

  /** The printout — landscape, because seven days plus the money does not fit portrait. */
  const downloadPdf = () => {
    const company = settings?.name || DEFAULT_COMPANY_NAME;
    const doc = buildLabourPdf({
      companyName: company,
      companyAddress: settings?.address,
      companyPhone: settings?.mobileNumbers,
      siteName: siteId ? (projects.find(p => p.id === siteId)?.title || 'Site') : 'All sites',
      // With one site chosen the tag in every box is noise; the heading says it.
      showSiteInCell: !siteId,
      sheet,
    });
    doc.save(labourPdfName(company, from, to));
  };

  /** An idle day gets a narrow column; the busy ones share what is left. */
  const dayWidth = (worked: boolean) => (worked ? undefined : '34px');

  const cellBox = (row: LabourSheetRow, i: number) => {
    const c = row.cells[i];
    if (!c.worked) return <span className="text-gray-300">—</span>;
    return (
      <div className="leading-tight">
        <div className="font-semibold text-gray-900">
          {c.units === 0.5 ? 'X ½' : 'X'}
          {c.siteTag && <span className="ml-1 text-[10px] font-medium text-gray-500">{c.siteTag}</span>}
        </div>
        {c.amount > 0 && <div className="text-[11px] text-gray-600 tabular-nums">{c.amount.toLocaleString('en-IN')}</div>}
        {c.overtime > 0 && <div className="text-[10px] text-amber-700 tabular-nums">+{c.overtime.toLocaleString('en-IN')} OT</div>}
        {c.advance > 0 && <div className="text-[10px] text-blue-700 tabular-nums">adv {c.advance.toLocaleString('en-IN')}</div>}
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-20">
      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 flex flex-wrap items-center gap-3 justify-between print:hidden">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Labour — the week</h2>
          <p className="text-sm text-gray-500">Every man, every day, with the site and the sum written out</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setWeekStart(addDays(weekStart, -7).getTime())} className="p-2 border border-gray-300 rounded-md hover:bg-gray-50" title="Previous week">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium text-gray-700 whitespace-nowrap">
            {format(from, 'dd MMM')} – {format(to, 'dd MMM yyyy')}
          </span>
          <button onClick={() => setWeekStart(addDays(weekStart, 7).getTime())} className="p-2 border border-gray-300 rounded-md hover:bg-gray-50" title="Next week">
            <ChevronRight className="w-4 h-4" />
          </button>
          <select value={siteId} onChange={e => setSiteId(e.target.value)} className="border border-gray-300 rounded-md p-2 text-sm">
            <option value="">All sites</option>
            {sitesUsed.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50">
            <Printer className="w-4 h-4" /> Print
          </button>
          <button
            onClick={downloadPdf}
            disabled={sheet.rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-brand-600 text-white rounded-md text-sm font-medium hover:bg-brand-900 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Men on site" value={String(sheet.totals.men)} />
        <Stat label="Days worked" value={String(sheet.totals.days)} />
        <Stat label="Labour this week" value={inr(sheet.totals.labour + sheet.totals.overtime)} tone="text-gray-900" />
        <Stat label="Balance this week" value={weekBalanceText(sheet.totals.balance, inr)} tone={sheet.totals.balance > 0 ? 'text-orange-600' : 'text-green-600'} />
      </div>

      {sheet.rows.length === 0 ? (
        <div className="bg-white p-10 rounded-lg shadow-sm border border-gray-200 text-center text-gray-500">
          Nobody was marked present in this week{siteId ? ' at this site' : ''}.
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] uppercase tracking-wide text-gray-500">
                <th className="px-2 py-2 text-left w-8">#</th>
                <th className="px-2 py-2 text-left">Name</th>
                <th className="px-2 py-2 text-left">Category</th>
                {sheet.days.map(d => (
                  <th key={d.key} style={{ width: dayWidth(d.worked) }}
                    className={`px-1.5 py-2 text-center ${d.isSunday ? 'bg-amber-50/70' : ''}`}>
                    <div className="text-gray-700">{d.dateLabel}</div>
                    <div className="text-[10px]">{d.dayName}</div>
                  </th>
                ))}
                <th className="px-2 py-2 text-left">Calculation</th>
                <th className="px-2 py-2 text-right">Amount</th>
                <th className="px-2 py-2 text-right">Paid</th>
                <th className="px-2 py-2 text-right" title="For this week only - what each man is owed in total is on the Wages screen">Balance this week</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sheet.rows.map((r, n) => (
                <tr key={r.key} className="align-top">
                  <td className="px-2 py-2 text-gray-400 tabular-nums">{n + 1}</td>
                  <td className="px-2 py-2">
                    <div className="font-semibold text-gray-900">{r.name}</div>
                    {r.bySite.length > 1 && (
                      <div className="text-[11px] text-gray-500 leading-tight mt-0.5">
                        {r.bySite.map(s => (
                          <div key={s.name}>{s.tag} {s.days} {s.days === 1 ? 'day' : 'days'} · {inr(s.amount)}</div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-gray-600">{r.category}</td>
                  {sheet.days.map((d, i) => (
                    <td key={d.key} className={`px-1.5 py-2 text-center ${d.isSunday ? 'bg-amber-50/40' : ''}`}>
                      {cellBox(r, i)}
                    </td>
                  ))}
                  <td className="px-2 py-2 text-gray-700 whitespace-nowrap tabular-nums">{r.calculation}</td>
                  <td className="px-2 py-2 text-right font-semibold text-gray-900 tabular-nums">
                    {inr(r.amount + r.overtime)}
                    {r.unrated && <div className="text-[10px] text-amber-700 font-normal">a day has no amount</div>}
                  </td>
                  <td className="px-2 py-2 text-right text-gray-500 tabular-nums">{r.paid ? inr(r.paid) : '—'}</td>
                  <td className={`px-2 py-2 text-right font-semibold tabular-nums ${r.balance > 0 ? 'text-orange-600' : 'text-green-700'}`}>
                    {weekBalanceText(r.balance, inr)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 font-semibold text-gray-900">
              <tr>
                <td className="px-2 py-3" colSpan={3 + sheet.days.length}>
                  TOTAL — {sheet.totals.men} {sheet.totals.men === 1 ? 'man' : 'men'}, {sheet.totals.days} days
                </td>
                <td className="px-2 py-3 text-right tabular-nums">{inr(sheet.totals.labour + sheet.totals.overtime)}</td>
                <td className="px-2 py-3 text-right tabular-nums">{inr(sheet.totals.paid)}</td>
                <td className="px-2 py-3 text-right tabular-nums text-orange-700">{weekBalanceText(sheet.totals.balance, inr)}</td>
              </tr>
            </tfoot>
          </table>

          {sheet.siteLegend.length > 0 && (
            <div className="px-3 py-2 border-t border-gray-200 text-[11px] text-gray-500 flex flex-wrap gap-x-4 gap-y-1">
              <span className="font-medium text-gray-600">Sites:</span>
              {sheet.siteLegend.map(s => <span key={s.tag}><strong className="text-gray-700">{s.tag}</strong> = {s.name}</span>)}
              <span className="ml-auto">X = a full day · X ½ = a half day · adv = cash given that day</span>
            </div>
          )}
        </div>
      )}

      {sheet.trades.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
          <div className="px-3 py-2 border-b border-gray-200 flex items-center gap-2">
            <Users className="w-4 h-4 text-gray-500" />
            <h3 className="font-semibold text-gray-900">By line of work</h3>
            <span className="text-xs text-gray-500">each box is how many men of that trade were on site that day</span>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-[11px] uppercase tracking-wide text-gray-500">
                <th className="px-2 py-2 text-left">Category</th>
                {sheet.days.map(d => (
                  <th key={d.key} style={{ width: dayWidth(d.worked) }} className={`px-1.5 py-2 text-center ${d.isSunday ? 'bg-amber-50/70' : ''}`}>
                    {d.dateLabel}
                  </th>
                ))}
                <th className="px-2 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sheet.trades.map(t => (
                <tr key={t.key}>
                  <td className="px-2 py-2 font-medium text-gray-900">{t.name}</td>
                  {t.cells.map((c, i) => (
                    <td key={i} className={`px-1.5 py-2 text-center tabular-nums ${sheet.days[i].isSunday ? 'bg-amber-50/40' : ''}`}>
                      {c.worked ? c.units : <span className="text-gray-300">—</span>}
                    </td>
                  ))}
                  <td className="px-2 py-2 text-right font-semibold tabular-nums">{inr(t.amount + t.overtime)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone = 'text-gray-900' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200">
      <p className="text-[11px] text-gray-500 font-medium uppercase tracking-wider">{label}</p>
      <p className={`text-xl font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
