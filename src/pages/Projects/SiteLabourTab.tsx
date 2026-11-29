/**
 * LABOUR - the site's attendance register, read as rows and columns.
 *
 * Ashwath, 26 Nov 2026, from his client: people are no longer put on a site;
 * the attendance marked against the site IS the record. This tab shows it:
 * everyone who worked here with their days, wages, paid and unpaid; contractors
 * on a job price with their days, men and contract; or the same records date by
 * date. Tapping a man opens his page for this site (SiteLabourPerson) with every
 * day and whether it is paid.
 *
 * Every figure comes from lib/siteLabour.ts - nothing is added up here. "Unpaid"
 * is the same figure as "Wages owed" under Still to pay on the Overview.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ClipboardList, Search } from 'lucide-react';
import type { AttendanceRecord, ContractorAssignment, Project, Workforce } from '../../types';
import { buildSiteLabour, type DayPay, type SiteJobRow, type SiteLabourDate, type SiteLabourRow } from '../../lib/siteLabour';
import { periodFromParams, periodRange, periodToParams, type Period } from '../../lib/period';
import { daysText, fmtDays, rupees } from '../../lib/labourFormat';
import { PeriodFilter } from '../../components/PeriodFilter';
import { PayPill } from '../../components/PayPill';
import { useWorkforceCategoryStore, categoryLabel } from '../../store/workforceCategoryStore';
import { isAtSite } from '../../lib/siteParts';

interface Props {
  ready: boolean;
  project: Project;
  workforce: Workforce[];
  /** ALL attendance - a day's paid status depends on every site the man worked at. */
  attendance: AttendanceRecord[];
  assignments: ContractorAssignment[];
  dayPay: Map<string, DayPay>;
}

type SortKey = 'name' | 'days' | 'earned' | 'unpaid' | 'last';
const DATE_PAGE = 14;

function Stat({ label, value, sub, tone, testid }: { label: string; value: string; sub?: string; tone?: 'orange' | 'green'; testid?: string }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className={`mt-0.5 text-xl font-bold tabular-nums ${tone === 'orange' ? 'text-orange-700' : tone === 'green' ? 'text-green-700' : 'text-gray-900'}`} data-testid={testid}>
        {value}
      </div>
      {sub && <div className="text-xs text-gray-500 mt-0.5">{sub}</div>}
    </div>
  );
}

export function SiteLabourTab({ ready, project, workforce, attendance, assignments, dayPay }: Props) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const period = periodFromParams(params);
  const view: 'person' | 'date' = params.get('by') === 'date' ? 'date' : 'person';
  const [type, setType] = useState('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'last', dir: -1 });
  const [openDate, setOpenDate] = useState<number | null>(null);
  const [dateLimit, setDateLimit] = useState(DATE_PAGE);
  const { categories, subscribe: subscribeCategories } = useWorkforceCategoryStore();
  useEffect(() => subscribeCategories(), [subscribeCategories]);

  const setPeriod = (p: Period) => { setParams(periodToParams(p, params), { replace: true }); setDateLimit(DATE_PAGE); };
  const setView = (v: 'person' | 'date') => {
    const next = new URLSearchParams(params);
    if (v === 'date') next.set('by', 'date'); else next.delete('by');
    setParams(next, { replace: true });
  };

  const range = periodRange(period);
  const labour = useMemo(
    () => buildSiteLabour({ projectId: project.id, workforce, attendance, assignments, dayPay, from: range.from, to: range.to }),
    [project.id, workforce, attendance, assignments, dayPay, range.from, range.to],
  );

  // Who the filters keep.
  const typeOf = useMemo(() => new Map(workforce.map((w) => [w.id, w.type])), [workforce]);
  const needle = search.trim().toLowerCase();
  const keep = (id: string, name: string) =>
    (type === 'All' || typeOf.get(id) === type) && (!needle || name.toLowerCase().includes(needle));
  const types = [...new Set([...labour.people, ...labour.jobs].map((r) => r.type).filter(Boolean))] as string[];

  const sortVal = (r: SiteLabourRow | SiteJobRow, key: SortKey): number | string =>
    key === 'name' ? r.name.toLowerCase()
      : key === 'days' ? r.days
        : key === 'earned' ? ('earned' in r ? r.earned : r.agreed)
          : key === 'unpaid' ? ('unpaid' in r ? r.unpaid : r.left)
            : r.lastWorked;
  const sorted = <T extends SiteLabourRow | SiteJobRow>(rows: T[]) =>
    [...rows].sort((a, b) => {
      const x = sortVal(a, sort.key);
      const y = sortVal(b, sort.key);
      // Equal values stay A to Z whichever way the column is sorted.
      return x < y ? -sort.dir : x > y ? sort.dir : a.name.localeCompare(b.name);
    });
  const people = sorted(labour.people.filter((r) => keep(r.workforceId, r.name)));
  const jobs = sorted(labour.jobs.filter((r) => keep(r.workforceId, r.name)));

  const totals = {
    people: new Set([...people, ...jobs].map((r) => r.workforceId)).size,
    days: people.reduce((s, r) => s + r.days, 0) + jobs.reduce((s, r) => s + r.days, 0),
    earned: people.reduce((s, r) => s + r.earned, 0),
    paid: people.reduce((s, r) => s + r.paid, 0),
    unpaid: people.reduce((s, r) => s + r.unpaid, 0),
    men: jobs.reduce((s, r) => s + r.menDays, 0),
  };

  // The register, date by date, with the same filters applied to who is counted.
  const dates: SiteLabourDate[] = labour.dates
    .map((d) => {
      const entries = d.entries.filter((e) => keep(e.workforceId, e.name));
      return {
        ...d,
        entries,
        present: entries.filter((e) => e.status === 'Present').length,
        half: entries.filter((e) => e.status === 'Half-day').length,
        absent: entries.filter((e) => e.status === 'Absent').length,
        men: entries.reduce((s, e) => s + (e.status !== 'Absent' && e.paidByJob ? e.menCount : 0), 0),
        wages: entries.reduce((s, e) => s + e.amount, 0),
        unpaid: entries.reduce((s, e) => s + e.unpaid, 0),
      };
    })
    .filter((d) => d.entries.length > 0);

  const personHref = (workforceId: string) => {
    const q = periodToParams(period, new URLSearchParams()).toString();
    return `/projects/${project.id}/labour/${workforceId}${q ? '?' + q : ''}`;
  };
  const trade = (r: { type?: string; categoryId?: string; trade?: string }) => {
    const t = categoryLabel(categories, r.categoryId, r.trade);
    return [r.type, t === '—' ? '' : t].filter(Boolean).join(' · ');
  };

  if (!ready) {
    return <p className="py-10 text-center text-sm text-gray-400" data-testid="site-labour-loading">Adding up…</p>;
  }

  const nothingAtAll = !attendance.some((a) => isAtSite(a, project.id));
  if (nothingAtAll) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-8 text-center" data-testid="site-labour-tab">
        <ClipboardList className="w-10 h-10 text-gray-300 mx-auto" />
        <p className="mt-2 font-semibold text-gray-900">No attendance at this site yet</p>
        <Link to={`/attendance?site=${project.id}`} className="mt-2 inline-block text-sm font-medium text-navy-700 underline">Mark attendance for {project.title}</Link>
      </div>
    );
  }

  const sortTh = (k: SortKey, label: string, align: 'left' | 'right' = 'right') => (
    <th className={`px-3 py-2 font-medium ${align === 'left' ? 'text-left pl-4' : 'text-right'}`} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : k === 'name' ? 1 : -1 }))}
        className={`inline-flex items-center gap-1 hover:text-gray-900 ${sort.key === k ? 'text-gray-900' : ''}`}
      >
        {label}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
      </button>
    </th>
  );

  return (
    <div className="space-y-4" data-testid="site-labour-tab">
      {/* ---- the figures, for whatever the filters keep ---- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="People" value={String(totals.people)} testid="site-labour-people" />
        <Stat label="Days worked" value={fmtDays(totals.days)} sub={totals.men ? '+ ' + totals.men + ' men with contractors' : undefined} testid="site-labour-days" />
        <Stat label="Wages" value={rupees(totals.earned)} sub={rupees(totals.paid) + ' paid'} testid="site-labour-wages" />
        <Stat label="Unpaid" value={rupees(totals.unpaid)} tone={totals.unpaid > 0 ? 'orange' : 'green'} testid="site-labour-unpaid" />
      </div>

      {/* ---- view, filters ---- */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg sm:w-64 shrink-0" role="tablist" aria-label="Show">
            {([['person', 'By person'], ['date', 'By date']] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={view === k}
                onClick={() => setView(k)}
                data-testid={'site-labour-by-' + k}
                className={`rounded-md py-1.5 text-sm font-semibold ${view === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-2 sm:ml-auto min-w-0">
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Type" className="border border-gray-300 rounded-lg px-2.5 py-2 text-sm bg-white min-w-0" data-testid="site-labour-type">
              <option value="All">Everyone</option>
              {types.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <div className="relative flex-1 sm:w-52 min-w-0">
              <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name" aria-label="Search by name" className="w-full border border-gray-300 rounded-lg pl-8 pr-2.5 py-2 text-sm" data-testid="site-labour-search" />
            </div>
          </div>
        </div>
        <PeriodFilter value={period} onChange={setPeriod} />
      </div>

      {view === 'person' ? (
        <>
          {/* ---- paid by the day ---- */}
          <section className="bg-white rounded-lg border border-gray-200 overflow-hidden" data-testid="site-labour-daily">
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
              <h3 className="font-semibold text-gray-900">Paid by the day</h3>
              <span className="text-sm text-gray-500">{people.length}</span>
            </div>
            {people.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-gray-500">Nobody for these dates.</p>
            ) : (
              <>
                <table className="hidden sm:table w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-gray-500">
                    <tr>
                      {sortTh('name', 'Name', 'left')}
                      {sortTh('days', 'Days')}
                      {sortTh('earned', 'Wages')}
                      <th className="px-3 py-2 font-medium text-right">Paid</th>
                      {sortTh('unpaid', 'Unpaid')}
                      {sortTh('last', 'Last day')}
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {people.map((r) => (
                      <tr key={r.workforceId} onClick={() => navigate(personHref(r.workforceId))} className="cursor-pointer hover:bg-slate-50" data-testid={'site-labour-row-' + r.workforceId}>
                        <td className="pl-4 pr-3 py-2.5">
                          <Link to={personHref(r.workforceId)} onClick={(e) => e.stopPropagation()} className="font-medium text-gray-900 hover:text-navy-700">{r.name}</Link>
                          <div className="text-xs text-gray-500">{trade(r)}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmtDays(r.days)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-medium text-gray-900">{rupees(r.earned)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-gray-600">{rupees(r.paid)}</td>
                        <td className={`px-3 py-2.5 text-right tabular-nums font-semibold ${r.unpaid > 0 ? 'text-orange-700' : 'text-green-700'}`}>{r.unpaid > 0 ? rupees(r.unpaid) : 'Paid'}</td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-gray-600">{r.lastWorked ? format(r.lastWorked, 'd MMM') : '—'}</td>
                        <td className="pr-3 text-gray-300"><ChevronRight className="w-4 h-4" /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 font-semibold text-gray-900 border-t border-gray-200">
                    <tr>
                      <td className="pl-4 pr-3 py-2">Total</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmtDays(people.reduce((s, r) => s + r.days, 0))}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{rupees(totals.earned)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{rupees(totals.paid)}</td>
                      <td className={`px-3 py-2 text-right tabular-nums ${totals.unpaid > 0 ? 'text-orange-700' : 'text-green-700'}`}>{rupees(totals.unpaid)}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
                <ul className="sm:hidden divide-y divide-gray-100">
                  {people.map((r) => (
                    <li key={r.workforceId}>
                      <Link to={personHref(r.workforceId)} className="flex items-center gap-3 px-4 py-3 active:bg-slate-50" data-testid={'site-labour-card-' + r.workforceId}>
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-gray-900 truncate">{r.name}</div>
                          <div className="text-sm text-gray-500 truncate">{daysText(r.days)} · {rupees(r.earned)}{r.lastWorked ? ' · ' + format(r.lastWorked, 'd MMM') : ''}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`font-semibold tabular-nums ${r.unpaid > 0 ? 'text-orange-700' : 'text-green-700'}`}>{r.unpaid > 0 ? rupees(r.unpaid) : 'Paid'}</div>
                          {r.unpaid > 0 && <div className="text-xs text-gray-500">unpaid</div>}
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
                      </Link>
                    </li>
                  ))}
                  <li className="flex justify-between px-4 py-2.5 bg-slate-50 text-sm font-semibold">
                    <span>Total · {daysText(people.reduce((s, r) => s + r.days, 0))} · {rupees(totals.earned)}</span>
                    <span className={totals.unpaid > 0 ? 'text-orange-700' : 'text-green-700'}>{rupees(totals.unpaid)}</span>
                  </li>
                </ul>
              </>
            )}
          </section>

          {/* ---- paid by the job ---- */}
          {jobs.length > 0 && (
            <section className="bg-white rounded-lg border border-gray-200 overflow-hidden" data-testid="site-labour-jobs">
              <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-semibold text-gray-900">Paid by the job</h3>
                <span className="text-sm text-gray-500">{jobs.length}</span>
              </div>
              <table className="hidden sm:table w-full text-sm">
                <thead className="bg-slate-50 text-xs text-gray-500">
                  <tr>
                    {sortTh('name', 'Name', 'left')}
                    {sortTh('days', 'Days')}
                    <th className="px-3 py-2 font-medium text-right">Men</th>
                    {sortTh('earned', 'Contract')}
                    <th className="px-3 py-2 font-medium text-right">Paid</th>
                    {sortTh('unpaid', 'Left')}
                    {sortTh('last', 'Last day')}
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {jobs.map((r) => (
                    <tr key={r.workforceId} onClick={() => navigate(personHref(r.workforceId))} className="cursor-pointer hover:bg-slate-50" data-testid={'site-labour-job-' + r.workforceId}>
                      <td className="pl-4 pr-3 py-2.5">
                        <Link to={personHref(r.workforceId)} onClick={(e) => e.stopPropagation()} className="font-medium text-gray-900 hover:text-navy-700">{r.name}</Link>
                        <div className="text-xs text-gray-500">{trade(r)}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{fmtDays(r.days)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{r.menDays}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium text-gray-900">{r.agreed ? rupees(r.agreed) : '—'}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-gray-600">{rupees(r.paid)}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums font-semibold ${r.left > 0 ? 'text-orange-700' : 'text-green-700'}`}>{r.left > 0 ? rupees(r.left) : r.agreed ? 'Paid' : '—'}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-gray-600">{r.lastWorked ? format(r.lastWorked, 'd MMM') : '—'}</td>
                      <td className="pr-3 text-gray-300"><ChevronRight className="w-4 h-4" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="sm:hidden divide-y divide-gray-100">
                {jobs.map((r) => (
                  <li key={r.workforceId}>
                    <Link to={personHref(r.workforceId)} className="flex items-center gap-3 px-4 py-3 active:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-gray-900 truncate">{r.name}</div>
                        <div className="text-sm text-gray-500 truncate">{[daysText(r.days), r.menDays ? r.menDays + ' men' : '', r.agreed ? rupees(r.agreed) : ''].filter(Boolean).join(' · ')}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`font-semibold tabular-nums ${r.left > 0 ? 'text-orange-700' : 'text-green-700'}`}>{r.left > 0 ? rupees(r.left) : r.agreed ? 'Paid' : '—'}</div>
                        {r.left > 0 && <div className="text-xs text-gray-500">left</div>}
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        /* ---- the register, date by date ---- */
        <section className="bg-white rounded-lg border border-gray-200 overflow-hidden" data-testid="site-labour-dates">
          {dates.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-gray-500">Nothing for these dates.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {dates.slice(0, dateLimit).map((d) => {
                const isOpen = openDate === d.date;
                return (
                  <li key={d.date}>
                    <button
                      type="button"
                      onClick={() => setOpenDate(isOpen ? null : d.date)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
                      data-testid={'site-labour-date-' + format(d.date, 'yyyy-MM-dd')}
                    >
                      <div className="w-12 shrink-0 text-center leading-tight">
                        <div className="text-[11px] font-semibold uppercase text-gray-500">{format(d.date, 'EEE')}</div>
                        <div className="text-lg font-bold text-gray-900">{format(d.date, 'd')}</div>
                        <div className="text-[11px] text-gray-500">{format(d.date, 'MMM')}</div>
                      </div>
                      <div className="min-w-0 flex-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
                        {d.present > 0 && <span><strong className="text-green-700">{d.present}</strong> present</span>}
                        {d.half > 0 && <span><strong className="text-yellow-700">{d.half}</strong> half day</span>}
                        {d.absent > 0 && <span><strong className="text-red-700">{d.absent}</strong> absent</span>}
                        {d.men > 0 && <span className="text-gray-600">+{d.men} men</span>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-semibold tabular-nums text-gray-900">{rupees(d.wages)}</div>
                        {d.unpaid > 0 && <div className="text-xs text-orange-700 tabular-nums">{rupees(d.unpaid)} unpaid</div>}
                      </div>
                      {isOpen ? <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />}
                    </button>
                    {isOpen && (
                      <ul className="bg-slate-50 border-t border-gray-100 divide-y divide-gray-100">
                        {d.entries.map((e) => (
                          <li key={e.workforceId}>
                            <Link to={personHref(e.workforceId)} className="flex items-center gap-3 pl-[4.75rem] pr-4 py-2 text-sm hover:bg-slate-100">
                              <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{e.name}</span>
                              <span className={`shrink-0 text-xs font-medium ${e.status === 'Present' ? 'text-green-700' : e.status === 'Half-day' ? 'text-yellow-700' : 'text-red-700'}`}>
                                {e.status}{e.paidByJob && e.menCount && e.status !== 'Absent' ? ' · ' + e.menCount + ' men' : ''}
                              </span>
                              <span className="shrink-0 w-20 text-right tabular-nums text-gray-700">{e.paidByJob ? 'job' : e.amount ? rupees(e.amount) : '—'}</span>
                              <span className="shrink-0 w-[4.5rem] text-right">{!e.paidByJob && <PayPill amount={e.amount} unpaid={e.unpaid} />}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {dates.length > dateLimit && (
            <button type="button" onClick={() => setDateLimit((n) => n + DATE_PAGE)} className="w-full border-t border-gray-200 py-3 text-sm font-medium text-navy-700 hover:bg-slate-50" data-testid="site-labour-more-dates">
              Show {Math.min(DATE_PAGE, dates.length - dateLimit)} more days
            </button>
          )}
        </section>
      )}
    </div>
  );
}
