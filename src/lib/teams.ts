/**
 * THE TEAMS, worked out the way the money is actually handed over.
 *
 * A mason turns up with his men. At the end of the week the owner pays HIM one
 * lump sum covering his own days, every man under him, the nameless men he
 * brought, and whatever any of them laid out of pocket. So "who is owed what"
 * cannot be a flat list of people — it has to be a list of teams.
 *
 * Lifted out of the Wages Owed screen on 29 Sep 2026 because the Saturday
 * settle-up was showing the same people as a flat list with no teams, no
 * helpers and no way to open a figure — Ashwath's words: "the Saturday section
 * is kind of messed up and kind of useless at this point". Two screens
 * answering the same question from two different pieces of code is exactly how
 * they came to disagree, so there is now one.
 */
import { AttendanceRecord, PayBack, Project, Workforce } from '../types';
import { WageBalance, dayEarnings } from './ledger';
import { partsOf, splitAmount } from './siteParts';

export interface TeamRow {
  head: Workforce;
  /** What the head himself is still owed, never negative. */
  headOwed: number;
  /** His men, only those with something still owed. */
  memberRows: { id: string; name: string; owed: number }[];
  /** What anyone in the team paid out of pocket and has not been repaid. */
  owedPayBacks: PayBack[];
  payBackAmount: number;
  /** Wages for the whole team: the head plus his men. */
  wages: number;
  /** Where the work happened, so one payment can be read per site. */
  siteRows: { id: string; title: string; wages: number }[];
  /** wages + payBackAmount — the one figure handed to the head. */
  total: number;
}

export function buildTeams(params: {
  workforce: Workforce[];
  /** All-time balances, keyed by person id. */
  owedLookup: Map<string, WageBalance>;
  payBacks: PayBack[];
  records: AttendanceRecord[];
  projects: Project[];
}): TeamRow[] {
  const { workforce, owedLookup, payBacks, records, projects } = params;

  return workforce
    .filter((h) => h.isActive && workforce.some((m) => m.worksUnderId === h.id))
    .map((head) => {
      const members = workforce.filter((m) => m.worksUnderId === head.id);
      const headOwed = Math.max(0, owedLookup.get(head.id)?.owed ?? 0);
      const memberRows = members
        .map((m) => ({ id: m.id, name: m.name, owed: Math.max(0, owedLookup.get(m.id)?.owed ?? 0) }))
        .filter((r) => r.owed > 0);
      const teamIds = [head.id, ...members.map((m) => m.id)];
      const owedPayBacks = payBacks.filter(
        (p) => p.status === 'owed' && !p.voided && teamIds.includes(p.workforceId),
      );
      const payBackAmount = owedPayBacks.reduce((sum, p) => sum + p.amount, 0);
      const wages = headOwed + memberRows.reduce((sum, r) => sum + r.owed, 0);

      // WHERE the week's work happened. One mason can be running two teams at
      // two sites at the same time; the owner pays him once, and this is the
      // breakdown that tells him what the one payment covers. It comes from the
      // attendance records themselves, so it can never disagree with the wage
      // figures above — same records, one total.
      const bySite = new Map<string, { title: string; wages: number }>();
      records
        .filter((r) => teamIds.includes(r.workforceId) && r.status !== 'Absent')
        .forEach((r) => {
          // A day split between sites puts each part on its own site (lib/siteParts.ts).
          const parts = partsOf(r);
          const amounts = splitAmount(dayEarnings(r), parts);
          const list = parts.length ? parts.map((p, i) => ({ id: p.projectId, amount: amounts[i] })) : [{ id: '', amount: dayEarnings(r) }];
          for (const part of list) {
            const key = part.id || 'none';
            const title = part.id
              ? (projects.find((p) => p.id === part.id)?.title || 'Site removed')
              : 'No site chosen';
            const prev = bySite.get(key) || { title, wages: 0 };
            bySite.set(key, { title, wages: prev.wages + part.amount });
          }
        });
      const siteRows = [...bySite.entries()]
        .map(([id, v]) => ({ id, ...v }))
        .filter((r) => r.wages > 0);

      return { head, headOwed, memberRows, owedPayBacks, payBackAmount, wages, siteRows, total: wages + payBackAmount };
    })
    .filter((t) => t.total > 0)
    .sort((a, b) => b.total - a.total);
}

/** The ids of everyone already covered by a team, so a flat list can skip them. */
export function peopleInTeams(teams: TeamRow[]): Set<string> {
  const ids = new Set<string>();
  for (const t of teams) {
    ids.add(t.head.id);
    t.memberRows.forEach((m) => ids.add(m.id));
  }
  return ids;
}
