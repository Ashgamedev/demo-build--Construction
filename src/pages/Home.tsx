/**
 * HOME - the first page (REDESIGN-PLAN.md decision 3, Ashwath 26 Nov 2026): the business
 * name, three big tiles for what the owner opens every day, and every module as an icon.
 * Today's dashboard is one of those icons ("Overview"); nothing on it was removed.
 *
 * The three figures use the same rules as the screens they open, so they always agree:
 *  - Sites: running sites (status "In Progress"), as the Sites list counts them.
 *  - Attendance: people still to mark today - the attendance screen's "Not marked" count
 *    (lib/attendanceList.ts, the one rule both use).
 *  - Saturday: the settle-up's "Total to pay" for all sites - wages owed + money to pay back + shop bills unpaid +
 *    what is left on contracts (lib/ledger.ts companyWidePayablePending).
 */
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CalendarCheck, MapPin, CalendarDays, AlertTriangle } from 'lucide-react';
import { format, startOfDay, endOfDay } from 'date-fns';
import { useBrand } from '../lib/brand';
import { useAuthStore } from '../store/authStore';
import { useProjectStore } from '../store/projectStore';
import { useWorkforceStore } from '../store/workforceStore';
import { useAttendanceStore } from '../store/attendanceStore';
import { useBillStore } from '../store/billStore';
import { useContractorStore } from '../store/contractorStore';
import { buildWageBalances, companyWidePayablePending } from '../lib/ledger';
import { usePayBackStore } from '../store/payBackStore';
import { attendanceListPeople } from '../lib/attendanceList';
import { navFor, OVERVIEW } from '../app/nav';
import { Card, SectionTitle, IconCircle, Fab, type Tone } from '../ui';
import type { LucideIcon } from 'lucide-react';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function MainTile({
  to,
  icon,
  tone,
  label,
  value,
  note,
  testid,
}: {
  to: string;
  icon: LucideIcon;
  tone: Tone;
  label: string;
  value: string;
  note: string;
  testid: string;
}) {
  return (
    <Link
      to={to}
      data-testid={testid}
      className="flex min-h-[148px] flex-col justify-between gap-3 rounded-xl border border-line bg-white p-3 shadow-tile transition-shadow hover:shadow-[0_6px_16px_rgba(18,50,79,0.10)] sm:p-5"
    >
      <IconCircle icon={icon} tone={tone} size="lg" />
      <div className="min-w-0">
        <div className="break-words text-[17px] font-semibold leading-tight tabular-nums text-gray-900 sm:text-[22px]">{value}</div>
        <div className="mt-0.5 text-[13px] leading-snug text-muted sm:text-[13px]">{note}</div>
        <div className="mt-2 flex items-center justify-between gap-1 text-[14px] text-gray-800 sm:text-[15px]">
          <span className="min-w-0 break-words">{label}</span>
          <ChevronRight className="hidden h-4 w-4 shrink-0 text-gray-400 sm:block" aria-hidden="true" />
        </div>
      </div>
    </Link>
  );
}

export function Home() {
  const brand = useBrand();
  const { user } = useAuthStore();
  const { projects, loading: projLoading, error: projError, subscribeProjects } = useProjectStore();
  const { workforce, loading: wfLoading, error: wfError, subscribeWorkforce } = useWorkforceStore();
  const { records, wagePayments, loading: attLoading, error: attError, subscribeByDateRange, subscribeWagePayments } = useAttendanceStore();
  const { bills } = useBillStore(); // the frame (Layout) already keeps bills live
  const { allAssignments, allAssignmentsLoaded, subscribeAllAssignments } = useContractorStore();
  const { payBacks, subscribe: subscribePayBacks } = usePayBackStore();

  const today = startOfDay(new Date()).getTime();

  useEffect(() => {
    const unsubs = [
      subscribeProjects(),
      subscribeWorkforce(),
      // All days: wages owed are an all-time balance, exactly as the settle-up reads them.
      subscribeByDateRange(0, endOfDay(new Date()).getTime()),
      subscribeWagePayments(),
      subscribeAllAssignments(),
      subscribePayBacks(),
    ];
    return () => unsubs.forEach((u) => typeof u === 'function' && u());
  }, [subscribeProjects, subscribeWorkforce, subscribeByDateRange, subscribeWagePayments, subscribeAllAssignments, subscribePayBacks]);

  const running = projects.filter((p) => p.status === 'In Progress').length;

  const notMarked = useMemo(() => {
    const marked = new Set(records.filter((r) => r.date === today).map((r) => r.workforceId));
    return attendanceListPeople(workforce).filter((w) => !marked.has(w.id)).length;
  }, [records, workforce, today]);

  const toPay = useMemo(() => {
    const owed = buildWageBalances({ workforce, attendance: records, wagePayments }).filter((b) => b.owed > 0);
    return companyWidePayablePending(bills, allAssignments, owed, payBacks);
  }, [workforce, records, wagePayments, bills, allAssignments, payBacks]);

  const peopleReady = !wfLoading && !attLoading;
  const payReady = peopleReady && allAssignmentsLoaded;
  const errors = [projError, wfError, attError].filter(Boolean) as string[];

  const modules = [...navFor(user?.role).flatMap((g) => g.items), OVERVIEW];

  return (
    <div className="space-y-5">
      <section>
        <div className="text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Your business</div>
        <h2 className="mt-1 text-[21px] font-semibold leading-tight text-gray-900">{brand.name}</h2>
        <div className="mt-1 text-[13px] text-muted">{format(new Date(), 'EEEE, d MMMM yyyy')}</div>
      </section>

      {errors.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>Some figures could not load: {errors.join(' · ')}</div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <MainTile
          to="/projects"
          icon={MapPin}
          tone="leaf"
          label="Sites"
          value={projLoading ? '…' : String(running)}
          note="running"
          testid="home-tile-sites"
        />
        <MainTile
          to="/attendance"
          icon={CalendarCheck}
          tone="blue"
          label="Attendance"
          value={!peopleReady ? '…' : notMarked === 0 ? 'All' : String(notMarked)}
          note={!peopleReady ? 'today' : notMarked === 0 ? 'marked today' : 'not marked today'}
          testid="home-tile-attendance"
        />
        <MainTile
          to="/settlements"
          icon={CalendarDays}
          tone="amber"
          label="Settlement"
          value={payReady ? inr(toPay) : '…'}
          note="to pay"
          testid="home-tile-saturday"
        />
      </div>

      <Card className="!p-3 sm:!p-5">
        <SectionTitle title="Quick actions" className="mb-5 px-1 pt-1 sm:p-0" />
        <div className="grid grid-cols-4 gap-x-1 gap-y-5 sm:grid-cols-5 sm:gap-x-2 lg:grid-cols-7">
          {modules.map((m) => (
            <Link
              key={m.href}
              to={m.href}
              data-testid={'home-go' + (m.href === '/' ? '-home' : m.href.replace(/\//g, '-'))}
              className="flex flex-col items-center gap-2 rounded-lg p-1 text-center text-[13px] leading-snug text-gray-700 hover:bg-gray-50"
            >
              <IconCircle icon={m.icon} tone={m.tone} size="lg" />
              <span className="break-words">{m.name}</span>
            </Link>
          ))}
        </div>
      </Card>

      <div className="lg:hidden">
        <Fab icon={CalendarCheck} label="Mark attendance" to="/attendance" testid="home-fab-attendance" />
      </div>
    </div>
  );
}
