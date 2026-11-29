/**
 * DAYS WITH NO SITE - put each one on the site it was worked at.
 *
 * Ashwath, 27 Nov 2026, from Alpha's client: a coolie's day must always count to a
 * site. Until today's release the attendance screen offered "No site", and on Alpha's
 * live site 159 of 331 days had been saved that way - so those wages were in what each
 * man is owed but on no site's labour cost. From now on only monthly staff can be marked
 * with no site (lib/attendanceList.ts needsSite); this page is how the old days are fixed.
 *
 * Choosing a site moves ONLY the site: the wage, overtime, helpers and payments stay as
 * they are, so what each man is owed does not change - only which site carries it.
 * Each day offers the site of the same man's nearest marked day as one tap, because the
 * man at Akhas on Wednesday and Friday was almost always there on Thursday too.
 */
import { useEffect, useMemo, useState } from 'react';
import { endOfDay, format } from 'date-fns';
import { Loader2, MapPin, CheckCircle2 } from 'lucide-react';
import { PageTitle } from '../../ui';
import { useAttendanceStore } from '../../store/attendanceStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useProjectStore } from '../../store/projectStore';
import { needsSite } from '../../lib/attendanceList';
import { dayEarnings } from '../../lib/ledger';
import type { AttendanceRecord } from '../../types';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
/** Five per person, the rest behind "Show all" (no list grows without a limit). */
const SHOW = 5;

export function NoSiteDays() {
  const { records, loading, subscribeByDateRange, setDaysSite } = useAttendanceStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [bulkSite, setBulkSite] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    const unsubs = [subscribeWorkforce(), subscribeProjects(), subscribeByDateRange(0, endOfDay(new Date()).getTime())];
    return () => unsubs.forEach((u) => typeof u === 'function' && u());
  }, [subscribeWorkforce, subscribeProjects, subscribeByDateRange]);

  const siteTitle = (id?: string) => projects.find((p) => p.id === id)?.title || 'Site removed';
  const openSites = useMemo(() => projects.filter((p) => p.status !== 'Completed' && p.status !== 'Cancelled'), [projects]);

  const groups = useMemo(() => {
    const byPerson = new Map<string, AttendanceRecord[]>();
    for (const r of records) {
      if (r.projectId || r.status === 'Absent') continue;
      const person = workforce.find((w) => w.id === r.workforceId);
      if (!person || !needsSite(person)) continue;
      byPerson.set(r.workforceId, [...(byPerson.get(r.workforceId) || []), r]);
    }
    return [...byPerson.entries()]
      .map(([id, days]) => ({
        person: workforce.find((w) => w.id === id)!,
        days: days.sort((a, b) => b.date - a.date),
        amount: days.reduce((s, d) => s + dayEarnings(d), 0),
      }))
      .sort((a, b) => b.days.length - a.days.length);
  }, [records, workforce]);

  /** The same man's nearest day that HAS a site - offered as the likely answer. */
  const nearest = (r: AttendanceRecord) => {
    let best: AttendanceRecord | undefined;
    for (const o of records) {
      if (o.workforceId !== r.workforceId || !o.projectId) continue;
      if (!best || Math.abs(o.date - r.date) < Math.abs(best.date - r.date)) best = o;
    }
    return best;
  };

  const put = async (key: string, days: AttendanceRecord[], projectId: string) => {
    if (!projectId) return;
    setSaving(key);
    try {
      await setDaysSite(days.map((d) => ({ id: d.id, workforceId: d.workforceId, date: d.date })), projectId);
    } catch (e: unknown) {
      alert('Could not save the site: ' + ((e as Error)?.message || e));
    } finally {
      setSaving(null);
    }
  };

  const totalDays = groups.reduce((n, g) => n + g.days.length, 0);
  const totalAmount = groups.reduce((n, g) => n + g.amount, 0);

  return (
    <div className="space-y-4 pb-10">
      <PageTitle title="Days with no site" backTo="/attendance" />
      <div className="rounded-xl border border-line bg-white p-4 shadow-card">
        <p className="text-sm text-gray-700">
          These days were marked without a site. The wages are already in what each man is owed — choosing the
          site only puts that money on the right site&rsquo;s labour cost. Nothing else on the day changes.
        </p>
        {!loading && (
          <p className="mt-2 text-sm font-semibold text-gray-900" data-testid="nosite-total">
            {totalDays === 0 ? 'Every day has a site.' : `${totalDays} days · ${inr(totalAmount)} of wages on no site`}
          </p>
        )}
      </div>

      {loading && groups.length === 0 && (
        <div className="flex items-center justify-center py-12 text-gray-400"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading the days…</div>
      )}

      {!loading && totalDays === 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">
          <CheckCircle2 className="h-5 w-5" /> Nothing to fix.
        </div>
      )}

      {groups.map(({ person, days, amount }) => {
        const all = open.has(person.id);
        const shown = all ? days : days.slice(0, SHOW);
        return (
          <div key={person.id} className="overflow-hidden rounded-xl border border-line bg-white shadow-card" data-testid={'nosite-person-' + person.id}>
            <div className="flex flex-col gap-2 border-b border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="font-semibold text-gray-900">{person.name}</div>
                <div className="text-[13px] text-muted">{days.length} {days.length === 1 ? 'day' : 'days'} with no site · {inr(amount)}</div>
              </div>
              {/* All of his days at once - most men work one site for weeks. */}
              <div className="flex min-w-0 items-center gap-2">
                <select
                  value={bulkSite[person.id] || ''}
                  onChange={(e) => setBulkSite((m) => ({ ...m, [person.id]: e.target.value }))}
                  className="min-w-0 flex-1 rounded-lg border border-gray-300 p-2 text-sm sm:w-56 sm:flex-none"
                  aria-label={'Site for all of ' + person.name + '’s days'}
                >
                  <option value="">All {days.length} days to…</option>
                  {openSites.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                <button
                  type="button"
                  disabled={!bulkSite[person.id] || saving === person.id}
                  onClick={() => {
                    const site = bulkSite[person.id];
                    if (!window.confirm(`Put all ${days.length} of ${person.name}'s days with no site on ${siteTitle(site)}?\n\n${inr(amount)} of wages moves onto that site's labour cost. What he is owed does not change.`)) return;
                    put(person.id, days, site);
                  }}
                  className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {saving === person.id ? 'Saving…' : 'Put all'}
                </button>
              </div>
            </div>
            <ul className="divide-y divide-gray-100">
              {shown.map((r) => {
                const near = nearest(r);
                const key = r.workforceId + '_' + r.date;
                return (
                  <li key={key} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center" data-testid={'nosite-day-' + key}>
                    <div className="min-w-0 flex-1">
                      <span className="text-[14px] text-gray-900">{format(r.date, 'EEE dd MMM yyyy')}</span>
                      <span className="text-[13px] text-muted"> · {r.status === 'Present' ? 'Full day' : 'Half day'} · {inr(dayEarnings(r))}</span>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      {near && (
                        <button
                          type="button"
                          disabled={saving === key}
                          onClick={() => put(key, [r], near.projectId!)}
                          className="inline-flex min-w-0 items-center gap-1 rounded-full border border-accent/40 bg-accent-pale px-3 py-1.5 text-[13px] font-medium text-accent-ink hover:bg-accent/10"
                          title={'He was at this site on ' + format(near.date, 'dd MMM')}
                        >
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{siteTitle(near.projectId)}</span>
                          <span className="shrink-0 text-muted">(as on {format(near.date, 'dd MMM')})</span>
                        </button>
                      )}
                      <select
                        value=""
                        disabled={saving === key}
                        onChange={(e) => put(key, [r], e.target.value)}
                        className="min-w-0 rounded-lg border border-gray-300 p-1.5 text-sm"
                        aria-label={'Site for ' + format(r.date, 'dd MMM')}
                      >
                        <option value="">Other site…</option>
                        {openSites.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                      </select>
                    </div>
                  </li>
                );
              })}
            </ul>
            {days.length > SHOW && (
              <button
                type="button"
                onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(person.id)) n.delete(person.id); else n.add(person.id); return n; })}
                className="w-full border-t border-gray-100 px-4 py-2 text-left text-sm font-medium text-accent-ink hover:bg-slate-50"
              >
                {all ? 'Show fewer' : `Show all ${days.length} days`}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
