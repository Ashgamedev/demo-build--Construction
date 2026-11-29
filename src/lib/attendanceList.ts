/**
 * WHO IS ON THE ATTENDANCE LIST - one rule, used by the attendance screen's "Not marked" /
 * "Marked" lists and by Home's "N not marked today" tile, so the two can never disagree.
 *
 * Every active worker of the five kinds: coolies, site staff, permanent employees, and
 * subcontractors / contractors (marked Present / Half / Absent with the men they brought,
 * 19 Nov 2026). Someone made inactive, or saved with an old kind that is no longer offered,
 * is left off. A-Z by name.
 */
import type { Workforce } from '../types';

const MARKED_TYPES = new Set(['Coolie', 'Site Staff', 'Permanent Employee', 'Subcontractor', 'Contractor']);

export function attendanceListPeople(workforce: Workforce[]): Workforce[] {
  return workforce
    .filter((w) => w.isActive && MARKED_TYPES.has(w.type as string))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * WHO MUST HAVE A SITE TO BE MARKED (Ashwath, 27 Nov 2026, "a common rule ... for any
 * client"): everyone paid by the day - coolies, masons, subcontractors, contractors - so
 * every day of wages lands on a site's labour cost. Only monthly staff (Permanent Employee,
 * Site Staff) may be marked with no site: theirs is common attendance. On Alpha's live
 * site 159 of 331 days had been saved with no site through the old "No site" choice.
 */
export function needsSite(w: Pick<Workforce, 'type'>): boolean {
  return w.type !== 'Permanent Employee' && w.type !== 'Site Staff';
}

/** Worked days of daily-paid people saved with no site - the "Days with no site" list. */
export function daysWithNoSite<R extends { projectId?: string; status: string; workforceId: string }>(
  records: R[],
  workforce: Workforce[],
): R[] {
  const daily = new Set(workforce.filter(needsSite).map((w) => w.id));
  return records.filter((r) => !r.projectId && r.status !== 'Absent' && daily.has(r.workforceId));
}
