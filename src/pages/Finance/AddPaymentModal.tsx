import { useState, useEffect, useMemo } from 'react';
import { usePaymentStore } from '../../store/paymentStore';
import { useCustomerStore } from '../../store/customerStore';
import { useProjectStore } from '../../store/projectStore';
import { useStageStore } from '../../store/stageStore';
import { useCompanySettingsStore } from '../../store/companySettingsStore';
import { prepareReceipt, receiptShareText, type PreparedReceipt } from '../../utils/receiptDocument';
import { sharePdf, downloadBlob } from '../../lib/share';
import { format } from 'date-fns';
import { currentActor } from '../../lib/audit';
import { PaymentAllocation, PaymentPurpose } from '../../types';
import { Plus, Trash2 } from 'lucide-react';
import { SheetFrame } from '../../ui/SheetFrame';
import { againstBill } from '../../lib/customerBill';

interface Props {
  onClose: () => void;
  /** Opened from a customer bill: the site, the balance due and what it is for are filled
   *  in, and the income is saved with the bill's id. Still ONE income and its receipt. */
  bill?: { id: string; number: string; title: string; projectId: string; stageId?: string; due: number };
}

/** Labels in the customer's language. "Milestone" tests as jargon in every
 *  conversation - "Scheduled instalment" is what he actually says. */
const PURPOSE_OPTIONS: Array<{ value: PaymentPurpose; label: string; hint: string }> = [
  { value: 'milestone',  label: 'Scheduled instalment', hint: 'Part of the agreed payment plan, tied to a stage' },
  { value: 'advance',    label: 'Advance',              hint: 'Money taken before that piece of work begins' },
  { value: 'variation',  label: 'Variation / addition', hint: 'Extra work the customer added to the project' },
  { value: 'general',    label: 'General collection',   hint: 'No specific purpose - on account' },
  { value: 'other',      label: 'Other',                hint: 'Anything else - explain in the description' },
];

const newAllocation = (amount = 0): PaymentAllocation => ({
  id: crypto.randomUUID(),
  amount,
  purpose: 'general',
});

export function AddPaymentModal({ onClose, bill }: Props) {
  const { recordPaymentAndGenerateReceipt, loading } = usePaymentStore();
  const { customers } = useCustomerStore();
  const { projects } = useProjectStore();
  const { stages, subscribeStages } = useStageStore();
  const { settings, fetchSettings } = useCompanySettingsStore();

  const [projectId, setProjectId] = useState<string>(bill?.projectId || '');
  const [amount, setAmount] = useState<number | ''>(bill?.due || '');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'UPI' | 'bank transfer' | 'cheque'>('UPI');
  // Local date: toISOString() is UTC, so before 05:30 it gave YESTERDAY (checklist F8).
  const [date, setDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  /** Set once the income is saved and the receipt is built: the form gives way to
   *  a "send it" step. The share must start from its own tap - by the time the
   *  save finishes the original tap has expired and the phone refuses to share
   *  (UPGRADES #5, trap 1). */
  const [ready, setReady] = useState<{ receipt: PreparedReceipt; text: string; phone?: string } | null>(null);
  const [shareNote, setShareNote] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);

  // Start with one line - most payments are single-purpose and the split UI
  // shouldn't be in the way for the common case. Adding a second line reveals
  // the running sum.
  const [allocations, setAllocations] = useState<PaymentAllocation[]>([
    bill
      ? { ...newAllocation(bill.due), purpose: bill.stageId ? 'milestone' : 'general', stageId: bill.stageId, description: againstBill(bill) }
      : newAllocation(),
  ]);

  useEffect(() => {
    if (!settings) fetchSettings();
  }, [settings, fetchSettings]);

  useEffect(() => {
    if (!projectId) return;
    const unsub = subscribeStages(projectId);
    return () => unsub();
  }, [projectId, subscribeStages]);

  // Whenever the top-level amount changes and there's only one line, keep them
  // in step - single-purpose is the common case and forcing him to also type
  // the amount into the line would be an obviously stupid extra step.
  useEffect(() => {
    if (allocations.length === 1) {
      setAllocations([{ ...allocations[0], amount: Number(amount) || 0 }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount]);

  const projectStages = useMemo(
    () => [...((stages as any)[projectId] || [])].sort((a: any, b: any) => a.order - b.order),
    [stages, projectId]
  );

  const allocSum = useMemo(
    () => allocations.reduce((s, a) => s + (Number(a.amount) || 0), 0),
    [allocations]
  );

  const total = Number(amount) || 0;
  const diff = total - allocSum;
  const splitValid = allocations.length === 0 || Math.abs(diff) < 0.005;

  const updateAlloc = (id: string, patch: Partial<PaymentAllocation>) => {
    setAllocations(list => list.map(a => (a.id === id ? { ...a, ...patch } : a)));
  };
  const addLine = () => setAllocations(list => [...list, newAllocation(Math.max(0, diff))]);
  const removeLine = (id: string) => setAllocations(list => list.filter(a => a.id !== id));

  const stageName = (stageId?: string) =>
    stageId ? projectStages.find(s => s.id === stageId)?.name : undefined;


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || total <= 0) return alert('Enter the amount received.');
    if (!projectId) return alert('Select a project.');
    if (bill && total > bill.due + 0.005) {
      return setSaveError(`Only ₹${bill.due.toLocaleString('en-IN')} is still due on this bill. Record the rest as a separate income.`);
    }
    if (!splitValid) {
      return alert(
        `The lines add up to ₹${allocSum.toLocaleString('en-IN')}, but you received `
        + `₹${total.toLocaleString('en-IN')}. They must match before you can save.`
      );
    }
    for (const a of allocations) {
      if (a.purpose === 'other' && !(a.description || '').trim()) {
        return alert('For "Other", please write a short description so the receipt makes sense.');
      }
      if (a.purpose === 'milestone' && !a.stageId) {
        return alert('For a scheduled instalment, choose which stage it settles.');
      }
    }

    const project = projects.find(p => p.id === projectId);
    if (!project) return;
    const customer = customers.find(c => c.id === project.customerId);
    if (!customer) return alert('Customer not found for this project');
    if (!settings) return alert('Company settings are still loading - wait a moment and press it again.');

    // Freeze stage names into the allocations sent to the store so a stage
    // renamed later never rewrites the printed history.
    const cleanAllocations: PaymentAllocation[] = allocations.map(a => ({
      id: a.id,
      amount: Number(a.amount) || 0,
      purpose: a.purpose,
      stageId: a.purpose === 'milestone' ? a.stageId : undefined,
      description: (a.description || '').trim() || undefined,
    }));

    // If it's a single "general" line with no description, the payment isn't
    // really allocated - keep the allocations array off so old code paths
    // stay clean.
    const isSingleGeneric =
      cleanAllocations.length === 1 &&
      cleanAllocations[0].purpose === 'general' &&
      !cleanAllocations[0].description;

    try {
      // No quotationId. This client does not use quotations (removed 16 Sep 2026),
      // and the old code stamped a made-up 'generic-quotation' on every payment
      // that had none. Payments hang off the site and the customer only.
      const paymentData = {
        projectId,
        customerId: customer.id,
        amount: total,
        date: new Date(date).getTime(),
        paymentMode,
        allocations: isSingleGeneric ? undefined : cleanAllocations,
        customerBillId: bill?.id,
        customerBillNumber: bill?.number,
        receivedBy: currentActor().id,
        createdBy: currentActor().id,
      };

      const receiptAllocations = isSingleGeneric ? undefined : cleanAllocations.map(a => ({
        amount: a.amount,
        purpose: a.purpose,
        stageName: stageName(a.stageId),
        description: a.description,
      }));

      setSaveError(null);
      const { paymentId, receiptId, receiptNumber } = await recordPaymentAndGenerateReceipt(
        paymentData,
        customer.name,
        project.title,
        receiptAllocations
      );

      if (sendWhatsApp) {
        const receipt = await prepareReceipt(
          settings,
          customer,
          project,
          { ...paymentData, id: paymentId, receiptId, receiptNumber, receiptGenerated: true, createdAt: Date.now() } as any,
        );
        setReady({
          receipt,
          text: receiptShareText(customer.name, total, project.title, settings.name),
          phone: customer.phone,
        });
        return;
      }

      onClose();
    } catch (error: any) {
      console.error(error);
      setSaveError(`Could not record this income: ${error?.message || error}`);
    }
  };

  return (
    <SheetFrame size="lg" panelClassName="p-4 sm:p-6">
        {ready ? (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Income saved</h2>
            <p className="text-sm text-gray-700">
              Receipt <strong className="font-mono">{ready.receipt.receiptNumber}</strong> is ready.
              Received on this site so far: <strong>₹{ready.receipt.history.totalReceived.toLocaleString('en-IN')}</strong>.
            </p>
            {shareNote && <div className="p-3 bg-sky-50 text-sky-900 text-sm rounded-md border border-sky-100">{shareNote}</div>}
            <div className="flex flex-wrap gap-2 justify-end">
              <button type="button" onClick={() => downloadBlob(ready.receipt.blob, ready.receipt.fileName)} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">
                Download
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShareNote('');
                  const result = await sharePdf(ready.receipt.blob, ready.receipt.fileName, { text: ready.text, phone: ready.phone, title: 'Payment receipt' });
                  if (result.how === 'downloaded') setShareNote(result.note);
                }}
                className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
              >
                Send receipt on WhatsApp
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Done</button>
            </div>
          </div>
        ) : (
        <>
        <h2 className="text-xl font-bold mb-4">{bill ? 'Record payment' : 'Record Income'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {saveError && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-md border border-red-200 break-words" role="alert">{saveError}</div>
          )}
          {bill ? (
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700" data-testid="pay-against-bill">
              <div className="font-medium text-gray-900">{againstBill(bill)}</div>
              <div className="mt-0.5">
                {projects.find(p => p.id === projectId)?.title} · ₹{bill.due.toLocaleString('en-IN')} still due
              </div>
            </div>
          ) : (
          <div>
            <label className="block text-sm font-medium text-gray-700">Project / Customer</label>
            <select
              required
              value={projectId}
              onChange={e => setProjectId(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded p-2"
            >
              <option value="">-- Select Project --</option>
              {projects.map(p => {
                const customer = customers.find(c => c.id === p.customerId);
                return (
                  <option key={p.id} value={p.id}>
                    {p.title} {customer ? `(${customer.name})` : ''}
                  </option>
                );
              })}
            </select>
          </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700">Amount Received (₹)</label>
            <input
              type="number"
              min="0"
              required
              value={amount}
              onChange={e => setAmount(e.target.value ? Number(e.target.value) : '')}
              className="mt-1 block w-full border border-gray-300 rounded p-2 text-lg font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Payment Mode</label>
              <select value={paymentMode} onChange={e => setPaymentMode(e.target.value as any)} className="mt-1 block w-full border border-gray-300 rounded p-2">
                <option value="UPI">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Date</label>
              <input type="date" required value={date} onChange={e => setDate(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded p-2" />
            </div>
          </div>

          {/* -------- Purpose / split (a payment on a bill is for that bill) -------- */}
          {!bill && <div className="border-t border-gray-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-800">What is this payment for?</h3>
              {allocations.length === 1 && (
                <button type="button" onClick={addLine} className="text-xs text-navy-600 hover:text-navy-800 font-medium flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Split into parts
                </button>
              )}
            </div>

            {allocations.length > 1 && (
              <p className="text-xs text-gray-500 -mt-1">
                One payment settling several things. Each line shows on the receipt.
                Lines must add up to the amount received.
              </p>
            )}

            {allocations.map((a, idx) => (
              <div key={a.id} className="rounded-md border border-gray-200 bg-gray-50 p-3 space-y-2">
                {allocations.length > 1 && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Part {idx + 1}</span>
                    <button type="button" onClick={() => removeLine(a.id)} className="text-gray-400 hover:text-red-600" title="Remove this line">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-600">Purpose</label>
                    <select
                      value={a.purpose}
                      onChange={e => updateAlloc(a.id, { purpose: e.target.value as PaymentPurpose, stageId: undefined })}
                      className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm"
                    >
                      {PURPOSE_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                    <p className="text-[11px] text-gray-500 mt-1">
                      {PURPOSE_OPTIONS.find(o => o.value === a.purpose)?.hint}
                    </p>
                  </div>
                  {allocations.length > 1 && (
                    <div>
                      <label className="block text-xs font-medium text-gray-600">Amount for this part (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={a.amount || ''}
                        onChange={e => updateAlloc(a.id, { amount: Number(e.target.value) || 0 })}
                        className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm font-semibold"
                      />
                    </div>
                  )}
                </div>

                {a.purpose === 'milestone' && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600">Which stage?</label>
                    <select
                      value={a.stageId || ''}
                      onChange={e => updateAlloc(a.id, { stageId: e.target.value || undefined })}
                      className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm"
                    >
                      <option value="">-- Choose a stage --</option>
                      {projectStages.length === 0 && projectId && (
                        <option value="" disabled>No stages set up for this project yet</option>
                      )}
                      {projectStages.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-gray-600">
                    Description {a.purpose === 'other' && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    type="text"
                    value={a.description || ''}
                    onChange={e => updateAlloc(a.id, { description: e.target.value })}
                    placeholder={
                      a.purpose === 'variation' ? 'e.g. Extra window in the bedroom' :
                      a.purpose === 'advance' ? 'e.g. Advance for wiring' :
                      a.purpose === 'other' ? 'What is this for?' :
                      'Optional - shown on the receipt'
                    }
                    className="mt-1 block w-full border border-gray-300 rounded p-2 text-sm"
                  />
                </div>
              </div>
            ))}

            {allocations.length > 1 && (
              <div className="flex items-center justify-between gap-3">
                <button type="button" onClick={addLine} className="text-xs text-navy-600 hover:text-navy-800 font-medium flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add another part
                </button>
                <div className={`text-sm font-semibold ${splitValid ? 'text-green-700' : 'text-orange-600'}`}>
                  {splitValid ? (
                    <>Lines add up ✓</>
                  ) : diff > 0 ? (
                    <>₹{diff.toLocaleString('en-IN')} still to allocate</>
                  ) : (
                    <>Over by ₹{Math.abs(diff).toLocaleString('en-IN')}</>
                  )}
                </div>
              </div>
            )}
          </div>}

          <div className="flex items-center mt-4">
            <input
              type="checkbox"
              id="sendWa"
              checked={sendWhatsApp}
              onChange={e => setSendWhatsApp(e.target.checked)}
              className="mr-2 h-4 w-4 text-navy-600 rounded border-gray-300 focus:ring-brand-500"
            />
            <label htmlFor="sendWa" className="text-sm text-gray-700">Generate &amp; Share PDF Receipt</label>
          </div>

          <div className="flex justify-end space-x-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
            <button
              type="submit"
              disabled={loading || !splitValid || !total}
              title={!splitValid ? 'The line amounts must add up to the amount received.' : undefined}
              className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving…' : bill ? 'Record payment' : 'Record Income'}
            </button>
          </div>
        </form>
        </>
        )}
    </SheetFrame>
  );
}
