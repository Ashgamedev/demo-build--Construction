/**
 * ONE SHOP'S PAGE — what we bought, what we paid, what is still open.
 *
 * Ashwath, 30 Sep 2026: clicking a supplier has to show how much is owed to them
 * in total, how much is paid, how much is left, every past purchase and payment
 * on record, and what state the account is in — with filters, and printable.
 * None of that existed: the shops screen was a flat list nobody could click.
 *
 * Three views of the same records, so no list grows without end:
 *   Open bills — what is still carrying money, oldest first, the order it is paid in
 *   Payments   — each handover, and which bills it settled
 *   Statement  — every bill and payment in date order with the running balance,
 *                which is the view that is checked against the shop's own book
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  ArrowLeft, Phone, Clock, Store, IndianRupee, Printer, Pencil,
  AlertTriangle, CheckCircle2, Undo2, Loader2,
} from 'lucide-react';
import { useVendorStore } from '../../store/vendorStore';
import { useBillStore } from '../../store/billStore';
import { useProjectStore } from '../../store/projectStore';
import { useAuthStore } from '../../store/authStore';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { DEFAULT_COMPANY_NAME } from '../../lib/companyDefaults';
import { dayEndTs, dayStartTs } from '../../lib/dateRange';
import { openBills, paymentBatches, vendorStatement, vendorTotals } from '../../lib/vendorLedger';
import { buildVendorStatementPdf, vendorStatementPdfName } from '../../lib/vendorStatementPdf';
import { PayShopModal } from '../Purchases/PayShopModal';
import { PaymentModal } from '../Purchases/PaymentModal';
import { VendorModal } from './VendorModal';
import { VendorBill } from '../../types';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

export function VendorDetail() {
  const { id = '' } = useParams();
  const { vendors, subscribeVendors } = useVendorStore();
  const { bills, subscribeBills, voidVendorPayment } = useBillStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { settings } = useCompanySettingsStore();
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'owner' || user?.role === 'office_staff';

  const [tab, setTab] = useState<'open' | 'payments' | 'statement'>('open');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [siteId, setSiteId] = useState('');
  const [paying, setPaying] = useState(false);
  const [payingBill, setPayingBill] = useState<VendorBill | null>(null);
  const [editing, setEditing] = useState(false);
  const [undoing, setUndoing] = useState<string | null>(null);

  useEffect(() => {
    const unsubs = [subscribeVendors(), subscribeBills(), subscribeProjects()];
    return () => unsubs.forEach(u => typeof u === 'function' && u());
  }, [subscribeVendors, subscribeBills, subscribeProjects]);

  const vendor = vendors.find(v => v.id === id);
  const vendorName = vendor?.name;

  const fromTs = from ? dayStartTs(from) : undefined;
  const toTs = to ? dayEndTs(to) : undefined;

  /** All-time, never filtered: this is what we actually owe them today. */
  const live = useMemo(
    () => vendorTotals({ bills, vendorId: id, vendorName }),
    [bills, id, vendorName],
  );
  /** The chosen window, for "what did we buy from them in September". */
  const windowed = useMemo(
    () => vendorTotals({
      bills, vendorId: id, vendorName,
      from: fromTs, to: toTs, projectId: siteId || undefined,
    }),
    [bills, id, vendorName, fromTs, toTs, siteId],
  );

  const statement = useMemo(
    () => vendorStatement({
      bills, vendorId: id, vendorName,
      from: fromTs, to: toTs, projectId: siteId || undefined,
      siteTitle: (pid?: string) => (pid && projects.find(p => p.id === pid)?.title) || 'No site',
    }),
    [bills, id, vendorName, fromTs, toTs, siteId, projects],
  );
  const batches = useMemo(() => paymentBatches(statement.rows), [statement.rows]);
  const open = useMemo(
    () => openBills(bills, id, vendorName).filter(o => !siteId || o.bill.projectId === siteId),
    [bills, id, vendorName, siteId],
  );

  if (!vendor) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>That shop is not in the list.</p>
        <Link to="/vendors" className="text-blue-600 hover:underline text-sm">Back to Shops &amp; Suppliers</Link>
      </div>
    );
  }

  const siteTitle = (pid?: string) => (pid && projects.find(p => p.id === pid)?.title) || 'No site';
  const filtered = !!(from || to || siteId);
  const rangeLabel = from || to
    ? [from && format(dayStartTs(from), 'dd MMM yyyy'), to && format(dayEndTs(to), 'dd MMM yyyy')].filter(Boolean).join(' – ')
    : 'all time';

  const printStatement = () => {
    const doc = buildVendorStatementPdf({
      companyName: settings?.name || DEFAULT_COMPANY_NAME,
      companyAddress: settings?.address,
      companyPhone: settings?.mobileNumbers,
      vendorName: vendor.name,
      vendorPhone: vendor.phone,
      rangeLabel,
      siteLabel: siteId ? siteTitle(siteId) : 'All sites',
      rows: statement.rows,
      openingBalance: statement.openingBalance,
      closingBalance: statement.closingBalance,
      totals: filtered ? windowed : live,
    });
    doc.save(vendorStatementPdfName(settings?.name || DEFAULT_COMPANY_NAME, vendor.name));
  };

  const card = 'bg-white rounded-lg shadow-sm border border-gray-200';
  const field = 'mt-1 border border-gray-300 rounded-md p-2 text-sm';

  const figure = (label: string, value: string, tone: string, sub?: string) => (
    <div className={`p-3 rounded-lg border ${tone}`}>
      <p className="text-[11px] uppercase tracking-wide opacity-80">{label}</p>
      <p className="text-lg sm:text-xl font-bold mt-0.5">{value}</p>
      {sub && <p className="text-[11px] mt-0.5 opacity-80">{sub}</p>}
    </div>
  );

  return (
    <div className="space-y-4 pb-20">
      <div className={card + ' p-4'}>
        <Link to="/vendors" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-blue-600 mb-2">
          <ArrowLeft className="w-4 h-4" /> Shops &amp; Suppliers
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-blue-500 shrink-0" /> {vendor.name}
            </h1>
            <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
              {vendor.category && <span>{vendor.category}</span>}
              {vendor.phone && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" />{vendor.phone}</span>}
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Credit: {vendor.defaultCreditDays === undefined ? '—' : vendor.defaultCreditDays === 0 ? 'Cash' : vendor.defaultCreditDays + ' days'}
              </span>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            {isAdmin && (
              <button onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-gray-50">
                <Pencil className="w-4 h-4" /> Edit
              </button>
            )}
            <button
              onClick={() => setPaying(true)}
              disabled={live.outstanding <= 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-green-600 text-white rounded-md text-sm font-semibold hover:bg-green-700 disabled:opacity-50"
            >
              <IndianRupee className="w-4 h-4" /> Pay this shop
            </button>
          </div>
        </div>

        {/* The figures he asked for, always all-time: what is owed today. */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          {figure('Total billed', inr(live.billed), 'bg-slate-50 border-slate-200 text-gray-900',
            live.billCount + (live.billCount === 1 ? ' bill' : ' bills'))}
          {figure('Paid', inr(live.paid), 'bg-green-50 border-green-200 text-green-900')}
          {figure('Still to pay', inr(live.outstanding),
            live.outstanding > 0 ? 'bg-orange-50 border-orange-200 text-orange-900' : 'bg-green-50 border-green-200 text-green-900',
            live.openBillCount > 0 ? live.openBillCount + ' open ' + (live.openBillCount === 1 ? 'bill' : 'bills') : 'all settled')}
          {figure('Overdue', inr(live.overdue),
            live.overdue > 0 ? 'bg-red-50 border-red-200 text-red-900' : 'bg-slate-50 border-slate-200 text-gray-900',
            live.overdue > 0 ? 'past the due date' : 'nothing overdue')}
        </div>
      </div>

      <div className={card + ' p-3 flex flex-wrap items-end gap-3'}>
        <div>
          <label className="block text-xs font-medium text-gray-500">From</label>
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} className={field} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">To</label>
          <input type="date" value={to} onChange={e => setTo(e.target.value)} className={field} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">Site</label>
          <select value={siteId} onChange={e => setSiteId(e.target.value)} className={field}>
            <option value="">All sites</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        {filtered && (
          <button
            onClick={() => { setFrom(''); setTo(''); setSiteId(''); }}
            className="text-sm text-gray-500 hover:text-blue-600 underline pb-2"
          >
            Clear
          </button>
        )}
        <button
          onClick={printStatement}
          className="ml-auto inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700"
        >
          <Printer className="w-4 h-4" /> Print statement
        </button>
      </div>

      {filtered && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5 text-sm text-blue-900 flex flex-wrap gap-x-5 gap-y-1">
          <span><strong>{rangeLabel}</strong>{siteId && <> · {siteTitle(siteId)}</>}</span>
          <span>Billed {inr(windowed.billed)}</span>
          <span>Paid {inr(windowed.paid)}</span>
          <span>Difference {inr(windowed.outstanding)}</span>
        </div>
      )}

      <div className={card + ' overflow-hidden'}>
        <div className="flex border-b border-gray-200 overflow-x-auto">
          {([
            ['open', 'Open bills', open.length],
            ['payments', 'Payments made', batches.length],
            ['statement', 'Full statement', statement.rows.length],
          ] as const).map(([key, label, n]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${
                tab === key ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {label} <span className="text-xs text-gray-400">({n})</span>
            </button>
          ))}
        </div>

        {/* OPEN BILLS — oldest first, which is the order money comes off them. */}
        {tab === 'open' && (
          open.length === 0 ? (
            <p className="px-4 py-8 text-center text-gray-500 flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-600" /> Nothing outstanding with {vendor.name}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">Bill</th>
                    {/* On a phone only Bill / Still owed show as columns; the site,
                        bill amount and paid move under the bill's name (M P is
                        phone-first - the owner reads this on his phone). */}
                    <th className="hidden sm:table-cell text-left px-3 py-2 font-medium">Site</th>
                    <th className="hidden sm:table-cell text-right px-3 py-2 font-medium">Bill amount</th>
                    <th className="hidden sm:table-cell text-right px-3 py-2 font-medium">Paid</th>
                    <th className="text-right px-3 py-2 font-medium">Still owed</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {open.map(({ bill, balance }, i) => (
                    <tr key={bill.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="text-gray-900">{bill.description || 'Purchase'}</div>
                        <div className="text-[11px] text-gray-500">
                          {format(bill.date, 'dd MMM yyyy')}
                          {i === 0 && <span className="ml-1 text-blue-700 font-medium">· oldest, paid first</span>}
                          {bill.dueDate && bill.dueDate < Date.now() && (
                            <span className="ml-1 text-red-600 font-medium inline-flex items-center gap-0.5">
                              <AlertTriangle className="w-3 h-3" /> overdue {format(bill.dueDate, 'dd MMM')}
                            </span>
                          )}
                        </div>
                        <div className="sm:hidden text-[11px] text-gray-500 mt-0.5">
                          {siteTitle(bill.projectId)} · bill {inr(bill.amount)} · paid {inr(bill.paidAmount || 0)}
                        </div>
                      </td>
                      <td className="hidden sm:table-cell px-3 py-2.5 text-gray-600 text-xs">{siteTitle(bill.projectId)}</td>
                      <td className="hidden sm:table-cell px-3 py-2.5 text-right text-gray-700 whitespace-nowrap">{inr(bill.amount)}</td>
                      <td className="hidden sm:table-cell px-3 py-2.5 text-right text-gray-500 whitespace-nowrap">{inr(bill.paidAmount || 0)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-orange-700 whitespace-nowrap">{inr(balance)}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          onClick={() => setPayingBill(bill)}
                          className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
                          title="Pay this one bill on its own"
                        >
                          Pay just this
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-semibold text-gray-900">
                  <tr>
                    <td className="px-4 py-2 sm:hidden">Still to pay</td>
                    <td className="hidden sm:table-cell px-4 py-2" colSpan={4}>Still to pay</td>
                    <td className="px-3 py-2 text-right text-orange-700 whitespace-nowrap">
                      {inr(open.reduce((s, o) => s + o.balance, 0))}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )
        )}

        {/* PAYMENTS — each handover, and the bills it came off. */}
        {tab === 'payments' && (
          batches.length === 0 ? (
            <p className="px-4 py-8 text-center text-gray-500">No payments recorded for {vendor.name} yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {batches.map(b => (
                <div key={b.batchId} className="px-4 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="font-semibold text-gray-900">{inr(b.total)}</span>
                      <span className="text-sm text-gray-500"> on {format(b.date, 'dd MMM yyyy')}</span>
                      {b.paymentMode && <span className="text-xs text-gray-500"> · {b.paymentMode}</span>}
                      {b.reference && <span className="text-xs text-gray-400"> · {b.reference}</span>}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-gray-500">
                        {b.lines.length === 1 ? 'one bill' : 'spread over ' + b.lines.length + ' bills'}
                      </span>
                      {isAdmin && !b.batchId.startsWith('single::') && (
                        <button
                          onClick={async () => {
                            const why = window.prompt(
                              `Cancel this payment of ${inr(b.total)} to ${vendor.name}?\n\n`
                              + 'Every bill it came off goes back to what it was owed, and the money '
                              + 'comes back out of the expenses.\n\nWhy is it being cancelled?',
                            );
                            if (why === null) return;
                            setUndoing(b.batchId);
                            try {
                              await voidVendorPayment(b.batchId, why);
                            } catch (e) {
                              // The real reason, never a swallowed "failed".
                              alert('Could not cancel it: ' + (e instanceof Error ? e.message : String(e)));
                            } finally {
                              setUndoing(null);
                            }
                          }}
                          disabled={undoing === b.batchId}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-800 disabled:opacity-50"
                          title="Put every bill back and take the money out of the expenses"
                        >
                          {undoing === b.batchId
                            ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            : <Undo2 className="w-3.5 h-3.5" />}
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-1.5 space-y-0.5">
                    {b.lines.map((l, i) => (
                      <div key={i} className="text-xs text-gray-600 flex justify-between gap-3 pl-3">
                        <span className="truncate">↳ {l.description} <span className="text-gray-400">· {l.siteName}</span></span>
                        <span className="shrink-0 text-gray-800">{inr(l.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {/* STATEMENT — the view checked against the shop's own book. */}
        {tab === 'statement' && (
          statement.rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-gray-500">Nothing recorded for {vendor.name} in these dates.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">Date</th>
                    <th className="text-left px-3 py-2 font-medium">What</th>
                    <th className="hidden sm:table-cell text-left px-3 py-2 font-medium">Site</th>
                    <th className="text-right px-3 py-2 font-medium">Billed</th>
                    <th className="text-right px-3 py-2 font-medium">Paid</th>
                    <th className="text-right px-4 py-2 font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {statement.openingBalance !== 0 && (
                    <tr className="bg-slate-50/60 text-gray-600">
                      <td className="px-4 py-2 sm:hidden" colSpan={4}>Owed before this period</td>
                      <td className="hidden sm:table-cell px-4 py-2" colSpan={5}>Owed before this period</td>
                      <td className="px-4 py-2 text-right font-medium">{inr(statement.openingBalance)}</td>
                    </tr>
                  )}
                  {statement.rows.map(r => (
                    <tr key={r.kind + r.id} className={r.kind === 'payment' ? 'bg-green-50/40' : ''}>
                      <td className="px-4 py-2 whitespace-nowrap text-gray-700">{format(r.date, 'dd MMM yyyy')}</td>
                      <td className="px-3 py-2 text-gray-900">
                        {r.description}
                        {r.kind === 'bill' && r.status === 'Paid' && (
                          <span className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-green-100 text-green-800">closed</span>
                        )}
                      </td>
                      <td className="hidden sm:table-cell px-3 py-2 text-xs text-gray-500">{r.siteName}</td>
                      <td className="px-3 py-2 text-right text-gray-900 whitespace-nowrap">{r.charged ? inr(r.charged) : '—'}</td>
                      <td className="px-3 py-2 text-right text-green-700 whitespace-nowrap">{r.paid ? inr(r.paid) : '—'}</td>
                      <td className="px-4 py-2 text-right font-medium text-gray-900 whitespace-nowrap">{inr(r.runningBalance)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-semibold text-gray-900">
                  <tr>
                    <td className="px-4 py-2 sm:hidden" colSpan={2}>{filtered ? 'In these dates' : 'All time'}</td>
                    <td className="hidden sm:table-cell px-4 py-2" colSpan={3}>{filtered ? 'In these dates' : 'All time'}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{inr(windowed.billed)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{inr(windowed.paid)}</td>
                    <td className="px-4 py-2 text-right text-orange-700 whitespace-nowrap">{inr(statement.closingBalance)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )
        )}
      </div>

      {paying && <PayShopModal vendor={vendor} onClose={() => setPaying(false)} />}
      {payingBill && <PaymentModal bill={payingBill} onClose={() => setPayingBill(null)} />}
      {editing && <VendorModal vendorToEdit={vendor} onClose={() => setEditing(false)} />}
    </div>
  );
}
