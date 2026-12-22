/**
 * MATERIALS AND SHOPS, FOR ONE SITE.
 *
 * Ashwath, 30 Sep 2026: "in the projects as well, we need to properly show these
 * things." The site page listed expenses one by one and never answered the
 * question the owner actually asks about a job: **which shops have we bought
 * from here, how much did they bill, how much is paid, and what is still open?**
 *
 * The numbers come from `lib/vendorLedger.ts`, the same place the shop's own page
 * gets them, so a site's figure and a shop's figure can never disagree.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight, ShoppingCart } from 'lucide-react';
import { useBillStore } from '../../store/billStore';
import { useVendorStore } from '../../store/vendorStore';
import { billBalance } from '../../lib/vendorLedger';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

export function SiteShopSpend({ projectId }: { projectId: string }) {
  const { bills } = useBillStore();
  const { vendors } = useVendorStore();

  const rows = useMemo(() => {
    const mine = bills.filter(b => b.projectId === projectId);
    const byShop = new Map<string, {
      key: string; vendorId?: string; name: string;
      billed: number; paid: number; outstanding: number; overdue: number; count: number;
    }>();
    const now = Date.now();
    for (const b of mine) {
      // An older bill may carry only a typed name, so the name is the grouping
      // key when there is no id - never two rows for the same shop.
      const key = b.vendorId || 'name::' + b.vendorName;
      const prev = byShop.get(key) || {
        key, vendorId: b.vendorId, name: b.vendorName,
        billed: 0, paid: 0, outstanding: 0, overdue: 0, count: 0,
      };
      prev.billed += b.amount || 0;
      prev.paid += b.paidAmount || 0;
      prev.outstanding += billBalance(b);
      if (b.dueDate && b.dueDate < now) prev.overdue += billBalance(b);
      prev.count += 1;
      byShop.set(key, prev);
    }
    return [...byShop.values()].sort((a, b) => b.billed - a.billed);
  }, [bills, projectId]);

  const billCount = rows.reduce((n, r) => n + r.count, 0);
  const total = rows.reduce(
    (t, r) => ({
      billed: t.billed + r.billed,
      paid: t.paid + r.paid,
      outstanding: t.outstanding + r.outstanding,
    }),
    { billed: 0, paid: 0, outstanding: 0 },
  );

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200">
      <div className="px-3 sm:px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-900 flex items-center gap-2">
          <ShoppingCart className="w-4 h-4 text-navy-500" /> Materials bought for this site
        </h3>
        {total.billed > 0 && (
          <span className="text-sm text-gray-600">
            {inr(total.billed)} billed · {inr(total.paid)} paid ·{' '}
            <strong className={total.outstanding > 0 ? 'text-orange-700' : 'text-green-700'}>
              {inr(total.outstanding)} still to pay
            </strong>
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-gray-500">
          No material bills recorded against this site yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-gray-500">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Shop</th>
                <th className="text-right px-3 py-2 font-medium">Billed</th>
                <th className="hidden sm:table-cell text-right px-3 py-2 font-medium">Paid</th>
                <th className="text-right px-3 py-2 font-medium">Still to pay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {/* The five biggest shops here; every bill is on its own page. */}
              {rows.slice(0, 5).map(r => {
                const known = !!r.vendorId && vendors.some(v => v.id === r.vendorId);
                return (
                  <tr key={r.key} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      {known ? (
                        <Link to={`/vendors/${r.vendorId}`} className="font-medium text-navy-700 hover:underline inline-flex items-center gap-1">
                          {r.name} <ChevronRight className="w-3.5 h-3.5 text-gray-300" />
                        </Link>
                      ) : (
                        <span className="font-medium text-gray-900">{r.name}</span>
                      )}
                      <div className="text-[11px] text-gray-500">
                        {r.count} {r.count === 1 ? 'bill' : 'bills'}
                        {!known && <span className="text-gray-400"> · not in the shops list</span>}
                        {r.overdue > 0 && (
                          <span className="ml-1 text-red-600 font-medium inline-flex items-center gap-0.5">
                            <AlertTriangle className="w-3 h-3" /> {inr(r.overdue)} overdue
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-900 whitespace-nowrap">{inr(r.billed)}</td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-right text-green-700 whitespace-nowrap">{inr(r.paid)}</td>
                    <td className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap ${r.outstanding > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                      {r.outstanding > 0 ? inr(r.outstanding) : 'settled'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-50 font-semibold text-gray-900">
              <tr>
                <td className="px-4 py-2">All {rows.length > 5 ? rows.length + ' ' : ''}shops, this site</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{inr(total.billed)}</td>
                <td className="hidden sm:table-cell px-3 py-2 text-right whitespace-nowrap">{inr(total.paid)}</td>
                <td className={`px-3 py-2 text-right whitespace-nowrap ${total.outstanding > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                  {inr(total.outstanding)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {billCount > 0 && (
        <Link
          to={`/projects/${projectId}/bills`}
          className="flex items-center justify-center gap-1 px-4 py-3 border-t border-gray-200 text-sm font-medium text-navy-700 hover:bg-slate-50"
          data-testid="site-bills-full"
        >
          {rows.length > 5 ? `+${rows.length - 5} more shops · ` : ''}View full list ({billCount} {billCount === 1 ? 'bill' : 'bills'}) <ChevronRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
