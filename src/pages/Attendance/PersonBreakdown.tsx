/**
 * "YES, BUT WHAT IS THAT FIGURE MADE OF?" — the breakdown behind one man's total.
 *
 * On the Saturday settle-up, tapping a name used to throw the owner onto that
 * man's profile page instead of answering the question he actually asked
 * (_core/UPGRADES.md entry 2, round two). Now the row opens IN PLACE and shows
 * the same lines the week's sheet prints: every day he worked, which site, what
 * it earned, and every rupee already handed over.
 *
 * The numbers come from `lib/labourSheet.ts`, the same module the report and the
 * PDF use, so what is on screen and what is printed can never disagree.
 *
 * Ported from JB Builders, without the helper and pay-back lines — M P Industries
 * has neither.
 */
import { useMemo } from 'react';
import { personDayLines } from '../../lib/labourSheet';
import { AttendanceRecord, Project, WagePayment } from '../../types';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** Long histories are cut off rather than allowed to bury the screen (checklist E). */
const MAX_LINES = 20;

export function PersonBreakdown(props: {
  personId: string;
  name: string;
  records: AttendanceRecord[];
  wagePayments: WagePayment[];
  projects: Project[];
  from: number;
  to: number;
}) {
  const { personId, name, records, wagePayments, projects, from, to } = props;

  const lines = useMemo(
    () => personDayLines({ personId, from, to, records, wagePayments, projects }),
    [personId, from, to, records, wagePayments, projects],
  );

  const earned = lines.filter(l => l.kind === 'day').reduce((s, l) => s + l.amount, 0);
  const paid = -lines.filter(l => l.kind === 'payment').reduce((s, l) => s + l.amount, 0);
  const days = lines.filter(l => l.kind === 'day').reduce((s, l) => s + l.units, 0);

  /** The same days split by site — which job's money this settle-up is really for. */
  const bySite = useMemo(() => {
    const map = new Map<string, { name: string; tag: string; days: number; amount: number }>();
    for (const l of lines) {
      if (l.kind !== 'day') continue;
      const row = map.get(l.siteName) || { name: l.siteName, tag: l.siteTag, days: 0, amount: 0 };
      row.days += l.units;
      row.amount += l.amount;
      map.set(l.siteName, row);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }, [lines]);

  // Newest day first — the question is nearly always about this week.
  const shown = [...lines].sort((a, b) => b.date - a.date).slice(0, MAX_LINES);
  const hidden = lines.length - shown.length;

  if (lines.length === 0) {
    return <div className="px-4 py-3 text-sm text-gray-500">No days or payments recorded for {name} in this period.</div>;
  }

  const chip = (label: string, value: string, tone: string) => (
    <span className={`inline-flex items-baseline gap-1.5 rounded px-2 py-1 ${tone}`}>
      <span className="text-[11px] uppercase tracking-wide opacity-80">{label}</span>
      <span className="font-semibold">{value}</span>
    </span>
  );

  return (
    <div className="bg-slate-50 border-t border-gray-200">
      <div className="px-4 py-2.5 flex flex-wrap gap-2 text-sm">
        {chip(days === 1 ? '1 day worked' : `${days} days worked`, inr(earned), 'bg-white text-gray-800 border border-gray-200')}
        {paid > 0 && chip('already paid', inr(paid), 'bg-white text-green-800 border border-green-200')}
        {chip('still owed', inr(earned - paid), 'bg-white text-orange-800 border border-orange-200')}
        {bySite.length > 1 && bySite.map(s => (
          <span key={s.name} className="inline-flex items-baseline gap-1.5 rounded px-2 py-1 bg-white border border-gray-200 text-gray-700">
            <span className="text-[11px] uppercase tracking-wide opacity-80">{s.tag || s.name}</span>
            <span className="font-medium">{s.days} {s.days === 1 ? 'day' : 'days'} · {inr(s.amount)}</span>
          </span>
        ))}
      </div>

      <table className="w-full text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-gray-500">
          <tr className="border-y border-gray-200">
            <th className="text-left px-4 py-1.5 font-medium">Day</th>
            <th className="text-left px-3 py-1.5 font-medium">Site</th>
            <th className="text-left px-3 py-1.5 font-medium">What</th>
            <th className="text-right px-4 py-1.5 font-medium">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {shown.map((l, i) => (
            <tr key={i} className={l.kind === 'payment' ? 'bg-green-50/50' : ''}>
              <td className="px-4 py-1.5 whitespace-nowrap text-gray-700">{l.dayName} {l.dateLabel}</td>
              <td className="px-3 py-1.5 text-gray-600 text-xs">{l.siteName}</td>
              <td className="px-3 py-1.5 text-gray-800">{l.what}</td>
              <td className={`px-4 py-1.5 text-right whitespace-nowrap font-medium ${l.amount < 0 ? 'text-green-700' : 'text-gray-900'}`}>
                {l.amount < 0 ? '− ' + inr(-l.amount) : inr(l.amount)}
              </td>
            </tr>
          ))}
          {hidden > 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-1.5 text-xs text-gray-500">
                …and {hidden} earlier {hidden === 1 ? 'line' : 'lines'}. Open {name}&rsquo;s page for the full history.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
