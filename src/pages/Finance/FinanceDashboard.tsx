import { useState, useEffect, useMemo, useCallback } from 'react';
import { PageTitle, Button } from '../../ui';
import { Link, useNavigate } from 'react-router-dom';
import { useFinanceStore } from '../../store/financeStore';
import { useProjectStore } from '../../store/projectStore';
import { useCustomerStore } from '../../store/customerStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useVendorStore } from '../../store/vendorStore';
import { TrendingUp, TrendingDown, Wallet, ArrowDownRight, ArrowUpRight, CalendarDays, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { format } from 'date-fns';
import { ExpenseModal } from './ExpenseModal';
import { AddPaymentModal } from './AddPaymentModal';
import { useSiteFilterStore, matchesSite } from '../../store/siteFilterStore';
import { SiteFilter } from '../../components/SiteFilter';
import { useCurrentSiteName } from '../../lib/siteName';
import { useWageSplit } from '../../hooks/useWageSplit';
import { expenseRowForSite } from '../../lib/wageSplit';
import { MoneyFilters } from '../../components/MoneyFilters';
import { useMoneyMatcher, emptyMoneyFilters, type MoneyFilterState, type MoneyType } from '../../lib/moneyFilters';
import { InfoTip } from '../../components/InfoTip';

type EntryKind = 'income' | 'expense';
interface MoneyEntry {
  kind: EntryKind; id: string; date: number; amount: number;
  voided?: boolean; originalAmount?: number;
  label: string; who: string; siteName: string;
}

/** The Payments module — money in and money out, with the shared synced filters
 *  (components/MoneyFilters) and a sheet-style list. */
export function FinanceDashboard() {
  const navigate = useNavigate();
  const { expenses, payments, subscribeFinance } = useFinanceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { subscribe: subscribeCustomers, customers } = useCustomerStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { vendors, subscribeVendors } = useVendorStore();
  const { siteId } = useSiteFilterStore();
  const siteName = useCurrentSiteName();

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<MoneyFilterState>(emptyMoneyFilters);
  const { matchIncome, matchExpense } = useMoneyMatcher(filters);
  // A wage payment is cut by the days it paid, never by a site typed on it (29 Nov 2026).
  const { split } = useWageSplit({ subscribe: true });

  useEffect(() => {
    const unsubs = [subscribeFinance(), subscribeProjects(), subscribeCustomers(), subscribeWorkforce(), subscribeVendors()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeFinance, subscribeProjects, subscribeCustomers, subscribeWorkforce, subscribeVendors]);

  const siteTitle = useCallback((id?: string) => projects.find((p: any) => p.id === id)?.title || 'No site', [projects]);
  const categories = useMemo(() => Array.from(new Set(expenses.map((e) => e.category).filter(Boolean))).sort(), [expenses]);
  const party = useMemo(() => {
    if (!filters.partyId) return null;
    return workforce.find((x: any) => x.id === filters.partyId)?.name || vendors.find((x: any) => x.id === filters.partyId)?.name || customers.find((x) => x.id === filters.partyId)?.name || null;
  }, [filters.partyId, workforce, vendors, customers]);

  const entries = useMemo<MoneyEntry[]>(() => {
    const inc: MoneyEntry[] = payments
      .filter((p) => matchesSite(siteId, p.projectId) && matchIncome(p))
      .map((p) => ({
        kind: 'income', id: p.id, date: p.date, amount: p.amount, voided: p.voided, originalAmount: p.originalAmount,
        label: `Income (${p.paymentMode || 'received'})`, who: customers.find((c) => c.id === p.customerId)?.name || '—', siteName: siteTitle(p.projectId),
      }));
    const exp: MoneyEntry[] = expenses
      .filter((e) => matchExpense(e))
      .map((e) => ({ e, row: expenseRowForSite(e, siteId, split, siteTitle) }))
      .filter(({ row }) => row.show)
      .map(({ e, row }) => ({
        kind: 'expense', id: e.id, date: e.date, amount: row.amount, voided: e.voided, originalAmount: e.originalAmount,
        label: (e.description || e.category || 'Expense') + (row.partOf ? ' (this site\u2019s part of ₹' + row.partOf.toLocaleString('en-IN') + ')' : ''),
        who: e.payeeName || '—', siteName: row.siteName,
      }));
    return [...inc, ...exp].sort((a, b) => b.date - a.date);
  }, [payments, expenses, siteId, matchIncome, matchExpense, customers, siteTitle, split]);

  const moneyIn = entries.filter((e) => e.kind === 'income').reduce((s, e) => s + e.amount, 0);
  const moneyOut = entries.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.amount, 0);
  const inHand = moneyIn - moneyOut;

  const inr = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN')}`;
  const rangeLabel = filters.preset === 'all' ? 'all time' : filters.from && filters.to ? `${format(new Date(filters.from), 'dd MMM')} – ${format(new Date(filters.to), 'dd MMM yyyy')}` : 'selected dates';
  const activeCount = (filters.type !== 'all' ? 1 : 0) + (filters.preset !== 'all' ? 1 : 0) + (filters.partyId || filters.whoGroup ? 1 : 0) + (filters.category ? 1 : 0);
  const showSiteCol = siteId === 'all';
  const setType = (type: MoneyType) => setFilters((f) => ({ ...f, type, whoGroup: type === 'income' && f.whoGroup !== 'customer' ? '' : type === 'expense' && f.whoGroup === 'customer' ? '' : f.whoGroup, partyId: '', category: type === 'income' ? '' : f.category }));

  const summary = (() => {
    if (party && filters.type === 'expense') return `Paid to ${party}: ${inr(moneyOut)} (${rangeLabel})`;
    if (party && filters.type === 'income') return `Received from ${party}: ${inr(moneyIn)} (${rangeLabel})`;
    if (party) return `${party}: paid ${inr(moneyOut)}, received ${inr(moneyIn)} (${rangeLabel})`;
    if (filters.type === 'expense') return `Total spent: ${inr(moneyOut)} (${rangeLabel})`;
    if (filters.type === 'income') return `Total received: ${inr(moneyIn)} (${rangeLabel})`;
    return null;
  })();

  return (
    <div className="space-y-4 pb-20">
      <PageTitle title="Payments" />
      {/* The two things this page is opened for, side by side and thumb-sized on a phone. */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end sm:gap-3">
        <Button icon={ArrowUpRight} onClick={() => setIsIncomeModalOpen(true)} className="whitespace-nowrap">Record Income</Button>
        <Button variant="outline" icon={ArrowDownRight} onClick={() => setIsExpenseModalOpen(true)} className="whitespace-nowrap !border-[#ebc4bd] !text-red-700 hover:!bg-red-50">Record Expense</Button>
      </div>

      <SiteFilter />

      <div>
        <button onClick={() => setShowFilters((s) => !s)} className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-md px-3 py-2 hover:bg-gray-50">
          <SlidersHorizontal className="w-4 h-4" /> Advanced filters
          {activeCount > 0 && <span className="ml-0.5 bg-brand-600 text-white text-xs rounded-full px-1.5 py-0.5">{activeCount}</span>}
        </button>
      </div>

      {showFilters && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-3 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">Advanced filters</span>
            {activeCount > 0 && <button onClick={() => setFilters(emptyMoneyFilters)} className="text-xs text-gray-500 hover:text-gray-700 inline-flex items-center gap-1"><X className="w-3 h-3" /> Clear all</button>}
          </div>
          <MoneyFilters value={filters} onChange={setFilters} categories={categories} />
        </div>
      )}

      {summary && <div className="bg-brand-50 border border-brand-100 rounded-lg px-4 py-3 text-brand-800 font-medium text-sm">{summary}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100"><p className="text-xs font-medium text-gray-500 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5 text-green-600" /> Money In (Income)</p><h3 className="text-xl font-bold text-green-600 mt-1">{inr(moneyIn)}</h3></div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100"><p className="text-xs font-medium text-gray-500 flex items-center gap-1"><TrendingDown className="w-3.5 h-3.5 text-red-600" /> Money Out (Expense)</p><h3 className="text-xl font-bold text-red-600 mt-1">{inr(moneyOut)}</h3></div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100"><p className="text-xs font-medium text-gray-500 flex items-center gap-1"><Wallet className="w-3.5 h-3.5 text-indigo-600" /> In Hand<InfoTip>Money in minus money out, for the site and dates chosen above.</InfoTip></p><h3 className={`text-xl font-bold mt-1 ${inHand >= 0 ? 'text-indigo-600' : 'text-orange-600'}`}>{inHand < 0 ? '-' : ''}{inr(inHand)}</h3></div>
        <Link to="/settlements" className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:border-brand-300 hover:shadow-md transition-all"><p className="text-xs font-medium text-gray-500 flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5 text-brand-600" /> What we owe</p><h3 className="text-sm font-bold text-brand-700 mt-2 flex items-center gap-1">Open Settlement <ChevronRight className="w-4 h-4" /></h3></Link>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-3 sm:px-5 py-3 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="font-semibold text-gray-900">{siteName === 'All sites' ? 'Money' : `Money — ${siteName}`}<span className="text-xs font-normal text-gray-400 ml-2">{entries.length} shown</span></h3>
          <div className="flex gap-1.5">
            {(['all', 'income', 'expense'] as const).map((t) => (
              <button key={t} onClick={() => setType(t)} className={`px-3 py-1 rounded-full text-xs font-medium border ${filters.type === t ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200'}`}>{t === 'all' ? 'All' : t === 'income' ? 'Income' : 'Expense'}</button>
            ))}
          </div>
        </div>
        {/* PHONE: each entry on two lines - what and how much, then who, site and date. */}
        <ul className="sm:hidden divide-y divide-gray-100" data-testid="money-cards">
          {entries.slice(0, 50).map((e) => (
            <li key={`m-${e.kind}-${e.id}`} onClick={() => navigate(e.kind === 'income' ? `/finance/payments/${e.id}` : `/finance/expense/${e.id}`)}
              className={`px-3 py-3 flex items-start gap-3 active:bg-gray-50 ${e.voided ? 'bg-gray-50/60' : ''}`}>
              <span className={`mt-0.5 shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${e.kind === 'income' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>{e.kind === 'income' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-gray-900 truncate">{e.label}</span>
                  {e.voided
                    ? <span className="shrink-0 text-right"><span className="line-through text-gray-400">{inr(e.originalAmount ?? 0)}</span> <span className="text-red-600 text-sm font-medium">Deleted</span></span>
                    : <span className={`shrink-0 font-bold ${e.kind === 'income' ? 'text-green-600' : 'text-red-600'}`}>{e.kind === 'income' ? '+' : '−'}{inr(e.amount)}</span>}
                </div>
                <div className="text-sm text-gray-500 truncate">{[e.who, showSiteCol ? e.siteName : '', format(e.date, 'dd MMM')].filter(Boolean).join(' · ')}</div>
              </div>
            </li>
          ))}
          {entries.length === 0 && <li className="px-5 py-8 text-center text-gray-500">Nothing matches these filters.</li>}
        </ul>
        <div className="hidden sm:block overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-3 sm:px-5 py-2.5">Description</th>
                <th className="text-left font-medium px-3 py-2.5">Who</th>
                {showSiteCol && <th className="text-left font-medium px-3 py-2.5">Site</th>}
                <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">Date</th>
                <th className="text-right font-medium px-3 sm:px-5 py-2.5">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.slice(0, 50).map((e) => (
                <tr key={`${e.kind}-${e.id}`} onClick={() => navigate(e.kind === 'income' ? `/finance/payments/${e.id}` : `/finance/expense/${e.id}`)} className={`cursor-pointer hover:bg-gray-50 ${e.voided ? 'bg-gray-50/60' : ''}`}>
                  <td className="px-3 sm:px-5 py-3">
                    <div className="flex items-center gap-2 min-w-[10rem] max-w-[16rem]">
                      <span className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${e.kind === 'income' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>{e.kind === 'income' ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}</span>
                      <span className="font-medium text-gray-900 truncate" title={e.label}>{e.label}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-gray-600 whitespace-nowrap max-w-[10rem] truncate" title={e.who}>{e.who || '—'}</td>
                  {showSiteCol && <td className="px-3 py-3 text-gray-600 whitespace-nowrap max-w-[10rem] truncate" title={e.siteName}>{e.siteName}</td>}
                  <td className="px-3 py-3 text-gray-500 whitespace-nowrap">{format(e.date, 'dd MMM yyyy')}</td>
                  <td className="px-3 sm:px-5 py-3 text-right whitespace-nowrap">
                    {e.voided ? (
                      <div><span className="line-through text-gray-400">{inr(e.originalAmount ?? 0)}</span><div className="text-[11px] text-red-600 font-medium">Deleted</div></div>
                    ) : (
                      <span className={`font-bold ${e.kind === 'income' ? 'text-green-600' : 'text-red-600'}`}>{e.kind === 'income' ? '+' : '−'}{inr(e.amount)}</span>
                    )}
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr><td colSpan={showSiteCol ? 5 : 4} className="px-5 py-8 text-center text-gray-500">Nothing matches these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isExpenseModalOpen && <ExpenseModal onClose={() => setIsExpenseModalOpen(false)} />}
      {isIncomeModalOpen && <AddPaymentModal onClose={() => setIsIncomeModalOpen(false)} />}
    </div>
  );
}
