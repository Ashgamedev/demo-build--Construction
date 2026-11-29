import { useCallback, useEffect, useState } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { clsx } from 'clsx';
import { useAuthStore } from '../store/authStore';
import { useBillStore } from '../store/billStore';
import { useNotificationStore } from '../store/notificationStore';
import { billReminderCandidates } from '../lib/ledger';
import { ErrorBoundary } from './ErrorBoundary';
import { Loader2 } from 'lucide-react';
import { TitleSlotContext, type TitleClaim } from '../ui/titleSlot';
import { TopBar, BottomTabs, SideNav, MenuSheet } from '../app/Frame';
import { useScrollMemory } from '../app/useScrollMemory';

export function Layout() {
  const { user, loading, initialized, initialize } = useAuthStore();
  const { bills, subscribeBills } = useBillStore();
  const { createIfNotExists, subscribeNotifications } = useNotificationStore();
  const location = useLocation();

  // Where a page's <PageTitle> is drawn (the top bar), and the pages that have named
  // themselves. The last one mounted wins.
  const [titleHost, setTitleHost] = useState<HTMLDivElement | null>(null);
  const [claims, setClaims] = useState<TitleClaim[]>([]);
  const claim = useCallback((c: TitleClaim) => {
    setClaims((all) => [...all, c]);
    return () => setClaims((all) => all.filter((x) => x !== c));
  }, []);
  const top = claims[claims.length - 1];
  const [main, setMain] = useState<HTMLElement | null>(null);
  useScrollMemory(main);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  // Supervisors never see this shell at all (redirected below) - these
  // subscriptions are for the finance data they have no rules access to
  // anyway, so skip them for that role rather than throw permission errors.
  const isRestrictedRole = user?.role === 'supervisor';

  useEffect(() => {
    if (user && !isRestrictedRole) {
      const unsubBills = subscribeBills();
      const unsubNotif = subscribeNotifications();
      return () => { unsubBills(); unsubNotif(); };
    }
  }, [user, isRestrictedRole, subscribeBills, subscribeNotifications]);

  // Generate reminders for bills due soon or overdue, whenever the CRM is open.
  // See lib/ledger.ts:billReminderCandidates for what this can and can't guarantee.
  // Each reminder is created at most once ever (createIfNotExists uses the
  // candidate's key as the document id, so re-running this on every load is
  // safe and never produces duplicates).
  useEffect(() => {
    if (isRestrictedRole || bills.length === 0) return;
    for (const candidate of billReminderCandidates(bills)) {
      createIfNotExists(candidate.key, {
        title: candidate.title,
        message: candidate.message,
        type: 'Payment Due',
        isRead: false,
        relatedEntityId: candidate.key,
        dueDate: candidate.bill.dueDate,
      });
    }
  }, [bills, createIfNotExists, isRestrictedRole]);

  if (loading || !initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ground">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // A supervisor gets their own dedicated screen, never this one - not just
  // because the data would fail to load under the database rules, but so
  // they're never shown a menu full of links to things they can't open.
  if (user.role === 'supervisor') {
    return <Navigate to="/supervisor" replace />;
  }

  return (
    // h-[100dvh] + overflow-hidden pins the frame to exactly the screen so ONLY <main>
    // scrolls: the menu, the top bar and the phone tabs never scroll away on a long page
    // (_core/CHECKLIST.md A8). dvh, not vh, so a phone's own address bar never hides the tabs.
    <TitleSlotContext.Provider value={{ host: titleHost, claim }}>
      <div className="flex h-[100dvh] overflow-hidden bg-ground text-gray-900">
        <SideNav />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <TopBar setHost={setTitleHost} claimed={claims.length > 0} backTo={top?.backTo} />
          <main ref={setMain} className="flex-1 overflow-y-auto overflow-x-hidden">
            <div
              className={clsx(
                'mx-auto w-full px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-6',
                top?.wide ? 'max-w-none' : 'max-w-[1080px]',
              )}
            >
              {/* Scoped to the page content so a broken screen leaves the menu and the
                  top bar usable, and keyed on the route so navigating away clears the
                  error rather than staying stuck. */}
              <ErrorBoundary variant="page" resetKey={location.pathname}>
                <Outlet />
              </ErrorBoundary>
            </div>
          </main>
          <BottomTabs />
        </div>
        <MenuSheet />
      </div>
    </TitleSlotContext.Provider>
  );
}
