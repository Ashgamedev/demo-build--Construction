/**
 * A page's title and its main buttons - drawn in the dark top bar, the way a phone app does
 * it (Shree Radhe's PageHeading, REDESIGN-PLAN.md section 2). The page says what it is
 * called; the bar decides where it goes. Outside the app frame (the supervisor's own screen)
 * it falls back to an ordinary heading in the page.
 *
 *   <PageTitle title="Sites" actions={<BarAction icon={Plus} label="Add site" onClick={...} />} />
 */
import { useContext, useLayoutEffect, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import type { LucideIcon } from 'lucide-react';
import { TitleSlotContext } from './titleSlot';

export function PageTitle({
  title,
  subtitle,
  actions,
  backTo,
  wide,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  backTo?: string;
  wide?: boolean;
}) {
  const slot = useContext(TitleSlotContext);
  const claim = slot?.claim;
  useLayoutEffect(() => (claim ? claim({ backTo, wide }) : undefined), [claim, backTo, wide]);

  if (slot?.host) {
    return createPortal(
      <div className="flex min-w-0 flex-1 items-center gap-2" data-page-title>
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-2 break-words text-[18px] font-medium leading-tight text-white lg:truncate lg:text-xl">{title}</h1>
          {subtitle && <p className="mt-0.5 line-clamp-2 break-words text-[13px] leading-tight text-white/70 lg:truncate">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>,
      slot.host,
    );
  }

  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2 [&_.bar-action]:bg-accent [&_.bar-action]:text-white">{actions}</div>}
    </div>
  );
}

/**
 * A button in the top bar. On a phone it is the icon alone (the label is read out to screen
 * readers and shown as a tooltip); from tablet width the label is written beside it.
 */
export function BarAction({
  icon: Icon,
  label,
  to,
  showLabel = 'sm',
  className,
  ...rest
}: {
  icon: LucideIcon;
  label: string;
  to?: string;
  /** From which width the label is written out. 'always' writes it on a phone too. */
  showLabel?: 'sm' | 'lg' | 'always' | 'never';
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const labelClass = {
    sm: 'hidden sm:inline',
    lg: 'hidden lg:inline',
    always: 'inline',
    never: 'sr-only',
  }[showLabel];
  const cls = clsx(
    'bar-action inline-flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-white',
    'hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 disabled:opacity-50',
    className,
  );
  const inner = (
    <>
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className={labelClass}>{label}</span>
    </>
  );
  if (to) {
    // A link takes the button's tooltip and test id too (title is the longer explanation).
    const extra = rest as Record<string, unknown>;
    return (
      <Link
        to={to}
        className={cls}
        title={(extra.title as string | undefined) || label}
        aria-label={label}
        data-testid={extra['data-testid'] as string | undefined}
      >
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} title={label} aria-label={label} {...rest}>
      {inner}
    </button>
  );
}
