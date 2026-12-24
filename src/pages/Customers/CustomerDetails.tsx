// @ts-nocheck
/**
 * A customer's page. Alpha Engineering's frame (top bar, Edit) with the demo's own
 * panels kept: Quotations Issued and Agreements (only the demo has those modules).
 * Every list shows the newest five and a link to the rest (owner rule 6), and every
 * row opens its record. Merged 29 Nov 2026.
 */
import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useCustomerStore } from '../../store/customerStore';
import { useProjectStore } from '../../store/projectStore';
import { useFinanceStore } from '../../store/financeStore';
import { useAuthStore } from '../../store/authStore';
import { useQuotationStore } from '../../store/quotationStore';
import { useAgreementStore } from '../../store/agreementStore';
import { CustomerModal } from './CustomerModal';
import { Briefcase, IndianRupee, Pencil, FileText, FileSignature, AlertTriangle, ChevronRight } from 'lucide-react';
import { PageTitle, BarAction } from '../../ui';
import { TYPE_LABEL, quotationPath } from '../../lib/quotationTree';
import { BillsBlock } from '../CustomerBills/parts';

const inDate = (ts: number) => new Date(ts).toLocaleDateString('en-IN');

export function CustomerDetails() {
  const { id } = useParams();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';
  const [editing, setEditing] = useState(false);
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const { projects, subscribeProjects } = useProjectStore();
  // Payments come from the finance store - the same source the Money screens use.
  const { payments, subscribeFinance } = useFinanceStore();
  const { quotations, versions: quoteVersions, subscribeQuotations, fetchVersions: fetchQuoteVersions } = useQuotationStore();
  const { agreements, versions: agreementVersions, subscribeAgreements, fetchVersions: fetchAgreementVersions } = useAgreementStore();

  useEffect(() => {
    const unsubs = [subscribeCustomers(), subscribeProjects(), subscribeFinance(), subscribeQuotations(), subscribeAgreements()];
    return () => unsubs.forEach((u) => u());
  }, [id, subscribeCustomers, subscribeProjects, subscribeFinance, subscribeQuotations, subscribeAgreements]);

  const customer = customers.find(c => c.id === id);
  const customerProjects = projects.filter(p => p.customerId === id);
  const customerPayments = payments
    .filter(p => p.customerId === id)
    .sort((a, b) => b.date - a.date);
  const customerQuotes = quotations.filter(q => q.customerId === id);
  const recentQuotes = useMemo(() => quotations.filter(q => q.customerId === id).slice(0, 5), [quotations, id]);
  const customerAgreements = agreements.filter(a => a.customerId === id || customerQuotes.some(q => q.id === a.quotationId));

  // Quotations saved before 22 Oct 2026 keep their number only on the version.
  useEffect(() => {
    recentQuotes.forEach(q => { if (!q.quotationNumber && !quoteVersions[q.id]) fetchQuoteVersions(q.id); });
  }, [recentQuotes, quoteVersions, fetchQuoteVersions]);
  const quoteInfo = (q) => {
    const v = (quoteVersions[q.id] || []).find(x => x.id === q.currentVersionId) || (quoteVersions[q.id] || [])[0];
    return { number: q.quotationNumber || v?.quotationNumber, type: q.type || v?.type, site: q.siteName ?? v?.siteName };
  };
  useEffect(() => {
    customerAgreements.forEach(a => { if (!agreementVersions[a.id]) fetchAgreementVersions(a.id); });
  }, [customerAgreements, agreementVersions, fetchAgreementVersions]);

  if (!customer) return <><PageTitle title="Customer" backTo="/customers" /><div className="p-8 text-muted">Loading customer profile…</div></>;

  const card = 'bg-white rounded-xl shadow-sm border border-gray-200';
  const head = 'p-4 border-b border-gray-200 bg-gray-50 flex items-center rounded-t-xl';
  const more = 'flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline pt-1';

  return (
    <div className="space-y-6 pb-20">
      <PageTitle
        title={customer.name}
        subtitle={customer.phone || undefined}
        backTo="/customers"
        actions={isAdmin ? <BarAction icon={Pencil} label="Edit" showLabel="always" onClick={() => setEditing(true)} /> : undefined}
      />

      <div className={card + ' p-4 sm:p-6'}>
        <h2 className="text-lg font-medium border-b pb-2 mb-4">Contact Information</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><span className="text-gray-500">Phone:</span> {customer.phone || '—'}</div>
          <div><span className="text-gray-500">Email:</span> {customer.email || 'N/A'}</div>
          <div className="md:col-span-2"><span className="text-gray-500">Billing Address:</span> {customer.billingAddress}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Sites */}
        <div className={card} data-testid="customer-sites">
          <div className={head}>
            <Briefcase className="w-5 h-5 mr-2 text-navy-600" />
            <h3 className="font-semibold text-gray-700">Sites</h3>
          </div>
          <div className="p-4 space-y-1">
            {customerProjects.length === 0 ? <p className="text-gray-500 text-sm">No sites yet.</p> : null}
            {customerProjects.slice(0, 5).map(p => (
              <Link key={p.id} to={`/projects/${p.id}`} className="flex items-center justify-between gap-2 border-b py-2 last:border-0 hover:bg-gray-50 -mx-2 px-2 rounded">
                <span className="min-w-0">
                  <span className="block font-medium text-gray-900">{p.title}</span>
                  <span className="block text-xs text-gray-500">{p.status} · ₹{(p.agreedValue || 0).toLocaleString('en-IN')} · {Math.round(p.progressPercentage || 0)}% done</span>
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 text-gray-300" />
              </Link>
            ))}
            {customerProjects.length > 5 && (
              <Link to="/projects" className={more}>View all {customerProjects.length} sites <ChevronRight className="w-4 h-4" /></Link>
            )}
          </div>
        </div>

        {/* Payments */}
        <div className={card} data-testid="customer-payments">
          <div className={head}>
            <IndianRupee className="w-5 h-5 mr-2 text-orange-600" />
            <h3 className="font-semibold text-gray-700">Payments & Receipts</h3>
          </div>
          <div className="p-4 space-y-1">
            {customerPayments.length === 0 ? <p className="text-gray-500 text-sm">No payments recorded.</p> : null}
            {customerPayments.slice(0, 5).map(p => (
              <Link key={p.id} to={`/finance/payments/${p.id}`} className="flex items-center justify-between gap-2 border-b py-2 last:border-0 hover:bg-gray-50 -mx-2 px-2 rounded">
                {p.voided ? (
                  <span>
                    <span className="block font-medium text-gray-400 line-through">₹{(p.originalAmount ?? 0).toLocaleString('en-IN')}</span>
                    <span className="block text-xs text-red-600 font-medium">Deleted{p.voidReason ? ` — ${p.voidReason}` : ''}</span>
                  </span>
                ) : (
                  <span>
                    <span className="block font-medium">₹{p.amount.toLocaleString('en-IN')}</span>
                    <span className="block text-xs text-gray-500">{inDate(p.date)}{p.paymentMode ? ` via ${p.paymentMode}` : ''}{p.receiptNumber ? ` · ${p.receiptNumber}` : ''}</span>
                  </span>
                )}
                <ChevronRight className="w-4 h-4 shrink-0 text-gray-300" />
              </Link>
            ))}
            {customerPayments.length > 5 && (
              <Link to="/finance/payments" className={more}>View all {customerPayments.length} payments <ChevronRight className="w-4 h-4" /></Link>
            )}
          </div>
        </div>

        {/* Bills to him (demo, 24 Dec 2026) */}
        <div className="md:col-span-2"><BillsBlock customerId={id} siteName={(pid) => projects.find(p => p.id === pid)?.title || ''} /></div>

        {/* Quotations (demo) */}
        <div className={card} data-testid="customer-quotations">
          <div className={head}>
            <FileText className="w-5 h-5 mr-2 text-green-600" />
            <h3 className="font-semibold text-gray-700">Quotations Issued</h3>
          </div>
          <div className="p-4 space-y-1">
            {customerQuotes.length === 0 ? (
              <div className="text-sm text-gray-500 space-y-2">
                <p>No quotations found.</p>
                {quotations.some(q => !q.customerId) && (
                  <p className="flex items-start gap-1.5 text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Some quotations aren't linked to any customer. Open the quotation and choose this customer in the <strong>Client</strong> box to make it appear here.
                    </span>
                  </p>
                )}
              </div>
            ) : null}
            {recentQuotes.map(q => (
              <Link key={q.id} to={`/quotations/${q.id}/edit`} className="flex items-center justify-between gap-2 border-b py-2 last:border-0 hover:bg-gray-50 -mx-2 px-2 rounded">
                <span className="min-w-0">
                  <span className="block font-medium">{quoteInfo(q).number || 'Quotation'}</span>
                  <span className="block text-xs text-gray-500">
                    {[quoteInfo(q).type && TYPE_LABEL[quoteInfo(q).type], quoteInfo(q).site, q.status].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 text-gray-300" />
              </Link>
            ))}
            {customerQuotes.length > 0 && (
              <Link to={quotationPath(id)} className={more}>View all {customerQuotes.length} by site <ChevronRight className="w-4 h-4" /></Link>
            )}
          </div>
        </div>

        {/* Agreements (demo) */}
        <div className={card} data-testid="customer-agreements">
          <div className={head}>
            <FileSignature className="w-5 h-5 mr-2 text-indigo-600" />
            <h3 className="font-semibold text-gray-700">Agreements</h3>
          </div>
          <div className="p-4 space-y-1">
            {customerAgreements.length === 0 ? (
              <p className="text-gray-500 text-sm">No agreements yet.</p>
            ) : customerAgreements.slice(0, 5).map(a => {
              // The signed value and number live on the agreement's version.
              const v = (agreementVersions[a.id] || [])[0];
              const statusTone =
                a.status === 'Signed' ? 'bg-green-100 text-green-800'
                : a.status === 'Cancelled' ? 'bg-red-100 text-red-800'
                : a.status === 'Sent' ? 'bg-blue-100 text-blue-800'
                : 'bg-gray-100 text-gray-700';
              return (
                <Link key={a.id} to={`/agreements/${a.id}/edit`} className="flex items-start justify-between gap-3 border-b py-2 last:border-0 hover:bg-gray-50 -mx-2 px-2 rounded">
                  <div className="min-w-0">
                    <div className="font-medium text-gray-900 truncate">{v?.agreementNumber || 'Agreement'}</div>
                    <div className="text-xs text-gray-500">
                      {v?.subject || 'No subject'}
                      {v?.date ? ` · ${inDate(v.date)}` : ''}
                    </div>
                    {v?.signatures && (
                      <div className="text-xs text-gray-500 mt-0.5">
                        {v.signatures.clientSigned ? 'Client signed' : 'Awaiting client signature'}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    {v?.totalValue ? <div className="font-semibold text-gray-900">₹{v.totalValue.toLocaleString('en-IN')}</div> : null}
                    <span className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-medium ${statusTone}`}>{a.status}</span>
                  </div>
                </Link>
              );
            })}
            {customerAgreements.length > 5 && (
              <Link to="/agreements" className={more}>View all {customerAgreements.length} agreements <ChevronRight className="w-4 h-4" /></Link>
            )}
          </div>
        </div>
      </div>

      {editing && (
        <CustomerModal customerToEdit={customer} onClose={() => setEditing(false)} />
      )}
    </div>
  );
}
