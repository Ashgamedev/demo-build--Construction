import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageTitle } from '../../ui';
import { useFinanceStore } from '../../store/financeStore';
import { useProjectStore } from '../../store/projectStore';
import { useAuthStore } from '../../store/authStore';
import { useSiteFilterStore } from '../../store/siteFilterStore';
import { SiteFilter } from '../../components/SiteFilter';
import { VoidButton } from '../../components/VoidButton';
import { format } from 'date-fns';
import { dayStartTs, dayEndTs } from '../../lib/dateRange';
import { useWageSplit } from '../../hooks/useWageSplit';
import { expenseRowForSite } from '../../lib/wageSplit';

export function ExpensesList() {
  const navigate = useNavigate();
  const { expenses, subscribeFinance, voidExpense } = useFinanceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { siteId } = useSiteFilterStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  // A wage payment is cut by the days it paid, never by a site typed on it (29 Nov 2026).
  const { split } = useWageSplit({ subscribe: true });
  const siteTitle = (id?: string) => projects.find((p) => p.id === id)?.title || 'General';

  useEffect(() => {
    const unsubs = [subscribeFinance(), subscribeProjects()];
    return () => unsubs.forEach(u => u());
  }, [subscribeFinance, subscribeProjects]);

  const startTs = dayStartTs(startDate);
  const endTs = dayEndTs(endDate);
  const filtered = useMemo(
    () => expenses
      .filter(e => e.date >= startTs && e.date <= endTs)
      .map(e => ({ e, row: expenseRowForSite(e, siteId, split, siteTitle) }))
      .filter(({ row }) => row.show)
      .map(({ e, row }) => ({ ...e, shown: row })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expenses, startTs, endTs, siteId, split, projects]
  );
  const total = filtered.reduce((s, e) => s + (e.voided ? 0 : e.shown.amount || 0), 0);

  return (
    <div className="space-y-4 pb-20">
      <PageTitle title="Expenses" backTo="/finance" />

      <SiteFilter />

      <div className="bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-gray-200 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">From</label>
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="border border-gray-300 rounded p-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">To</label>
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="border border-gray-300 rounded p-2 text-sm" />
        </div>
        {(startDate || endDate) && (
          <button onClick={() => { setStartDate(''); setEndDate(''); }} className="text-sm text-gray-500 hover:text-gray-700 underline pb-2">Clear dates</button>
        )}
        <div className="ml-auto text-right">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Total shown</p>
          <p className="text-xl font-bold text-red-600">₹{total.toLocaleString('en-IN')}</p>
        </div>
      </div>

      <div className="space-y-2">
        {filtered.map(e => {
          const voided = e.voided;
          return (
            <div key={e.id} className={`border rounded-lg p-3 flex items-start justify-between gap-3 ${voided ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-200'}`}>
              <button
                onClick={() => navigate(`/finance/expense/${e.id}`)}
                className="min-w-0 text-left flex-1"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-gray-900 break-words">{e.description}</span>
                  <span className="px-2 py-0.5 bg-gray-100 rounded text-xs text-gray-600">{e.category}</span>
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  {format(e.date, 'dd MMM yyyy')} · {e.payeeName || '—'}
                  {' · '}{e.shown.siteName}
                  {e.paidBy ? ` · ${e.paidBy}` : ''}
                </div>
              </button>
              <div className="text-right shrink-0">
                {voided ? (
                  <>
                    <div className="line-through text-gray-400">-₹{(e.originalAmount ?? 0).toLocaleString('en-IN')}</div>
                    <div className="text-xs text-red-600 font-medium">Deleted{e.voidReason ? ` — ${e.voidReason}` : ''}</div>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-red-600 whitespace-nowrap">-₹{e.shown.amount.toLocaleString('en-IN')}</div>
                    {e.shown.partOf !== undefined && (
                      <div className="text-[11px] text-gray-500 whitespace-nowrap">this site&rsquo;s part of ₹{e.shown.partOf.toLocaleString('en-IN')}</div>
                    )}
                    {isAdmin && (
                      <div className="mt-1">
                        <VoidButton
                          compact
                          what={`Expense of ₹${e.amount.toLocaleString('en-IN')} — ${e.description || e.category} on ${format(e.date, 'dd MMM yyyy')}.`}
                          onVoid={(reason) => voidExpense(e, reason)}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="bg-white border border-gray-200 rounded-lg px-4 py-8 text-center text-gray-500">No expenses found for this view.</div>
        )}
      </div>
    </div>
  );
}
