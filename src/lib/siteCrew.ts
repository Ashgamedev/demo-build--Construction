/**
 * WHO IS AT THIS SITE — the one answer every screen must use.
 *
 * The rule (Ashwath, 26 Sep 2026, after a client hit it): **a person is listed
 * for a site only if that person is assigned to that site.** Being in the
 * system is not enough — choosing a site must actually change who is on screen,
 * or a man who was never near the site can be marked present on it and his wage
 * lands on the wrong job.
 *
 * There are two ways a person can be attached to a site, both of which count:
 *   - `project.assignedWorkforceIds` — the site's people picker;
 *   - an active `contractorAssignment` — how a contractor with an agreed scope
 *     is put on a job.
 *
 * NOTHING ABOUT OLD DATA CHANGES. Attendance already saved against someone who
 * was never assigned still exists, still shows in History, and still counts in
 * every total — balances are per person, not per assignment. `alsoWorkedHere`
 * keeps such a day editable from the site view instead of it vanishing.
 */
import { Project, Workforce, ContractorAssignment, AttendanceRecord } from '../types';

export interface SiteCrewParams {
  workforce: Workforce[];
  project?: Project | null;
  assignments?: ContractorAssignment[];
  /**
   * Attendance already recorded for this site — anyone in it stays listed even
   * without an assignment, so a day saved before this rule existed can still be
   * edited rather than silently disappearing from the screen.
   */
  alsoWorkedHere?: AttendanceRecord[];
}

/** True when this person is attached to this site by either route. */
export function isAtSite(
  personId: string,
  project?: Project | null,
  assignments: ContractorAssignment[] = [],
): boolean {
  if (!project) return false;
  if (project.assignedWorkforceIds?.includes(personId)) return true;
  return assignments.some(
    (a) => a.projectId === project.id && a.workforceId === personId && a.status === 'active',
  );
}

/**
 * The people to list for a site. With no site chosen, everyone comes back — the
 * screen is then company-wide on purpose, which is how the day is marked when
 * nobody has bothered assigning sites yet.
 */
export function siteCrew({ workforce, project, assignments = [], alsoWorkedHere = [] }: SiteCrewParams): Workforce[] {
  if (!project) return workforce;
  const workedIds = new Set(alsoWorkedHere.filter((r) => r.projectId === project.id).map((r) => r.workforceId));
  return workforce.filter((w) => isAtSite(w.id, project, assignments) || workedIds.has(w.id));
}

/**
 * Someone listed only because he has attendance here, not because anyone put him
 * on this site. The screen says so, rather than letting it look normal.
 */
export function isHereOnlyByHistory(
  personId: string,
  project?: Project | null,
  assignments: ContractorAssignment[] = [],
): boolean {
  return !!project && !isAtSite(personId, project, assignments);
}
