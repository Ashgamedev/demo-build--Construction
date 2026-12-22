/**
 * The app's frame, in the Shree Radhe style (REDESIGN-PLAN.md section 3, decisions 2 and 3):
 *
 *  - Phone (< 1024px): a dark top bar (menu on Home, Back everywhere else, then the page's
 *    title and its buttons), the page, and four tabs along the bottom -
 *    Home · Sites · Attendance · Payments.
 *  - Computer (>= 1024px): a dark menu down the left with every place grouped, the top bar
 *    keeping the page title and its buttons, the page centred.
 *
 * Replaces the old Sidebar + white Header (26 Nov 2026).
 */
import { useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Menu, CalendarCheck, LogOut, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import { useAuthStore } from '../store/authStore';
import { useUIStore } from '../store/uiStore';
import { useBrand } from '../lib/brand';
import { BrandMark } from '../components/BrandMark';
import { ConnectionStatus } from '../components/ConnectionStatus';
import { Sheet } from '../ui/Sheet';
import { IconCircle } from '../ui/surfaces';
import { HOME, OVERVIEW, navFor, isActive, defaultTitle, parentPath } from './nav';
import { NotificationsButton, AccountButton } from './BarButtons';
import { useSignOut } from './useSignOut';

/** The brand as the side menu and the Home bar show it: logo, then the name in two lines. */
function BrandBlock({ compact = false }: { compact?: boolean }) {
  const brand = useBrand();
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <BrandMark className={compact ? 'h-9 w-9' : 'h-11 w-11'} plate />
      <div className="min-w-0 leading-tight">
        {/* Wraps onto a second line rather than being cut off ("THIRAN BUILDERS / & DEVELOPERS"). */}
        <div className={clsx('line-clamp-2 font-bold leading-[1.15] tracking-wide text-white', compact ? 'text-[15px]' : 'text-[16px]')}>{brand.upper}</div>
      </div>
    </div>
  );
}

export function TopBar({
  setHost,
  claimed,
  backTo,
}: {
  setHost: (el: HTMLDivElement | null) => void;
  claimed: boolean;
  backTo?: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { openSidebar } = useUIStore();
  const isHome = location.pathname === '/';

  const goBack = () => {
    // "default" = this page was opened straight from a link or a reload: there is nothing in
    // the app to go back to, so go up to the page above it instead of leaving the app.
    if (location.key !== 'default') navigate(-1);
    else navigate(backTo || parentPath(location.pathname));
  };

  return (
    <header className="shrink-0 bg-bar pt-[env(safe-area-inset-top)] text-white">
      <div className="flex min-h-14 items-center gap-1 px-1.5 py-1 sm:px-3 lg:h-16 lg:gap-2 lg:px-6 lg:py-0">
        {isHome ? (
          <button
            type="button"
            onClick={openSidebar}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 lg:hidden"
            aria-label="Open menu"
            data-testid="open-menu"
          >
            <Menu className="h-6 w-6" />
          </button>
        ) : (
          <button
            type="button"
            onClick={goBack}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 lg:-ml-2"
            aria-label="Back"
            data-testid="bar-back"
          >
            <ArrowLeft className="h-6 w-6" />
          </button>
        )}

        {isHome && !claimed && (
          <div className="min-w-0 flex-1 lg:hidden">
            <BrandBlock compact />
          </div>
        )}
        {!claimed && (
          <h1 className={clsx('min-w-0 flex-1 truncate text-[19px] font-medium lg:text-xl', isHome && 'hidden lg:block')}>
            {defaultTitle(location.pathname)}
          </h1>
        )}
        {/* A page's <PageTitle> is drawn in here. */}
        <div ref={setHost} className={clsx('min-w-0 items-center', claimed ? 'flex flex-1' : 'hidden')} />

        <div className="flex shrink-0 items-center gap-1">
          <ConnectionStatus />
          {/* On a phone an inner page keeps the bar for its own title and buttons. */}
          <div className={clsx('items-center gap-1', isHome ? 'flex' : 'hidden lg:flex')}>
            <NotificationsButton />
            <AccountButton />
          </div>
        </div>
      </div>
    </header>
  );
}

/** The four tabs along the bottom of a phone (decision 2). */
const TABS = [
  { name: 'Home', href: '/', testid: 'tab-home' },
  { name: 'Sites', href: '/projects', testid: 'tab-sites' },
  { name: 'Attendance', href: '/attendance', testid: 'tab-attendance' },
  { name: 'Payments', href: '/finance', testid: 'tab-payments' },
];

export function BottomTabs() {
  const location = useLocation();
  const icons = Object.fromEntries(
    [HOME, ...navFor('owner').flatMap((g) => g.items)].map((i) => [i.href, i.icon]),
  );
  return (
    <nav
      className="grid shrink-0 grid-cols-4 border-t border-line bg-white px-1 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5 lg:hidden"
      aria-label="Main tabs"
    >
      {TABS.map((t) => {
        const Icon = icons[t.href];
        const on = isActive(t.href, location.pathname);
        return (
          <NavLink
            key={t.href}
            to={t.href}
            end={t.href === '/'}
            data-testid={t.testid}
            className={clsx(
              'flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-lg text-[13px]',
              on ? 'font-semibold text-accent-ink' : 'text-gray-500',
            )}
          >
            <span className={clsx('flex h-7 w-12 items-center justify-center rounded-full', on && 'bg-accent-pale')}>
              {Icon && <Icon className="h-[22px] w-[22px]" aria-hidden="true" />}
            </span>
            {t.name}
          </NavLink>
        );
      })}
    </nav>
  );
}

/** The menu down the left on a computer: brand, Mark attendance, every place, who is signed in. */
export function SideNav() {
  const { user } = useAuthStore();
  const location = useLocation();
  const { signOut, error } = useSignOut();
  const groups = navFor(user?.role);
  const link = (i: typeof HOME) => {
    const on = isActive(i.href, location.pathname);
    return (
      <Link
        key={i.href}
        to={i.href}
        aria-current={on ? 'page' : undefined}
        className={clsx(
          'flex min-h-[36px] items-center gap-3 rounded-lg px-3 text-[14.5px] transition-colors',
          on ? 'bg-white/10 font-semibold text-white shadow-[inset_3px_0_0_#f2a33a]' : 'text-white/80 hover:bg-white/[0.07] hover:text-white',
        )}
      >
        <i.icon className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
        <span className="truncate">{i.name}</span>
      </Link>
    );
  };
  return (
    <aside className="hidden w-[252px] shrink-0 flex-col gap-4 overflow-y-auto bg-bar px-3.5 pb-4 pt-5 text-white [scrollbar-color:#2f5a43_transparent] [scrollbar-width:thin] lg:flex" aria-label="Main menu">
      <div className="px-2">
        <BrandBlock />
      </div>
      <Link
        to="/attendance"
        className="flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-accent font-semibold text-white hover:bg-accent-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
      >
        <CalendarCheck className="h-[18px] w-[18px]" aria-hidden="true" />
        Mark attendance
      </Link>
      <nav className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          {link(HOME)}
          {link(OVERVIEW)}
        </div>
        {groups.map((g) => (
          <div key={g.title} className="flex flex-col gap-0.5">
            <h2 className="mb-0.5 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/50">{g.title}</h2>
            {g.items.map(link)}
          </div>
        ))}
      </nav>
      <div className="mt-auto border-t border-white/10 pt-3">
        <div className="px-3 text-[11.5px] text-white/55">Signed in as</div>
        <div className="truncate px-3 text-[14.5px] font-medium">{user?.name}</div>
        <button
          type="button"
          onClick={signOut}
          title="Logout"
          className="mt-1 flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-left text-[13px] text-white/70 hover:bg-white/[0.07] hover:text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
        </button>
        {error && (
          <p className="px-3 text-xs text-red-200" role="alert">
            Could not sign out - you are still signed in. {error}
          </p>
        )}
      </div>
    </aside>
  );
}

/** The phone's menu (the ≡ on Home): every place, grouped, then Sign out. */
export function MenuSheet() {
  const { user } = useAuthStore();
  const { isSidebarOpen, closeSidebar } = useUIStore();
  const location = useLocation();
  const { signOut, error } = useSignOut();
  const groups = navFor(user?.role);

  // Going somewhere closes the menu.
  useEffect(() => {
    closeSidebar();
  }, [location.pathname, closeSidebar]);

  return (
    <Sheet open={isSidebarOpen} onClose={closeSidebar} title="Menu" subtitle={user?.name} testid="menu-sheet">
      <div className="space-y-4">
        {[{ title: '', items: [HOME, OVERVIEW] }, ...groups].map((g, gi) => (
          <div key={gi}>
            {g.title && <h3 className="mb-1 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{g.title}</h3>}
            <div className="overflow-hidden rounded-xl border border-line">
              {g.items.map((i) => (
                <Link key={i.href} to={i.href} className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-b-0 hover:bg-gray-50">
                  <IconCircle icon={i.icon} tone={i.tone} size="sm" />
                  <span className="flex-1 text-[15px] text-gray-900">{i.name}</span>
                  <ChevronRight className="h-4 w-4 text-gray-400" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={signOut}
          title="Logout"
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#ebc4bd] text-[15px] font-medium text-red-700 hover:bg-red-50"
        >
          <LogOut className="h-5 w-5" /> Sign out
        </button>
        {error && (
          <p className="text-sm text-red-700" role="alert">
            Could not sign out - you are still signed in. {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
