/**
 * TURNING A DATE BOX INTO A RANGE — one place, because it was wrong in five.
 *
 * A `<input type="date">` gives back `2026-09-30`. Handed to `new Date(...)`,
 * JavaScript reads that as **UTC midnight**, which in India is half past five
 * the following morning. Every screen that did `new Date(endDate).getTime() +
 * 86399999` was therefore quietly including the next day up to 05:29 — an
 * expense recorded at 3am on 1 October counted as September.
 *
 * It showed up first as an extra empty column on the week's labour grid, which
 * is the only screen that draws one box per day and so could not hide it.
 *
 * Found and fixed 28 Sep 2026. `_core/CHECKLIST.md` F8.
 */
import { endOfDay, parseISO, startOfDay } from 'date-fns';

/** The first millisecond of that local day. Blank means "no lower bound". */
export function dayStartTs(value: string | undefined | null, fallback = 0): number {
  if (!value) return fallback;
  const d = parseISO(value);
  return Number.isNaN(d.getTime()) ? fallback : startOfDay(d).getTime();
}

/** The last millisecond of that local day. Blank means "no upper bound". */
export function dayEndTs(value: string | undefined | null, fallback = Infinity): number {
  if (!value) return fallback;
  const d = parseISO(value);
  return Number.isNaN(d.getTime()) ? fallback : endOfDay(d).getTime();
}
