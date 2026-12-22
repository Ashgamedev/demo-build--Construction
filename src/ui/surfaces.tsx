/**
 * Cards, rows and tiles - the surfaces every list and summary is built from
 * (REDESIGN-PLAN.md section 2, taken from the Shree Radhe app). No business logic here:
 * a page hands in what to show and where a tap goes.
 */
import type { ReactNode, HTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { toneClass, type Tone } from './tones';

/** A white card: soft border, 12px corners, a faint shadow. */
export function Card({
  className,
  padded = true,
  children,
  ...rest
}: { padded?: boolean } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx('rounded-xl border border-line bg-white shadow-card', padded && 'p-4 sm:p-5', className)} {...rest}>
      {children}
    </div>
  );
}

/** A section heading with an optional link or button on the right ("View full list"). */
export function SectionTitle({
  title,
  count,
  action,
  className,
}: {
  title: ReactNode;
  count?: number;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('mb-2 flex items-center justify-between gap-3', className)}>
      <h2 className="text-[17px] font-semibold text-gray-900">
        {title}
        {count != null && <span className="ml-1.5 font-normal text-muted">({count})</span>}
      </h2>
      {action && <div className="shrink-0 text-sm">{action}</div>}
    </div>
  );
}

/** The "View full list ›" style link used at the foot or top of a short list. */
export function MoreLink({ to, children, testid }: { to: string; children: ReactNode; testid?: string }) {
  return (
    <Link
      to={to}
      data-testid={testid}
      className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-accent-ink hover:underline"
    >
      {children}
      <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

/**
 * One record as a card: title and amount on top, a small line under it, a status badge,
 * and an action row along the bottom ("Open site ›"). `extra` puts small buttons (Edit) at
 * the right of that row, outside the link, so they never open the record by mistake.
 */
export function RecordCard({
  to,
  title,
  sub,
  amount,
  amountSub,
  badge,
  action,
  extra,
  children,
  testid,
  className,
}: {
  to?: string;
  title: ReactNode;
  sub?: ReactNode;
  amount?: ReactNode;
  amountSub?: ReactNode;
  badge?: ReactNode;
  /** Words on the bottom action row; the row is a link when `to` is given. */
  action?: ReactNode;
  extra?: ReactNode;
  children?: ReactNode;
  testid?: string;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-[16px] font-medium leading-snug text-gray-900">{title}</h3>
          {sub && <div className="mt-1 text-[13px] text-muted">{sub}</div>}
        </div>
        {(amount != null || badge) && (
          <div className="max-w-[45%] shrink-0 text-right sm:max-w-none">
            {amount != null && <div className="whitespace-nowrap text-[16px] font-semibold tabular-nums text-gray-900">{amount}</div>}
            {amountSub && <div className="mt-0.5 text-[13px] text-muted">{amountSub}</div>}
            {badge && <div className="mt-1.5">{badge}</div>}
          </div>
        )}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </>
  );
  const mainCls = 'block px-4 pb-3 pt-4 sm:px-5';
  const actionInner = (
    <>
      <span className="min-w-0 flex-1">{action}</span>
      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </>
  );
  const actionCls = 'flex min-h-[44px] flex-1 items-center gap-2 px-4 py-2.5 text-[14px] text-accent-ink sm:px-5';
  return (
    <div
      className={clsx('overflow-hidden rounded-xl border border-line bg-white shadow-card', to && 'transition-shadow hover:shadow-tile', className)}
      data-testid={testid}
    >
      {to ? <Link to={to} className={mainCls}>{body}</Link> : <div className={mainCls}>{body}</div>}
      {(action || extra) && (
        <div className="flex items-stretch border-t border-line">
          {action ? (to ? <Link to={to} className={clsx(actionCls, 'hover:bg-gray-50')}>{actionInner}</Link> : <div className={actionCls}>{actionInner}</div>) : <div className="flex-1" />}
          {extra && <div className="flex shrink-0 items-center gap-1 border-l border-line px-1.5">{extra}</div>}
        </div>
      )}
    </div>
  );
}

/**
 * A row in a list: name and a small line on the left, a figure and its label on the right,
 * an arrow when it opens something. Rows sit inside a Card with `padded={false}`.
 */
export function ListRow({
  to,
  onClick,
  title,
  sub,
  value,
  valueSub,
  valueTone,
  leading,
  chevron,
  testid,
  className,
}: {
  to?: string;
  onClick?: () => void;
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  valueSub?: ReactNode;
  valueTone?: 'default' | 'good' | 'bad' | 'warn' | 'muted';
  leading?: ReactNode;
  chevron?: boolean;
  testid?: string;
  className?: string;
}) {
  const tone = {
    default: 'text-gray-900',
    good: 'text-green-700',
    bad: 'text-red-700',
    warn: 'text-amber-700',
    muted: 'text-muted',
  }[valueTone || 'default'];
  const showChevron = chevron ?? Boolean(to || onClick);
  // Phone (19 Dec 2026, G19): the value column takes at most ~45% of the row, so a long note under the amount wraps instead of squeezing the name.
  const inner = (
    <>
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="min-w-0 flex-1">
        <div className="break-words text-[15px] text-gray-900">{title}</div>
        {sub && <div className="mt-0.5 text-[13px] text-muted">{sub}</div>}
      </div>
      {(value != null || valueSub) && (
        <div className="max-w-[45%] shrink-0 text-right sm:max-w-none">
          {value != null && <div className={clsx('whitespace-nowrap text-[15px] font-medium tabular-nums', tone)}>{value}</div>}
          {valueSub && <div className="mt-0.5 text-[13px] text-muted">{valueSub}</div>}
        </div>
      )}
      {showChevron && <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />}
    </>
  );
  const cls = clsx(
    'flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left last:border-b-0 sm:px-5',
    (to || onClick) && 'hover:bg-gray-50',
    className,
  );
  if (to) return <Link to={to} className={cls} data-testid={testid}>{inner}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls} data-testid={testid}>{inner}</button>;
  return <div className={cls} data-testid={testid}>{inner}</div>;
}

/** A tinted circle holding an icon - the Home grid and tiles use it. */
export function IconCircle({ icon: Icon, tone = 'leaf', size = 'md' }: { icon: LucideIcon; tone?: Tone; size?: 'sm' | 'md' | 'lg' }) {
  const box = { sm: 'h-9 w-9', md: 'h-11 w-11', lg: 'h-12 w-12' }[size];
  const ico = { sm: 'h-[18px] w-[18px]', md: 'h-[22px] w-[22px]', lg: 'h-6 w-6' }[size];
  return (
    <span className={clsx('inline-flex shrink-0 items-center justify-center rounded-full', box, toneClass[tone])}>
      <Icon className={ico} aria-hidden="true" />
    </span>
  );
}

/** A figure with its label: "Cash in hand ₹1,20,000". Opens its list when `to` is given. */
export function StatTile({
  label,
  value,
  note,
  icon,
  tone = 'leaf',
  to,
  testid,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  to?: string;
  testid?: string;
  className?: string;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] text-muted">{label}</div>
          <div className="mt-1 break-words text-[20px] font-semibold leading-tight tabular-nums text-gray-900">{value}</div>
          {note && <div className="mt-1 text-[13px] text-muted">{note}</div>}
        </div>
        {icon ? <IconCircle icon={icon} tone={tone} size="sm" /> : to ? <ChevronRight className="h-4 w-4 text-gray-400" aria-hidden="true" /> : null}
      </div>
    </>
  );
  const cls = clsx('block rounded-xl border border-line bg-white p-4 shadow-card', to && 'transition-shadow hover:shadow-tile', className);
  if (to) return <Link to={to} className={cls} data-testid={testid}>{inner}</Link>;
  return <div className={cls} data-testid={testid}>{inner}</div>;
}
