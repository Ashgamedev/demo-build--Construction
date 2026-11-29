/**
 * EVERY RUPEE PAID OUT FOR ONE SITE - the full list behind the latest five on the
 * site's Money tab (Ashwath, 18 Nov 2026). Each row opens the expense itself.
 *
 * This is cash that has LEFT, including wages, shop bills and contractors paid
 * with this site's money. What the site has COST is in the tiles at the top of the Money tab.
 *
 * A wage payment is here for the days it paid AT THIS SITE, at that part of it - a
 * Saturday payment for three sites is one line on each (lib/wageSplit.ts, 29 Nov 2026).
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import type { Expense } from '../../types';
import { useFinanceStore } from '../../store/financeStore';
import { useProjectStore } from '../../store/projectStore';
import { emptyListFilters, isFiltered, matchesList } from '../../lib/listFilters';
import { settlementLabel } from '../../lib/siteCost';
import { SiteListFilters, SiteListHeader } from '../../components/SiteListParts';
import { inputClass } from '../../ui';
import { useWageSplit } from '../../hooks/useWageSplit';
import { expenseAtSite, expenseTouchesSite } from '../../lib/wageSplit';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export function SiteMoneyOut() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { expenses, loading, subscribeFinance } = useFinanceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const [filters, setFilters] = useState(emptyListFilters);
  const [category, setCategory] = useState('');
  // Which sites each wage payment paid - loads every attendance day for it.
  const { split, ready: splitReady } = useWageSplit({ subscribe: true });

  useEffect(() => {
    const unsubs = [subscribeFinance(), subscribeProjects()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeFinance, subscribeProjects]);

  const site = projects.find((p) => p.id === id);
  const all = useMemo(() => expenses
    .filter((e) => (e.voided ? e.projectId === id : expenseTouchesSite(e, id, split)))
    .map((e) => ({ ...e, siteAmount: expenseAtSite(e, id, split) }))
    .sort((a, b) => b.date - a.date), [expenses, id, split]);
  const categories = useMemo(() => [...new Set(all.map((e) => e.category).filter(Boolean))].sort(), [all]);
  const shown = all.filter((e) => (!category || e.category === category) &&
    matchesList(filters, e.date, [e.payeeName, e.description, e.category, e.notes, e.referenceNumber, String(e.amount)]));
  const total = (list: (Expense & { siteAmount: number })[]) => list.reduce((s, e) => s + (e.voided ? 0 : e.siteAmount), 0);
  const busy = loading || !splitReady;
  const filtering = !!category || isFiltered(filters);

  return (
    <div className="space-y-4 pb-20" data-testid="site-money-out">
      <SiteListHeader siteId={id} siteName={site?.title} tab="finances" title="Money paid out for this site" />

      <div className="bg-slate-50 rounded-lg border border-gray-200 p-4">
        <div className="text-[11px] uppercase tracking-wide font-medium text-gray-500">Paid out for this site</div>
        <div className="text-3xl font-bold text-red-600" data-testid="money-out-total">{busy ? '…' : inr(total(all))}</div>
        <p className="text-xs text-gray-500 mt-1">Cash that has left, wages and shop bills included.</p>
      </div>

      <SiteListFilters value={filters} onChange={setFilters} searchPlaceholder="Paid to, what for">
        {categories.length > 1 && (
          <label className="col-span-2 sm:col-span-1 sm:w-56 text-[13px] font-medium text-gray-600 min-w-0">
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}
              className={'mt-1.5 ' + inputClass}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        )}
      </SiteListFilters>

      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2 text-sm">
          <span className="text-gray-600">{shown.length} {shown.length === 1 ? 'payment' : 'payments'}, newest first</span>
          {filtering && <span className="font-semibold text-red-600">{inr(total(shown))}</span>}
        </div>
        {busy && all.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-400">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">
            {all.length === 0 ? 'Nothing paid out for this site yet.' : 'Nothing matches these filters.'}
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {shown.map((e) => {
              const settles = settlementLabel(e);
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => navigate(`/finance/expense/${e.id}`)}
                    className={`w-full text-left px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50 ${e.voided ? 'bg-gray-50' : ''}`}
                    data-testid={'money-out-row-' + e.id}>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                        <span>{format(e.date, 'dd MMM yyyy')}</span>
                        {e.category && <span>· {e.category}</span>}
                        {settles && <span className="font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{settles}</span>}
                      </span>
                      <span className="block font-medium text-gray-900 break-words">{e.description || '(no description)'}</span>
                      <span className="block text-xs text-gray-500 break-words">Paid to {e.payeeName || '—'}{e.paidBy ? ' · ' + e.paidBy : ''}</span>
                    </span>
                    <span className="shrink-0 flex items-center gap-1 text-right">
                      {e.voided ? (
                        <span>
                          <span className="block line-through text-gray-400">{inr(e.originalAmount ?? 0)}</span>
                          <span className="block text-[11px] text-red-600 font-medium">Deleted</span>
                        </span>
                      ) : (
                        <span>
                          <span className="block font-bold text-red-600 whitespace-nowrap">−{inr(e.siteAmount)}</span>
                          {e.siteAmount !== e.amount && (
                            <span className="block text-[11px] text-gray-500 whitespace-nowrap">this site&rsquo;s part of {inr(e.amount)}</span>
                          )}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-gray-300" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
