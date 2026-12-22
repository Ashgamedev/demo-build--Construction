import { useState, useEffect, useMemo, Fragment } from 'react';
import { PageTitle } from '../../ui';
import { Link } from 'react-router-dom';
import { useAttendanceStore } from '../../store/attendanceStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useProjectStore } from '../../store/projectStore';
import { usePayBackStore } from '../../store/payBackStore';
import { format, startOfWeek, endOfWeek, addWeeks, subWeeks, isSameWeek } from 'date-fns';
import {
  Loader2, IndianRupee, AlertTriangle, X, CheckCircle2, History,
  ChevronLeft, ChevronRight, ChevronDown
} from 'lucide-react';
import { buildWageBalances, emptyWageBalance, payBacksOwed, totalWagesOwed, WageBalance } from '../../lib/ledger';
import { PersonBreakdown } from './PersonBreakdown';
import { buildTeams } from '../../lib/teams';
import { daysWithNoSite } from '../../lib/attendanceList';
import { useAuthStore } from '../../store/authStore';
import { VoidButton } from '../../components/VoidButton';
import { SheetFrame } from '../../ui/SheetFrame';
import { buildWageSplit } from '../../lib/wageSplit';
import { WageSplitList } from '../../components/WageSplitList';

/**
 * What the company owes each day-paid worker right now.
 *
 * Deliberately not framed by week: the question people actually ask is "what
 * do I owe this person today", and a shortfall from three weeks ago still
 * needs paying. Any amount can be paid at any time; whatever isn't covered
 * simply stays owed.
 */
export function WageCalculator() {
  const {
    records, wagePayments, loading: attLoading,
    subscribeByDateRange, subscribeWagePayments, payWages, voidWagePayment,
  } = useAttendanceStore();
  const { workforce, loading: wfLoading, subscribeWorkforce } = useWorkforceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { payBacks, subscribe: subscribePayBacks } = usePayBackStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';

  /** All-time is the honest default - a shortfall from a past week still needs
   *  paying. The week view is for reviewing a specific stretch of work. */
  const [view, setView] = useState<'all' | 'week'>('all');
  const [weekAnchor, setWeekAnchor] = useState(new Date());

  /** Whose dated breakdown is open. One at a time, so the screen stays readable.
   *  (Ashwath, 28 Sep 2026 - a lump sum the owner cannot check is not a figure.) */
  const [openPerson, setOpenPerson] = useState<string | null>(null);

  const [payTarget, setPayTarget] = useState<WageBalance | null>(null);
  /** Set only when paying a whole team through its head: who the one payment
   *  covers, and which "To Pay Back" entries it clears. */
  const [teamPay, setTeamPay] = useState<{
    allocations: { workforceId: string; workforceName: string; amount: number }[];
    payBackIds: string[];
    payBackAmount: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payNotes, setPayNotes] = useState('');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    // Everything ever recorded, since a balance spans all time rather than one week.
    const unsubs = [
      subscribePayBacks(),
      subscribeWorkforce(),
      subscribeProjects(),
      subscribeWagePayments(),
      subscribeByDateRange(0, Date.now() + 86400000),
    ];
    return () => unsubs.forEach(u => typeof u === 'function' && u());
  }, [subscribeWorkforce, subscribeProjects, subscribeWagePayments, subscribeByDateRange, subscribePayBacks]);

  const weekStart = startOfWeek(weekAnchor, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(weekAnchor, { weekStartsOn: 1 });

  /** The true balance, always all-time - this is what's genuinely owed. */
  const allTimeBalances = useMemo(
    () => buildWageBalances({ workforce, attendance: records, wagePayments }),
    [workforce, records, wagePayments]
  );

  /** Activity within the chosen week, used only for the days/earned/paid columns. */
  const weekBalances = useMemo(
    () => buildWageBalances({
      workforce, attendance: records, wagePayments,
      from: weekStart.getTime(), to: weekEnd.getTime(),
    }),
    [workforce, records, wagePayments, weekStart, weekEnd]
  );

  const displayed = view === 'week' ? weekBalances : allTimeBalances;
  const owedLookup = useMemo(
    () => new Map(allTimeBalances.map(b => [b.workforceId, b])),
    [allTimeBalances]
  );

  const owedList = displayed.filter(b => (owedLookup.get(b.workforceId)?.owed ?? 0) > 0);
  const settledList = displayed.filter(b => (owedLookup.get(b.workforceId)?.owed ?? 0) <= 0);
  const wagesOwedTotal = totalWagesOwed(allTimeBalances);
  // What people spent for us and are owed back is paid with the wages (the team rows
  // below include it), so the total says both, in words.
  const payBackTotal = payBacksOwed(payBacks);
  const grandTotal = wagesOwedTotal + payBackTotal;
  const noSiteCount = daysWithNoSite(records, workforce).length;

  /** One shared definition of a team - see lib/teams.ts. */
  const teams = useMemo(
    () => buildTeams({ workforce, owedLookup, payBacks, records, projects }),
    [workforce, owedLookup, payBacks, records, projects],
  );

  /**
   * One name on a team card, with its own dated breakdown underneath. Tapping
   * the name answers "how much of this is his, and how much is the men he
   * brought" - which is the question the owner actually asks on Saturday.
   */
  const teamMemberLine = (
    id: string, name: string, owed: number, isHead: boolean, indent: boolean,
  ) => {
    const open = openPerson === id;
    return (
      <Fragment key={id}>
        <tr className={open ? 'bg-slate-50' : ''}>
          <td className={`px-4 py-2 ${indent ? 'pl-8' : ''}`}>
            <button
              onClick={() => setOpenPerson(open ? null : id)}
              className="inline-flex items-center gap-1.5 text-left text-gray-900 hover:text-navy-700"
              title="Show every day, helper and payment behind this figure"
            >
              <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`} />
              <span className={indent ? 'text-gray-700' : ''}>{name}</span>
              {isHead && <span className="text-gray-400">(head)</span>}
            </button>
          </td>
          <td className="px-4 py-2 text-right text-gray-900">₹{owed.toLocaleString('en-IN')}</td>
        </tr>
        {open && (
          <tr>
            <td colSpan={2} className="p-0">
              <PersonBreakdown
                personId={id}
                name={name}
                records={records}
                wagePayments={wagePayments}
                payBacks={payBacks}
                projects={projects}
                workforce={workforce}
                from={view === 'week' ? weekStart.getTime() : undefined}
                to={view === 'week' ? weekEnd.getTime() : undefined}
              />
            </td>
          </tr>
        )}
      </Fragment>
    );
  };

  const openTeamPay = (team: typeof teams[number]) => {
    const balance = owedLookup.get(team.head.id);
    // A head with no days of his own (his "team" is only money he spent for us) has
    // no balance: give the sheet a whole one of zeros, never a half-filled stand-in.
    setPayTarget(balance || emptyWageBalance(team.head));
    setTeamPay({
      allocations: team.memberRows.map(r => ({ workforceId: r.id, workforceName: r.name, amount: r.owed })),
      payBackIds: team.owedPayBacks.map(p => p.id),
      payBackAmount: team.payBackAmount,
    });
    setPayAmount(String(team.total));
    setPayMethod('Cash');
    setPayNotes('Week settled through ' + team.head.name);
  };

  const openPay = (row: WageBalance) => {
    setTeamPay(null);
    // Always pay against the true all-time balance, never the week's subtotal.
    const b = owedLookup.get(row.workforceId) || row;
    setPayTarget(b);
    setPayAmount(String(Math.max(0, b.owed)));
    setPayMethod('Cash');
    setPayNotes('');
  };

  /**
   * WHERE THIS MONEY GOES, before it is saved (Ashwath, 29 Nov 2026): the amount typed
   * pays his oldest unpaid days first, each day divided between its sites by the
   * attendance; pay-backs go to the site they were spent at. Worked out by adding the
   * payment as it would be saved to the real ones (lib/wageSplit.ts) - the same rule
   * every site screen uses afterwards, so the sheet and the sites always agree.
   */
  const payPreview = useMemo(() => {
    const amount = Number(payAmount);
    if (!payTarget || !amount || amount <= 0) return null;
    const draft = {
      id: '__new__', workforceId: payTarget.workforceId, workforceName: payTarget.name, amount,
      date: Date.now(), paymentMethod: payMethod, createdAt: Date.now(), createdBy: '',
      teamAllocations: teamPay?.allocations, payBackIds: teamPay?.payBackIds, payBackAmount: teamPay?.payBackAmount,
    };
    return buildWageSplit({ workforce, attendance: records, wagePayments: [...wagePayments, draft], payBacks }).get('__new__') || null;
  }, [payTarget, payAmount, payMethod, teamPay, workforce, records, wagePayments, payBacks]);
  const projectTitle = (id: string) => projects.find(p => p.id === id)?.title || 'Site removed';

  const handlePay = async () => {
    if (!payTarget) return;
    const amount = Number(payAmount);
    if (!amount || amount <= 0) return alert('Enter a valid amount');
    const owedNow = teamPay
      ? Number(payAmount) // a team total is made up of several people's balances
      : payTarget.owed;
    if (amount > owedNow && !confirm(
      `That's more than the ₹${payTarget.owed.toLocaleString('en-IN')} owed to ${payTarget.name}.\n\n` +
      `Pay ₹${amount.toLocaleString('en-IN')} anyway? They'll show as paid ahead.`
    )) return;

    setPaying(true);
    try {
      await payWages({
        workforceId: payTarget.workforceId,
        workforceName: payTarget.name,
        amount,
        paymentMethod: payMethod,
        notes: payNotes,
        teamAllocations: teamPay?.allocations,
        payBackIds: teamPay?.payBackIds,
        payBackAmount: teamPay?.payBackAmount,
      });
      setPayTarget(null);
      setTeamPay(null);
    } catch (e: any) {
      alert('Failed to record payment: ' + e.message);
    } finally {
      setPaying(false);
    }
  };

  if (wfLoading || attLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-navy-600" />
      </div>
    );
  }

  const renderRow = (b: WageBalance) => {
    const trueBalance = owedLookup.get(b.workforceId) || b;
    const owed = trueBalance.owed;

    const open = openPerson === b.workforceId;

    return (
    <Fragment key={b.workforceId}>
    <tr className={`transition-colors ${open ? 'bg-slate-50' : 'hover:bg-slate-50'}`}>
      <td className="p-4">
        <Link to={`/workforce/${b.workforceId}`} className="font-semibold text-gray-900 hover:text-navy-600 hover:underline">
          {b.name}
        </Link>
        <div className="text-xs text-gray-500">{b.type} • {b.trade}</div>
      </td>
      <td className="p-4 text-center">
        {/* The days are the way in: tapping them opens every day, every helper
            he brought and every payment behind the figure on the right. */}
        <button
          onClick={() => setOpenPerson(open ? null : b.workforceId)}
          className="inline-flex items-center gap-1 text-gray-700 hover:text-navy-700"
          title="Show the days, the helpers he brought and what has been paid"
        >
          <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`} />
          {b.daysWorked}
        </button>
      </td>
      <td className="hidden sm:table-cell p-4 text-right text-gray-700">₹{b.totalEarned.toLocaleString('en-IN')}</td>
      <td className="p-4 text-right text-gray-500">
        ₹{b.totalPaid.toLocaleString('en-IN')}
        {b.totalAdvances > 0 && (
          <div className="text-xs text-amber-700 mt-0.5" title="Cash handed over mid-week, already counted against wages">
            incl. ₹{b.totalAdvances.toLocaleString('en-IN')} advance
          </div>
        )}
        {/* Show exactly when advances were given, which is what the client
            needs to see to trust the reduced settle-up figure. */}
        {b.payments.filter(p => p.isAdvance).map(p => (
          <div key={p.id} className="text-[11px] text-gray-400">
            {format(p.date, 'dd MMM')} · ₹{p.amount.toLocaleString('en-IN')}
          </div>
        ))}
      </td>
      <td className="p-4 text-right">
        {owed > 0 ? (
          <span className="font-bold text-lg text-orange-600">₹{owed.toLocaleString('en-IN')}</span>
        ) : owed < 0 ? (
          <span className="text-sm text-navy-600" title="Paid more than earned so far">
            ₹{Math.abs(owed).toLocaleString('en-IN')} ahead
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-sm text-green-700">
            <CheckCircle2 className="w-3.5 h-3.5" /> Settled
          </span>
        )}
        {b.hasUnratedDays && (
          <Link to={`/workforce/${b.workforceId}`} className="mt-1 flex items-center justify-end gap-1 text-xs text-amber-700 hover:underline">
            <AlertTriangle className="w-3 h-3" /> some days have no amount
          </Link>
        )}
      </td>
      <td className="p-4 text-right">
        <button
          onClick={() => openPay(b)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700"
        >
          <IndianRupee className="w-3.5 h-3.5" /> Pay
        </button>
      </td>
    </tr>
    {open && (
      <tr>
        <td colSpan={6} className="p-0">
          <PersonBreakdown
            personId={b.workforceId}
            name={b.name}
            records={records}
            wagePayments={wagePayments}
            payBacks={payBacks}
            projects={projects}
            workforce={workforce}
            from={view === 'week' ? weekStart.getTime() : undefined}
            to={view === 'week' ? weekEnd.getTime() : undefined}
          />
        </td>
      </tr>
    )}
    </Fragment>
    );
  };

  return (
    <div className="space-y-6 pb-10">
      <PageTitle title="Wages Owed" backTo="/attendance" />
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
      <div className="flex flex-col-reverse gap-2 rounded-xl border border-line bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <p className="text-sm text-muted">Pay any amount, any day — whatever is left stays owed</p>
        <div className="sm:shrink-0 sm:text-right">
          <p className="text-[13px] text-muted">Total owed to workers</p>
          <p className="text-2xl font-bold text-orange-700" data-testid="wages-owed-total">₹{grandTotal.toLocaleString('en-IN')}</p>
          {payBackTotal > 0 && (
            <p className="text-[13px] text-muted">
              wages ₹{wagesOwedTotal.toLocaleString('en-IN')} + to pay back ₹{payBackTotal.toLocaleString('en-IN')}
            </p>
          )}
        </div>
      </div>

      {/* TEAMS - paid through the head, the way this business actually pays.
          Wages and what the men spent out of pocket, in one payment, with the
          breakdown kept on the record. */}
      {teams.length > 0 && (
        <div className="space-y-4">
          {teams.map(team => (
            <div key={team.head.id} className="bg-white rounded-lg shadow-sm border border-navy-200">
              <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-gray-900">{team.head.name}&rsquo;s team</h3>
                  <p className="text-xs text-gray-500">
                    {team.memberRows.length + 1} {team.memberRows.length === 0 ? 'man' : 'men'} to settle
                    <span className="text-gray-400"> · tap a name to see his days, his helpers and what is paid</span>
                  </p>
                </div>
                <button
                  onClick={() => openTeamPay(team)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-green-600 text-white rounded-md text-sm font-semibold hover:bg-green-700"
                >
                  <IndianRupee className="w-4 h-4" /> Pay {team.head.name} ₹{team.total.toLocaleString('en-IN')}
                </button>
              </div>

              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-100">
                  {teamMemberLine(team.head.id, team.head.name, team.headOwed, true, false)}
                  {team.memberRows.map(r => teamMemberLine(r.id, r.name, r.owed, false, true))}
                  {team.siteRows.length > 1 && (
                    <tr className="bg-navy-50/40">
                      <td className="px-4 py-2 text-xs text-navy-900" colSpan={2}>
                        <strong>Worked at {team.siteRows.length} sites this period:</strong>{' '}
                        {team.siteRows.map(r => r.title + ' ₹' + r.wages.toLocaleString('en-IN')).join('  ·  ')}
                        <div className="text-[11px] text-navy-700 mt-0.5">
                          One payment to {team.head.name} covers all of it. Each site keeps its own cost.
                        </div>
                      </td>
                    </tr>
                  )}
                  {team.owedPayBacks.map(p => (
                    <tr key={p.id} className="bg-amber-50/50">
                      <td className="px-4 py-2 pl-8 text-amber-900">
                        {p.reason}
                        <span className="text-xs text-amber-700"> · to pay back{p.workforceName !== team.head.name ? ' (' + p.workforceName + ')' : ''}</span>
                      </td>
                      <td className="px-4 py-2 text-right text-amber-900">₹{p.amount.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-semibold">
                    <td className="px-4 py-2 text-gray-900">
                      Total — wages ₹{team.wages.toLocaleString('en-IN')}
                      {team.payBackAmount > 0 && <> + to pay back ₹{team.payBackAmount.toLocaleString('en-IN')}</>}
                    </td>
                    <td className="px-4 py-2 text-right text-gray-900">₹{team.total.toLocaleString('en-IN')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* All-time vs one week */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="inline-flex rounded-md border border-gray-300 overflow-hidden shrink-0">
          <button
            onClick={() => setView('all')}
            className={`px-3 py-1.5 text-sm font-medium ${view === 'all' ? 'bg-navy-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            All time
          </button>
          <button
            onClick={() => setView('week')}
            className={`px-3 py-1.5 text-sm font-medium border-l border-gray-300 ${view === 'week' ? 'bg-navy-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            By week
          </button>
        </div>

        {view === 'week' && (
          <div className="flex items-center gap-2">
            <button onClick={() => setWeekAnchor(w => subWeeks(w, 1))} className="p-1.5 hover:bg-slate-100 rounded" title="Previous week">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <span className="text-sm font-semibold text-slate-800 whitespace-nowrap">
              {format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}
              {isSameWeek(weekAnchor, new Date(), { weekStartsOn: 1 }) && (
                <span className="ml-2 text-xs font-normal text-navy-600">this week</span>
              )}
            </span>
            <button onClick={() => setWeekAnchor(w => addWeeks(w, 1))} className="p-1.5 hover:bg-slate-100 rounded" title="Next week">
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        )}

        <p className="text-xs text-gray-500 sm:ml-auto">
          {view === 'week'
            ? 'Days, earned and paid show this week only — "Still Owed" is always the full running balance.'
            : 'Everything earned and paid since the beginning.'}
        </p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="stack-table w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-gray-200 text-sm font-semibold text-gray-600">
                <th className="p-4">Staff / Coolie</th>
                <th className="p-4 text-center">Days{view === 'week' && <span className="block text-[10px] font-normal text-gray-400">this week</span>}</th>
                <th className="hidden sm:table-cell p-4 text-right">Earned{view === 'week' && <span className="block text-[10px] font-normal text-gray-400">this week</span>}</th>
                <th className="p-4 text-right">Paid{view === 'week' && <span className="block text-[10px] font-normal text-gray-400">this week</span>}</th>
                <th className="p-4 text-right">Still Owed<span className="block text-[10px] font-normal text-gray-400">all time</span></th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {owedList.map(renderRow)}

              {settledList.length > 0 && (
                <tr className="bg-slate-50">
                  <td colSpan={6} className="px-2 sm:px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Nothing outstanding
                  </td>
                </tr>
              )}
              {settledList.map(renderRow)}

              {displayed.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">
                    {view === 'week'
                      ? 'Nobody worked during this week.'
                      : 'No attendance recorded yet. Mark people present on the Attendance page and their wages will build up here.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent payments, so a mistaken payment can be spotted */}
      {wagePayments.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-3 sm:px-6 py-4 border-b border-gray-200 flex items-center gap-2">
            <History className="w-4 h-4 text-gray-400" />
            <h3 className="font-semibold text-gray-900">Recent Wage Payments</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="stack-table min-w-full text-sm divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 sm:px-6 py-2 text-left font-medium text-gray-500">Date</th>
                  <th className="px-3 sm:px-6 py-2 text-left font-medium text-gray-500">Paid To</th>
                  <th className="px-3 sm:px-6 py-2 text-left font-medium text-gray-500">Method</th>
                  <th className="px-3 sm:px-6 py-2 text-right font-medium text-gray-500">Amount</th>
                  <th className="px-3 sm:px-6 py-2 text-right font-medium text-gray-500"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {wagePayments.slice(0, 8).map(p => (
                  <tr key={p.id} className={p.voided ? 'bg-gray-50' : ''}>
                    <td className="px-3 sm:px-6 py-2 text-gray-500 whitespace-nowrap">{format(p.date, 'dd MMM yyyy')}</td>
                    <td className="px-3 sm:px-6 py-2 text-gray-900 font-medium">
                      {p.workforceName}{p.isAdvance ? ' (advance)' : ''}
                    </td>
                    <td className="px-3 sm:px-6 py-2 text-gray-600">{p.paymentMethod}</td>
                    <td className="px-3 sm:px-6 py-2 text-right">
                      {p.voided ? (
                        <div>
                          <span className="line-through text-gray-400">₹{(p.originalAmount ?? 0).toLocaleString('en-IN')}</span>
                          <div className="text-xs text-red-600 font-medium">Deleted{p.voidReason ? ` — ${p.voidReason}` : ''}</div>
                        </div>
                      ) : (
                        <span className="font-semibold text-green-700">₹{p.amount.toLocaleString('en-IN')}</span>
                      )}
                    </td>
                    <td className="px-3 sm:px-6 py-2 text-right">
                      {isAdmin && !p.voided && (
                        <VoidButton
                          compact
                          what={`${p.isAdvance ? 'Advance' : 'Wage payment'} of ₹${p.amount.toLocaleString('en-IN')} to ${p.workforceName} on ${format(p.date, 'dd MMM yyyy')}.`}
                          onVoid={(reason) => voidWagePayment(p, reason)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pay modal */}
      {payTarget && (
        <SheetFrame size="md">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Pay {payTarget.name}</h2>
              <button onClick={() => setPayTarget(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Paying a TEAM: the three figures are the team's - its wages, what its
                  people spent for us, and the total - never the head's own balance, which
                  read ₹0 / ₹0 / ₹0 for a head with no days of his own (27 Nov 2026). */}
              {teamPay ? (
                <div className="grid grid-cols-3 gap-3 text-center" data-testid="team-pay-summary">
                  <div className="p-3 bg-slate-50 rounded">
                    <p className="text-xs text-gray-500">Wages owed</p>
                    <p className="font-bold text-gray-900">
                      ₹{(teamPay.allocations.reduce((s, a) => s + a.amount, 0) + Math.max(0, payTarget.owed)).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="p-3 bg-amber-50 rounded">
                    <p className="text-xs text-amber-800">To pay back</p>
                    <p className="font-bold text-amber-900">₹{teamPay.payBackAmount.toLocaleString('en-IN')}</p>
                  </div>
                  <div className="p-3 bg-orange-50 rounded">
                    <p className="text-xs text-orange-700">Team total</p>
                    <p className="font-bold text-orange-700">
                      ₹{(teamPay.allocations.reduce((s, a) => s + a.amount, 0) + Math.max(0, payTarget.owed) + teamPay.payBackAmount).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              ) : (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 bg-slate-50 rounded">
                  <p className="text-xs text-gray-500">Earned</p>
                  <p className="font-bold text-gray-900">₹{payTarget.totalEarned.toLocaleString('en-IN')}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded">
                  <p className="text-xs text-gray-500">Already paid</p>
                  <p className="font-bold text-gray-700">₹{payTarget.totalPaid.toLocaleString('en-IN')}</p>
                </div>
                <div className="p-3 bg-orange-50 rounded">
                  <p className="text-xs text-orange-700">Owed</p>
                  <p className="font-bold text-orange-700">₹{payTarget.owed.toLocaleString('en-IN')}</p>
                </div>
              </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount paying now (₹)</label>
                <input
                  type="number" min="0" autoFocus
                  value={payAmount}
                  onChange={e => setPayAmount(e.target.value)}
                  className="w-full border border-gray-300 rounded-md p-2 text-lg font-semibold"
                />
                <div className="flex items-center justify-between mt-1">
                  {/* Paying a team, the full amount is the TEAM's total - the
                      head's own balance would be the wrong figure to offer, and
                      tapping it would quietly underpay the men. */}
                  {(() => {
                    const full = teamPay
                      ? teamPay.allocations.reduce((sum, a) => sum + a.amount, 0) + Math.max(0, payTarget.owed) + teamPay.payBackAmount
                      : payTarget.owed;
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => setPayAmount(String(full))}
                          className="text-xs text-navy-600 hover:underline"
                        >
                          {teamPay ? 'Pay the whole team ₹' : 'Pay full ₹'}{full.toLocaleString('en-IN')}
                        </button>
                        {Number(payAmount) > 0 && Number(payAmount) < full && (
                          <span className="text-xs text-orange-700">
                            ₹{(full - Number(payAmount)).toLocaleString('en-IN')} will stay owed
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* No "Against project" (29 Nov 2026): the sites come from his days. */}
              {payPreview && (
                <WageSplitList split={payPreview} titleOf={projectTitle} testId="pay-split" />
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Paid by</label>
                <select value={payMethod} onChange={e => setPayMethod(e.target.value)} className="w-full border border-gray-300 rounded-md p-2 text-sm">
                  <option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Cheque</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Note (optional)</label>
                <input value={payNotes} onChange={e => setPayNotes(e.target.value)} className="w-full border border-gray-300 rounded-md p-2 text-sm" placeholder="e.g. part payment, rest on Saturday" />
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 flex justify-end gap-3">
              <button onClick={() => setPayTarget(null)} className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              <button
                onClick={handlePay}
                disabled={paying}
                className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 disabled:opacity-50 inline-flex items-center gap-2"
              >
                {paying && <Loader2 className="w-4 h-4 animate-spin" />}
                Record Payment
              </button>
            </div>
        </SheetFrame>
      )}
    </div>
  );
}
