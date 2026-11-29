/**
 * WHAT "OTHER" IS MADE OF - the page behind the Other tile at the top of a site's
 * Money tab (it was on "Labour & Materials" until 26 Nov 2026).
 *
 * Ashwath, 18 Nov 2026: the tile showed ₹17,499 "but there is no way for me to
 * find what that other is ... when I click on the widget, it must take me to a
 * page of its own, showing me what that amount belongs to".
 *
 * Every line comes from `buildSiteOtherCosts` (lib/siteCost.ts) - the same
 * function the tile adds up - so the figures here always equal the tile.
 *
 * 22 Nov 2026 (UPGRADES 16, from Green Valley): the tile reads "paid" (money
 * that left for the site) and "to pay back", with supervisor cash beside them.
 * This page shows exactly those three figures, then every line.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import { InfoTip } from '../../components/InfoTip';
import { useFinanceStore } from '../../store/financeStore';
import { usePayBackStore } from '../../store/payBackStore';
import { useSupervisorStore } from '../../store/supervisorStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useProjectStore } from '../../store/projectStore';
import { buildSiteOtherCosts, type OtherCostKind, type OtherCostLine } from '../../lib/siteCost';
import { emptyListFilters, isFiltered, matchesList } from '../../lib/listFilters';
import { SiteListFilters, SiteListHeader } from '../../components/SiteListParts';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

const KIND: Record<OtherCostKind, { label: string; badge: string }> = {
  expense: { label: 'Expense', badge: 'bg-slate-100 text-slate-700' },
  supervisor: { label: 'Supervisor cash', badge: 'bg-amber-50 text-amber-800' },
  payback: { label: 'Pay back', badge: 'bg-indigo-50 text-indigo-700' },
};

/** Where a line opens: the expense itself, the supervisor's page, or To Pay Back. */
function lineHref(l: OtherCostLine, siteId: string): string | null {
  if (l.kind === 'expense') return `/finance/expense/${l.id}`;
  if (l.kind === 'supervisor') return l.whoId ? `/workforce/${l.whoId}` : null;
  return `/pay-backs?status=all&site=${encodeURIComponent(siteId)}${l.whoId ? '&person=' + encodeURIComponent(l.whoId) : ''}`;
}

export function SiteOtherCosts() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { expenses, subscribeFinance } = useFinanceStore();
  const { payBacks, subscribe: subscribePayBacks } = usePayBackStore();
  const { spends, subscribeAll: subscribeSupervisors } = useSupervisorStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const loading = [
    useFinanceStore((s) => s.loading), usePayBackStore((s) => s.loading), useSupervisorStore((s) => s.loading),
  ].some(Boolean);

  useEffect(() => {
    const unsubs = [subscribeFinance(), subscribePayBacks(), subscribeSupervisors(), subscribeWorkforce(), subscribeProjects()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeFinance, subscribePayBacks, subscribeSupervisors, subscribeWorkforce, subscribeProjects]);

  const [filters, setFilters] = useState(emptyListFilters);
  const [kind, setKind] = useState<OtherCostKind | 'all'>('all');

  const site = projects.find((p) => p.id === id);
  const other = useMemo(
    () => buildSiteOtherCosts({ projectId: id, payBacks, supervisorSpends: spends, expenses, workforce }),
    [id, payBacks, spends, expenses, workforce],
  );
  const shown = other.lines.filter((l) =>
    (kind === 'all' || l.kind === kind) && matchesList(filters, l.date, [l.who, l.what, l.category]));
  const shownTotal = shown.reduce((s, l) => s + l.amount, 0);
  const filtering = kind !== 'all' || isFiltered(filters);

  const parts: { kind: OtherCostKind; label: string; amount: number }[] = [
    { kind: 'expense', label: 'Expenses', amount: other.expenses },
    { kind: 'supervisor', label: 'Supervisor cash', amount: other.siteCash },
    { kind: 'payback', label: 'Pay-backs', amount: other.payBacks.cost },
  ];
  const fig = (n: number) => (loading ? '…' : inr(n));

  return (
    <div className="space-y-4 pb-20" data-testid="site-other-costs">
      <SiteListHeader siteId={id} siteName={site?.title} tab="finances" title="Other costs" />

      {/* The same three figures as the Other tile (UPGRADES 16). */}
      <div className="bg-slate-50 rounded-lg border border-gray-200 p-4 space-y-3">
        <div className="text-xs font-medium text-gray-600 flex items-center">
          Other — this site
          <InfoTip>Wages, shop bills and contractor payments are not here: they are under Labour, Materials and Contractors on the site.</InfoTip>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-white border border-gray-200 p-3 min-w-0">
            <div className="text-xs text-gray-500 flex items-center">Paid
              <InfoTip>Expenses typed in for this site, and money given back to workers for what they spent here. This money has left, and it is part of the site&rsquo;s Paid out.</InfoTip>
            </div>
            {/* Paid back = given back inside a wage payment; since 29 Nov 2026 that part of the
                payment is on THIS site's Other (lib/wageSplit.ts), so it is in the tile's paid. */}
            <div className="text-2xl font-bold text-gray-900 whitespace-nowrap" data-testid="other-paid">{fig(other.expenses + other.payBacks.paid)}</div>
          </div>
          <div className="rounded-lg bg-white border border-gray-200 p-3 min-w-0">
            <div className="text-xs text-gray-500 flex items-center">To pay back
              <InfoTip>Money workers spent from their own pocket here and have not been given back yet. Part of the site&rsquo;s Still to pay.</InfoTip>
            </div>
            <div className={`text-2xl font-bold whitespace-nowrap ${other.payBacks.toPay > 0 ? 'text-orange-700' : 'text-gray-900'}`} data-testid="other-topay">{fig(other.payBacks.toPay)}</div>
          </div>
        </div>
        {!loading && (other.siteCash > 0 || other.payBacks.paid > 0) && (
          <ul className="text-sm text-gray-700 space-y-1">
            {other.siteCash > 0 && (
              <li className="flex items-center justify-between gap-3" data-testid="other-supervisor">
                <span className="flex items-center">Supervisor cash spent here
                  <InfoTip>What supervisors spent at this site from their cash advance. The money left the company as the advance, which belongs to no site, so it is not in this site&rsquo;s Paid out.</InfoTip>
                </span>
                <span className="font-semibold whitespace-nowrap">{inr(other.siteCash)}</span>
              </li>
            )}
            {other.payBacks.paid > 0 && (
              <li className="flex items-center justify-between gap-3" data-testid="other-paid-back">
                <span className="flex items-center">Of the paid: given back to workers
                  <InfoTip>Given back to the worker with his wages. That part of the wage payment belongs to this site, so it is counted here, not under Labour.</InfoTip>
                </span>
                <span className="font-semibold whitespace-nowrap">{inr(other.payBacks.paid)}</span>
              </li>
            )}
          </ul>
        )}
      </div>

      {/* Kind chips - each one narrows the list to that part of the sum. */}
      <div className="grid grid-cols-2 gap-2 sm:flex" data-testid="other-kinds">
        {([{ kind: 'all' as const, label: 'Everything', amount: other.total }, ...parts]).map((p) => (
          <button key={p.kind} type="button" onClick={() => setKind(p.kind)}
            className={`min-w-0 px-3 py-2 rounded-lg border text-left ${kind === p.kind ? 'bg-navy-600 border-navy-600 text-white' : 'bg-white border-gray-200 text-gray-800 hover:bg-gray-50'}`}>
            <div className="text-xs font-medium opacity-80">{p.label}</div>
            <div className="text-sm font-bold">{loading ? '…' : inr(p.amount)}</div>
          </button>
        ))}
      </div>

      <SiteListFilters value={filters} onChange={setFilters} searchPlaceholder="Who, what for, category" />

      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2 text-sm">
          <span className="text-gray-600">
            {shown.length} {shown.length === 1 ? 'entry' : 'entries'}, newest first
          </span>
          {filtering && <span className="font-semibold text-gray-900" data-testid="other-shown-total">{inr(shownTotal)}</span>}
        </div>
        {loading && other.lines.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-400">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">
            {other.lines.length === 0 ? 'Nothing under Other for this site.' : 'Nothing matches these filters.'}
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {shown.map((l) => {
              const href = lineHref(l, id);
              return (
                <li key={l.kind + l.id}>
                  <button type="button" disabled={!href} onClick={() => href && navigate(href)}
                    className="w-full text-left px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50 disabled:hover:bg-white"
                    data-testid={'other-line-' + l.id}>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${KIND[l.kind].badge}`}>{KIND[l.kind].label}</span>
                        <span className="text-xs text-gray-500">{format(l.date, 'dd MMM yyyy')}</span>
                        {l.category && <span className="text-xs text-gray-500">· {l.category}</span>}
                      </span>
                      <span className="block font-medium text-gray-900 mt-1 break-words">{l.what || '(no description)'}</span>
                      <span className="block text-xs text-gray-500 break-words">
                        {l.kind === 'expense' ? 'Paid to ' : l.kind === 'supervisor' ? 'Spent by ' : 'Owed to '}{l.who || '—'}
                      </span>
                    </span>
                    <span className="shrink-0 flex items-center gap-1 text-right">
                      <span>
                        <span className="block font-bold text-red-600 whitespace-nowrap">−{inr(l.amount)}</span>
                        {l.kind === 'payback' && (
                          <span className={`block text-[11px] font-medium ${l.toPay > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                            {l.toPay > 0 ? 'still to pay back' : 'paid back'}
                          </span>
                        )}
                      </span>
                      {href && <ChevronRight className="w-4 h-4 text-gray-300" />}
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
