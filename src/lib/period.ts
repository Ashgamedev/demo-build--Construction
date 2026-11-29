/**
 * A date range picked on screen - "this week", "last month", or two dates the
 * owner clicks (CONVENTIONS 3.1: a custom range is always offered; the quick ones
 * are shortcuts). Kept in the address bar, so opening a man's page from the site's
 * Labour tab and coming back keeps the same dates.
 *
 * Weeks run Sunday to Saturday, the same as the labour sheet. All values are local
 * start-of-day times, which is how attendance dates are stored - never
 * `new Date('2026-11-30')`, which is UTC midnight and runs a day off (checklist F8).
 */
import { addDays, endOfMonth, isValid, parse, startOfDay, startOfMonth, startOfWeek, subMonths, subWeeks } from 'date-fns';

export type PeriodPreset = 'all' | 'week' | 'lastweek' | 'month' | 'lastmonth' | 'custom';

export interface Period {
  preset: PeriodPreset;
  /** yyyy-MM-dd, only for 'custom'. */
  from: string;
  to: string;
}

export const ALL_TIME: Period = { preset: 'all', from: '', to: '' };

export const PERIOD_CHIPS: { preset: PeriodPreset; label: string }[] = [
  { preset: 'all', label: 'All' },
  { preset: 'week', label: 'This week' },
  { preset: 'lastweek', label: 'Last week' },
  { preset: 'month', label: 'This month' },
  { preset: 'lastmonth', label: 'Last month' },
  { preset: 'custom', label: 'Pick dates' },
];

const day = (s: string) => {
  const d = parse(s, 'yyyy-MM-dd', new Date());
  return isValid(d) ? startOfDay(d).getTime() : undefined;
};

/** The range as start-of-day times, both ends included. Missing end = open. */
export function periodRange(p: Period, now = new Date()): { from?: number; to?: number } {
  const sod = (d: Date) => startOfDay(d).getTime();
  const week = startOfWeek(now, { weekStartsOn: 0 });
  switch (p.preset) {
    case 'week': return { from: sod(week), to: sod(now) };
    case 'lastweek': { const s = subWeeks(week, 1); return { from: sod(s), to: sod(addDays(s, 6)) }; }
    case 'month': return { from: sod(startOfMonth(now)), to: sod(now) };
    case 'lastmonth': { const s = startOfMonth(subMonths(now, 1)); return { from: sod(s), to: sod(endOfMonth(s)) }; }
    case 'custom': return { from: p.from ? day(p.from) : undefined, to: p.to ? day(p.to) : undefined };
    default: return {};
  }
}

/** Read from the address bar (`?p=month`, `?p=custom&from=2026-11-01&to=2026-11-15`). */
export function periodFromParams(params: URLSearchParams): Period {
  const preset = params.get('p') as PeriodPreset | null;
  if (!preset || !PERIOD_CHIPS.some((c) => c.preset === preset)) return ALL_TIME;
  return { preset, from: params.get('from') || '', to: params.get('to') || '' };
}

/** Write into the address bar, leaving every other parameter alone. */
export function periodToParams(p: Period, params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete('p'); next.delete('from'); next.delete('to');
  if (p.preset !== 'all') next.set('p', p.preset);
  if (p.preset === 'custom') {
    if (p.from) next.set('from', p.from);
    if (p.to) next.set('to', p.to);
  }
  return next;
}
