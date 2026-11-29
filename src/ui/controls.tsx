/**
 * Finding and narrowing: the search box, chips, the two-way segment and text tabs
 * (REDESIGN-PLAN.md section 2, Shree Radhe's .search / .chips / .segment / .tabs).
 */
import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Search, X, type LucideIcon } from 'lucide-react';

/** Search with an icon in front; filter or sort buttons can sit beside it as children. */
export function SearchBox({
  value,
  onChange,
  placeholder = 'Search',
  ariaLabel,
  testid,
  children,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Read out to screen readers; the placeholder when not given. */
  ariaLabel?: string;
  testid?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('flex items-stretch gap-2', className)}>
      <label className="flex min-h-[44px] w-full min-w-0 items-center gap-2.5 rounded-lg border border-gray-300 bg-white px-3 text-gray-400 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
        <Search className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          data-testid={testid}
          className="min-w-0 flex-1 border-0 bg-transparent py-2 text-[15px] text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-0"
        />
        {value && (
          <button type="button" onClick={() => onChange('')} className="-mr-1 rounded-full p-1.5 text-gray-400 hover:text-gray-700" aria-label="Clear search">
            <X className="h-4 w-4" />
          </button>
        )}
      </label>
      {children}
    </div>
  );
}

/** A square icon button for beside the search box (filter, sort). */
export function IconButton({
  icon: Icon,
  label,
  active,
  onClick,
  testid,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  onClick?: () => void;
  testid?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      data-testid={testid}
      className={clsx(
        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border',
        active ? 'border-bar bg-bar text-white' : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50',
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

export interface ChipOption<V extends string> {
  value: V;
  label: ReactNode;
  count?: number;
  testid?: string;
  /** Test id on the count bubble. */
  countTestid?: string;
}

/** Grey pills; the chosen one is filled dark. One row that scrolls sideways on a phone. */
export function Chips<V extends string>({
  options,
  value,
  onChange,
  wrap = false,
  className,
  label,
}: {
  options: ChipOption<V>[];
  value: V;
  onChange: (v: V) => void;
  /** Wrap onto more lines instead of scrolling sideways. */
  wrap?: boolean;
  className?: string;
  /** Read out to screen readers: what the chips choose ("Status"). */
  label?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx('flex gap-2', wrap ? 'flex-wrap' : '-mx-4 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0', className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={on}
            data-testid={o.testid}
            className={clsx(
              'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[14px] transition-colors',
              on ? 'bg-bar text-white' : 'bg-[#edf1f6] text-gray-700 hover:bg-[#e2e8f0]',
            )}
          >
            {o.label}
            {o.count != null && (
              <span data-testid={o.countTestid} className={clsx('min-w-[1.5rem] rounded-full px-1.5 text-center text-[13px] tabular-nums', on ? 'bg-white/20' : 'bg-white text-gray-600')}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Two (or three) equal choices in a pill; the chosen one dark. */
export function Segment<V extends string>({
  options,
  value,
  onChange,
  className,
  label,
}: {
  options: ChipOption<V>[];
  value: V;
  onChange: (v: V) => void;
  className?: string;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className={clsx('flex gap-1 rounded-full bg-[#edf1f6] p-1', className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={on}
            data-testid={o.testid}
            className={clsx(
              'inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[14px] transition-colors',
              on ? 'bg-bar font-medium text-white' : 'text-gray-600 hover:text-gray-900',
            )}
          >
            {o.label}
            {o.count != null && (
              <span data-testid={o.countTestid} className={clsx('min-w-[1.5rem] rounded-full px-1.5 text-center text-[13px] tabular-nums', on ? 'bg-white/20' : 'bg-white text-gray-600')}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface TabOption<V extends string> {
  value: V;
  label: ReactNode;
  /** Shorter words for a phone ("Contracts" for "Contractors"). */
  short?: ReactNode;
  icon?: LucideIcon;
  testid?: string;
}

/**
 * Text tabs with a short green underline under the open one. `fit`: every tab in equal
 * columns, the icon over a short label on a phone - five tabs fit a 375 px screen with no
 * sideways scrolling (the site page, 19 Nov 2026).
 */
export function Tabs<V extends string>({
  options,
  value,
  onChange,
  className,
  label,
  fit = false,
}: {
  options: TabOption<V>[];
  value: V;
  onChange: (v: V) => void;
  className?: string;
  label?: string;
  fit?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={clsx(
        'border-b border-line',
        fit ? 'grid sm:flex' : '-mx-4 flex overflow-x-auto px-2 [scrollbar-width:none] sm:mx-0 sm:px-0',
        className,
      )}
      style={fit ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            data-testid={o.testid}
            className={clsx(
              'relative flex min-h-[48px] items-center justify-center transition-colors',
              fit
                ? 'min-w-0 flex-col gap-1 px-0.5 py-1.5 text-[13px] leading-tight sm:flex-1 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[14px]'
                : 'flex-1 shrink-0 gap-1.5 whitespace-nowrap px-3 text-[14px]',
              on ? 'font-medium text-gray-900' : 'text-gray-500 hover:text-gray-800',
            )}
          >
            {Icon && <Icon className="h-[18px] w-[18px]" aria-hidden="true" />}
            {o.short ? (
              <>
                <span className="max-w-full truncate sm:hidden">{o.short}</span>
                <span className="hidden sm:inline">{o.label}</span>
              </>
            ) : (
              o.label
            )}
            {on && <span className="absolute bottom-0 left-1/2 h-[3px] w-7 -translate-x-1/2 rounded-full bg-accent" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
