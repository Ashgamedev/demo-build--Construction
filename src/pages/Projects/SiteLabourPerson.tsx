/**
 * ONE MAN AT ONE SITE - every day he was marked there, what each day earned, and
 * whether it is paid (Ashwath, 26 Nov 2026: "click on ... a specific labour and see
 * how many days they have worked in this site, on which dates, and how much they
 * got paid for each day, and what's their total, and how much is unpaid and paid").
 *
 * Opened from the site's Labour tab. A day's paid status follows the one rule in
 * lib/siteLabour.ts: a payment booked to this site pays this site's oldest days
 * first; the rest pays his oldest days anywhere. So "Unpaid" here is his share of
 * what the wages screen says he is owed - the part that belongs to this site.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ExternalLink, Receipt } from 'lucide-react';
import { PageTitle, BarAction } from '../../ui';
import { useProjectStore } from '../../store/projectStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useAttendanceStore } from '../../store/attendanceStore';
import { useContractorStore } from '../../store/contractorStore';
import { useWorkforceCategoryStore, categoryLabel } from '../../store/workforceCategoryStore';
import { buildSiteLabour, dayPayments, type SiteLabourDay } from '../../lib/siteLabour';
import { dayEarnings, helperTotal } from '../../lib/ledger';
import { fractionLabel, isSplit, shareAt } from '../../lib/siteParts';
import { buildWageSplit, personSites } from '../../lib/wageSplit';
import { periodFromParams, periodRange, periodToParams, type Period } from '../../lib/period';
import { daysText, fmtDays, rupees } from '../../lib/labourFormat';
import { PeriodFilter } from '../../components/PeriodFilter';
import { PayPill } from '../../components/PayPill';
import { ExpenseModal } from '../Finance/ExpenseModal';

function Stat({ label, value, tone, testid }: { label: string; value: string; tone?: 'orange' | 'green'; testid?: string }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className={`mt-0.5 text-xl font-bold tabular-nums ${tone === 'orange' ? 'text-orange-700' : tone === 'green' ? 'text-green-700' : 'text-gray-900'}`} data-testid={testid}>{value}</div>
    </div>
  );
}

const statusTone = (s: string) => (s === 'Present' ? 'text-green-700' : s === 'Half-day' ? 'text-yellow-700' : 'text-red-700');

/** Why a split day's amount here is less than the day's pay: "⅓ of his day was at this site: ₹367 of ₹1,100". */
const splitNote = (r: SiteLabourDay['record'], projectId: string, here: number) =>
  `${fractionLabel(shareAt(r, projectId))} of his day was at this site: ${rupees(here)} of ${rupees(dayEarnings(r))}`;

/** Days grouped by month, newest month first, each with its own totals. */
function byMonth(days: SiteLabourDay[]) {
  const groups: { key: string; label: string; days: SiteLabourDay[] }[] = [];
  for (const d of days) {
    const key = format(d.record.date, 'yyyy-MM');
    let g = groups.find((x) => x.key === key);
    if (!g) { g = { key, label: format(d.record.date, 'MMMM yyyy'), days: [] }; groups.push(g); }
    g.days.push(d);
  }
  return groups;
}

export function SiteLabourPerson() {
  const { projectId = '', workforceId = '' } = useParams<{ projectId: string; workforceId: string }>();
  const [params, setParams] = useSearchParams();
  const period = periodFromParams(params);
  const setPeriod = (p: Period) => setParams(periodToParams(p, params), { replace: true });
  const [paying, setPaying] = useState(false);

  const { projects, subscribeProjects } = useProjectStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { records: attendance, wagePayments, subscribeByDateRange, subscribeWagePayments } = useAttendanceStore();
  const { allAssignments, subscribeAllAssignments } = useContractorStore();
  const { categories, subscribe: subscribeCategories } = useWorkforceCategoryStore();
  const ready = ![
    useAttendanceStore((s) => s.loading), useWorkforceStore((s) => s.loading),
    !useAttendanceStore((s) => s.wagePaymentsLoaded), !useContractorStore((s) => s.allAssignmentsLoaded),
  ].some(Boolean);

  useEffect(() => {
    const unsubs = [
      subscribeProjects(), subscribeWorkforce(), subscribeWagePayments(), subscribeAllAssignments(), subscribeCategories(),
      // Every site, every date: whether a day is paid depends on all his days.
      subscribeByDateRange(0, Date.now() + 86400000),
    ];
    return () => unsubs.forEach((u) => u());
  }, [subscribeProjects, subscribeWorkforce, subscribeWagePayments, subscribeAllAssignments, subscribeCategories, subscribeByDateRange]);

  const range = periodRange(period);
  const dayPay = useMemo(() => dayPayments({ workforce, attendance, wagePayments }), [workforce, attendance, wagePayments]);
  const labour = useMemo(
    () => buildSiteLabour({ projectId, workforce, attendance, assignments: allAssignments, dayPay, from: range.from, to: range.to }),
    [projectId, workforce, attendance, allAssignments, dayPay, range.from, range.to],
  );

  const project = projects.find((p) => p.id === projectId);
  const person = workforce.find((w) => w.id === workforceId);
  const row = labour.people.find((r) => r.workforceId === workforceId);
  const job = labour.jobs.find((r) => r.workforceId === workforceId);
  const back = (() => {
    const q = periodToParams(period, new URLSearchParams({ tab: 'labour' })).toString();
    return `/projects/${projectId}?${q}`;
  })();

  // Money that paid HIS DAYS AT THIS SITE, newest first (29 Nov 2026): each payment -
  // his own, or his share of one made through his head - pays his oldest days first,
  // and only the part that reached his days here is listed, with what it was out of.
  const payments = useMemo(() => {
    const split = buildWageSplit({ workforce, attendance, wagePayments, payBacks: [], dayPay });
    return wagePayments
      .filter((p) => !p.voided)
      .map((p) => {
        const mine = personSites(split.get(p.id), workforceId);
        const here = mine.filter((x) => x.projectId === projectId).reduce((t, x) => t + x.amount, 0);
        const all = mine.reduce((t, x) => t + x.amount, 0);
        return {
          id: p.id, date: p.date, amount: here,
          note: (p.isAdvance ? 'Advance' : '') + (all > here ? (p.isAdvance ? ' · ' : '') + 'of ₹' + all.toLocaleString('en-IN') + ' for his days at ' + mine.length + ' sites' : ''),
          via: p.workforceId !== workforceId ? p.workforceName : '',
        };
      })
      .filter((x) => x.amount > 0)
      .sort((a, b) => b.date - a.date);
  }, [workforce, attendance, wagePayments, dayPay, workforceId, projectId]);

  if (!project || !person) {
    return <><PageTitle title="Labour" backTo={back} /><div className="p-8 text-gray-500">{ready ? 'Not found.' : 'Loading…'}</div></>;
  }
  const trade = categoryLabel(categories, person.categoryId, person.trade);
  const contracts = allAssignments.filter((a) => a.projectId === projectId && a.workforceId === workforceId);
  const wageDays = row?.dayList || [];
  const jobDays = job?.dayList || [];

  return (
    <div className="space-y-4 pb-20" data-testid="site-labour-person">
      {/* ---- who, where: his name and Pay in the top bar; the site under it ---- */}
      <PageTitle
        title={person.name}
        subtitle={project.title + ' · Labour'}
        backTo={back}
        actions={<BarAction icon={Receipt} label="Pay" showLabel="always" onClick={() => setPaying(true)} data-testid="site-labour-pay" />}
      />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        <span>{[person.type, trade === '—' ? '' : trade].filter(Boolean).join(' · ')}</span>
        {person.phone && <><span aria-hidden="true">·</span><a href={'tel:' + person.phone} className="hover:text-accent-ink">{person.phone}</a></>}
      </div>

      {/* ---- totals for the dates picked ---- */}
      {!ready ? (
        <p className="py-6 text-center text-sm text-gray-400">Adding up…</p>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {job && !row ? (
            <>
              <Stat label="Days here" value={fmtDays(job.days)} testid="person-days" />
              <Stat label="Men brought" value={String(job.menDays)} />
              <Stat label="Contract" value={job.agreed ? rupees(job.agreed) : '—'} />
              <Stat label="Left to pay" value={rupees(job.left)} tone={job.left > 0 ? 'orange' : 'green'} testid="person-unpaid" />
            </>
          ) : (
            <>
              <Stat label="Days here" value={fmtDays((row?.days || 0) + (job?.days || 0))} testid="person-days" />
              <Stat label="Wages" value={rupees(row?.earned || 0)} testid="person-wages" />
              <Stat label="Paid" value={rupees(row?.paid || 0)} testid="person-paid" />
              <Stat label="Unpaid" value={rupees(row?.unpaid || 0)} tone={(row?.unpaid || 0) > 0 ? 'orange' : 'green'} testid="person-unpaid" />
            </>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <PeriodFilter value={period} onChange={setPeriod} />
      </div>

      {/* ---- every wage day ---- */}
      {ready && (wageDays.length > 0 || !job) && (
        <section className="bg-white rounded-lg border border-gray-200 overflow-hidden" data-testid="person-days-list">
          <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">Days at {project.title}</h3>
            <span className="text-sm text-gray-500">{wageDays.length}</span>
          </div>
          {wageDays.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-gray-500">No days here for these dates.</p>
          ) : (
            <>
              <table className="hidden sm:table w-full text-sm">
                <thead className="bg-slate-50 text-xs text-gray-500">
                  <tr>
                    <th className="pl-4 pr-3 py-2 text-left font-medium">Date</th>
                    <th className="px-3 py-2 text-left font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">Wage</th>
                    <th className="px-3 py-2 text-right font-medium">Overtime</th>
                    <th className="px-3 py-2 text-right font-medium">Helpers</th>
                    <th className="px-3 py-2 text-right font-medium">Day total</th>
                    <th className="pl-3 pr-4 py-2 text-right font-medium">Paid?</th>
                  </tr>
                </thead>
                <tbody>
                  {byMonth(wageDays).map((g) => {
                    const sum = g.days.reduce((s, d) => s + d.amount, 0);
                    const due = g.days.reduce((s, d) => s + d.unpaid, 0);
                    const n = g.days.reduce((s, d) => s + d.dayCount, 0);
                    return (
                      <Fragment key={g.key}>
                        <tr className="bg-slate-50 border-y border-gray-100">
                          <td colSpan={7} className="pl-4 pr-4 py-1.5 text-xs font-semibold text-gray-600">
                            {g.label} · {daysText(n)} · {rupees(sum)}{due > 0 && <span className="text-orange-700"> · {rupees(due)} unpaid</span>}
                          </td>
                        </tr>
                        {g.days.map((d) => {
                          const r = d.record;
                          const helpers = helperTotal(r);
                          return (
                            <tr key={r.id || r.date} className="border-b border-gray-50" data-testid={'person-day-' + format(r.date, 'yyyy-MM-dd')}>
                              <td className="pl-4 pr-3 py-2 whitespace-nowrap text-gray-900">{format(r.date, 'EEE d MMM')}</td>
                              <td className={`px-3 py-2 font-medium ${statusTone(r.status)}`}>
                                {r.status}
                                {isSplit(r) && <div className="text-xs font-normal text-gray-600">{splitNote(r, projectId, d.amount)}</div>}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">{r.wagesEarned ? rupees(r.wagesEarned) : <span className="text-gray-300">—</span>}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{r.overtimeAmount ? rupees(r.overtimeAmount) : <span className="text-gray-300">—</span>}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{helpers ? (r.unnamedHelpers?.count || 0) + ' · ' + rupees(helpers) : <span className="text-gray-300">—</span>}</td>
                              <td className="px-3 py-2 text-right tabular-nums font-semibold text-gray-900">{d.amount ? rupees(d.amount) : <span className="text-gray-300">—</span>}</td>
                              <td className="pl-3 pr-4 py-2 text-right"><PayPill amount={d.amount} unpaid={d.unpaid} /></td>
                            </tr>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 font-semibold text-gray-900 border-t border-gray-200">
                  <tr>
                    <td className="pl-4 pr-3 py-2" colSpan={5}>Total · {daysText(row?.days || 0)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupees(row?.earned || 0)}</td>
                    <td className={`pl-3 pr-4 py-2 text-right tabular-nums ${(row?.unpaid || 0) > 0 ? 'text-orange-700' : 'text-green-700'}`}>{(row?.unpaid || 0) > 0 ? rupees(row?.unpaid || 0) + ' unpaid' : 'All paid'}</td>
                  </tr>
                </tfoot>
              </table>

              <div className="sm:hidden">
                {byMonth(wageDays).map((g) => {
                  const sum = g.days.reduce((s, d) => s + d.amount, 0);
                  const due = g.days.reduce((s, d) => s + d.unpaid, 0);
                  return (
                    <div key={g.key}>
                      <div className="px-4 py-1.5 bg-slate-50 border-y border-gray-100 text-xs font-semibold text-gray-600">
                        {g.label} · {rupees(sum)}{due > 0 && <span className="text-orange-700"> · {rupees(due)} unpaid</span>}
                      </div>
                      <ul className="divide-y divide-gray-100">
                        {g.days.map((d) => {
                          const r = d.record;
                          const helpers = helperTotal(r);
                          const parts = [
                            r.wagesEarned ? rupees(r.wagesEarned) : '',
                            r.overtimeAmount ? rupees(r.overtimeAmount) + ' OT' : '',
                            helpers ? (r.unnamedHelpers?.count || 0) + ' helpers ' + rupees(helpers) : '',
                          ].filter(Boolean);
                          return (
                            <li key={r.id || r.date} className="flex items-center gap-3 px-4 py-2.5">
                              <div className="w-10 shrink-0 text-center leading-tight">
                                <div className="text-[11px] font-semibold uppercase text-gray-500">{format(r.date, 'EEE')}</div>
                                <div className="text-base font-bold text-gray-900">{format(r.date, 'd')}</div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm">
                                  <span className={`font-medium ${statusTone(r.status)}`}>{r.status}</span>
                                </div>
                                {parts.length > 1 && <div className="text-xs text-gray-500 truncate">{parts.join(' + ')}{isSplit(r) ? ' = ' + rupees(dayEarnings(r)) : ''}</div>}
                                {isSplit(r) && <div className="text-xs text-gray-600" data-testid="person-day-split">{splitNote(r, projectId, d.amount)}</div>}
                              </div>
                              <div className="text-right shrink-0 space-y-0.5">
                                <div className="font-semibold tabular-nums text-gray-900">{d.amount ? rupees(d.amount) : '—'}</div>
                                <PayPill amount={d.amount} unpaid={d.unpaid} />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
                <div className="flex justify-between px-4 py-2.5 bg-slate-50 border-t border-gray-200 text-sm font-semibold">
                  <span>Total · {daysText(row?.days || 0)} · {rupees(row?.earned || 0)}</span>
                  <span className={(row?.unpaid || 0) > 0 ? 'text-orange-700' : 'text-green-700'}>{(row?.unpaid || 0) > 0 ? rupees(row?.unpaid || 0) + ' unpaid' : 'All paid'}</span>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* ---- a contractor on a job price: who came, how many men; his money is the contract ---- */}
      {ready && job && (
        <section className="bg-white rounded-lg border border-gray-200 overflow-hidden" data-testid="person-job-days">
          <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">Days on the job</h3>
            <span className="text-sm text-gray-500">{daysText(job.days)}{job.menDays ? ' · ' + job.menDays + ' men' : ''}</span>
          </div>
          <ul className="divide-y divide-gray-100">
            {jobDays.map((d) => (
              <li key={d.record.id || d.record.date} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="w-24 sm:w-32 shrink-0 text-gray-900">{format(d.record.date, 'EEE d MMM')}</span>
                <span className={`flex-1 font-medium ${statusTone(d.record.status)}`}>{d.record.status}</span>
                <span className="shrink-0 text-gray-600 tabular-nums">{d.record.status !== 'Absent' && d.record.menCount ? d.record.menCount + ' men' : ''}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---- the contract(s) here ---- */}
      {ready && contracts.length > 0 && (
        <section className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200"><h3 className="font-semibold text-gray-900">Contract at {project.title}</h3></div>
          <ul className="divide-y divide-gray-100">
            {contracts.map((c) => (
              <li key={c.id}>
                <Link to={`/projects/${projectId}/contractors/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 text-sm">
                  <span className="min-w-0 flex-1 truncate text-gray-900">{c.assignedScope || 'Contract'}</span>
                  <span className="shrink-0 tabular-nums text-gray-600">{rupees(c.totalPaid || 0)} of {rupees(c.agreedValue || 0)}</span>
                  <ExternalLink className="w-4 h-4 text-gray-300 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---- money handed to him (all sites - his wages are one balance) ---- */}
      {ready && row && (
        <section className="bg-white rounded-lg border border-gray-200 overflow-hidden" data-testid="person-payments">
          <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-900">Paid for his days here</h3>
            <Link to={`/workforce/${person.id}`} className="text-sm font-medium text-navy-700 hover:underline whitespace-nowrap">All sites</Link>
          </div>
          {payments.length === 0 ? (
            <p className="px-4 py-5 text-center text-sm text-gray-500">Nothing paid yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {payments.slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="w-24 sm:w-32 shrink-0 text-gray-900">{format(p.date, 'd MMM yyyy')}</span>
                  <span className="min-w-0 flex-1 truncate text-gray-500">
                    {[p.note, p.via ? 'through ' + p.via : ''].filter(Boolean).join(' · ')}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-gray-900">{rupees(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {payments.length > 5 && (
            <Link to={`/workforce/${person.id}`} className="block border-t border-gray-200 py-2.5 text-center text-sm font-medium text-navy-700 hover:bg-slate-50">
              View full list ({payments.length})
            </Link>
          )}
        </section>
      )}

      {paying && (
        <ExpenseModal
          defaultPayeeId={person.id}
          defaultPayeeName={person.name}
          defaultProjectId={projectId}
          onClose={() => setPaying(false)}
        />
      )}
    </div>
  );
}
