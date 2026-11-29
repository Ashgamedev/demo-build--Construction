/**
 * EVERY PAYMENT THE CUSTOMER HAS MADE FOR ONE SITE - the full list behind the
 * latest five on the site's Money tab (Ashwath, 18 Nov 2026). Each row opens the
 * payment itself, with its receipt.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import { useFinanceStore } from '../../store/financeStore';
import { useCustomerStore } from '../../store/customerStore';
import { useProjectStore } from '../../store/projectStore';
import { emptyListFilters, isFiltered, matchesList } from '../../lib/listFilters';
import { SiteListFilters, SiteListHeader } from '../../components/SiteListParts';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export function SiteMoneyIn() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { payments, loading, subscribeFinance } = useFinanceStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const { projects, subscribeProjects } = useProjectStore();
  const [filters, setFilters] = useState(emptyListFilters);

  useEffect(() => {
    const unsubs = [subscribeFinance(), subscribeCustomers(), subscribeProjects()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeFinance, subscribeCustomers, subscribeProjects]);

  const site = projects.find((p) => p.id === id);
  const nameOf = (cid?: string) => customers.find((c) => c.id === cid)?.name || '';
  const all = payments.filter((p) => p.projectId === id).sort((a, b) => b.date - a.date);
  const shown = all.filter((p) => matchesList(filters, p.date,
    [nameOf(p.customerId), p.paymentMode, p.referenceNumber, p.notes, String(p.amount)]));
  const total = (list: typeof all) => list.reduce((s, p) => s + (p.voided ? 0 : p.amount || 0), 0);

  return (
    <div className="space-y-4 pb-20" data-testid="site-money-in">
      <SiteListHeader siteId={id} siteName={site?.title} tab="finances" title="Money in from the customer" />

      <div className="bg-slate-50 rounded-lg border border-gray-200 p-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-wide font-medium text-gray-500">Received for this site</div>
          <div className="text-3xl font-bold text-green-700" data-testid="money-in-total">{loading ? '…' : inr(total(all))}</div>
        </div>
        {(site?.agreedValue || 0) > 0 && !loading && (
          <div className="text-right text-sm">
            <div className="text-gray-500">Contract {inr(site?.agreedValue || 0)}</div>
            <div className="font-semibold text-orange-700">{inr(Math.max(0, (site?.agreedValue || 0) - total(all)))} still to collect</div>
          </div>
        )}
      </div>

      <SiteListFilters value={filters} onChange={setFilters} searchPlaceholder="Customer, mode, reference" />

      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2 text-sm">
          <span className="text-gray-600">{shown.length} {shown.length === 1 ? 'payment' : 'payments'}, newest first</span>
          {isFiltered(filters) && <span className="font-semibold text-green-700">{inr(total(shown))}</span>}
        </div>
        {loading && all.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-400">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">
            {all.length === 0 ? 'No payments collected for this site yet.' : 'Nothing matches these filters.'}
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {shown.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => navigate(`/finance/payments/${p.id}`)}
                  className={`w-full text-left px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50 ${p.voided ? 'bg-gray-50' : ''}`}
                  data-testid={'money-in-row-' + p.id}>
                  <span className="min-w-0">
                    <span className="block text-xs text-gray-500">{format(p.date, 'dd MMM yyyy')} · {p.paymentMode}{p.referenceNumber ? ' · ' + p.referenceNumber : ''}</span>
                    <span className="block font-medium text-gray-900 break-words">{nameOf(p.customerId) || 'Customer'}</span>
                    {p.notes && <span className="block text-xs text-gray-500 break-words">{p.notes}</span>}
                  </span>
                  <span className="shrink-0 flex items-center gap-1 text-right">
                    {p.voided ? (
                      <span>
                        <span className="block line-through text-gray-400">{inr(p.originalAmount ?? 0)}</span>
                        <span className="block text-[11px] text-red-600 font-medium">Deleted{p.voidReason ? ' — ' + p.voidReason : ''}</span>
                      </span>
                    ) : (
                      <span className="font-bold text-green-600 whitespace-nowrap">+{inr(p.amount)}</span>
                    )}
                    <ChevronRight className="w-4 h-4 text-gray-300" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
