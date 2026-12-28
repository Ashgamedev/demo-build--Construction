import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAttendanceStore } from '../../store/attendanceStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useBillStore } from '../../store/billStore';
import { useContractorStore } from '../../store/contractorStore';
import { useVendorStore } from '../../store/vendorStore';
import { useSupervisorStore } from '../../store/supervisorStore';
import { usePayBackStore } from '../../store/payBackStore';
import { useProjectStore } from '../../store/projectStore';
import { useSiteFilterStore, matchesSite } from '../../store/siteFilterStore';
import { daysWithNoSite } from '../../lib/attendanceList';
import { SiteFilter } from '../../components/SiteFilter';
import { useCurrentSiteName } from '../../lib/siteName';
import {
  HardHat, ShoppingCart, Briefcase, AlertTriangle, ChevronRight,
  Loader2, CalendarClock, CheckCircle2, Wallet, ChevronDown
} from 'lucide-react';
import { format, isBefore, startOfDay, addDays } from 'date-fns';
import {
  buildWageBalances, totalWagesOwed, openPayBacks,
  buildAdvanceAccountability, totalUnaccountedAdvances,
} from '../../lib/ledger';
import { buildTeams, peopleInTeams } from '../../lib/teams';
import { PersonBreakdown } from '../Attendance/PersonBreakdown';
import { PageTitle } from '../../ui';

/**
 * The Saturday screen. The week runs Sunday→Saturday and Saturday is settle-up
 * day, so this is the screen the owner opens to answer "what must I pay, what
 * is overdue, and where is the advance cash?" — for one site, or all of them.
 */
export function Settlements() {
  const { records, wagePayments, subscribeByDateRange, subscribeWagePayments } = useAttendanceStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { bills, subscribeBills } = useBillStore();
  const { allAssignments, subscribeAllAssignments } = useContractorStore();
  const { vendors, subscribeVendors } = useVendorStore();
  const { advances, spends, subscribeAll } = useSupervisorStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { payBacks, subscribe: subscribePayBacks } = usePayBackStore();
  const { siteId } = useSiteFilterStore();
  const siteName = useCurrentSiteName();
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const PREVIEW = 5;
  /** Whose dated breakdown is open. Tapping a name used to throw the owner onto
   *  that man's profile page, which is not what he asked the screen — he asked
   *  "what is this figure made of". (Ashwath, 29 Sep 2026.) */
  const [openPerson, setOpenPerson] = useState<string | null>(null);

  useEffect(() => {
    const unsubs = [
      subscribeWorkforce(),
      subscribeBills(),
      subscribeAllAssignments(),
      subscribeVendors(),
      subscribeWagePayments(),
      subscribeByDateRange(0, Date.now() + 86400000),
      subscribeAll(),
      subscribeProjects(),
      subscribePayBacks(),
    ];
    const t = setTimeout(() => setLoading(false), 1200);
    return () => { clearTimeout(t); unsubs.forEach(u => typeof u === 'function' && u()); };
  }, [subscribeWorkforce, subscribeBills, subscribeAllAssignments, subscribeVendors, subscribeWagePayments, subscribeByDateRange, subscribeAll, subscribeProjects, subscribePayBacks]);

  const today = startOfDay(new Date()).getTime();
  const weekAhead = addDays(today, 7).getTime();

  // --- Advances given but not yet accounted for (the headline number) ---
  const advanceRows = useMemo(
    () => buildAdvanceAccountability({ advances, spends, workforce }).filter(a => a.unaccounted > 0),
    [advances, spends, workforce]
  );
  // Unaccounted is a per-person cash-control figure, not a per-site one, so it
  // stays company-wide even when a single site is in view.
  const unaccountedTotal = totalUnaccountedAdvances(advanceRows);

  // --- Our own people (day-paid) ---
  const wageBalances = useMemo(
    () => buildWageBalances({ workforce, attendance: records, wagePayments })
      .filter(b => b.owed > 0)
      .filter(b => siteId === 'all' || b.projectIds.includes(siteId)),
    [workforce, records, wagePayments, siteId]
  );
  const wagesTotal = totalWagesOwed(wageBalances);

  /** The money is handed to the HEAD, so the settle-up is a list of teams, not
   *  of people. Same definition the Wages Owed screen uses — lib/teams.ts. */
  const allTimeBalances = useMemo(
    () => buildWageBalances({ workforce, attendance: records, wagePayments }),
    [workforce, records, wagePayments],
  );
  const owedLookup = useMemo(
    () => new Map(allTimeBalances.map(b => [b.workforceId, b])),
    [allTimeBalances],
  );
  const teams = useMemo(
    () => buildTeams({ workforce, owedLookup, payBacks, records, projects })
      .filter(t => siteId === 'all' || t.siteRows.some(r => r.id === siteId)),
    [workforce, owedLookup, payBacks, records, projects, siteId],
  );
  /** Men already shown inside a team must not appear again on their own. */
  const inTeams = useMemo(() => peopleInTeams(teams), [teams]);
  const loneBalances = useMemo(
    () => wageBalances.filter(b => !inTeams.has(b.workforceId)),
    [wageBalances, inTeams],
  );

  // --- Shops and vendors ---
  const openBills = useMemo(
    () => bills
      .filter(b => (b.amount - (b.paidAmount || 0)) > 0)
      .filter(b => matchesSite(siteId, b.projectId))
      .map(b => ({ ...b, balance: b.amount - (b.paidAmount || 0) }))
      .sort((a, b) => (a.dueDate || Infinity) - (b.dueDate || Infinity)),
    [bills, siteId]
  );
  const billsTotal = openBills.reduce((s, b) => s + b.balance, 0);
  const overdueTotal = openBills.filter(b => b.dueDate && b.dueDate < today).reduce((s, b) => s + b.balance, 0);
  const dueThisWeek = openBills.filter(b => b.dueDate && b.dueDate >= today && b.dueDate <= weekAhead).reduce((s, b) => s + b.balance, 0);

  // --- Contractors and subcontractors ---
  const openContracts = useMemo(
    () => allAssignments
      .filter(a => a.status !== 'terminated' && (a.agreedValue - (a.totalPaid || 0)) > 0)
      .filter(a => matchesSite(siteId, a.projectId))
      .map(a => {
        const person = workforce.find(w => w.id === a.workforceId);
        return {
          ...a,
          balance: a.agreedValue - (a.totalPaid || 0),
          name: person?.name || 'Unknown contractor',
          trade: person?.trade || '',
          type: person?.type || 'Contractor',
        };
      })
      .sort((a, b) => b.balance - a.balance),
    [allAssignments, workforce, siteId]
  );
  const contractsTotal = openContracts.reduce((s, c) => s + c.balance, 0);

  // Money people spent for us and are owed back. It is inside every team's figure
  // below, so the headline must count it too, or "Our people" disagrees with the rows
  // under it (27 Nov 2026: ₹27,000 above a team row of ₹72,434).
  const payBackTotal = useMemo(
    () => openPayBacks(payBacks)
      .filter(p => matchesSite(siteId, p.projectId))
      .reduce((s, p) => s + (p.amount || 0), 0),
    [payBacks, siteId],
  );
  const peopleTotal = wagesTotal + payBackTotal;
  const noSiteCount = daysWithNoSite(records, workforce).length;
  const grandTotal = peopleTotal + billsTotal + contractsTotal;

  if (loading && grandTotal === 0 && unaccountedTotal === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Working out what's owed…
      </div>
    );
  }

  const card = 'bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden';
  const groupHead = 'px-3 sm:px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-3';
  const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

  return (
    <div className="space-y-4 pb-10">
      <SiteFilter />
      {/* Wages saved with no site (27 Nov 2026): owed, but on no site's labour cost. */}
      {noSiteCount > 0 && (
        <Link
          to="/attendance/no-site"
          data-testid="nosite-banner"
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <span><b>{noSiteCount} {noSiteCount === 1 ? 'day' : 'days'} of wages have no site.</b> Choose the site for each, so every site shows its real labour cost.</span>
          <span className="shrink-0 font-semibold">Fix →</span>
        </Link>
      )}

      {/* Headline */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
        <PageTitle title="Settlement" />
        <p className="text-sm text-gray-500">
          {siteName === 'All sites'
            ? 'Everything still to be paid, across all sites.'
            : <>Everything still to be paid for <strong>{siteName}</strong>.</>}
        </p>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-5">
          <div className="p-4 rounded-lg bg-bar text-white">
            <p className="text-xs uppercase tracking-wide text-white/75">Total to pay</p>
            <p className="text-xl sm:text-2xl font-bold mt-1">{inr(grandTotal)}</p>
          </div>
          {/* Red only when something IS overdue - a red ₹0 reads as a problem that is not there. */}
          <div className={`p-4 rounded-lg border ${overdueTotal > 0 ? 'bg-red-50 border-red-100' : 'bg-green-50 border-green-100'}`} data-testid="settle-overdue">
            <p className={`text-xs uppercase tracking-wide ${overdueTotal > 0 ? 'text-red-700' : 'text-green-700'}`}>Overdue</p>
            <p className={`text-lg sm:text-xl font-bold mt-1 ${overdueTotal > 0 ? 'text-red-700' : 'text-green-700'}`}>{inr(overdueTotal)}</p>
            <p className={`text-xs mt-0.5 ${overdueTotal > 0 ? 'text-red-600' : 'text-green-700'}`}>{overdueTotal > 0 ? 'already past due' : 'nothing past due'}</p>
          </div>
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-100">
            <p className="text-xs uppercase tracking-wide text-amber-700">Due this week</p>
            <p className="text-lg sm:text-xl font-bold text-amber-700 mt-1">{inr(dueThisWeek)}</p>
            <p className="text-xs text-amber-600 mt-0.5">next 7 days</p>
          </div>
          <div className="p-4 rounded-lg bg-purple-50 border border-purple-100">
            <p className="text-xs uppercase tracking-wide text-purple-700">Advance unaccounted</p>
            <p className="text-lg sm:text-xl font-bold text-purple-700 mt-1">{inr(unaccountedTotal)}</p>
            <p className="text-xs text-purple-600 mt-0.5">cash to explain</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 text-sm">
          <div className="flex justify-between px-3 py-2 rounded-md bg-orange-50 border border-orange-100">
            <span className="text-orange-700">
              Our people
              {payBackTotal > 0 && (
                <span className="block text-xs text-orange-600">wages {inr(wagesTotal)} + to pay back {inr(payBackTotal)}</span>
              )}
            </span>
            <span className="font-bold text-orange-700">{inr(peopleTotal)}</span>
          </div>
          <div className="flex justify-between px-3 py-2 rounded-md bg-navy-50 border border-navy-100">
            <span className="text-navy-700">Shops &amp; vendors</span>
            <span className="font-bold text-navy-700">{inr(billsTotal)}</span>
          </div>
          <div className="flex justify-between px-3 py-2 rounded-md bg-purple-50 border border-purple-100">
            <span className="text-purple-700">Contractors</span>
            <span className="font-bold text-purple-700">{inr(contractsTotal)}</span>
          </div>
        </div>
      </div>

      {/* Advances not accounted for */}
      {advanceRows.length > 0 && (
        <div className={card}>
          <div className={groupHead}>
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-purple-500" />
              <h2 className="font-semibold text-gray-900">Advance cash not yet accounted for</h2>
            </div>
          </div>
          <div className="divide-y divide-gray-100">
            {advanceRows.map(a => {
              const onThisSite = siteId !== 'all' ? (a.spendByProject[siteId] || 0) : 0;
              return (
                <div key={a.workforceId} className="px-3 sm:px-6 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <Link to={`/workforce/${a.workforceId}`} className="font-medium text-gray-900 hover:text-navy-600 hover:underline">{a.name}</Link>
                    <span className="font-bold text-purple-700 shrink-0">{inr(a.unaccounted)}</span>
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    Given {inr(a.given)} · accounted {inr(a.accounted)} · <span className="text-purple-600 font-medium">not explained {inr(a.unaccounted)}</span>
                    {siteId !== 'all' && <> · spent on {siteName} {inr(onThisSite)}</>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Our own people */}
      <div className={card}>
        <div className={groupHead}>
          <div className="flex items-center gap-2">
            <HardHat className="w-4 h-4 text-orange-500" />
            <h2 className="font-semibold text-gray-900">Our People — Coolies &amp; Staff</h2>
          </div>
          <Link to="/attendance/wages" className="text-sm font-medium text-navy-600 hover:underline flex items-center gap-1 shrink-0">
            Pay wages <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {wageBalances.length === 0 ? (
          <p className="px-3 sm:px-6 py-6 text-sm text-gray-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-600" /> Everyone is fully paid.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {/* TEAMS FIRST — the money is handed to the head, not to each man.
                Tapping any name opens what that figure is made of, in place. */}
            {teams.map(team => (
              <div key={team.head.id} className="px-3 sm:px-6 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-gray-900">{team.head.name}&rsquo;s team</div>
                    <div className="text-xs text-gray-500">
                      {team.memberRows.length + 1} {team.memberRows.length === 0 ? 'man' : 'men'}
                      {team.payBackAmount > 0 && <> · incl. {inr(team.payBackAmount)} to pay back</>}
                      {team.siteRows.length > 1 && <> · {team.siteRows.length} sites</>}
                    </div>
                  </div>
                  <Link
                    to="/attendance/wages"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-md text-sm font-semibold hover:bg-green-700 shrink-0"
                  >
                    Pay {inr(team.total)}
                  </Link>
                </div>

                <div className="mt-2 rounded-md border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-gray-100">
                      {[{ id: team.head.id, name: team.head.name, owed: team.headOwed, head: true },
                        ...team.memberRows.map(m => ({ ...m, head: false }))].map(m => {
                        const open = openPerson === m.id;
                        return (
                          <Fragment key={m.id}>
                            <tr className={open ? 'bg-slate-50' : ''}>
                              <td className={`px-3 py-1.5 ${m.head ? '' : 'pl-7'}`}>
                                <button
                                  onClick={() => setOpenPerson(open ? null : m.id)}
                                  className="inline-flex items-center gap-1.5 text-left text-gray-900 hover:text-navy-700"
                                  title="Show every day, every helper he brought and what is already paid"
                                >
                                  <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`} />
                                  {m.name}
                                  {m.head && <span className="text-gray-400">(head)</span>}
                                </button>
                              </td>
                              <td className="px-3 py-1.5 text-right text-gray-900 whitespace-nowrap">{inr(m.owed)}</td>
                            </tr>
                            {open && (
                              <tr>
                                <td colSpan={2} className="p-0">
                                  <PersonBreakdown
                                    personId={m.id}
                                    name={m.name}
                                    records={records}
                                    wagePayments={wagePayments}
                                    payBacks={payBacks}
                                    projects={projects}
                                    workforce={workforce}
                                  />
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                      {team.owedPayBacks.map(p => (
                        <tr key={p.id} className="bg-amber-50/50">
                          <td className="px-3 py-1.5 pl-7 text-amber-900">
                            {p.reason}
                            <span className="text-xs text-amber-700"> · to pay back ({p.workforceName})</span>
                          </td>
                          <td className="px-3 py-1.5 text-right text-amber-900 whitespace-nowrap">{inr(p.amount)}</td>
                        </tr>
                      ))}
                      {team.siteRows.length > 1 && (
                        <tr className="bg-navy-50/40">
                          <td colSpan={2} className="px-3 py-1.5 text-xs text-navy-900">
                            <strong>Worked at {team.siteRows.length} sites:</strong>{' '}
                            {team.siteRows.map(r => r.title + ' ' + inr(r.wages)).join('  ·  ')}
                            <div className="text-[11px] text-navy-700">
                              One payment to {team.head.name} covers all of it.
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {/* Then the men who stand on their own. */}
            {loneBalances.slice(0, PREVIEW).map(b => {
              const open = openPerson === b.workforceId;
              return (
                <div key={b.workforceId} className={open ? 'bg-slate-50' : ''}>
                  <div className="px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
                    <button
                      onClick={() => setOpenPerson(open ? null : b.workforceId)}
                      className="min-w-0 text-left"
                      title="Show every day, every helper he brought and what is already paid"
                    >
                      <div className="font-medium text-gray-900 flex items-center gap-1.5">
                        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`} />
                        {b.name}
                      </div>
                      <div className="text-xs text-gray-500 pl-5">{b.type} • {b.trade} • {b.daysWorked} days</div>
                      {b.hasUnratedDays && (
                        <div className="flex items-center gap-1 text-xs text-amber-700 mt-0.5 pl-5">
                          <AlertTriangle className="w-3 h-3" /> some days have no amount
                        </div>
                      )}
                    </button>
                    <span className="font-bold text-orange-600 shrink-0">{inr(b.owed)}</span>
                  </div>
                  {open && (
                    <PersonBreakdown
                      personId={b.workforceId}
                      name={b.name}
                      records={records}
                      wagePayments={wagePayments}
                      payBacks={payBacks}
                      projects={projects}
                      workforce={workforce}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
        {loneBalances.length > PREVIEW && (
          <Link to="/settlements/people" className="block px-6 py-3 border-t border-gray-100 text-sm font-medium text-navy-600 hover:bg-gray-50 text-center">
            View full list — all {wageBalances.length} people
          </Link>
        )}
      </div>

      {/* Shops & vendors */}
      <div className={card}>
        <div className={groupHead}>
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-navy-500" />
            <h2 className="font-semibold text-gray-900">Shops &amp; Vendors</h2>
          </div>
          <Link to="/vendors" className="text-sm font-medium text-navy-600 hover:underline flex items-center gap-1 shrink-0">
            Pay a shop <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {openBills.length === 0 ? (
          <p className="px-3 sm:px-6 py-6 text-sm text-gray-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-600" /> No unpaid bills.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {openBills.slice(0, PREVIEW).map(b => {
              const overdue = b.dueDate && isBefore(b.dueDate, today);
              const dueSoon = b.dueDate && !overdue && b.dueDate <= weekAhead;
              const vendor = vendors.find(v => v.id === b.vendorId);
              return (
                <div key={b.id} className="px-3 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-gray-50 cursor-pointer" onClick={() => navigate(b.vendorId ? `/vendors/${b.vendorId}` : '/purchases')}>
                  <div className="min-w-0">
                    <div className="font-medium text-gray-900 truncate">{b.vendorName}</div>
                    <div className="text-xs text-gray-500 truncate" title={b.description}>{b.description || '—'}{vendor?.category ? ` • ${vendor.category}` : ''}</div>
                    <div className="mt-0.5">
                      {b.dueDate ? (
                        overdue ? (
                          <span className="inline-flex items-center gap-1 text-xs text-red-600 font-medium"><AlertTriangle className="w-3 h-3" /> overdue — {format(b.dueDate, 'dd MMM')}</span>
                        ) : dueSoon ? (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium"><CalendarClock className="w-3 h-3" /> due {format(b.dueDate, 'dd MMM')}</span>
                        ) : (
                          <span className="text-xs text-gray-500">due {format(b.dueDate, 'dd MMM yyyy')}</span>
                        )
                      ) : <span className="text-xs text-gray-300">no due date</span>}
                    </div>
                  </div>
                  <span className="font-bold text-navy-700 shrink-0">{inr(b.balance)}</span>
                </div>
              );
            })}
          </div>
        )}
        {openBills.length > PREVIEW && (
          <Link to="/settlements/vendors" className="block px-6 py-3 border-t border-gray-100 text-sm font-medium text-navy-600 hover:bg-gray-50 text-center">
            View full list — all {openBills.length} bills
          </Link>
        )}
      </div>

      {/* Contractors */}
      <div className={card}>
        <div className={groupHead}>
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-purple-500" />
            <h2 className="font-semibold text-gray-900">Contractors &amp; Subcontractors</h2>
          </div>
        </div>
        {openContracts.length === 0 ? (
          <p className="px-3 sm:px-6 py-6 text-sm text-gray-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-600" /> Nothing outstanding on any contract.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {openContracts.slice(0, PREVIEW).map(c => (
              <div key={c.id} className="px-3 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/workforce/${c.workforceId}`)}>
                <div className="min-w-0">
                  <Link to={`/workforce/${c.workforceId}`} className="font-medium text-gray-900 hover:text-navy-600 hover:underline">{c.name}</Link>
                  <div className="text-xs text-gray-500 truncate" title={c.assignedScope}>{c.type} • {c.trade} • {c.assignedScope}</div>
                  <div className="text-xs text-gray-400">{c.progressPercentage || 0}% done · agreed {inr(c.agreedValue)}</div>
                </div>
                <span className="font-bold text-purple-700 shrink-0">{inr(c.balance)}</span>
              </div>
            ))}
          </div>
        )}
        {openContracts.length > PREVIEW && (
          <Link to="/settlements/contractors" className="block px-6 py-3 border-t border-gray-100 text-sm font-medium text-navy-600 hover:bg-gray-50 text-center">
            View full list — all {openContracts.length} contracts
          </Link>
        )}
      </div>
    </div>
  );
}
