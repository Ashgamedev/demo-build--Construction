/**
 * EVERY SHOP BILL FOR ONE SITE - the full list behind "Materials bought for this
 * site" on the Money tab (Ashwath, 18 Nov 2026). The Money tab groups bills by
 * shop; this page shows each bill, newest first. A row opens the shop's page,
 * where the bill can be paid and the shop's statement printed.
 *
 * Paid / still to pay come from lib/vendorLedger (billBalance), the same place
 * the shop page and the Money tab take them, so the three never disagree.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { useBillStore } from '../../store/billStore';
import { useVendorStore } from '../../store/vendorStore';
import { useProjectStore } from '../../store/projectStore';
import { billBalance } from '../../lib/vendorLedger';
import { emptyListFilters, isFiltered, matchesList } from '../../lib/listFilters';
import { SiteListFilters, SiteListHeader } from '../../components/SiteListParts';
import { inputClass } from '../../ui';
import type { VendorBill } from '../../types';

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** What was on the bill, in one line. */
const billWhat = (b: VendorBill) =>
  b.lineItems?.length
    ? b.lineItems.map((li) => li.description + (li.quantity ? ' ' + li.quantity + (li.unit ? ' ' + li.unit : '') : '')).join(', ')
    : b.description;

export function SiteBills() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { bills, loading, subscribeBills } = useBillStore();
  const { vendors, subscribeVendors } = useVendorStore();
  const { projects, subscribeProjects } = useProjectStore();
  const [filters, setFilters] = useState(emptyListFilters);
  const [shop, setShop] = useState('');

  useEffect(() => {
    const unsubs = [subscribeBills(), subscribeVendors(), subscribeProjects()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeBills, subscribeVendors, subscribeProjects]);

  const site = projects.find((p) => p.id === id);
  const all = useMemo(() => bills.filter((b) => b.projectId === id).sort((a, b) => b.date - a.date), [bills, id]);
  const shops = useMemo(() => [...new Set(all.map((b) => b.vendorName).filter(Boolean))].sort(), [all]);
  const shown = all.filter((b) => (!shop || b.vendorName === shop) &&
    matchesList(filters, b.date, [b.vendorName, billWhat(b), b.purchasedByName, String(b.amount)]));
  const sums = (list: VendorBill[]) => list.reduce(
    (t, b) => ({ billed: t.billed + (b.amount || 0), paid: t.paid + (b.paidAmount || 0), toPay: t.toPay + billBalance(b) }),
    { billed: 0, paid: 0, toPay: 0 });
  const whole = sums(all);
  const part = sums(shown);
  const now = Date.now();

  return (
    <div className="space-y-4 pb-20" data-testid="site-bills">
      <SiteListHeader siteId={id} siteName={site?.title} tab="finances" title="Materials bought for this site" />

      <div className="bg-slate-50 rounded-lg border border-gray-200 p-4 grid grid-cols-3 gap-3 text-center sm:text-left">
        <div>
          <div className="text-[11px] uppercase tracking-wide font-medium text-gray-500">Billed</div>
          <div className="text-lg sm:text-2xl font-bold text-gray-900" data-testid="bills-billed">{loading ? '…' : inr(whole.billed)}</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide font-medium text-gray-500">Paid</div>
          <div className="text-lg sm:text-2xl font-bold text-green-700">{loading ? '…' : inr(whole.paid)}</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide font-medium text-gray-500">Still to pay</div>
          <div className={`text-lg sm:text-2xl font-bold ${whole.toPay > 0 ? 'text-orange-700' : 'text-green-700'}`}>{loading ? '…' : inr(whole.toPay)}</div>
        </div>
      </div>

      <SiteListFilters value={filters} onChange={setFilters} searchPlaceholder="Shop, material, bought by">
        {shops.length > 1 && (
          <label className="col-span-2 sm:col-span-1 sm:w-56 text-[13px] font-medium text-gray-600 min-w-0">
            Shop
            <select value={shop} onChange={(e) => setShop(e.target.value)}
              className={'mt-1.5 ' + inputClass}>
              <option value="">All shops</option>
              {shops.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
      </SiteListFilters>

      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-gray-600">{shown.length} {shown.length === 1 ? 'bill' : 'bills'}, newest first</span>
          {(!!shop || isFiltered(filters)) && (
            <span className="text-gray-700">{inr(part.billed)} billed · <strong className={part.toPay > 0 ? 'text-orange-700' : 'text-green-700'}>{inr(part.toPay)} to pay</strong></span>
          )}
        </div>
        {loading && all.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-400">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">
            {all.length === 0 ? 'No material bills recorded against this site yet.' : 'Nothing matches these filters.'}
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {shown.map((b) => {
              const known = !!b.vendorId && vendors.some((v) => v.id === b.vendorId);
              const owed = billBalance(b);
              const overdue = owed > 0 && !!b.dueDate && b.dueDate < now;
              return (
                <li key={b.id}>
                  <button type="button" disabled={!known} onClick={() => known && navigate(`/vendors/${b.vendorId}`)}
                    className="w-full text-left px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50 disabled:hover:bg-white"
                    data-testid={'bill-row-' + b.id}>
                    <span className="min-w-0">
                      <span className="block text-xs text-gray-500">
                        {format(b.date, 'dd MMM yyyy')}{b.purchasedByName ? ' · bought by ' + b.purchasedByName : ''}
                      </span>
                      <span className="block font-medium text-gray-900 break-words">{b.vendorName}</span>
                      <span className="block text-xs text-gray-600 break-words">{billWhat(b) || '(no description)'}</span>
                      {!known && <span className="block text-[11px] text-gray-400">not in the shops list</span>}
                    </span>
                    <span className="shrink-0 flex items-center gap-1 text-right">
                      <span>
                        <span className="block font-bold text-gray-900 whitespace-nowrap">{inr(b.amount || 0)}</span>
                        <span className={`block text-[11px] font-medium whitespace-nowrap ${owed > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                          {owed > 0 ? inr(owed) + ' to pay' : 'paid'}
                        </span>
                        {overdue && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-red-600 font-medium">
                            <AlertTriangle className="w-3 h-3" /> overdue
                          </span>
                        )}
                      </span>
                      {known && <ChevronRight className="w-4 h-4 text-gray-300" />}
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
