import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useProjectStore } from '../../store/projectStore';
import { useCustomerStore } from '../../store/customerStore';
import { useFinanceStore } from '../../store/financeStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useAuthStore } from '../../store/authStore';
import { PageTitle, Tabs, Segment, BarAction } from '../../ui';
import { HardHat, Briefcase, IndianRupee, TrendingUp, History, LayoutGrid, Users, Package, ChevronRight, CalendarRange, FileText, Globe } from 'lucide-react';
// DEMO: the schedule (Gantt, critical path, baselines), stages and Plans & Ideas,
// quotations and the case-study page - the demo's own parts, kept on Alpha's site page.
import { ScheduleTab } from './schedule/ScheduleTab';
import { ProjectStagesTab } from './ProjectStagesTab';
import { PlansIdeasTab } from './PlansIdeasTab';
import { PublishToWebsiteModal } from '../../components/PublishToWebsiteModal';
import { quotationPath } from '../../lib/quotationTree';
import { format, startOfDay, startOfWeek } from 'date-fns';
import { ProjectContractorsTab } from './ProjectContractorsTab';
import { SiteShopSpend } from './SiteShopSpend';
import { useBillStore } from '../../store/billStore';
import { useVendorStore } from '../../store/vendorStore';
import { useAttendanceStore } from '../../store/attendanceStore';
import { isAtSite } from '../../lib/siteParts';
import { useContractorStore } from '../../store/contractorStore';
import { usePayBackStore } from '../../store/payBackStore';
import { useSupervisorStore } from '../../store/supervisorStore';
import { useMaterialStore } from '../../store/materialStore';
import { useProductStore } from '../../store/productStore';
import { useReturnStore } from '../../store/returnStore';
import { buildSiteCost, siteProfit, siteMoney, settlementLabel } from '../../lib/siteCost';
import { dayPayments, buildSiteLabour } from '../../lib/siteLabour';
import { buildWageSplit, expenseAtSite, expenseTouchesSite } from '../../lib/wageSplit';
import { fmtDays } from '../../lib/labourFormat';
import { InfoTip } from '../../components/InfoTip';
import { buildSiteMaterials, summariseMaterials } from '../../lib/siteMaterials';
import { SiteCostSummary } from './SiteCostSummary';
import { BillsBlock } from '../CustomerBills/parts';
import { SiteLabourTab } from './SiteLabourTab';
import { SiteMaterials } from '../../components/SiteMaterials';

/**
 * The site's tabs. Kept in the address bar (?tab=labour) so Back from a man's
 * page, or a link from Attendance, lands on the right one. "cost" was the old
 * "Labour & Materials" tab (until 26 Nov 2026): an old link opens Materials.
 */
const TABS = ['overview', 'schedule', 'finances', 'labour', 'materials', 'contractors'] as const;
type SiteTab = (typeof TABS)[number];
/** DEMO: the Schedule tab holds three views (?view=stages|plans); the old demo's own
 *  ?tab=stages / ?tab=plans links open the right one. */
const PLAN_VIEWS = ['schedule', 'stages', 'plans'] as const;
type PlanView = (typeof PLAN_VIEWS)[number];

export function ProjectDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { projects, subscribeProjects } = useProjectStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const { expenses, payments, subscribeFinance } = useFinanceStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { bills, subscribeBills } = useBillStore();
  // Everything a site's COST is built from (lib/siteCost.ts). Attendance is read
  // for every site and every date on purpose: what a man is still owed is one
  // balance across all the sites he worked at.
  const { records: attendance, wagePayments, subscribeByDateRange, subscribeWagePayments } = useAttendanceStore();
  const { allAssignments, subscribeAllAssignments } = useContractorStore();
  const { payBacks, subscribe: subscribePayBacks } = usePayBackStore();
  const { spends: supervisorSpends, subscribeAll: subscribeSupervisors } = useSupervisorStore();
  const { transfers, counts, subscribe: subscribeMaterials } = useMaterialStore();
  const { products, subscribeProducts } = useProductStore();
  const { returns, subscribe: subscribeReturns } = useReturnStore();
  const { subscribeVendors } = useVendorStore();
  const { user } = useAuthStore();
  const isOwner = user?.role === 'owner';

  const [showValueHistory, setShowValueHistory] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const activeTab: SiteTab = (TABS as readonly string[]).includes(tabParam || '')
    ? (tabParam as SiteTab)
    : tabParam === 'cost' ? 'materials'
    : tabParam === 'stages' || tabParam === 'plans' ? 'schedule' : 'overview';
  const viewParam = params.get('view') || (tabParam === 'stages' || tabParam === 'plans' ? tabParam : '');
  const planView: PlanView = (PLAN_VIEWS as readonly string[]).includes(viewParam) ? (viewParam as PlanView) : 'schedule';
  const setActiveTab = (tab: SiteTab) => {
    const next = new URLSearchParams(params);
    if (tab === 'overview') next.delete('tab'); else next.set('tab', tab);
    next.delete('view');
    setParams(next, { replace: true });
  };
  const setPlanView = (view: PlanView) => {
    const next = new URLSearchParams(params);
    next.set('tab', 'schedule');
    if (view === 'schedule') next.delete('view'); else next.set('view', view);
    setParams(next, { replace: true });
  };

  // The site's cost is added up from ten lists that arrive one by one. Until all
  // have arrived the figures are half-added (seen 13 Nov 2026: "Cost so far
  // ₹1,12,850" for a moment on a site that had cost ₹1,76,810). Show "…" until then.
  const [subscribed, setSubscribed] = useState(false);
  const stillLoading = [
    useFinanceStore((s) => s.loading), useWorkforceStore((s) => s.loading), useBillStore((s) => s.loading),
    useAttendanceStore((s) => s.loading), useContractorStore((s) => s.loading), usePayBackStore((s) => s.loading),
    useSupervisorStore((s) => s.loading), useMaterialStore((s) => s.loading), useProductStore((s) => s.loading),
    useReturnStore((s) => s.loading),
    !useAttendanceStore((s) => s.wagePaymentsLoaded),
    !useContractorStore((s) => s.allAssignmentsLoaded),
  ].some(Boolean);
  // Latched: once everything has arrived the figures stay. Panels further down
  // (the materials table) subscribe again and flip the same loading flags; without
  // the latch the panel hid itself, unsubscribed before its data came, and the
  // page stayed on "Adding up…" for good (found on screen 13 Nov 2026).
  const [figuresReady, setFiguresReady] = useState(false);
  useEffect(() => {
    if (subscribed && !stillLoading && !figuresReady) setFiguresReady(true);
  }, [subscribed, stillLoading, figuresReady]);
  const shown = (text: string) => (figuresReady ? text : '…');

  useEffect(() => {
    const unsub1 = subscribeProjects();
    const unsub2 = subscribeCustomers();
    const unsub3 = subscribeFinance();
    const unsub4 = subscribeWorkforce();
    // Needed by the materials-and-shops section below.
    const unsub5 = subscribeBills();
    const unsub6 = subscribeVendors();
    const more = [
      subscribeByDateRange(0, Date.now() + 86400000),
      subscribeWagePayments(),
      subscribeAllAssignments(),
      subscribePayBacks(),
      subscribeSupervisors(),
      subscribeMaterials(),
      subscribeProducts(),
      subscribeReturns(),
    ];
    setSubscribed(true);
    return () => {
      unsub1(); unsub2(); unsub3(); unsub4(); unsub5(); unsub6();
      more.forEach(u => u());
    };
  }, [subscribeProjects, subscribeCustomers, subscribeFinance, subscribeWorkforce, subscribeBills, subscribeVendors,
    subscribeByDateRange, subscribeWagePayments, subscribeAllAssignments, subscribePayBacks, subscribeSupervisors,
    subscribeMaterials, subscribeProducts, subscribeReturns]);

  // Which of every man's days are paid (lib/siteLabour.ts) - worked out once and
  // shared by the cost below, the Labour card and the Labour tab, so all three
  // show the same "unpaid".
  const dayPay = useMemo(() => dayPayments({ workforce, attendance, wagePayments }), [workforce, attendance, wagePayments]);
  // Which sites each wage payment paid, from the same days (lib/wageSplit.ts): a
  // payment counts here only for the days it paid here (29 Nov 2026).
  const wageSplit = useMemo(
    () => buildWageSplit({ workforce, attendance, wagePayments, payBacks, dayPay }),
    [workforce, attendance, wagePayments, payBacks, dayPay],
  );

  // What the site has COST - the one rule, shared with every other screen.
  const cost = useMemo(() => buildSiteCost({
    projectId: id || '',
    attendance, wagePayments, workforce, bills, transfers,
    assignments: allAssignments, payBacks, supervisorSpends, expenses, dayPay,
  }), [id, attendance, wagePayments, workforce, bills, transfers, allAssignments, payBacks, supervisorSpends, expenses, dayPay]);

  // The Labour card on the overview: today, and this week (Sunday to Saturday).
  const labourGlance = useMemo(() => {
    const today = startOfDay(new Date()).getTime();
    const week = buildSiteLabour({
      projectId: id || '', workforce, attendance, assignments: allAssignments, dayPay,
      from: startOfDay(startOfWeek(new Date(), { weekStartsOn: 0 })).getTime(), to: today,
    });
    const todays = attendance.filter((a) => isAtSite(a, id || '') && a.date === today);
    return {
      today: todays.filter((a) => a.status !== 'Absent').length,
      todayMarked: todays.length,
      weekDays: week.totals.days + week.jobs.reduce((s, j) => s + j.days, 0),
      weekWages: week.totals.earned,
    };
  }, [id, workforce, attendance, allAssignments, dayPay]);

  // Material counted and still lying at the site, in rupees.
  const materialsLeft = useMemo(() => summariseMaterials(buildSiteMaterials({
    place: id || '', bills, products, transfers, counts, returns,
  })), [id, bills, products, transfers, counts, returns]);

  const project = projects.find(p => p.id === id);
  const customer = customers.find(c => c.id === project?.customerId);

  if (!project) {
    return <><PageTitle title="Site" backTo="/projects" /><div className="p-8 text-muted">Loading or Site not found…</div></>;
  }

  // Money out for this site: its own expenses, and every wage payment that paid days
  // here - shown at this site's part (a payment for three sites is one line on each).
  const projectExpenses = expenses
    .filter(e => (e.voided ? e.projectId === project.id : expenseTouchesSite(e, project.id, wageSplit)))
    .map(e => ({ ...e, siteAmount: expenseAtSite(e, project.id, wageSplit) }));
  const projectPayments = payments.filter(p => p.projectId === project.id);

  const money = siteMoney({ projectId: project.id, contract: project.agreedValue, payments, expenses, cost, wageSplit });
  const inr = (n: number) => (n < 0 ? '-₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN');

  return (
    <div className="space-y-4 sm:space-y-6 pb-20">
      {/* The site's name and customer sit in the top bar; Back goes to the Sites list
          when the page was opened from a link (Shree Radhe style, 26 Nov 2026). */}
      <PageTitle
        title={project.title}
        subtitle={(customer?.name || 'No customer linked') + (project.siteAddress ? ' · ' + project.siteAddress : '')}
        backTo="/projects"
        actions={
          <>
            {/* DEMO: every quotation made for this site, by kind and version. */}
            <BarAction icon={FileText} label="Quotations" to={quotationPath(project.customerId || 'none', project.id)} data-testid="site-quotations" />
            <BarAction icon={Globe} label="Share case study" onClick={() => setShowPublishModal(true)} data-testid="site-share-case-study" />
          </>
        }
      />

      {/* Tabs - all five fit across a phone, no sideways scrolling: the icon sits
          above a short label there, beside it on a wider screen. */}
      <Tabs
        fit
        label="Site sections"
        className="-mx-4 -mt-1 mb-4 bg-white sm:mx-0 sm:mb-6 sm:rounded-t-xl"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: 'overview', label: 'Overview', icon: LayoutGrid, testid: 'tab-site-overview' },
          { value: 'schedule', label: 'Schedule', short: 'Plan', icon: CalendarRange, testid: 'tab-site-schedule' },
          { value: 'finances', label: 'Money', icon: IndianRupee, testid: 'tab-site-finances' },
          { value: 'labour', label: 'Labour', icon: Users, testid: 'tab-site-labour' },
          { value: 'materials', label: 'Materials', icon: Package, testid: 'tab-site-materials' },
          { value: 'contractors', label: 'Contractors', short: 'Contracts', icon: HardHat, testid: 'tab-site-contractors' },
        ]}
      />

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {/* THE SITE'S MONEY (lib/siteCost.ts -> siteMoney). Ashwath, 19 Nov 2026:
              only money that has actually left is "paid out"; what is owed is
              "still to pay", shown apart; and the first thing he reads is how much
              of the customer's money is still in hand. */}
          <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200" data-testid="site-money">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <Briefcase className="text-navy-600 w-5 h-5" /> Money
              </h3>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">{project.status}</span>
            </div>

            <div className={`rounded-lg p-3 ${money.cashInHand >= 0 ? 'bg-green-50' : 'bg-red-50'}`}>
              <div className="text-sm font-medium text-gray-700 flex items-center">
                Cash in hand
                <InfoTip>Money received from the customer for this site, minus money paid out for it. Money still owed to people is not taken off. It is shown below as &ldquo;Still to pay&rdquo;.</InfoTip>
              </div>
              <div className={`text-3xl font-bold mt-0.5 ${money.cashInHand >= 0 ? 'text-green-700' : 'text-red-700'}`} data-testid="site-cash-in-hand">
                {shown(inr(money.cashInHand))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-2">
              <div className="rounded-lg border border-gray-200 p-2.5">
                <div className="text-xs text-gray-500">Received</div>
                <div className="text-base font-semibold text-gray-900" data-testid="site-received">{shown(inr(money.received))}</div>
              </div>
              <button type="button" onClick={() => setActiveTab('finances')} className="rounded-lg border border-gray-200 p-2.5 text-left hover:bg-slate-50">
                <div className="text-xs text-gray-500 underline decoration-dotted underline-offset-2">Paid out</div>
                <div className="text-base font-semibold text-gray-900" data-testid="site-paid-out">{shown(inr(money.paidOut))}</div>
              </button>
            </div>

            <div className="mt-4 border-t pt-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700 flex items-center">
                  Still to pay
                  <InfoTip>Owed and not paid yet: wages earned here, shop bills for this site, what is left on each contractor&rsquo;s agreed amount, and money to pay back. None of it has left your hands yet.</InfoTip>
                </span>
                <span className={`text-base font-semibold ${money.toPay > 0 ? 'text-orange-700' : 'text-green-700'}`} data-testid="site-to-pay">{shown(inr(money.toPay))}</span>
              </div>
              {figuresReady && money.toPayParts.length > 0 && (
                <ul className="mt-1.5 space-y-1">
                  {money.toPayParts.map((part) => (
                    <li key={part.key}>
                      <button type="button" data-testid={'site-topay-' + part.key}
                        onClick={() => setActiveTab(part.key === 'contractors' ? 'contractors' : part.key === 'wages' ? 'labour' : 'finances')}
                        className="w-full flex justify-between text-sm text-gray-600 hover:text-gray-900">
                        <span>{part.label}</span><span>{inr(part.amount)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4 border-t pt-3 space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Contract value</span>
                <span className="font-medium text-gray-900">{inr(money.contract)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Still to collect</span>
                <span className="font-semibold text-orange-700" data-testid="site-to-collect">{shown(inr(money.toCollect))}</span>
              </div>
              {money.contract > 0 && (
                <div className="w-full bg-gray-100 rounded-full h-2" title={`${Math.round((money.received / money.contract) * 100)}% received`}>
                  <div className="bg-green-500 h-2 rounded-full" style={{ width: `${Math.min(100, (money.received / money.contract) * 100)}%` }} />
                </div>
              )}
              {project.agreedValueHistory && project.agreedValueHistory.length > 1 && (
                <div>
                  <button onClick={() => setShowValueHistory(v => !v)} className="flex items-center gap-1 text-xs text-navy-600 hover:text-navy-800">
                    <History className="w-3.5 h-3.5" />
                    Was {inr(project.agreedValueHistory[0].amount)} · {showValueHistory ? 'hide' : 'see changes'}
                  </button>
                  {showValueHistory && (
                    <div className="mt-2 space-y-1.5 pl-1">
                      {project.agreedValueHistory.map((rev, i) => (
                        <div key={i} className="text-xs flex justify-between gap-3">
                          <span className="text-gray-600">{format(rev.date, 'dd MMM yyyy')} — {rev.reason || (i === 0 ? 'Original' : 'Revised')}</span>
                          <span className="font-medium text-gray-900 whitespace-nowrap">{inr(rev.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Profit - owner only. Against the budget he set: what is PAID plus
              what is still OWED (both use the budget up), never the old "cost so
              far" that counted a whole contract the day it was agreed. */}
          {isOwner && (
            <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                  <TrendingUp className="text-indigo-600 w-5 h-5" /> Profit
                </h3>
                <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">Only you see this</span>
              </div>
              {!figuresReady ? (
                <p className="text-sm text-gray-400 py-6 text-center" data-testid="site-profit-loading">Adding up…</p>
              ) : (() => {
                const p = siteProfit({ contract: project.agreedValue, budget: project.allocatedAmount, cost: money.committed });
                const usedPct = p.hasBudget ? Math.round((p.cost / p.budget) * 100) : 0;
                return (
                  <div className="space-y-2 text-sm" data-testid="site-profit">
                    <div className="flex justify-between"><span className="text-gray-600">Contract value</span><span className="font-medium">{inr(p.contract)}</span></div>
                    {p.hasBudget && (
                      <div className="flex justify-between"><span className="text-gray-600">Budget to build it</span><span className="font-medium">{inr(p.budget)}</span></div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-gray-600 flex items-center">Paid + still to pay
                        <InfoTip>{inr(money.paidOut)} paid out + {inr(money.toPay)} still owed. Both come out of this job&rsquo;s money.</InfoTip>
                      </span>
                      <span className="font-medium">{inr(p.cost)}</span>
                    </div>
                    {p.hasBudget && (
                      <>
                        <div className="w-full bg-gray-100 rounded-full h-2" title={`${usedPct}% of the budget used`}>
                          <div className={`h-2 rounded-full ${p.overBudget > 0 ? 'bg-red-500' : 'bg-indigo-500'}`} style={{ width: `${Math.min(100, usedPct)}%` }} />
                        </div>
                        {p.overBudget > 0 ? (
                          <div className="flex justify-between"><span className="text-red-700 font-medium">Gone past the budget</span><span className="font-bold text-red-600" data-testid="site-over-budget">-{inr(p.overBudget)}</span></div>
                        ) : (
                          <div className="flex justify-between"><span className="text-gray-600">Budget left</span><span className="font-medium text-green-700">{inr(p.budgetLeft)}</span></div>
                        )}
                      </>
                    )}
                    {materialsLeft.leftValue > 0 && (
                      <div className="flex justify-between">
                        <span className={project.status === 'Completed' ? 'text-red-700 font-medium' : 'text-gray-600'}>
                          {project.status === 'Completed' ? 'Material bought, never used' : 'Material lying at site'}
                        </span>
                        <span className="font-medium">{inr(materialsLeft.leftValue)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center border-t pt-2.5 mt-1">
                      <span className="font-semibold text-gray-900 flex items-center">
                        {p.hasBudget ? 'Expected profit' : 'Left after paying everything'}
                        <InfoTip>{p.hasBudget
                          ? 'Contract value minus the budget, less anything spent past the budget.'
                          : 'Contract value minus what is paid and still owed so far. Set a budget on this site (Edit Site) to see the expected profit.'}</InfoTip>
                      </span>
                      <span className={`text-xl font-bold ${p.profitNow >= 0 ? (p.overBudget > 0 ? 'text-orange-600' : 'text-green-600') : 'text-red-600'}`} data-testid="site-profit-now">
                        {inr(p.profitNow)}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* DEMO: WORK DONE - the site's progress, worked out from its stages (which
              roll up from the schedule), and the handover date. Opens the schedule. */}
          <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200" data-testid="site-work-card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <CalendarRange className="text-navy-600 w-5 h-5" /> Work done
              </h3>
              <button type="button" onClick={() => setActiveTab('schedule')} className="inline-flex items-center gap-0.5 text-sm font-medium text-navy-700 hover:text-navy-900" data-testid="site-schedule-open">
                Schedule <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="text-3xl font-bold text-gray-900" data-testid="site-progress">{Math.round(project.progressPercentage || 0)}%</div>
            <div className="mt-2 w-full bg-gray-100 rounded-full h-2">
              <div className="bg-accent h-2 rounded-full" style={{ width: `${Math.min(100, project.progressPercentage || 0)}%` }} />
            </div>
            <div className="mt-3 space-y-1.5 text-sm">
              {project.startDate && (
                <div className="flex justify-between"><span className="text-gray-600">Started</span><span className="font-medium text-gray-900">{format(project.startDate, 'dd MMM yyyy')}</span></div>
              )}
              {project.expectedCompletion && (
                <div className="flex justify-between"><span className="text-gray-600">Handover planned</span><span className="font-medium text-gray-900">{format(project.expectedCompletion, 'dd MMM yyyy')}</span></div>
              )}
              {project.actualCompletion && (
                <div className="flex justify-between"><span className="text-gray-600">Handed over</span><span className="font-medium text-green-700">{format(project.actualCompletion, 'dd MMM yyyy')}</span></div>
              )}
            </div>
          </div>

          {/* LABOUR AT A GLANCE. The "People working at this site" list that stood here
              is gone (Ashwath, 26 Nov 2026, from his client): nobody is put on a site
              any more - the attendance marked against it is the record, and the
              Labour tab shows it in full. */}
          <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200" data-testid="site-labour-card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <Users className="text-navy-600 w-5 h-5" /> Labour
              </h3>
              <button type="button" onClick={() => setActiveTab('labour')} className="inline-flex items-center gap-0.5 text-sm font-medium text-navy-700 hover:text-navy-900" data-testid="site-labour-open">
                Records <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-sm font-medium text-gray-700">Today</div>
              {labourGlance.todayMarked === 0 ? (
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-amber-700">Not marked yet</span>
                  <Link to={`/attendance?site=${project.id}`} className="shrink-0 rounded-md bg-navy-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-navy-700" data-testid="site-mark-attendance">
                    Mark attendance
                  </Link>
                </div>
              ) : (
                <div className="text-3xl font-bold text-gray-900 mt-0.5" data-testid="site-labour-today">
                  {labourGlance.today} <span className="text-base font-medium text-gray-500">at work</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <div className="rounded-lg border border-gray-200 p-2.5">
                <div className="text-xs text-gray-500">Days this week</div>
                <div className="text-base font-semibold text-gray-900">{shown(fmtDays(labourGlance.weekDays))}</div>
              </div>
              <div className="rounded-lg border border-gray-200 p-2.5">
                <div className="text-xs text-gray-500">Wages this week</div>
                <div className="text-base font-semibold text-gray-900">{shown(inr(labourGlance.weekWages))}</div>
              </div>
            </div>
            <div className="mt-4 border-t pt-3 flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">Wages owed</span>
              <span className={`text-base font-semibold ${cost.labour.toPay > 0 ? 'text-orange-700' : 'text-green-700'}`} data-testid="site-labour-owed">{shown(inr(cost.labour.toPay))}</span>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'finances' && (
        <div className="space-y-6">
          <SiteCostSummary ready={figuresReady} cost={cost} money={money} onOpen={setActiveTab} otherHref={`/projects/${project.id}/other-costs`} />
          {/* Bills asked of the customer - a bill is not money in, so it sits above the income list. */}
          <BillsBlock siteId={project.id} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Money in. The latest five, each opening the payment (and its
                receipt); the rest on a page of its own (Ashwath, 18 Nov 2026). */}
            <div className="bg-white rounded-lg shadow border border-gray-200" data-testid="site-money-in-card">
              <div className="px-3 sm:px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-2">
                <h3 className="font-semibold text-gray-900">Money In (From Customer)</h3>
                <span className="text-sm font-semibold text-green-700 whitespace-nowrap" data-testid="site-money-in-total">{shown(inr(money.received))}</span>
              </div>
              <ul className="divide-y divide-gray-100 text-sm">
                {[...projectPayments].sort((a, b) => b.date - a.date).slice(0, 5).map(p => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/finance/payments/${p.id}`)}
                      className={`w-full text-left px-3 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 ${p.voided ? 'bg-gray-50' : ''}`}
                      data-testid={'site-money-in-' + p.id}
                    >
                      <span className="min-w-0">
                        <span className="block text-gray-900">{format(p.date, 'dd MMM yyyy')}</span>
                        <span className="block text-xs text-gray-500">{p.paymentMode}{p.referenceNumber ? ' · ' + p.referenceNumber : ''}</span>
                      </span>
                      <span className="shrink-0 flex items-center gap-1">
                        {p.voided ? (
                          <span className="text-right">
                            <span className="block line-through text-gray-400">₹{(p.originalAmount ?? 0).toLocaleString('en-IN')}</span>
                            <span className="block text-[11px] text-red-600 font-medium">Deleted</span>
                          </span>
                        ) : (
                          <span className="text-green-600 font-bold whitespace-nowrap">+₹{p.amount.toLocaleString('en-IN')}</span>
                        )}
                        <ChevronRight className="w-4 h-4 text-gray-300" />
                      </span>
                    </button>
                  </li>
                ))}
                {projectPayments.length === 0 && <li className="px-4 py-4 text-center text-gray-500">No payments collected yet.</li>}
              </ul>
              {projectPayments.length > 5 && (
                <Link
                  to={`/projects/${project.id}/money-in`}
                  className="flex items-center justify-center gap-1 px-4 py-3 border-t border-gray-200 text-sm font-medium text-navy-700 hover:bg-slate-50"
                  data-testid="site-money-in-full"
                >
                  View full list ({projectPayments.length}) <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </div>

            {/* WHAT THE SHOPS BILLED FOR THIS SITE. Above the expense list on
                purpose: the owner asks "what do I still owe for this job" before
                he asks to see individual lines. */}
            <SiteShopSpend projectId={project.id} />

            {/* Money paid out. The latest five, each opening the expense; the rest
                on a page of its own (Ashwath, 18 Nov 2026). */}
            <div className="bg-white rounded-lg shadow border border-gray-200" data-testid="site-money-out-card">
              <div className="px-3 sm:px-6 py-4 border-b border-gray-200 flex items-start justify-between gap-2">
                <h3 className="min-w-0 font-semibold text-gray-900 flex items-center">
                  Money paid out for this site
                  <InfoTip>Money that has left for this site - the same &ldquo;Paid out&rdquo; as the Overview. What is still owed is in the tiles above.</InfoTip>
                </h3>
                <span className="text-sm font-semibold text-red-600 whitespace-nowrap" data-testid="site-money-out-total">{shown(inr(money.paidOut))}</span>
              </div>
              <ul className="divide-y divide-gray-100 text-sm">
                {[...projectExpenses].sort((a, b) => b.date - a.date).slice(0, 5).map(e => {
                  const settles = settlementLabel(e);
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/finance/expense/${e.id}`)}
                        className={`w-full text-left px-3 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 ${e.voided ? 'bg-gray-50' : ''}`}
                        data-testid={'site-money-out-' + e.id}
                      >
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                            <span>{format(e.date, 'dd MMM yyyy')}</span>
                            {settles && <span className="font-medium px-1.5 rounded bg-slate-100 text-slate-700">{settles}</span>}
                          </span>
                          <span className="block font-medium text-gray-900 truncate">{e.description || '(no description)'}</span>
                          <span className="block text-xs text-gray-500 truncate">Paid to {e.payeeName || '—'}</span>
                        </span>
                        <span className="shrink-0 flex items-center gap-1">
                          {e.voided ? (
                            <span className="text-right">
                              <span className="block line-through text-gray-400">₹{(e.originalAmount ?? 0).toLocaleString('en-IN')}</span>
                              <span className="block text-[11px] text-red-600 font-medium">Deleted</span>
                            </span>
                          ) : (
                            <span className="text-right">
                              <span className="block text-red-600 font-bold whitespace-nowrap">−₹{e.siteAmount.toLocaleString('en-IN')}</span>
                              {/* A wage payment for several sites: this site's part of it. */}
                              {e.siteAmount !== e.amount && (
                                <span className="block text-[11px] text-gray-500 whitespace-nowrap" data-testid={'site-money-out-part-' + e.id}>
                                  this site&rsquo;s part of ₹{e.amount.toLocaleString('en-IN')}
                                </span>
                              )}
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-gray-300" />
                        </span>
                      </button>
                    </li>
                  );
                })}
                {projectExpenses.length === 0 && <li className="px-4 py-4 text-center text-gray-500">No expenses recorded yet.</li>}
              </ul>
              {projectExpenses.length > 5 && (
                <Link
                  to={`/projects/${project.id}/money-out`}
                  className="flex items-center justify-center gap-1 px-4 py-3 border-t border-gray-200 text-sm font-medium text-navy-700 hover:bg-slate-50"
                  data-testid="site-money-out-full"
                >
                  View full list ({projectExpenses.length}) <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'labour' && (
        <SiteLabourTab
          ready={figuresReady}
          project={project}
          workforce={workforce}
          attendance={attendance}
          assignments={allAssignments}
          dayPay={dayPay}
        />
      )}

      {activeTab === 'materials' && (
        <SiteMaterials
          place={project.id}
          placeName={project.title}
          closed={project.status === 'Completed'}
          historyHref={`/projects/${project.id}/materials`}
        />
      )}

      {activeTab === 'contractors' && (
        <ProjectContractorsTab projectId={project.id} />
      )}

      {/* DEMO: the schedule and the drawings, one tab with three views. */}
      {activeTab === 'schedule' && (
        <div className="space-y-4">
          <Segment
            label="Schedule views"
            className="max-w-md"
            value={planView}
            onChange={setPlanView}
            options={[
              { value: 'schedule', label: 'Schedule', testid: 'site-view-schedule' },
              { value: 'stages', label: 'Stages', testid: 'site-view-stages' },
              { value: 'plans', label: 'Plans & Ideas', testid: 'site-view-plans' },
            ]}
          />
          {planView === 'schedule' && <ScheduleTab project={project} />}
          {planView === 'stages' && <ProjectStagesTab projectId={project.id} />}
          {planView === 'plans' && <PlansIdeasTab projectId={project.id} />}
        </div>
      )}

      <PublishToWebsiteModal
        project={project}
        isOpen={showPublishModal}
        onClose={() => setShowPublishModal(false)}
      />
    </div>
  );
}
