/**
 * Every place in the app, ONCE: the computer's side menu, the phone's menu sheet, the Home
 * grid and the top bar's default title all read this list (REDESIGN-PLAN.md section 3), so
 * a module can never be in one menu and missing from another.
 *
 * DEMO (Thiran Builders): the builder screens are Alpha Engineering's; the demo adds a
 * SALES group - Leads, Quotations, Agreements, Case Studies - which only the demo has.
 */
import {
  LayoutDashboard, Users, MapPin, HardHat, IndianRupee, Settings, BarChart, CalendarCheck,
  ShoppingCart, CalendarDays, Store, Package, HandCoins, Home, UserCircle, FileText, FileSignature, Globe, ReceiptText,
  type LucideIcon,
} from 'lucide-react';
import type { Tone } from '../ui/tones';

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  tone: Tone;
  ownerOnly?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const HOME: NavItem = { name: 'Home', href: '/', icon: Home, tone: 'leaf' };
export const OVERVIEW: NavItem = { name: 'Overview', href: '/overview', icon: LayoutDashboard, tone: 'grey' };

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Work',
    items: [
      { name: 'Sites', href: '/projects', icon: MapPin, tone: 'leaf' },
      { name: 'Attendance', href: '/attendance', icon: CalendarCheck, tone: 'blue' },
      { name: 'Settlement', href: '/settlements', icon: CalendarDays, tone: 'amber' },
      { name: 'Workforce', href: '/workforce', icon: HardHat, tone: 'teal' },
    ],
  },
  {
    title: 'Money',
    items: [
      { name: 'Payments', href: '/finance', icon: IndianRupee, tone: 'leaf' },
      { name: 'Customer Bills', href: '/customer-bills', icon: ReceiptText, tone: 'blue' },
      { name: 'Purchases', href: '/purchases', icon: ShoppingCart, tone: 'coral' },
      { name: 'Shops', href: '/vendors', icon: Store, tone: 'violet' },
      { name: 'To Pay Back', href: '/pay-backs', icon: HandCoins, tone: 'amber' },
    ],
  },
  {
    title: 'Sales',
    items: [
      { name: 'Leads', href: '/leads', icon: UserCircle, tone: 'blue' },
      { name: 'Quotations', href: '/quotations', icon: FileText, tone: 'leaf' },
      { name: 'Agreements', href: '/agreements', icon: FileSignature, tone: 'violet' },
      { name: 'Case Studies', href: '/case-studies', icon: Globe, tone: 'teal' },
    ],
  },
  {
    title: 'Records',
    items: [
      { name: 'Customers', href: '/customers', icon: Users, tone: 'blue' },
      { name: 'Products', href: '/products', icon: Package, tone: 'teal' },
      { name: 'Reports', href: '/reports', icon: BarChart, tone: 'violet' },
    ],
  },
  {
    title: 'Business',
    items: [{ name: 'Settings', href: '/settings', icon: Settings, tone: 'grey', ownerOnly: true }],
  },
];

/** The groups this person may see (Settings is the owner's alone). */
export function navFor(role: string | undefined): NavGroup[] {
  return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.ownerOnly || role === 'owner') })).filter(
    (g) => g.items.length > 0,
  );
}

/** Is this nav item the open one? Home only on "/" itself. */
export function isActive(href: string, pathname: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
}

const EXTRA_TITLES: [string, string][] = [
  ['/overview', 'Overview'],
  ['/ui', 'Screen parts'],
];

/** The title the top bar shows for a page that has not named itself with <PageTitle>. */
export function defaultTitle(pathname: string): string {
  if (pathname === '/') return 'Home';
  for (const [href, name] of EXTRA_TITLES) if (isActive(href, pathname)) return name;
  let best: NavItem | null = null;
  for (const g of NAV_GROUPS)
    for (const i of g.items) if (isActive(i.href, pathname) && (!best || i.href.length > best.href.length)) best = i;
  return best?.name || '';
}

/**
 * Where Back goes when a page was opened straight from a link (nothing to go back to): the
 * module's own list, or Home from a list. A page can name a closer parent with
 * <PageTitle backTo>.
 */
export function parentPath(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  return parts.length <= 1 ? '/' : '/' + parts[0];
}
