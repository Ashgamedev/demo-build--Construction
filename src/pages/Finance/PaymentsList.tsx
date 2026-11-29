import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFinanceStore } from '../../store/financeStore';
import { useProjectStore } from '../../store/projectStore';
import { useCustomerStore } from '../../store/customerStore';
import { useAuthStore } from '../../store/authStore';
import { VoidButton } from '../../components/VoidButton';
import { Download, Pencil } from 'lucide-react';
import { PageTitle } from '../../ui';
import { EditIncomeModal } from './EditIncomeModal';
import type { CustomerPayment } from '../../types';
import { format } from 'date-fns';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { prepareReceipt } from '../../utils/receiptDocument';
import { downloadBlob } from '../../lib/share';
import { dayStartTs, dayEndTs } from '../../lib/dateRange';

export function PaymentsList() {
  const navigate = useNavigate();
  const { payments, subscribeFinance, voidPayment } = useFinanceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { subscribe: subscribeCustomers, customers } = useCustomerStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const { settings, fetchSettings } = useCompanySettingsStore();

  const [editing, setEditing] = useState<CustomerPayment | null>(null);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  useEffect(() => {
    if (!settings) fetchSettings();
    const unsubFinance = subscribeFinance();
    const unsubProj = subscribeProjects();
    const unsubCust = subscribeCustomers();
    return () => {
      unsubFinance();
      unsubProj();
      unsubCust();
    };
  }, [subscribeFinance, subscribeProjects, subscribeCustomers, settings, fetchSettings]);

  const handleGenerateReceipt = async (payment: any) => {
    if (!settings) return alert('Company settings are still loading - wait a moment and press it again.');
    const project = projects.find(p => p.id === payment.projectId);
    const customer = customers.find(c => c.id === payment.customerId);
    if (!project || !customer) return alert('This income is not linked to a site and a customer, so a receipt cannot be made for it.');
    // One shared builder: the real receipt number, and the balance counting every
    // earlier payment (it used to be agreed value minus this payment alone).
    const receipt = await prepareReceipt(settings, customer, project, payment);
    downloadBlob(receipt.blob, receipt.fileName);
  };

  const startTs = dayStartTs(startDate);
  const endTs = dayEndTs(endDate);
  const filteredPayments = payments.filter(p => p.date >= startTs && p.date <= endTs);

  return (
    <div className="space-y-4 sm:space-y-6 pb-20">
      {editing && <EditIncomeModal payment={editing} onClose={() => setEditing(null)} />}
      <PageTitle title="Income" backTo="/finance" />

      <div className="bg-white p-3 sm:p-4 rounded-xl shadow-sm border border-gray-200">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end sm:gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-gray-500 mb-1">From</span>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2 focus:ring-brand-500 focus:border-brand-500" />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-gray-500 mb-1">To</span>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2 focus:ring-brand-500 focus:border-brand-500" />
          </label>
          {(startDate || endDate) && (
            <button onClick={() => { setStartDate(''); setEndDate(''); }} className="col-span-2 justify-self-start text-sm text-navy-700 hover:underline sm:pb-2.5">
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* PHONE: one card per income, with Receipt / Edit / Delete on it - nothing
          hidden off the right edge (19 Nov 2026). */}
      <div className="sm:hidden space-y-2" data-testid="income-cards">
        {filteredPayments.map(p => {
          const project = projects.find(proj => proj.id === p.projectId);
          return (
            <div key={'c-' + p.id} onClick={() => navigate(`/finance/payments/${p.id}`)}
              className={`rounded-xl border border-gray-200 p-3.5 ${p.voided ? 'bg-gray-50' : 'bg-white shadow-sm'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-gray-900 truncate">{project?.title || 'No site'}</div>
                  <div className="text-sm text-gray-500">{format(p.date, 'dd MMM yyyy')} · {p.paymentMode}{p.receiptNumber ? ' · ' + p.receiptNumber : ''}</div>
                </div>
                {p.voided
                  ? <div className="text-right shrink-0"><div className="line-through text-gray-400">₹{(p.originalAmount ?? 0).toLocaleString('en-IN')}</div><div className="text-sm text-red-600 font-medium">Deleted</div></div>
                  : <div className="shrink-0 text-lg font-bold text-green-600">+₹{p.amount.toLocaleString('en-IN')}</div>}
              </div>
              {p.voided && p.voidReason && <div className="mt-1 text-sm text-red-700">{p.voidReason}</div>}
              {!p.voided && (
                <div className="mt-2.5 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => handleGenerateReceipt(p)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 text-sm text-gray-700">
                    <Download className="w-4 h-4" /> Receipt
                  </button>
                  {isAdmin && (
                    <button onClick={() => setEditing(p)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 text-sm text-gray-700">
                      <Pencil className="w-4 h-4" /> Edit
                    </button>
                  )}
                  {isAdmin && (
                    <span className="ml-auto">
                      <VoidButton compact what={`Income of ₹${p.amount.toLocaleString('en-IN')} on ${format(p.date, 'dd MMM yyyy')} (${project?.title || 'no site'}). Its receipt is cancelled too.`} onVoid={(reason) => voidPayment(p, reason)} />
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {filteredPayments.length === 0 && <p className="py-8 text-center text-gray-500">No income found.</p>}
      </div>

      <div className="hidden sm:flex bg-white rounded-lg shadow border border-gray-200 flex-col">
        <div className="p-0 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 sm:px-6 py-3 text-left font-medium text-gray-500">Date</th>
                <th className="px-3 sm:px-6 py-3 text-left font-medium text-gray-500">Project</th>
                <th className="px-3 sm:px-6 py-3 text-left font-medium text-gray-500">Mode</th>
                <th className="px-3 sm:px-6 py-3 text-right font-medium text-gray-500">Amount</th>
                <th className="px-3 sm:px-6 py-3 text-right font-medium text-gray-500"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredPayments.map(p => {
                const project = projects.find(proj => proj.id === p.projectId);
                const voided = p.voided;
                return (
                  <tr
                    key={p.id}
                    onClick={() => navigate(`/finance/payments/${p.id}`)}
                    className={voided ? 'bg-gray-50 cursor-pointer' : 'cursor-pointer hover:bg-gray-50 transition-colors'}
                  >
                    <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-gray-500">{format(p.date, 'dd MMM yyyy')}</td>
                    <td className="px-3 sm:px-6 py-4 whitespace-nowrap font-medium max-w-[150px] truncate" title={project?.title || p.projectId}>
                      {project?.title || p.projectId}
                    </td>
                    <td className="px-3 sm:px-6 py-4 whitespace-nowrap">{p.paymentMode}</td>
                    <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-right">
                      {voided ? (
                        <div>
                          <span className="line-through text-gray-400">₹{(p.originalAmount ?? 0).toLocaleString('en-IN')}</span>
                          <div className="text-xs text-red-600 font-medium">Deleted{p.voidReason ? ` — ${p.voidReason}` : ''}</div>
                        </div>
                      ) : (
                        <span className="text-green-600 font-bold">+₹{p.amount.toLocaleString('en-IN')}</span>
                      )}
                    </td>
                    <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-right">
                      {!voided && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleGenerateReceipt(p); }}
                            className="p-2 text-gray-400 hover:text-navy-600 rounded-full hover:bg-navy-50 transition-colors"
                            title="Download/Share Receipt"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setEditing(p); }}
                              className="p-2 text-gray-400 hover:text-navy-600 rounded-full hover:bg-navy-50"
                              title="Edit this income" aria-label="Edit this income"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <VoidButton
                              compact
                              what={`Payment of ₹${p.amount.toLocaleString('en-IN')} on ${format(p.date, 'dd MMM yyyy')} (${project?.title || 'no site'}).`}
                              onVoid={(reason) => voidPayment(p, reason)}
                            />
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredPayments.length === 0 && <tr><td colSpan={5} className="px-3 sm:px-6 py-4 text-center text-gray-500">No payments found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
