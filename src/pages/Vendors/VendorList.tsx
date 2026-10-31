import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useVendorStore } from '../../store/vendorStore';
import { useBillStore } from '../../store/billStore';
import { useAuthStore } from '../../store/authStore';
import { Plus, Pencil, Search, Store, Phone, Clock, ChevronRight, AlertTriangle } from 'lucide-react';
import { Vendor } from '../../types';
import { VendorModal } from './VendorModal';
import { vendorTotals } from '../../lib/vendorLedger';

/**
 * Shops & suppliers master.
 *
 * Every row is a link to that shop's own page now, and carries the one number
 * the owner is looking for when he opens this screen: what is still to pay.
 * Before 30 Sep 2026 this list was flat and unclickable, and a shop's account
 * could not be seen anywhere.
 */
export function VendorList() {
  const { vendors, loading, subscribeVendors } = useVendorStore();
  const { bills, subscribeBills } = useBillStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);

  useEffect(() => {
    const unsubs = [subscribeVendors(), subscribeBills()];
    return () => unsubs.forEach(u => typeof u === 'function' && u());
  }, [subscribeVendors, subscribeBills]);

  const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

  const rows = vendors
    .filter(v =>
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      (v.category || '').toLowerCase().includes(search.toLowerCase()))
    .map(v => ({ vendor: v, totals: vendorTotals({ bills, vendorId: v.id, vendorName: v.name }) }))
    // The shops that are owed money come first; that is why this screen is open.
    .sort((a, b) => b.totals.outstanding - a.totals.outstanding);

  const grandOutstanding = rows.reduce((s, r) => s + Math.max(0, r.totals.outstanding), 0);

  const creditLabel = (v: Vendor) =>
    v.defaultCreditDays === undefined ? '—'
      : v.defaultCreditDays === 0 ? 'Cash'
        : `${v.defaultCreditDays} days`;

  return (
    <div className="space-y-4 pb-20">
      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Shops &amp; Suppliers</h1>
          <p className="text-sm text-gray-500">
            Tap a shop to see its account — what it billed, what is paid, what is left.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {grandOutstanding > 0 && (
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wide text-gray-500">Owed to all shops</p>
              <p className="text-xl font-bold text-orange-600">{inr(grandOutstanding)}</p>
            </div>
          )}
          <button
            onClick={() => setShowCreate(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium text-sm flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Add Shop
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search shops…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-10 pr-4 py-2 w-full border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      {loading && vendors.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg px-4 py-8 text-center text-gray-400">Loading shops…</div>
      ) : rows.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg px-4 py-8 text-center text-gray-500">No shops yet — add one.</div>
      ) : (
        <div className="space-y-2">
          {rows.map(({ vendor: v, totals }) => (
            <div key={v.id} className="bg-white border border-gray-200 rounded-lg hover:border-blue-300 transition-colors">
              <div className="flex items-stretch">
                <Link to={`/vendors/${v.id}`} className="flex-1 min-w-0 p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Store className="w-4 h-4 text-blue-500 shrink-0" />
                      <span className="font-medium text-gray-900">{v.name}</span>
                      {v.category && <span className="text-xs text-gray-500">· {v.category}</span>}
                      {v.isActive === false && <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">inactive</span>}
                    </div>
                    <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      {v.phone && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" />{v.phone}</span>}
                      <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />Credit: {creditLabel(v)}</span>
                      {totals.billCount > 0 && (
                        <span>{totals.billCount} {totals.billCount === 1 ? 'bill' : 'bills'} · {inr(totals.paid)} paid</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2">
                    <div>
                      {totals.outstanding > 0 ? (
                        <>
                          <p className="font-bold text-orange-600">{inr(totals.outstanding)}</p>
                          <p className="text-[11px] text-gray-500">
                            still to pay
                            {totals.overdue > 0 && (
                              <span className="text-red-600 font-medium inline-flex items-center gap-0.5 ml-1">
                                <AlertTriangle className="w-3 h-3" />{inr(totals.overdue)} overdue
                              </span>
                            )}
                          </p>
                        </>
                      ) : totals.billCount > 0 ? (
                        <p className="text-sm text-green-700">all settled</p>
                      ) : (
                        <p className="text-xs text-gray-400">no bills yet</p>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300" />
                  </div>
                </Link>
                {isAdmin && (
                  <button
                    onClick={() => setEditing(v)}
                    className="px-3 border-l border-gray-100 text-blue-600 hover:bg-slate-50 text-sm font-medium flex items-center gap-1 shrink-0"
                    title={`Edit ${v.name}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && <VendorModal onClose={() => setShowCreate(false)} />}
      {editing && <VendorModal vendorToEdit={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
