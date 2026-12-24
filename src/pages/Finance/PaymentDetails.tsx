import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useFinanceStore } from '../../store/financeStore';
import { useProjectStore } from '../../store/projectStore';
import { useCustomerStore } from '../../store/customerStore';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { Download, Eye, Send, Pencil } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { VoidButton } from '../../components/VoidButton';
import { EditIncomeModal } from './EditIncomeModal';
import { format } from 'date-fns';
import { prepareReceipt, receiptShareText, type PreparedReceipt } from '../../utils/receiptDocument';
import { sharePdf, downloadBlob } from '../../lib/share';
import { PageTitle } from '../../ui';

export function PaymentDetails() {
  const { id } = useParams();
  const { payments, subscribeFinance, voidPayment } = useFinanceStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const [editing, setEditing] = useState(false);
  const { projects, subscribeProjects } = useProjectStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const { settings, fetchSettings } = useCompanySettingsStore();

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  /** The receipt, built once when the page opens - so "Send" can hand the
   *  finished file to WhatsApp inside the tap (UPGRADES #5, trap 1). */
  const [receipt, setReceipt] = useState<PreparedReceipt | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState('');

  useEffect(() => {
    fetchSettings();
    const u1 = subscribeFinance();
    const u2 = subscribeProjects();
    const u3 = subscribeCustomers();
    return () => { u1(); u2(); u3(); };
  }, [subscribeFinance, subscribeProjects, subscribeCustomers, fetchSettings]);

  const payment = payments.find(p => p.id === id);
  const project = payment ? projects.find(p => p.id === payment.projectId) : null;
  const customer = payment ? customers.find(c => c.id === payment.customerId) : null;

  // Built ONCE per visit, from the receipt record's own number and balance (the
  // customer's copy) - never agreedValue minus this payment alone, which ignored
  // every earlier payment (checklist F6, ported from JVJ).
  // Rebuilt after a correction, so the receipt always prints the current figures.
  const version = payment ? [payment.amount, payment.date, payment.paymentMode, payment.editedAt || 0].join('|') : '';
  const [builtFor, setBuiltFor] = useState('');
  useEffect(() => {
    if (!payment || !project || !customer || !settings || payment.voided) return;
    if (receipt && builtFor === version) return;
    let cancelled = false;
    prepareReceipt(settings, customer, project, payment)
      .then((r) => {
        if (cancelled) return;
        setReceipt(r);
        setBuiltFor(version);
        setPdfBlobUrl(URL.createObjectURL(r.blob));
      })
      .catch((e) => setReceiptError(`Could not build the receipt: ${e?.message || e}`));
    return () => { cancelled = true; };
  }, [payment, project, customer, settings, receipt, builtFor, version]);

  if (!payment || !project || !customer) {
    return <div className="p-6">Loading payment details...</div>;
  }

  const handleDownload = () => {
    if (!receipt) return;
    downloadBlob(receipt.blob, receipt.fileName);
  };

  /** Sends the PDF ITSELF (Android share sheet -> WhatsApp). wa.me?text= cannot
   *  carry a file, which is why this used to send one line of text. */
  const handleSendWhatsApp = async () => {
    if (!receipt) return;
    setShareNote('');
    const result = await sharePdf(receipt.blob, receipt.fileName, {
      text: receiptShareText(customer.name, payment.amount, project.title, settings?.name || ''),
      phone: customer.phone,
      title: 'Payment receipt',
    });
    if (result.how === 'downloaded') setShareNote(result.note);
  };

  return (
    <div className="space-y-6 pb-20 max-w-4xl mx-auto">
      <PageTitle title="Income Details" backTo="/finance/payments" />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap gap-2">
          {isAdmin && !payment.voided && (
            <>
              <button onClick={() => setEditing(true)} data-testid="income-edit"
                className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 flex items-center shadow-sm">
                <Pencil className="w-4 h-4 mr-2" /> Edit
              </button>
              <VoidButton
                what={`Income of ₹${payment.amount.toLocaleString('en-IN')} on ${format(payment.date, 'dd MMM yyyy')} (${project.title}). Its receipt is cancelled too.`}
                onVoid={(reason) => voidPayment(payment, reason)}
              />
            </>
          )}
          {!payment.voided && (<>
          <button 
            onClick={() => setShowPreview(!showPreview)}
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 flex items-center shadow-sm"
          >
            <Eye className="w-4 h-4 mr-2" /> {showPreview ? 'Hide Preview' : 'Preview Receipt'}
          </button>
          <button 
            onClick={handleDownload}
            disabled={!receipt}
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 flex items-center shadow-sm"
          >
            <Download className="w-4 h-4 mr-2" /> Download
          </button>
          <button 
            onClick={handleSendWhatsApp}
            disabled={!receipt}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 flex items-center shadow-sm disabled:opacity-50"
            title="Sends the receipt PDF itself - choose WhatsApp from the list"
          >
            <Send className="w-4 h-4 mr-2" /> {receipt ? 'Send Receipt' : 'Preparing…'}
          </button>
          </>)}
        </div>
      </div>

      {payment.voided && (
        <div className="p-3 bg-red-50 text-red-800 text-sm rounded-md border border-red-200" data-testid="income-deleted">
          Deleted{payment.voidReason ? ` — ${payment.voidReason}` : ''}{payment.voidedByName ? ` (by ${payment.voidedByName})` : ''}. It no longer counts anywhere.
        </div>
      )}
      {payment.editedAt && (
        <div className="p-3 bg-amber-50 text-amber-900 text-sm rounded-md border border-amber-200" data-testid="income-edited">
          Edited {format(payment.editedAt, 'dd MMM yyyy')}{payment.editedByName ? ` by ${payment.editedByName}` : ''}
          {payment.editHistory?.length ? ` · was ₹${payment.editHistory[payment.editHistory.length - 1].before.amount.toLocaleString('en-IN')}` : ''}
        </div>
      )}
      {editing && <EditIncomeModal payment={payment} onClose={() => setEditing(false)} />}
      {receiptError && (
        <div className="p-3 bg-red-50 text-red-700 text-sm rounded-md border border-red-200 break-words" role="alert">{receiptError}</div>
      )}
      {shareNote && (
        <div className="p-3 bg-sky-50 text-sky-900 text-sm rounded-md border border-sky-100">{shareNote}</div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-100 bg-gray-50">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm text-gray-500 font-medium uppercase tracking-wider mb-1">Amount Received</p>
              <h2 className={`text-4xl font-bold ${payment.voided ? 'text-gray-400 line-through' : 'text-green-600'}`}>₹{(payment.voided ? payment.originalAmount ?? 0 : payment.amount).toLocaleString('en-IN')}</h2>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-500 font-medium mb-1">Receipt Number</p>
              {/* The number printed on the customer's copy. It used to show the record's
                  internal id, so the screen and the PDF gave two references for one payment. */}
              <p className="font-mono text-gray-900 font-medium">
                {receipt?.receiptNumber || `#${payment.id.substring(0, 8).toUpperCase()}`}
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <div>
              <p className="text-sm text-gray-500 mb-1">Date</p>
              <p className="font-medium text-gray-900">{format(payment.date, 'dd MMMM yyyy')}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Payment Mode</p>
              <p className="font-medium text-gray-900 capitalize">{payment.paymentMode}</p>
            </div>
            {payment.referenceNumber && (
              <div>
                <p className="text-sm text-gray-500 mb-1">Reference Number</p>
                <p className="font-medium text-gray-900 font-mono">{payment.referenceNumber}</p>
              </div>
            )}
            {payment.notes && (
              <div>
                <p className="text-sm text-gray-500 mb-1">Notes</p>
                <p className="font-medium text-gray-900 bg-gray-50 p-3 rounded">{payment.notes}</p>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-sm text-gray-500 mb-1">Customer</p>
              <p className="font-medium text-gray-900">{customer.name}</p>
              <p className="text-sm text-gray-600">{customer.phone}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Project</p>
              <Link to={`/projects/${project.id}`} className="font-medium text-navy-600 hover:underline">
                {project.title}
              </Link>
            </div>
            {payment.customerBillId && (
              <div>
                <p className="text-sm text-gray-500 mb-1">Paid against bill</p>
                <Link to={`/customer-bills/${payment.customerBillId}`} className="font-medium text-navy-600 hover:underline" data-testid="payment-bill">
                  {payment.customerBillNumber || 'Open the bill'}
                </Link>
              </div>
            )}
          </div>
        </div>

        {payment.allocations && payment.allocations.length > 0 && (
          <div className="p-6 border-t border-gray-100">
            <p className="text-sm text-gray-500 font-medium uppercase tracking-wider mb-3">What this payment settles</p>
            <div className="overflow-x-auto">
              <table className="stack-table w-full text-sm">
                <thead className="text-left text-xs text-gray-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2 pr-4">Purpose</th>
                    <th className="py-2 pr-4">Details</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {payment.allocations.map(a => {
                    const label =
                      a.purpose === 'milestone' ? 'Scheduled instalment' :
                      a.purpose === 'advance' ? 'Advance' :
                      a.purpose === 'variation' ? 'Variation / addition' :
                      a.purpose === 'general' ? 'General collection' :
                      'Other';
                    return (
                      <tr key={a.id}>
                        <td className="py-2 pr-4 font-medium text-gray-900">{label}</td>
                        <td className="py-2 pr-4 text-gray-700">{a.description || '-'}</td>
                        <td className="py-2 text-right font-semibold text-gray-900 tabular-nums">
                          ₹{a.amount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {showPreview && pdfBlobUrl && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 h-[800px]">
          <iframe src={pdfBlobUrl} className="w-full h-full rounded" title="Receipt Preview" />
        </div>
      )}
    </div>
  );
}
