/**
 * Filters for a site's full-list pages (money in, money out, materials bought,
 * other costs). _core/CONVENTIONS.md rules 3 and 4: a custom from/to range the
 * owner clicks, quick chips only as shortcuts, and a search box.
 *
 * Dates are written with date-fns `format` (the phone's own day), never
 * `toISOString()` - that is UTC and turns "today" into yesterday before 05:30.
 * They are read back through lib/dateRange (checklist F8).
 */
import { endOfMonth, format, startOfMonth, startOfYear, subMonths } from 'date-fns';
import { dayEndTs, dayStartTs } from './dateRange';

export type RangePreset = 'all' | 'month' | 'lastMonth' | 'year' | 'custom';

export interface ListFilterState {
  preset: RangePreset;
  from: string;
  to: string;
  search: string;
}

export const emptyListFilters: ListFilterState = { preset: 'all', from: '', to: '', search: '' };

const day = (d: Date) => format(d, 'yyyy-MM-dd');

export function presetRange(preset: RangePreset, now = new Date()): { from: string; to: string } {
  switch (preset) {
    case 'month': return { from: day(startOfMonth(now)), to: day(now) };
    case 'lastMonth': {
      const last = subMonths(now, 1);
      return { from: day(startOfMonth(last)), to: day(endOfMonth(last)) };
    }
    case 'year': return { from: day(startOfYear(now)), to: day(now) };
    default: return { from: '', to: '' };
  }
}

export function isFiltered(f: ListFilterState): boolean {
  return !!(f.from || f.to || f.search.trim());
}

/** True when the record's date is in the range and its words contain the search. */
export function matchesList(f: ListFilterState, date: number, words: (string | undefined | null)[]): boolean {
  if (date < dayStartTs(f.from) || date > dayEndTs(f.to)) return false;
  const q = f.search.trim().toLowerCase();
  if (!q) return true;
  return words.some((w) => (w || '').toLowerCase().includes(q));
}
