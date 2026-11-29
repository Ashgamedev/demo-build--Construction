/**
 * WHERE A WAGE PAYMENT'S MONEY GOES - site by site, from the days it pays
 * (lib/wageSplit.ts). Shown on the pay sheets before saving and on the payment
 * afterwards, so the owner always sees why each site carries what it carries
 * (Ashwath, 29 Nov 2026: "how much money he is spending for a specific site").
 */
import { format } from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import type { PaymentSplit } from '../lib/wageSplit';
import { fmtDays } from '../lib/labourFormat';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export function WageSplitList({ split, titleOf, testId = 'wage-split', compact = false }: {
  split: PaymentSplit;
  titleOf: (id: string) => string;
  testId?: string;
  compact?: boolean;
}) {
  const daysAt = (id: string) => split.days.find((d) => d.projectId === id);
  const range = (from: number, to: number) =>
    from === to ? format(from, 'dd MMM') : format(from, 'dd MMM') + ' – ' + format(to, 'dd MMM');
  const noSite = split.sites.find((s) => s.projectId === '');
  const empty = !split.sites.length && !split.payBacks.length && split.ahead <= 0;

  return (
    <div className={compact ? 'text-sm' : 'rounded-lg border border-gray-200 bg-white text-sm'} data-testid={testId}>
      {!compact && (
        <div className="px-3 py-2 border-b border-gray-100 font-medium text-gray-900">Where this money goes</div>
      )}
      <ul className={compact ? 'space-y-1' : 'divide-y divide-gray-100'}>
        {split.sites.map((s) => {
          const d = daysAt(s.projectId);
          return (
            <li key={'w' + s.projectId} className={`flex items-start justify-between gap-3 ${compact ? '' : 'px-3 py-2'}`} data-testid={testId + '-site'}>
              <span className="min-w-0">
                <span className={`block font-medium ${s.projectId ? 'text-gray-900' : 'text-amber-800'}`}>
                  {s.projectId ? titleOf(s.projectId) : 'Days with no site'}
                </span>
                {d && (
                  <span className="block text-xs text-gray-500">
                    Wages · {fmtDays(d.days)} {d.men > 1 ? (d.days <= 1 ? 'man-day' : 'man-days') : d.days <= 1 ? 'day' : 'days'}
                    {d.men > 1 ? ' (' + d.men + ' men)' : ''} · {range(d.from, d.to)}
                    {d.partial ? ' · one day part paid' : ''}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-semibold text-gray-900 whitespace-nowrap">{inr(s.amount)}</span>
            </li>
          );
        })}
        {split.payBacks.map((s) => (
          <li key={'p' + s.projectId} className={`flex items-start justify-between gap-3 ${compact ? '' : 'px-3 py-2'}`} data-testid={testId + '-payback'}>
            <span className="min-w-0">
              <span className="block font-medium text-gray-900">{s.projectId ? titleOf(s.projectId) : 'No site'}</span>
              <span className="block text-xs text-gray-500">Paid back for what he spent there</span>
            </span>
            <span className="shrink-0 font-semibold text-gray-900 whitespace-nowrap">{inr(s.amount)}</span>
          </li>
        ))}
        {split.ahead > 0 && (
          <li className={`flex items-start justify-between gap-3 ${compact ? '' : 'px-3 py-2'}`} data-testid={testId + '-ahead'}>
            <span className="min-w-0">
              <span className="block font-medium text-gray-900">Paid ahead</span>
              <span className="block text-xs text-gray-500">No site yet - goes to the sites of the next days he works</span>
            </span>
            <span className="shrink-0 font-semibold text-gray-900 whitespace-nowrap">{inr(split.ahead)}</span>
          </li>
        )}
        {empty && <li className={compact ? 'text-gray-500' : 'px-3 py-2 text-gray-500'}>Nothing yet.</li>}
      </ul>
      {noSite && (
        <p className={`flex items-start gap-1.5 text-xs text-amber-800 ${compact ? 'mt-1' : 'px-3 py-2 border-t border-amber-100 bg-amber-50'}`}>
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          {inr(noSite.amount)} pays days saved with no site. Put those days on their site (Attendance → Days with no site) and it moves there.
        </p>
      )}
    </div>
  );
}
