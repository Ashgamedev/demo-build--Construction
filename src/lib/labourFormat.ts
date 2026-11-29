/** Display helpers shared by the site's Labour tab and a man's page at a site. */

/** 12.5 -> "12½", 0.5 -> "½", 3 -> "3"; since a day can be split between sites
 *  (27 Nov 2026) also ¼, ⅓, ⅔, ¾ - and anything else to two decimals. */
export function fmtDays(n: number): string {
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  const marks: [number, string][] = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  const hit = marks.find(([v]) => Math.abs(rest - v) < 0.02);
  if (hit) {
    const w = hit[0] === 1 ? whole + 1 : whole;
    if (!w && hit[1]) return hit[1];
    return String(w) + hit[1];
  }
  return String(Math.round(n * 100) / 100);
}

/** "1 day", "½ day", "3½ days". */
export function daysText(n: number): string {
  return fmtDays(n) + (n > 0 && n <= 1 ? ' day' : ' days');
}

/** ₹ in Indian grouping; a half-day of an odd wage keeps its paise. */
export function rupees(n: number): string {
  const v = Math.round(n * 100) / 100;
  return (v < 0 ? '-₹' : '₹') + Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export type PayState = 'paid' | 'part' | 'unpaid' | 'none';

export function payState(amount: number, unpaid: number): PayState {
  if (amount <= 0) return 'none';
  if (unpaid <= 0.004) return 'paid';
  if (unpaid >= amount - 0.004) return 'unpaid';
  return 'part';
}
