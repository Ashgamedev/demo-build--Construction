/**
 * ONE BILL: where it stands, the paper itself, the payments on it, and every version it has had.
 * `?version=1` shows an older version exactly as it was sent; nothing can be done to that one
 * except print it.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Ban, Download, IndianRupee, Pencil } from 'lucide-react';
import { Badge, Button, ButtonLink, Card, Field, ListRow, PageTitle, SectionTitle, Sheet, inputClass } from '../../ui';
import { useCustomerStore } from '../../store/customerStore';
import { useProjectStore } from '../../store/projectStore';
import { useFinanceStore } from '../../store/financeStore';
import { useCustomerBillStore } from '../../store/customerBillStore';
import { billState, rupees, whyNotCancel } from '../../lib/customerBill';
import { customerBillFileName, customerBillShareText, generateCustomerBillPDF } from '../../utils/customerBillPdf';
import { downloadBlob } from '../../lib/share';
import { SharePdfButton } from '../../components/SharePdfButton';
import { AddPaymentModal } from '../Finance/AddPaymentModal';
import type { CustomerBillVersion } from '../../types';
import { BillBadge } from './parts';

const VERSIONS_SHOWN = 5;
const PAYMENTS_SHOWN = 5;
const day = (ts: number) => format(ts, 'dd MMM yyyy');

export function BillPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const { bills, loading, error, subscribeCustomerBills, subscribeVersions, cancelBill } = useCustomerBillStore();
  const { payments, loading: moneyLoading, subscribeFinance } = useFinanceStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const [versions, setVersions] = useState<CustomerBillVersion[] | null>(null);
  const [versionError, setVersionError] = useState<string | null>(null);
  const [allVersions, setAllVersions] = useState(false);
  const [allPayments, setAllPayments] = useState(false);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    const unsubs = [subscribeCustomerBills(), subscribeFinance(), subscribeProjects(), subscribeCustomers()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeCustomerBills, subscribeFinance, subscribeProjects, subscribeCustomers]);
  useEffect(() => subscribeVersions(id, setVersions, setVersionError), [id, subscribeVersions]);

  const bill = bills.find((b) => b.id === id);
  const wanted = Number(params.get('version')) || bill?.currentVersion;
  const v = versions?.find((x) => x.version === wanted);
  const old = !!bill && !!v && v.version !== bill.currentVersion;

  // Built before the tap: a phone only shares a file that already exists (UPGRADES 5).
  const pdf = useMemo(() => {
    if (!bill || !v) return { blob: null as Blob | null, error: '' };
    try {
      return { blob: generateCustomerBillPDF(v, bill.number, !!bill.cancelled), error: '' };
    } catch (e) {
      console.error('Building the bill PDF failed:', e);
      return { blob: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [bill, v]);

  const problem = error || versionError;
  if (problem || !bill || !v) {
    return (
      <>
        <PageTitle title="Bill" backTo="/customer-bills" />
        {problem
          ? <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">Could not read this bill: {problem}</p>
          : <p className="py-10 text-center text-muted">{loading || (bill && !versions) ? 'Loading…' : 'This bill was not found.'}</p>}
      </>
    );
  }

  const state = billState(bill, payments);
  const site = projects.find((p) => p.id === bill.projectId);
  const customer = customers.find((c) => c.id === bill.customerId);
  const onBill = payments.filter((p) => p.customerBillId === bill.id).sort((a, b) => b.date - a.date);
  const shownVersions = (versions || []).filter((x, i) => allVersions || i < VERSIONS_SHOWN || x.version === v.version);
  const stop = whyNotCancel(state.received);

  const cancel = async () => {
    setCancelError(null);
    setBusy(true);
    try {
      await cancelBill(bill.id, reason);
      setCancelling(false);
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-10" data-testid="bill-page">
      <PageTitle title={bill.title} subtitle={bill.number} backTo="/customer-bills" />

      {old && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-sm text-amber-900" data-testid="old-version">
          <span>This is version {v.version}, as it was sent. The bill is now version {bill.currentVersion}.</span>
          <Link to={`/customer-bills/${bill.id}`} className="inline-flex min-h-[40px] items-center font-medium underline">Open the latest</Link>
        </div>
      )}
      {bill.cancelled && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" data-testid="bill-cancelled">
          Cancelled{bill.cancelledAt ? ` on ${day(bill.cancelledAt)}` : ''}{bill.cancelledByName ? ` by ${bill.cancelledByName}` : ''}: {bill.cancelReason}. It asks for nothing now, and its number is not used again.
        </div>
      )}

      {!old && (
        <Card padded={false}>
          <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
            <div>
              <div className="text-[13px] text-muted">Bill total</div>
              <div className="text-[26px] font-semibold leading-tight tabular-nums text-gray-900" data-testid="bill-page-total">{rupees(bill.total)}</div>
            </div>
            {!moneyLoading && <span data-testid="bill-status"><BillBadge status={state.status} /></span>}
          </div>
          {!bill.cancelled && (
            <div className="grid grid-cols-2 divide-x divide-line border-t border-line">
              <div className="px-4 py-3 sm:px-5">
                <div className="text-[13px] text-muted">Received</div>
                <div className="text-[18px] font-semibold tabular-nums text-green-700" data-testid="bill-received">{moneyLoading ? '…' : rupees(state.received)}</div>
              </div>
              <div className="px-4 py-3 sm:px-5">
                <div className="text-[13px] text-muted">Still due</div>
                <div className={`text-[18px] font-semibold tabular-nums ${state.due > 0 ? 'text-amber-700' : 'text-gray-900'}`} data-testid="bill-due">{moneyLoading ? '…' : rupees(state.due)}</div>
              </div>
            </div>
          )}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" data-testid="bill-actions">
        {!old && !bill.cancelled && state.due > 0 && !moneyLoading && (
          <Button icon={IndianRupee} onClick={() => setPaying(true)} className="col-span-2" data-testid="bill-record-payment">Record payment</Button>
        )}
        <span className="col-span-2 grid sm:block"><SharePdfButton blob={pdf.blob} fileName={customerBillFileName(v, bill.number)} text={customerBillShareText(v, bill.number)} phone={v.customer.phone} title={`Bill ${bill.number}`}
          className="min-h-[44px] w-full justify-center rounded-lg bg-green-700 px-4 text-[15px] font-medium text-white hover:bg-green-800" /></span>
        <Button variant="outline" icon={Download} className={old || bill.cancelled ? 'col-span-2' : ''} disabled={!pdf.blob} onClick={() => pdf.blob && downloadBlob(pdf.blob, customerBillFileName(v, bill.number))}>Download</Button>
        {!old && !bill.cancelled && (
          <>
            <ButtonLink variant="outline" icon={Pencil} to={`/customer-bills/${bill.id}/change`} testid="bill-change">Change</ButtonLink>
            <Button variant="outline" icon={Ban} onClick={() => { setCancelError(null); setCancelling(true); }} className="col-span-2" data-testid="bill-cancel">Cancel bill</Button>
          </>
        )}
      </div>
      {pdf.error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">Could not build the PDF: {pdf.error}</p>}

      <Card data-testid="bill-paper">
        <div className="grid grid-cols-1 gap-4 text-[15px] sm:grid-cols-2">
          <div>
            <div className="text-[13px] text-muted">Bill to</div>
            <Link to={`/customers/${bill.customerId}`} className="font-medium text-accent-ink hover:underline">{old ? v.customer.name : customer?.name || v.customer.name}</Link>
            {v.customer.phone && <div className="text-[13px] text-muted">{v.customer.phone}</div>}
          </div>
          <div>
            <div className="text-[13px] text-muted">Site</div>
            <Link to={`/projects/${bill.projectId}?tab=finances`} className="font-medium text-accent-ink hover:underline">{old ? v.site.title : site?.title || v.site.title}</Link>
            <div className="text-[13px] text-muted">Bill date {day(v.date)}</div>
          </div>
        </div>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {v.lines.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="break-words text-[15px] text-gray-900">{l.description}</div>
                {(l.quantity !== 1 || l.unit) && <div className="text-[13px] text-muted">{l.quantity.toLocaleString('en-IN')} {l.unit} × {rupees(l.rate)}</div>}
              </div>
              <div className="shrink-0 text-[15px] font-medium tabular-nums text-gray-900">{rupees(l.amount)}</div>
            </li>
          ))}
        </ul>
        <dl className="ml-auto mt-3 max-w-sm space-y-1.5 text-[15px]">
          {v.gstMode !== 'none' && (
            <>
              <Row label={v.gstMode === 'included' ? 'Value before GST' : 'Total of the work'} value={v.taxable} />
              <Row label={`GST ${v.gstRate}%${v.gstMode === 'included' ? ' (included)' : ''}`} value={v.gst} />
            </>
          )}
          {v.roundOff !== 0 && <Row label="Round off" value={v.roundOff} />}
          <div className="flex justify-between gap-4 font-semibold text-gray-900"><dt>Bill total</dt><dd className="tabular-nums">{rupees(v.total)}</dd></div>
        </dl>
        {v.notes && <p className="mt-3 whitespace-pre-line border-t border-line pt-3 text-sm text-gray-700">{v.notes}</p>}
        <Started bill={bill} />
      </Card>

      {!old && (
        <div>
          <SectionTitle title="Payments on this bill" count={onBill.length} />
          <Card padded={false}>
            {onBill.length === 0 && <p className="p-4 text-sm text-muted">{moneyLoading ? 'Loading…' : 'No payment recorded yet.'}</p>}
            {onBill.slice(0, allPayments ? undefined : PAYMENTS_SHOWN).map((p) => (
              <ListRow
                key={p.id}
                to={`/finance/payments/${p.id}`}
                title={day(p.date)}
                sub={[p.paymentMode === 'UPI' ? 'UPI' : p.paymentMode[0].toUpperCase() + p.paymentMode.slice(1), p.receiptNumber].filter(Boolean).join(' · ')}
                value={<span className={p.voided ? 'text-gray-400 line-through' : ''}>{rupees(p.voided ? p.originalAmount || 0 : p.amount)}</span>}
                valueSub={p.voided ? 'Deleted' : undefined}
                valueTone="good"
              />
            ))}
            {!allPayments && onBill.length > PAYMENTS_SHOWN && (
              <button type="button" onClick={() => setAllPayments(true)} className="min-h-[44px] w-full border-t border-line text-sm font-medium text-accent-ink hover:bg-gray-50">Show all {onBill.length}</button>
            )}
          </Card>
        </div>
      )}

      {versions && versions.length > 1 && (
        <div>
          <SectionTitle title="Versions" count={versions.length} />
          <Card padded={false}>
            {shownVersions.map((x) => (
              <ListRow
                key={x.version}
                testid={`bill-version-${x.version}`}
                to={x.version === bill.currentVersion ? `/customer-bills/${bill.id}` : `/customer-bills/${bill.id}?version=${x.version}`}
                title={<>Version {x.version} {x.version === v.version && <Badge tone="blue">Shown</Badge>}</>}
                sub={<>{day(x.createdAt)}{x.createdByName ? ` by ${x.createdByName}` : ''}{x.reason && <span className="block">{x.reason}</span>}</>}
                value={rupees(x.total)}
              />
            ))}
            {shownVersions.length < versions.length && (
              <button type="button" onClick={() => setAllVersions(true)} className="min-h-[44px] w-full border-t border-line text-sm font-medium text-accent-ink hover:bg-gray-50">Show all {versions.length} versions</button>
            )}
          </Card>
        </div>
      )}

      {paying && (
        <AddPaymentModal
          onClose={() => setPaying(false)}
          bill={{ id: bill.id, number: bill.number, title: bill.title, projectId: bill.projectId, stageId: bill.source.stageId, due: state.due }}
        />
      )}

      <Sheet open={cancelling} onClose={() => setCancelling(false)} busy={busy} title="Cancel this bill?" subtitle={`${bill.number} · ${rupees(bill.total)}`} size="sm"
        footer={stop ? <Button variant="outline" onClick={() => setCancelling(false)}>Close</Button> : (
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelling(false)} disabled={busy}>Keep the bill</Button>
            <Button variant="danger" loading={busy} disabled={!reason.trim()} onClick={cancel} data-testid="bill-cancel-confirm">Cancel bill</Button>
          </div>
        )}>
        {stop ? <p className="text-sm text-gray-700" data-testid="bill-cancel-refused">{stop}</p> : (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">It stays in the list marked “Cancelled”, and stops asking for money.</p>
            <Field label="Why?"><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} data-testid="bill-cancel-reason" /></Field>
          </div>
        )}
        {cancelError && <p className="mt-3 text-sm text-red-700" role="alert">{cancelError}</p>}
      </Sheet>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return <div className="flex justify-between gap-4 text-gray-600"><dt>{label}</dt><dd className="tabular-nums text-gray-900">{rupees(value)}</dd></div>;
}

/** What the bill was made from, as a link. */
function Started({ bill }: { bill: { source: { kind: string; quotationId?: string; quotationVersionId?: string; quotationNumber?: string; agreementId?: string } } }) {
  const s = bill.source;
  if (s.kind === 'blank') return null;
  // A stage bill names the quotation its agreement came from (27 Dec 2026).
  if (s.kind === 'stage' && s.quotationId && s.quotationNumber) {
    return (
      <p className="mt-3 border-t border-line pt-3 text-[13px] text-muted" data-testid="bill-made-from">
        Made from <Link to={`/quotations/${s.quotationId}/edit${s.quotationVersionId ? `?version=${s.quotationVersionId}` : ''}`} className="font-medium text-accent-ink hover:underline">quotation {s.quotationNumber}</Link>
        , for a stage in <Link to={`/agreements/${s.agreementId}/edit`} className="font-medium text-accent-ink hover:underline">its agreement</Link>
      </p>
    );
  }
  const to = s.kind === 'quotation' ? `/quotations/${s.quotationId}/edit${s.quotationVersionId ? `?version=${s.quotationVersionId}` : ''}` : `/agreements/${s.agreementId}/edit`;
  return (
    <p className="mt-3 border-t border-line pt-3 text-[13px] text-muted">
      Made from <Link to={to} className="font-medium text-accent-ink hover:underline">{s.kind === 'quotation' ? `quotation ${s.quotationNumber || ''}` : 'the agreement’s payment stages'}</Link>
    </p>
  );
}
