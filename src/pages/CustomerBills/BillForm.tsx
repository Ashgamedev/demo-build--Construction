/**
 * MAKE A BILL TO THE CUSTOMER, or change one (BILLING-PLAN.md).
 *
 *   /customer-bills/new                          blank (?site= picks the site)
 *   /customer-bills/new?quotation=<id>[&version=<id>]
 *   /customer-bills/new?agreement=<id>&stage=<schedule line id>
 *   /customer-bills/<id>/change                  saves the next version, same number
 *
 * Every box can be edited, whatever the bill was started from. The totals shown here are
 * the same function the save uses (lib/customerBill.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Button, Card, Field, PageTitle, SectionTitle, Segment, inputClass } from '../../ui';
import { useCustomerStore } from '../../store/customerStore';
import { useProjectStore } from '../../store/projectStore';
import { useFinanceStore } from '../../store/financeStore';
import { useQuotationStore } from '../../store/quotationStore';
import { useAgreementStore } from '../../store/agreementStore';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { useCustomerBillStore } from '../../store/customerBillStore';
import {
  DEFAULT_GST_RATE, billState, billTotals, lineAmount, linesFromQuotation, linesFromStage, rupees, whyNotTotal,
} from '../../lib/customerBill';
import type { CustomerBillGst, CustomerBillLine, CustomerBillSource, CustomerBillVersion } from '../../types';

/** A line while it is being typed: the boxes hold text, so "12." and an empty box survive. */
interface LineDraft { id: string; description: string; quantity: string; unit: string; rate: string }

const text = (n: number) => (n ? String(n) : '');
const newLine = (): LineDraft => ({ id: crypto.randomUUID(), description: '', quantity: '1', unit: '', rate: '' });
const draftOf = (l: Omit<CustomerBillLine, 'id'>): LineDraft => ({
  id: crypto.randomUUID(), description: l.description, quantity: text(l.quantity), unit: l.unit, rate: text(l.rate),
});
const UNITS = ['sq.ft', 'cu.ft', 'rft', 'nos', 'kg', 'day', 'load'];

export function BillForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { customers, subscribe: subscribeCustomers } = useCustomerStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { payments, subscribeFinance } = useFinanceStore();
  const { settings, fetchSettings } = useCompanySettingsStore();
  const { quotations, versions: quotationVersions, subscribeQuotations, fetchVersions: fetchQuotation } = useQuotationStore();
  const { agreements, versions: agreementVersions, subscribeAgreements, fetchVersions: fetchAgreement } = useAgreementStore();
  const { bills, loading: billsLoading, error: billsError, subscribeCustomerBills, subscribeVersions, createBill, changeBill } = useCustomerBillStore();

  const quotationId = id ? null : params.get('quotation');
  const quotationVersionId = params.get('version');
  const agreementId = id ? null : params.get('agreement');
  const stageLineId = params.get('stage');

  const [siteId, setSiteId] = useState(id ? '' : params.get('site') || '');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const [gstMode, setGstMode] = useState<CustomerBillGst>('none');
  const [gstRate, setGstRate] = useState(String(DEFAULT_GST_RATE));
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [source, setSource] = useState<CustomerBillSource>({ kind: 'blank' });
  const [filled, setFilled] = useState(!id && !quotationId && !agreementId);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [billVersions, setBillVersions] = useState<CustomerBillVersion[] | null>(null);

  useEffect(() => {
    fetchSettings();
    const unsubs = [
      subscribeCustomers(), subscribeProjects(), subscribeFinance(), subscribeCustomerBills(), subscribeQuotations(), subscribeAgreements(),
    ];
    return () => unsubs.forEach((u) => u());
  }, [fetchSettings, subscribeCustomers, subscribeProjects, subscribeFinance, subscribeCustomerBills, subscribeQuotations, subscribeAgreements]);
  useEffect(() => { if (quotationId) fetchQuotation(quotationId); }, [quotationId, fetchQuotation]);
  useEffect(() => { if (agreementId) fetchAgreement(agreementId); }, [agreementId, fetchAgreement]);
  useEffect(() => (id ? subscribeVersions(id, setBillVersions, setError) : undefined), [id, subscribeVersions]);

  const bill = id ? bills.find((b) => b.id === id) : undefined;
  const quotation = quotations.find((q) => q.id === quotationId);
  const agreement = agreements.find((a) => a.id === agreementId);
  /** The quotation the agreement was made from: named on the bill, so it can be traced back. */
  const stageQuotation = agreement && quotations.find((q) => q.id === agreement.quotationId);
  /** The version being changed: the form keeps the one it opened with, so a change made on
   *  another phone meanwhile is refused at the save instead of being written over. */
  const [basedOn, setBasedOn] = useState(0);

  // Fill the form ONCE from what the bill starts from; after that it is the person's.
  useEffect(() => {
    if (filled) return;
    if (id && bill && billVersions) {
      const v = billVersions.find((x) => x.version === bill.currentVersion);
      if (!v) return;
      setSiteId(bill.projectId);
      setTitle(v.title);
      setLines(v.lines.map(draftOf));
      setDate(format(v.date, 'yyyy-MM-dd'));
      setGstMode(v.gstMode);
      setGstRate(String(v.gstRate || DEFAULT_GST_RATE));
      setNotes(v.notes);
      setBasedOn(v.version);
      setFilled(true);
    } else if (quotationId && quotation && quotationVersions[quotationId]) {
      const all = quotationVersions[quotationId];
      const v = all.find((x) => x.id === (quotationVersionId || quotation.currentVersionId)) || all[0];
      if (!v) return setError('This quotation has no saved version to make a bill from.');
      const start = linesFromQuotation(v);
      setTitle(start.title);
      setLines(start.lines.map(draftOf));
      setSiteId(quotation.projectId || '');
      setSource({ kind: 'quotation', quotationId, quotationVersionId: v.id, quotationNumber: quotation.quotationNumber || v.quotationNumber });
      setFilled(true);
    } else if (agreementId && agreement && agreementVersions[agreementId]) {
      const v = agreementVersions[agreementId][0];
      const stage = v?.paymentSchedule?.find((s) => s.id === stageLineId);
      if (!stage) return setError('This stage is no longer in the agreement. Open the agreement and choose the stage again.');
      const start = linesFromStage(stage, v.totalValue || v.paymentSchedule.reduce((sum, s) => sum + (s.amount || 0), 0));
      setTitle(start.title);
      setLines(start.lines.map(draftOf));
      setSiteId(agreement.projectId || '');
      setSource({ kind: 'stage', agreementId, scheduleLineId: stage.id, stageId: stage.linkedStageId });
      setFilled(true);
    }
  }, [filled, id, bill, billVersions, quotationId, quotation, quotationVersions, quotationVersionId, agreementId, agreement, agreementVersions, stageLineId]);

  const project = projects.find((p) => p.id === siteId);
  const customer = customers.find((c) => c.id === project?.customerId);
  const readyLines: CustomerBillLine[] = useMemo(() => lines.map((l) => ({
    id: l.id, description: l.description.trim(), quantity: Number(l.quantity) || 0, unit: l.unit.trim(), rate: Number(l.rate) || 0,
    amount: lineAmount(Number(l.quantity), Number(l.rate)),
  })), [lines]);
  const totals = billTotals(readyLines, gstMode, Number(gstRate));
  const received = bill ? billState(bill, payments).received : 0;
  /** This stage already asked for on another live bill: said, not blocked (part bills are real). */
  const already = source.kind === 'stage'
    ? bills.filter((b) => !b.cancelled && b.source.agreementId === source.agreementId && b.source.scheduleLineId === source.scheduleLineId)
    : [];
  // A saved bill stays on its own side of the two number series.
  const gstChoices: { value: CustomerBillGst; label: string }[] = [
    { value: 'none' as const, label: 'Without' }, { value: 'included' as const, label: 'Included' }, { value: 'onTop' as const, label: 'On top' },
  ].filter((o) => !bill || (o.value === 'none') === (bill.series === 'B'));

  const setLine = (lineId: string, patch: Partial<LineDraft>) => setLines((all) => all.map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  const save = async () => {
    setError(null);
    const used = readyLines.filter((l) => l.description || l.amount);
    if (!project || !customer) return setError('Choose the site this bill is for.');
    if (!title.trim()) return setError('Write what the bill is for.');
    if (!used.length) return setError('Add at least one line of work.');
    const unnamed = used.findIndex((l) => !l.description);
    if (unnamed >= 0) return setError(`Write what line ${unnamed + 1} is for.`);
    const empty = used.find((l) => !(l.amount > 0));
    if (empty) return setError(`"${empty.description}" comes to ₹0. Fill in its quantity and rate, or remove the line.`);
    if (gstMode !== 'none' && !(Number(gstRate) > 0)) return setError('Fill in the GST percentage, or choose "Without".');
    if (!date) return setError('Choose the date of the bill.');
    const problem = whyNotTotal(totals.total, received);
    if (problem) return setError(problem);
    if (id && !reason.trim()) return setError('Write why the bill is being changed. It is kept with the old version.');
    if (!settings) return setError('The company details are still loading. Wait a moment and press Save again.');
    const input = {
      title, date: new Date(date + 'T12:00:00').getTime(), lines: used, gstMode, gstRate: Number(gstRate), notes, customer, project, company: settings,
    };
    setSaving(true);
    try {
      const billId = id || (await createBill(input, stageQuotation && source.kind === 'stage'
        ? { ...source, quotationId: stageQuotation.id, quotationVersionId: agreement?.quotationVersionId, quotationNumber: stageQuotation.quotationNumber }
        : source));
      if (id) await changeBill(id, input, reason, basedOn);
      navigate(`/customer-bills/${billId}`, { replace: true });
    } catch (e) {
      console.error('Saving the bill failed:', e);
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const heading = id ? `Change bill ${bill?.number || ''}` : 'New bill';
  if (id && !billsLoading && !bill) {
    return <><PageTitle title="Change bill" backTo="/customer-bills" /><p className="py-10 text-center text-muted">This bill was not found.</p></>;
  }
  if (!filled) {
    return (
      <>
        <PageTitle title={heading} backTo="/customer-bills" />
        {error || billsError
          ? <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error || billsError}</p>
          : <p className="py-10 text-center text-muted">Loading…</p>}
      </>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-10" data-testid="bill-form">
      <PageTitle title={heading} subtitle={project?.title} backTo={id ? `/customer-bills/${id}` : '/customer-bills'} />

      {!id && (source.quotationNumber || stageQuotation?.quotationNumber) && (
        <p className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-gray-700" data-testid="bill-from-quotation">
          From quotation <span className="font-medium text-gray-900">{source.quotationNumber || stageQuotation?.quotationNumber}</span>
        </p>
      )}

      {already.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="stage-already-billed">
          This stage is already on{' '}
          {already.map((b, i) => (
            <span key={b.id}>{i > 0 && ', '}<Link to={`/customer-bills/${b.id}`} className="font-medium underline">{b.number}</Link> ({rupees(b.total)})</span>
          ))}
          . Only go on if this is a second bill for the same stage.
        </div>
      )}

      <Card className="space-y-4">
        {bill ? (
          <p className="text-sm text-gray-700">
            <span className="font-medium text-gray-900">{customer?.name}</span> · {project?.title}. The number stays the same, and version {basedOn} is kept as it was.
          </p>
        ) : (
          <Field label="Site" hint={customer ? `Bill to ${customer.name}${customer.phone ? `, ${customer.phone}` : ''}` : 'The bill goes to this site’s customer.'}>
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className={inputClass} data-testid="bill-site">
              <option value="">Choose the site</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_11rem]">
          <Field label="What is this bill for?" hint="Shown on the bill list and on the receipt.">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Roof slab" className={inputClass} data-testid="bill-title" />
          </Field>
          <Field label="Bill date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} data-testid="bill-date" />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle title="Work on this bill" />
        <div className="divide-y divide-line">
          {lines.map((l, i) => (
            <div key={l.id} className="space-y-3 py-4 first:pt-1" data-testid="bill-line">
              <div className="flex items-start gap-2">
                <Field label={`Line ${i + 1}`} className="min-w-0 flex-1">
                  <textarea value={l.description} onChange={(e) => setLine(l.id, { description: e.target.value })} rows={2}
                    placeholder="Work done" className={inputClass} data-testid="bill-line-description" />
                </Field>
                {lines.length > 1 && (
                  <button type="button" onClick={() => setLines((all) => all.filter((x) => x.id !== l.id))}
                    className="mt-6 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-700"
                    aria-label={`Remove line ${i + 1}`}>
                    <Trash2 className="h-5 w-5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-[6.5rem_8.5rem_1fr_9rem]">
                <Field label="Quantity">
                  <input type="number" inputMode="decimal" min="0" step="any" value={l.quantity} onChange={(e) => setLine(l.id, { quantity: e.target.value })}
                    placeholder="0" className={inputClass} data-testid="bill-line-quantity" />
                </Field>
                <Field label="Unit">
                  <input value={l.unit} onChange={(e) => setLine(l.id, { unit: e.target.value })} list="bill-units" placeholder="Lump sum" className={inputClass} data-testid="bill-line-unit" />
                </Field>
                <Field label="Rate (₹)">
                  <input type="number" inputMode="decimal" min="0" step="any" value={l.rate} onChange={(e) => setLine(l.id, { rate: e.target.value })}
                    placeholder="0" className={inputClass} data-testid="bill-line-rate" />
                </Field>
                <div className="text-right">
                  <span className="mb-1.5 block text-[13px] font-medium text-gray-600">Amount</span>
                  <span className="flex min-h-[44px] items-center justify-end text-[16px] font-semibold tabular-nums text-gray-900" data-testid="bill-line-amount">
                    {rupees(readyLines[i].amount)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <datalist id="bill-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
        <Button variant="outline" icon={Plus} onClick={() => setLines((all) => [...all, newLine()])}>Add a line</Button>
      </Card>

      <Card className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-gray-600">GST</span>
            <Segment label="GST" options={gstChoices.map((o) => ({ ...o, testid: `bill-gst-${o.value}` }))} value={gstMode} onChange={setGstMode} />
            <span className="mt-1 block text-[13px] text-muted">
              {bill
                ? bill.series === 'B' ? 'GST cannot be added to a saved bill: GST bills have their own numbers. Cancel this one and make a new bill.' : 'GST cannot be taken off a saved GST bill. Cancel this one and make a new bill.'
                : gstMode === 'none' ? 'No GST on this bill.' : gstMode === 'included' ? 'The rates above already have GST in them.' : 'GST is added to the rates above.'}
            </span>
          </div>
          {gstMode !== 'none' && (
            <Field label="GST %">
              <input type="number" inputMode="decimal" min="0" step="any" value={gstRate} onChange={(e) => setGstRate(e.target.value)} className={inputClass} data-testid="bill-gst-rate" />
            </Field>
          )}
        </div>
        {gstMode !== 'none' && settings && !settings.gstNumber?.trim() && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Your GST number is not in Settings, so this prints as “Bill”, not “Tax invoice”.
          </p>
        )}

        <dl className="ml-auto max-w-sm space-y-1.5 text-[15px]" data-testid="bill-totals">
          {gstMode !== 'none' && <Total label={gstMode === 'included' ? 'Value before GST' : 'Total of the work'} value={totals.taxable} />}
          {gstMode !== 'none' && <Total label={`GST ${Number(gstRate) || 0}%${gstMode === 'included' ? ' (included)' : ''}`} value={totals.gst} />}
          {totals.roundOff !== 0 && <Total label="Round off" value={totals.roundOff} />}
          <div className="flex items-center justify-between gap-4 border-t border-line pt-2 text-[18px] font-semibold text-gray-900">
            <dt>Bill total</dt><dd className="tabular-nums" data-testid="bill-total">{rupees(totals.total)}</dd>
          </div>
        </dl>
      </Card>

      <Card className="space-y-4">
        <Field label="Notes (optional)" hint="Printed under the total.">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="e.g. Please pay within 7 days" className={inputClass} data-testid="bill-notes" />
        </Field>
        {id && (
          <Field label="Why is it being changed?" hint="For your own record. It is not printed.">
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer asked for the steel to be added" className={inputClass} data-testid="bill-reason" />
          </Field>
        )}
      </Card>

      {error && <p className="break-words rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert" data-testid="bill-error">{error}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={() => navigate(-1)} disabled={saving}>Back without saving</Button>
        <Button icon={Save} loading={saving} onClick={save} data-testid="bill-save">{id ? `Save as version ${basedOn + 1}` : 'Save bill'}</Button>
      </div>
    </div>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return <div className="flex items-center justify-between gap-4 text-gray-600"><dt>{label}</dt><dd className="tabular-nums text-gray-900">{rupees(value)}</dd></div>;
}
