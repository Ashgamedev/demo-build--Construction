/**
 * Form parts: a labelled field, the one input look, buttons, badges, the empty state and the
 * floating button (REDESIGN-PLAN.md section 2).
 */
import type { ReactNode, ButtonHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { Loader2, type LucideIcon } from 'lucide-react';
import { buttonClass, type ButtonVariant } from './classes';

/** Label above, the box, then a hint or the error under it. */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-gray-600">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-[13px] text-red-700" role="alert">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[13px] text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  icon: Icon,
  loading,
  children,
  className,
  type = 'button',
  disabled,
  ...rest
}: {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  block?: boolean;
  icon?: LucideIcon;
  loading?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={clsx(buttonClass(variant, size, block), className)} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : Icon ? <Icon className="h-[18px] w-[18px]" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  block,
  icon: Icon,
  children,
  className,
  testid,
}: {
  to: string;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  block?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
  testid?: string;
}) {
  return (
    <Link to={to} className={clsx(buttonClass(variant, size, block), className)} data-testid={testid}>
      {Icon && <Icon className="h-[18px] w-[18px]" aria-hidden="true" />}
      {children}
    </Link>
  );
}

export type BadgeTone = 'green' | 'amber' | 'red' | 'grey' | 'blue' | 'violet';

/** A small status pill: Paid / Part paid / Unpaid / Running / Completed. */
export function Badge({ tone = 'grey', children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[13px] font-medium',
        {
          green: 'border-[#b9dcc6] bg-[#f0f8f3] text-[#256b43]',
          amber: 'border-[#ecd8ab] bg-[#fff8e8] text-[#8a5d17]',
          red: 'border-[#ebc4bd] bg-[#fff4f2] text-[#a3403a]',
          grey: 'border-gray-200 bg-gray-50 text-gray-600',
          blue: 'border-[#c4d7e6] bg-[#f1f6fa] text-[#36678c]',
          violet: 'border-[#d9c9e6] bg-[#f6f1fa] text-[#74508c]',
        }[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Nothing to show yet: an icon and one plain line. */
export function Empty({ icon: Icon, title, children, className }: { icon?: LucideIcon; title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={clsx('px-4 py-10 text-center', className)}>
      {Icon && <Icon className="mx-auto mb-3 h-9 w-9 text-gray-300" strokeWidth={1.25} aria-hidden="true" />}
      <p className="text-[15px] text-gray-600">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-xs text-[13px] text-muted">{children}</div>}
    </div>
  );
}

/**
 * The one obvious "add" on a page, floating at the bottom centre above the phone tabs
 * (beside the side menu on a computer). Pages that use it leave room under their content -
 * the frame already pads the bottom.
 */
export function Fab({
  icon: Icon,
  label,
  to,
  onClick,
  testid,
  className,
}: {
  icon: LucideIcon;
  label: string;
  to?: string;
  onClick?: () => void;
  testid?: string;
  className?: string;
}) {
  const cls = clsx(
    'fixed left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-2.5 whitespace-nowrap rounded-full bg-accent px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_6px_18px_rgba(37,114,73,0.35)] hover:bg-accent-ink',
    'bottom-[calc(76px+env(safe-area-inset-bottom))] lg:bottom-8 lg:left-[calc(50%+126px)]',
    className,
  );
  const inner = (
    <>
      <Icon className="h-5 w-5" aria-hidden="true" />
      {label}
    </>
  );
  if (to) return <Link to={to} className={cls} data-testid={testid}>{inner}</Link>;
  return <button type="button" onClick={onClick} className={cls} data-testid={testid}>{inner}</button>;
}
