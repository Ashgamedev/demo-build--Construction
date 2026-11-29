/**
 * ONE MAN'S DAY AT MORE THAN ONE SITE - the one rule every screen uses.
 *
 * Ashwath, 27 Nov 2026, from Alpha's client: a man or a whole team often works half a day
 * at one site and half at another, or a few hours at each of three; no check-in times.
 * Decision: "parts of the day". The day is still ONE attendance record with ONE pay
 * (Full day / Half-day, overtime, helpers - unchanged); it gains `siteParts`, the share
 * of it each site carries (½ + ½, ⅓ each, ¼ + ¾ ...). Each site is charged its part of
 * the money, and every screen can say "₹900 = Akhas ½ ₹450 + Rajiv Nagar ½ ₹450".
 *
 * A day with no `siteParts` is wholly at `projectId` (every day saved before this). With
 * parts, `projectId` is the first part's site, so anything that only knows `projectId`
 * still finds the day somewhere sensible.
 *
 * Money split into parts always adds back to the whole: the last part takes what
 * rounding left over, so ₹1,000 in thirds is 333 + 333 + 334, never 999.
 */
import type { AttendanceRecord } from '../types';

export interface SitePart { projectId: string; share: number }

type Dayish = Pick<AttendanceRecord, 'projectId' | 'siteParts'>;

/** The sites this day is charged to, with each one's share (adds up to 1). None = no site. */
export function partsOf(r: Dayish): SitePart[] {
  const raw = (r.siteParts || []).filter((p) => p.projectId && p.share > 0);
  if (raw.length > 1) {
    const total = raw.reduce((s, p) => s + p.share, 0);
    return raw.map((p) => ({ projectId: p.projectId, share: p.share / total }));
  }
  return r.projectId ? [{ projectId: r.projectId, share: 1 }] : [];
}

/** True when the day is split between two or more sites. */
export function isSplit(r: Dayish): boolean {
  return partsOf(r).length > 1;
}

/** How much of this day belongs to one site: 1, a part (0.5, 0.333...), or 0. */
export function shareAt(r: Dayish, projectId: string): number {
  return partsOf(r).filter((p) => p.projectId === projectId).reduce((s, p) => s + p.share, 0);
}

/** True when any part of the day was at this site. */
export function isAtSite(r: Dayish, projectId: string): boolean {
  return shareAt(r, projectId) > 0;
}

/** Every site the day touched. */
export function sitesOf(r: Dayish): string[] {
  return partsOf(r).map((p) => p.projectId);
}

/** An amount split by the parts, in whole rupees, adding back exactly to `total`. */
export function splitAmount(total: number, parts: SitePart[]): number[] {
  if (parts.length <= 1) return parts.map(() => total);
  const out = parts.map((p) => Math.round(total * p.share));
  out[out.length - 1] = total - out.slice(0, -1).reduce((s, a) => s + a, 0);
  return out;
}

/** This site's part of an amount for this day (whole day when it is not split). */
export function amountAt(r: Dayish, projectId: string, total: number): number {
  const parts = partsOf(r);
  const i = parts.findIndex((p) => p.projectId === projectId);
  if (i < 0) return 0;
  return splitAmount(total, parts)[i];
}

/** ½, ⅓, ¼ ... as the owner writes them. */
export function fractionLabel(share: number): string {
  const known: [number, string][] = [[1, 'full'], [0.75, '¾'], [2 / 3, '⅔'], [0.5, '½'], [1 / 3, '⅓'], [0.25, '¼']];
  for (const [v, l] of known) if (Math.abs(share - v) < 0.01) return l;
  return Math.round(share * 100) + '%';
}

/** The choices offered for one part of a day. */
export const SHARE_CHOICES: { value: number; label: string }[] = [
  { value: 0.25, label: '¼' },
  { value: 1 / 3, label: '⅓' },
  { value: 0.5, label: '½' },
  { value: 2 / 3, label: '⅔' },
  { value: 0.75, label: '¾' },
];

/**
 * Parts after one site's share is changed: that site gets `share`, the others share what
 * is left equally, so the day always adds up to one whole day.
 */
export function withShare(parts: SitePart[], projectId: string, share: number): SitePart[] {
  const others = parts.filter((p) => p.projectId !== projectId);
  if (!others.length) return parts;
  const s = Math.min(Math.max(share, 0.05), 0.95);
  const each = (1 - s) / others.length;
  return parts.map((p) => ({ projectId: p.projectId, share: p.projectId === projectId ? s : each }));
}

/** Parts with one more site, everyone on an equal part (½ + ½, then ⅓ each). */
export function withSite(parts: SitePart[], projectId: string): SitePart[] {
  if (parts.some((p) => p.projectId === projectId)) return parts;
  const all = [...parts.map((p) => p.projectId), projectId];
  return all.map((id) => ({ projectId: id, share: 1 / all.length }));
}

/** Parts without one site; the rest grow to fill the day in proportion. */
export function withoutSite(parts: SitePart[], projectId: string): SitePart[] {
  const rest = parts.filter((p) => p.projectId !== projectId);
  const total = rest.reduce((s, p) => s + p.share, 0) || 1;
  return rest.map((p) => ({ projectId: p.projectId, share: p.share / total }));
}

/** "Akhas Vethanager ½ · Rajiv Nagar ½", or the one site's name. */
export function partsLabel(r: Dayish, titleOf: (id: string) => string): string {
  const parts = partsOf(r);
  if (!parts.length) return 'No site chosen';
  if (parts.length === 1) return titleOf(parts[0].projectId);
  return parts.map((p) => titleOf(p.projectId) + ' ' + fractionLabel(p.share)).join(' · ');
}
