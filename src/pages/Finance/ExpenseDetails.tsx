import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFinanceStore } from '../../store/financeStore';
import { useProjectStore } from '../../store/projectStore';
import { useAuthStore } from '../../store/authStore';
import { useBillStore } from '../../store/billStore';
import { VoidButton } from '../../components/VoidButton';
import { ExpenseModal } from './ExpenseModal';
import { ArrowDownRight, ShoppingCart, HardHat, Wallet, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import { isSettlementExpense } from '../../lib/siteCost';
import { PageTitle } from '../../ui';
import { useWageSplit } from '../../hooks/useWageSplit';
import { WageSplitList } from '../../components/WageSplitList';

/** Full detail of one expense — every income/expense row is clickable to its own
 *  page (see _core/CONVENTIONS.md rule 7.3), and it traces back to WHAT it paid
 *  for (the purchase, the wage, the advance). */
export function ExpenseDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { expenses, subscribeFinance, voidExpense } = useFinanceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { bills, subscribeBills } = useBillStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  // Which sites a wage payment paid, from the days it paid (lib/wageSplit.ts).
  const { split, ready: splitReady } = useWageSplit({ subscribe: true });

  useEffect(() => {
    const unsubs = [subscribeFinance(), subscribeProjects(), subscribeBills()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeFinance, subscribeProjects, subscribeBills]);

  const e = expenses.find((x) => x.id === id);
  if (!e) return <div className="p-8 text-gray-500">Loading or expense not found…</div>;

  const site = projects.find((p) => p.id === e.projectId);
  const bill = e.billId ? bills.find((b) => b.id === e.billId) : undefined;
  const wageSplit = e.wagePaymentId ? split.get(e.wagePaymentId) : undefined;
  const inr = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN')}`;

  const Row = ({ label, value }: { label: string; value?: React.ReactNode }) =>
    value ? (
      <div className="flex justify-between gap-4 py-2 border-b border-gray-100 last:border-0">
        <span className="text-gray-500 text-sm">{label}</span>
        <span className="text-gray-900 text-sm font-medium text-right">{value}</span>
      </div>
    ) : null;

  return (
    <div className="space-y-4 pb-20 max-w-2xl">
      <PageTitle title="Expense" backTo="/finance/expenses" />

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center"><ArrowDownRight className="w-5 h-5" /></span>
          <div>
            <div className="text-2xl font-bold text-red-600">
              {e.voided ? <span className="line-through text-gray-400">{inr(e.originalAmount ?? 0)}</span> : `−${inr(e.amount)}`}
            </div>
            {e.voided && <div className="text-sm text-red-600 font-medium">Deleted{e.voidReason ? ` — ${e.voidReason}` : ''}</div>}
          </div>
        </div>

        <Row label="Date" value={format(e.date, 'dd MMM yyyy')} />
        <Row label="What for" value={e.description} />
        <Row label="Category" value={e.category} />
        <Row label="Site" value={wageSplit && !e.voided ? 'From the days it paid (below)' : site?.title || 'No site (general)'} />
        <Row label="Paid to" value={e.payeeName} />
        <Row label="Paid from" value={e.paidBy} />
        <Row label="Method" value={e.paymentMethod} />
        <Row label="Reference" value={e.referenceNumber} />
        <Row label="Notes" value={e.notes} />
        <Row label="Recorded by" value={e.createdByName} />
        {e.voided && <Row label="Deleted by" value={e.voidedByName} />}
      </div>

      {/* A wage payment: the sites of the days it paid, never one site typed in (29 Nov 2026). */}
      {wageSplit && !e.voided && (
        splitReady
          ? <WageSplitList split={wageSplit} titleOf={(sid) => projects.find((p) => p.id === sid)?.title || 'Site removed'} testId="expense-wage-split" />
          : <p className="text-sm text-gray-400">Working out the sites…</p>
      )}

      {/* Why this was paid — trace back to the source. */}
      {bill && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-navy-500" />
            <h3 className="font-semibold text-gray-900 text-sm">What this paid for — purchase from {bill.vendorName}</h3>
          </div>
          <div className="p-4 space-y-3">
            <div className="text-sm text-gray-600">{bill.description}</div>
            {bill.lineItems && bill.lineItems.length > 0 && (
              <div className="overflow-x-auto">
                <table className="stack-table min-w-full text-sm">
                  <thead className="text-xs text-gray-500 uppercase tracking-wide border-b border-gray-100">
                    <tr>
                      <th className="text-left py-1.5 pr-3">Item</th>
                      <th className="text-right py-1.5 px-3">Qty</th>
                      <th className="text-right py-1.5 px-3">Rate</th>
                      <th className="text-right py-1.5 pl-3">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {bill.lineItems.map((li) => (
                      <tr key={li.id}>
                        <td className="py-1.5 pr-3 text-gray-800">{li.description}</td>
                        <td className="py-1.5 px-3 text-right text-gray-600 whitespace-nowrap">{li.quantity}{li.unit ? ` ${li.unit}` : ''}</td>
                        <td className="py-1.5 px-3 text-right text-gray-600 whitespace-nowrap">{inr(li.rate)}</td>
                        <td className="py-1.5 pl-3 text-right text-gray-900 font-medium whitespace-nowrap">{inr(li.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex items-center justify-between text-sm pt-1 border-t border-gray-100">
              <span className="text-gray-500">Full bill: {inr(bill.amount)} · paid so far {inr(bill.paidAmount || 0)}</span>
              <button onClick={() => navigate('/purchases')} className="inline-flex items-center gap-1 text-navy-600 hover:text-navy-800 font-medium">
                Open in Purchases <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
      {!bill && (e.wagePaymentId || e.advanceId) && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 px-4 py-3 flex items-center gap-2 text-sm text-gray-600">
          {e.advanceId ? <Wallet className="w-4 h-4 text-purple-500" /> : <HardHat className="w-4 h-4 text-orange-500" />}
          {e.advanceId
            ? <>This paid a <strong>supervisor advance</strong> to {e.payeeName}. See the person's advance history under Workforce.</>
            : <>This paid <strong>wages</strong> to {e.payeeName}. See the wage history under Attendance → Wages.</>}
        </div>
      )}

      {/* Paid to someone who was owed, before anything asked what it paid: it can
          be put against what is owed, so it stops counting as a separate cost. */}
      {isAdmin && !e.voided && !isSettlementExpense(e) && e.payeeId && (e.payeeType === 'workforce' || e.payeeType === 'vendor') && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900">Was this paying what {e.payeeName} is owed (a contract, wages or a shop bill)?</p>
          <button onClick={() => setConverting(true)} data-testid="expense-convert"
            className="px-3 py-2 rounded-lg bg-navy-600 text-white text-sm font-medium hover:bg-navy-700">
            Count it against what is owed
          </button>
        </div>
      )}

      {isAdmin && !e.voided ? (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-gray-200 rounded-lg p-4">
          <p className="text-xs text-gray-500">
            Typed something wrong? <strong>Edit</strong> corrects it and keeps who changed it.
            <strong> Cancel</strong> removes its effect on every total and stays on the record with a reason.
          </p>
          <button
            onClick={() => setEditing(true)}
            className="px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-700 hover:bg-gray-50"
          >
            Edit
          </button>
          <VoidButton
            what={`Expense of ₹${e.amount.toLocaleString('en-IN')} — ${e.description || e.category}.`}
            onVoid={(reason) => voidExpense(e, reason)}
          />
        </div>
      ) : (
        <p className="text-xs text-gray-400">Cancelled entries stay on the record, so nothing is silently changed.</p>
      )}

      {editing && (
        <ExpenseModal expenseToEdit={e} onClose={() => setEditing(false)} />
      )}
      {converting && (
        <ExpenseModal convertFrom={e} onClose={() => setConverting(false)} />
      )}
    </div>
  );
}
