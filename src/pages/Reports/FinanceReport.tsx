import { useFinanceStore } from '../../store/financeStore';
import { useReportStore } from '../../store/reportStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useVendorStore } from '../../store/vendorStore';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { useCustomerStore } from '../../store/customerStore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Save, TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import { format } from 'date-fns';
import { currentActor } from '../../lib/audit';
import { useSiteFilterStore, matchesSite } from '../../store/siteFilterStore';
import { SiteFilter } from '../../components/SiteFilter';
import { useCurrentSiteName } from '../../lib/siteName';
import { MoneyFilters } from '../../components/MoneyFilters';
import { useMoneyMatcher, emptyMoneyFilters, type MoneyFilterState } from '../../lib/moneyFilters';
import { useWageSplit } from '../../hooks/useWageSplit';
import { expenseRowForSite } from '../../lib/wageSplit';

type Kind = 'income' | 'expense';
interface Row {
  id: string; kind: Kind; date: number; amount: number;
  description: string; category: string; siteName: string; who: string; paidFrom: string; reason: string;
  voided?: boolean; originalAmount?: number;
}

/** A real, detailed money report with synced cascading filters (see
 *  components/MoneyFilters + _core/CONVENTIONS.md). Filter → totals → the full
 *  row-by-row ledger, and the Export is that ledger. */
export function FinanceReport() {
  const { expenses, payments, subscribeFinance } = useFinanceStore();
  const { saveReport } = useReportStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { vendors, subscribeVendors } = useVendorStore();
  const { settings } = useCompanySettingsStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const { siteId } = useSiteFilterStore();
  const siteName = useCurrentSiteName();

  const [filters, setFilters] = useState<MoneyFilterState>(emptyMoneyFilters);
  const [isSaving, setIsSaving] = useState(false);
  const { matchIncome, matchExpense } = useMoneyMatcher(filters);

  useEffect(() => {
    const unsubs = [subscribeFinance(), subscribeProjects(), subscribeWorkforce(), subscribeVendors(), subscribeCustomers()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeFinance, subscribeProjects, subscribeWorkforce, subscribeVendors, subscribeCustomers]);

  const siteTitle = useCallback((id?: string) => projects.find((p) => p.id === id)?.title || '—', [projects]);
  // A wage payment is cut by the days it paid, never by a site typed on it (29 Nov 2026).
  const { split } = useWageSplit({ subscribe: true });
  const categories = useMemo(() => Array.from(new Set(expenses.map((e) => e.category).filter(Boolean))).sort(), [expenses]);
  const party = useMemo(() => {
    if (!filters.partyId) return null;
    return workforce.find((x) => x.id === filters.partyId)?.name || vendors.find((x) => x.id === filters.partyId)?.name || customers.find((x) => x.id === filters.partyId)?.name || null;
  }, [filters.partyId, workforce, vendors, customers]);

  const rows = useMemo<Row[]>(() => {
    const inc: Row[] = payments
      .filter((p) => matchesSite(siteId, p.projectId) && matchIncome(p))
      .map((p) => ({
        id: p.id, kind: 'income', date: p.date, amount: p.amount, voided: p.voided, originalAmount: p.originalAmount,
        description: p.notes || 'Income received', category: 'Income',
        siteName: siteTitle(p.projectId), who: customers.find((c) => c.id === p.customerId)?.name || '—',
        paidFrom: p.paymentMode || '—', reason: p.notes || '',
      }));
    const exp: Row[] = expenses
      .filter((e) => matchExpense(e))
      .map((e) => ({ e, row: expenseRowForSite(e, siteId, split, siteTitle) }))
      .filter(({ row }) => row.show)
      .map(({ e, row }) => ({
        id: e.id, kind: 'expense', date: e.date, amount: row.amount, voided: e.voided, originalAmount: e.originalAmount,
        description: (e.description || e.category || 'Expense') + (row.partOf ? ' (this site\u2019s part of ₹' + row.partOf.toLocaleString('en-IN') + ')' : ''),
        category: e.category || 'Other',
        siteName: row.siteName, who: e.payeeName || '—',
        paidFrom: e.paidBy || '—', reason: e.notes || '',
      }));
    return [...inc, ...exp].sort((a, b) => b.date - a.date);
  }, [payments, expenses, siteId, matchIncome, matchExpense, customers, siteTitle, split]);

  const moneyIn = rows.filter((r) => r.kind === 'income').reduce((s, r) => s + r.amount, 0);
  const moneyOut = rows.filter((r) => r.kind === 'expense').reduce((s, r) => s + r.amount, 0);
  const profit = moneyIn - moneyOut;

  const inr = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN')}`;
  const rangeLabel = filters.preset === 'all' ? 'all time' : filters.from && filters.to ? `${format(new Date(filters.from), 'dd MMM yyyy')} – ${format(new Date(filters.to), 'dd MMM yyyy')}` : 'selected dates';
  const showSiteCol = siteId === 'all';

  const csvCell = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const handleExportCSV = () => {
    const lines: string[] = ['MONEY REPORT', `Site,${csvCell(siteName)}`, `Period,${csvCell(rangeLabel)}`];
    if (party) lines.push(`Who,${csvCell(party)}`);
    lines.push('', `Money In (Income),${moneyIn}`, `Money Out (Expense),${moneyOut}`, `${profit >= 0 ? 'Profit' : 'Loss'},${Math.abs(profit)}`, '');
    lines.push(['Date', 'In / Out', 'What for', 'Category', 'Site', 'Who (paid to / from)', 'Paid from', 'Amount', 'Reason'].join(','));
    rows.forEach((r) => lines.push([
      format(r.date, 'dd-MM-yyyy'), r.kind === 'income' ? 'Income (In)' : 'Expense (Out)',
      csvCell(r.description), csvCell(r.category), csvCell(r.siteName), csvCell(r.who), csvCell(r.paidFrom),
      (r.kind === 'income' ? '' : '-') + (r.voided ? 0 : r.amount), csvCell(r.voided ? `VOIDED ${r.reason}` : r.reason),
    ].join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    // The file is named after THIS company, taken from its own settings. It used to
    // be hard-coded to another client's name, so the owner downloaded a sheet
    // called "Real-View-..." out of his own system (checklist I3).
    const fileCompany = (settings?.name || 'Company').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.href = url; a.download = `${fileCompany}-money-report-${format(new Date(), 'yyyy-MM-dd')}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveReport = async () => {
    setIsSaving(true);
    try {
      await saveReport({
        title: `Money report — ${siteName} (${rangeLabel})`, type: 'Finance', dateRange: rangeLabel,
        data: { moneyIn, moneyOut, profit, count: rows.length, site: siteName, who: party || 'anyone' }, createdBy: currentActor().id,
      });
      alert('Report saved.');
    } catch (e: any) { alert('Could not save report: ' + e.message); } finally { setIsSaving(false); }
  };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <SiteFilter />

      <div className="bg-white rounded-lg border border-gray-200 p-3 sm:p-4">
        <MoneyFilters value={filters} onChange={setFilters} categories={categories} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h2 className="text-lg font-bold text-gray-800">
          {siteName === 'All sites' ? 'Money report — all sites' : `Money report — ${siteName}`}
          <span className="block text-xs font-normal text-gray-500">{rangeLabel}{party ? ` · ${party}` : ''} · {rows.length} entries</span>
        </h2>
        <div className="flex gap-2">
          <button onClick={handleExportCSV} className="flex items-center text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-md font-medium gap-1.5"><Download className="w-4 h-4" /> Export sheet</button>
          <button onClick={handleSaveReport} disabled={isSaving} className="flex items-center text-sm bg-navy-600 hover:bg-navy-700 text-white px-3 py-1.5 rounded-md font-medium disabled:opacity-50 gap-1.5"><Save className="w-4 h-4" /> {isSaving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-green-700 text-sm font-medium mb-1 flex items-center gap-1.5"><TrendingUp className="w-4 h-4" /> Money In (Income)</p>
          <h3 className="text-2xl font-bold text-green-800">{inr(moneyIn)}</h3>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-red-700 text-sm font-medium mb-1 flex items-center gap-1.5"><TrendingDown className="w-4 h-4" /> Money Out (Expense)</p>
          <h3 className="text-2xl font-bold text-red-800">{inr(moneyOut)}</h3>
        </div>
        <div className={`${profit >= 0 ? 'bg-navy-50 border-navy-200' : 'bg-orange-50 border-orange-200'} border rounded-xl p-4`}>
          <p className={`${profit >= 0 ? 'text-navy-700' : 'text-orange-700'} text-sm font-medium mb-1 flex items-center gap-1.5`}><Wallet className="w-4 h-4" /> {profit >= 0 ? 'Profit' : 'Loss'}</p>
          <h3 className={`text-2xl font-bold ${profit >= 0 ? 'text-navy-800' : 'text-orange-800'}`}>{inr(profit)}</h3>
          <p className={`text-xs ${profit >= 0 ? 'text-navy-600' : 'text-orange-600'} mt-1`}>{profit >= 0 ? `You earned ${inr(profit)} more than you spent.` : `You spent ${inr(profit)} more than you earned.`}</p>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="bg-gray-50 px-4 sm:px-5 py-3 border-b border-gray-200">
          <h3 className="font-semibold text-gray-800">Every entry ({rows.length})</h3>
          <p className="text-xs text-gray-500">This is exactly what the exported sheet contains.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="stack-table min-w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
              <tr>
                <th className="text-left font-medium px-3 sm:px-5 py-2.5 whitespace-nowrap">Date</th>
                <th className="text-left font-medium px-3 py-2.5">In/Out</th>
                <th className="text-left font-medium px-3 py-2.5">What for</th>
                <th className="text-left font-medium px-3 py-2.5">Category</th>
                {showSiteCol && <th className="text-left font-medium px-3 py-2.5">Site</th>}
                <th className="text-left font-medium px-3 py-2.5">Who</th>
                <th className="text-left font-medium px-3 py-2.5">Paid from</th>
                <th className="text-right font-medium px-3 sm:px-5 py-2.5">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={`${r.kind}-${r.id}`} className={r.voided ? 'bg-gray-50/60' : 'hover:bg-gray-50'}>
                  <td className="px-3 sm:px-5 py-2.5 text-gray-500 whitespace-nowrap">{format(r.date, 'dd MMM yyyy')}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${r.kind === 'income' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{r.kind === 'income' ? 'In' : 'Out'}</span></td>
                  <td className="px-3 py-2.5 text-gray-900 max-w-[16rem] truncate" title={r.description}>{r.description}</td>
                  <td className="px-3 py-2.5 text-gray-600 whitespace-nowrap">{r.category}</td>
                  {showSiteCol && <td className="px-3 py-2.5 text-gray-600 whitespace-nowrap max-w-[10rem] truncate" title={r.siteName}>{r.siteName}</td>}
                  <td className="px-3 py-2.5 text-gray-600 whitespace-nowrap max-w-[10rem] truncate" title={r.who}>{r.who}</td>
                  <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">{r.paidFrom}</td>
                  <td className="px-3 sm:px-5 py-2.5 text-right whitespace-nowrap">
                    {r.voided ? (
                      <div><span className="line-through text-gray-400">{inr(r.originalAmount ?? 0)}</span><div className="text-[11px] text-red-600 font-medium">Deleted</div></div>
                    ) : (
                      <span className={`font-bold ${r.kind === 'income' ? 'text-green-600' : 'text-red-600'}`}>{r.kind === 'income' ? '+' : '−'}{inr(r.amount)}</span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={showSiteCol ? 8 : 7} className="px-5 py-8 text-center text-gray-500">No entries match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
