import { FreeformColumn, FreeformRow } from '../types';

/**
 * How wide each column of a letter-pad table is — the ONE place that decides.
 *
 * This rule used to be written out twice, once in `TypeDFreeform.tsx` and again
 * in `AgreementPDF.tsx` ("first column 46%, everyone else splits the rest"), so
 * the quotation and the agreement could drift apart. Both now call this.
 *
 * Two modes, and which one applies is decided by the data:
 *
 *  - **Nothing set → the old split, exactly.** Every letter-pad already saved
 *    was laid out as first-46%-rest-equal, so leaving them on that keeps every
 *    existing document printing precisely as it printed before. A width feature
 *    must not silently re-flow paperwork a customer has already been handed.
 *  - **Any width set → the owner's widths.** Columns he has sized keep their
 *    size; the ones he hasn't share what is left equally. The result is always
 *    normalised to 100% so the table still spans the page, and no column is
 *    allowed below MIN_WIDTH, because a column squeezed to nothing looks like a
 *    bug rather than a choice.
 */

/** Below this a column is unreadable, so it is never allowed to go lower. */
export const MIN_WIDTH = 4;
/** What the first column used to get when nothing was configured. */
const LEGACY_FIRST_SHARE = 46;

/** Percentage widths, in column order, always summing to 100. */
export function resolveColumnWidths(columns: FreeformColumn[]): number[] {
  const n = columns.length;
  if (n === 0) return [];
  if (n === 1) return [100];

  const hasExplicit = columns.some(c => typeof c.width === 'number' && c.width > 0);

  // Nothing configured: reproduce the original layout exactly.
  if (!hasExplicit) {
    const rest = (100 - LEGACY_FIRST_SHARE) / (n - 1);
    return columns.map((_, i) => (i === 0 ? LEGACY_FIRST_SHARE : rest));
  }

  const explicit = columns.map(c =>
    typeof c.width === 'number' && c.width > 0 ? Math.max(MIN_WIDTH, c.width) : null,
  );
  const autoCount = explicit.filter(w => w === null).length;
  const explicitTotal = explicit.reduce<number>((s, w) => s + (w || 0), 0);

  let widths: number[];
  if (autoCount === 0) {
    widths = explicit as number[];
  } else {
    // Leave the auto columns a usable share even if the explicit ones are greedy.
    const leftOver = Math.max(autoCount * MIN_WIDTH, 100 - explicitTotal);
    const each = leftOver / autoCount;
    widths = explicit.map(w => (w === null ? each : w));
  }

  // Always fill the page, never overflow it.
  const total = widths.reduce((s, w) => s + w, 0) || 1;
  return widths.map(w => (w / total) * 100);
}

/** The same widths as CSS/PDF percentage strings. */
export function columnWidthPercents(columns: FreeformColumn[]): string[] {
  return resolveColumnWidths(columns).map(w => `${w.toFixed(4)}%`);
}

/**
 * Widths suggested by what is actually in each column, so a serial-number
 * column comes out narrow and a description wide. Measured on the longest
 * single line in the column (its heading included), which is what decides
 * whether the text has to wrap.
 *
 * Returned, not applied — the caller writes them onto the columns so they
 * become ordinary widths the owner can then adjust by hand.
 */
export function autoFitWidths(columns: FreeformColumn[], rows: FreeformRow[]): number[] {
  if (columns.length === 0) return [];
  const longest = columns.map(c => {
    let max = (c.name || '').length;
    for (const r of rows) {
      const cell = r.cells?.[c.id] || '';
      // A cell can hold a line break; it is the longest LINE that sets the width.
      for (const line of String(cell).split('\n')) {
        if (line.length > max) max = line.length;
      }
    }
    // A floor so an empty column still gets a usable sliver rather than nothing.
    return Math.max(max, 3);
  });
  const total = longest.reduce((s, l) => s + l, 0) || 1;
  const raw = longest.map(l => (l / total) * 100);
  // Respect the minimum, then re-normalise so it still adds up to 100.
  const floored = raw.map(w => Math.max(MIN_WIDTH, w));
  const flooredTotal = floored.reduce((s, w) => s + w, 0) || 1;
  return floored.map(w => Number(((w / flooredTotal) * 100).toFixed(2)));
}
