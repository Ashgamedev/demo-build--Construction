import { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { useFinanceStore } from '../../store/financeStore';
import { useProjectStore } from '../../store/projectStore';
import { useStageStore } from '../../store/stageStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useVendorStore } from '../../store/vendorStore';
import { useBillStore } from '../../store/billStore';
import { useContractorStore } from '../../store/contractorStore';
import { useAttendanceStore } from '../../store/attendanceStore';
import { WorkforceType, Expense, AttendanceRecord } from '../../types';
import { buildWageBalances } from '../../lib/ledger';
import { allocatePayment, openBills } from '../../lib/vendorLedger';
import { owedToWorker, owedToShop, owedProblem, type OwedItem } from '../../lib/owedTo';
import { currentActor } from '../../lib/audit';
import { SheetFrame } from '../../ui/SheetFrame';
import { buildWageSplit } from '../../lib/wageSplit';
import { WageSplitList } from '../../components/WageSplitList';

interface Props {
  onClose: () => void;
  defaultPayeeId?: string;
  defaultPayeeName?: string;
  /** Pre-selects (and locks) the project - used when recording pay for a
   *  specific person from inside that project's own staff list, so the
   *  expense can't accidentally land against the wrong project. */
  defaultProjectId?: string;
  /** When given, the modal EDITS this expense instead of recording a new one.
   *  The client's staff asked for it plainly: a wrong amount or a wrong site
   *  should be corrected, not voided and typed again (25 Sep 2026). */
  expenseToEdit?: Expense | null;
  /**
   * A loose expense paid to someone who was owed money (recorded before 19 Nov
   * 2026, when nothing asked what it paid). The form re-records it against what
   * he is owed and voids the loose one in the same write - same amount, date and
   * method; only "what does this pay?" is asked.
   */
  convertFrom?: Expense | null;
}

type PayeeType = 'workforce' | 'vendor' | 'other';

/** Sensible default expense category for a given kind of worker. */
function categoryForWorkforceType(type?: WorkforceType): string {
  switch (type) {
    case 'Coolie':
      return 'Labour/Contractor';
    case 'Permanent Employee':
    case 'Site Staff':
      return 'Salary';
    case 'Contractor':
    case 'Subcontractor':
      return 'Labour/Contractor';
    default:
      return 'Materials';
  }
}

export function ExpenseModal({ onClose, defaultPayeeId, defaultPayeeName, defaultProjectId, expenseToEdit: editTarget, convertFrom }: Props) {
  const { addExpense, updateExpense } = useFinanceStore();
  const isEdit = !!editTarget;
  const converting = !!convertFrom;
  // A conversion starts from the old expense's own values.
  const expenseToEdit = editTarget || convertFrom || null;
  const { projects } = useProjectStore();
  const { stages, subscribeStages } = useStageStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { vendors, subscribeVendors } = useVendorStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { bills, subscribeBills, payVendorBulk } = useBillStore();
  const { allAssignments, subscribeAllAssignments } = useContractorStore();
  const { wagePayments, subscribeWagePayments, fetchByWorkforce } = useAttendanceStore();

  const [projectId, setProjectId] = useState<string>(expenseToEdit?.projectId || defaultProjectId || '');
  const [stageId, setStageId] = useState<string>(expenseToEdit?.stageId || '');

  // Who this expense is for.
  const [payeeType, setPayeeType] = useState<PayeeType>(
    (expenseToEdit?.payeeType as PayeeType) || (defaultPayeeId ? 'workforce' : 'other'),
  );
  const [workforceId, setWorkforceId] = useState(
    expenseToEdit?.payeeType === 'workforce' ? (expenseToEdit.payeeId || '') : (defaultPayeeId || ''),
  );
  const [vendorId, setVendorId] = useState(
    expenseToEdit?.payeeType === 'vendor' ? (expenseToEdit.payeeId || '') : '',
  );
  const [otherPayeeName, setOtherPayeeName] = useState(
    expenseToEdit?.payeeType === 'other' ? (expenseToEdit.payeeName || '') : (defaultPayeeName || ''),
  );

  const [category, setCategory] = useState(expenseToEdit?.category || 'Materials');
  const [description, setDescription] = useState(expenseToEdit?.description || '');
  const [amount, setAmount] = useState<number | ''>(expenseToEdit?.amount ?? '');
  // This expense only RECORDS paying a wage, a shop bill, a contractor or an
  // advance. Its amount must move with that record, so it cannot be typed over
  // here - before 13 Nov 2026 it could, and the two then disagreed for good.
  const e0 = expenseToEdit;
  const amountLocked = converting || (!!e0 && !!(e0.wagePaymentId || e0.billId || e0.paymentBatchId || e0.contractorPaymentId || e0.advanceId));
  const [date, setDate] = useState<string>(
    // The phone's own day, never toISOString (UTC): a shop payment is saved at local
    // midnight, which in UTC is the day before - opening it here showed yesterday and
    // saving moved the payment back a day (checklist F8, 18 Nov 2026).
    format(new Date(expenseToEdit?.date ?? Date.now()), 'yyyy-MM-dd'),
  );
  const [paidBy, setPaidBy] = useState<Expense['paidBy']>(expenseToEdit?.paidBy || 'Company bank');
  const [paymentMethod, setPaymentMethod] = useState(expenseToEdit?.paymentMethod || 'UPI');

  useEffect(() => {
    const unsubs = [subscribeWorkforce(), subscribeVendors()];
    return () => unsubs.forEach((u) => typeof u === 'function' && u());
  }, [subscribeWorkforce, subscribeVendors]);

  // What is OWED to the person or shop being paid (Ashwath, 19 Nov 2026). Only for
  // a new payment - an edit keeps whatever the payment already was.
  useEffect(() => {
    if (isEdit) return;
    const unsubs = [subscribeBills(), subscribeAllAssignments(), subscribeWagePayments()];
    return () => unsubs.forEach((u) => typeof u === 'function' && u());
  }, [isEdit, subscribeBills, subscribeAllAssignments, subscribeWagePayments]);
  // His own days, fetched once - never the shared attendance list, which the
  // Attendance screen behind this form may be showing.
  const [workerDays, setWorkerDays] = useState<AttendanceRecord[]>([]);
  useEffect(() => {
    setWorkerDays([]);
    if (isEdit || payeeType !== 'workforce' || !workforceId) return;
    let live = true;
    fetchByWorkforce(workforceId).then((d) => { if (live) setWorkerDays(d); })
      .catch((e) => console.error('Could not read his attendance', e));
    return () => { live = false; };
  }, [isEdit, payeeType, workforceId, fetchByWorkforce]);

  useEffect(() => {
    if (projectId) {
      const unsub = subscribeStages(projectId);
      return () => unsub();
    }
  }, [projectId, subscribeStages]);

  const selectedWorker = workforce.find((w) => w.id === workforceId);
  const selectedVendor = vendors.find((v) => v.id === vendorId);

  // Suggest a matching category once a worker is chosen, without overriding a manual change.
  const [categoryTouched, setCategoryTouched] = useState(false);
  useEffect(() => {
    if (payeeType === 'workforce' && selectedWorker && !categoryTouched) {
      setCategory(categoryForWorkforceType(selectedWorker.type));
    }
    if (payeeType === 'vendor' && !categoryTouched) {
      setCategory('Materials');
    }
  }, [payeeType, selectedWorker, categoryTouched]);

  const siteName = (id?: string) => (id && projects.find((p) => p.id === id)?.title) || 'No site';
  const wagesOwed = useMemo(() => {
    if (!selectedWorker || selectedWorker.payBasis === 'contract') return 0;
    return buildWageBalances({ workforce: [selectedWorker], attendance: workerDays, wagePayments })[0]?.owed || 0;
  }, [selectedWorker, workerDays, wagePayments]);
  const owedItems: OwedItem[] = useMemo(() => {
    if (isEdit) return [];
    let items: OwedItem[] = [];
    if (payeeType === 'workforce' && selectedWorker) {
      items = owedToWorker({ workforceId: selectedWorker.id, assignments: allAssignments, siteName, wagesOwed });
    } else if (payeeType === 'vendor' && selectedVendor) {
      items = owedToShop({ vendorId: selectedVendor.id, vendorName: selectedVendor.name, bills, siteName, formatDate: (ms) => format(ms, 'dd MMM') });
    }
    // Paying from inside one site: only what is owed for THAT site (wages are one
    // balance across sites, so they stay).
    if (defaultProjectId) items = items.filter((i) => i.kind === 'wages' || (i.kind !== 'bills' && i.projectId === defaultProjectId));
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, payeeType, selectedWorker, selectedVendor, allAssignments, bills, wagesOwed, defaultProjectId, projects]);
  /** '' = not chosen yet, 'extra' = not part of what is owed, else an OwedItem key. */
  const [owedKey, setOwedKey] = useState('');
  const owedSig = owedItems.map((i) => i.key).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setOwedKey(owedItems.length === 1 ? owedItems[0].key : ''); }, [workforceId, vendorId, payeeType, owedSig]);
  const chosen = owedItems.find((i) => i.key === owedKey);
  const payingOwed = !!chosen;
  /** A wage payment, new or saved: its sites come from his days, never from a box. */
  const isWagePayment = chosen?.kind === 'wages' || !!expenseToEdit?.wagePaymentId;
  const wagePreview = useMemo(() => {
    const amt = Number(amount);
    if (chosen?.kind !== 'wages' || !selectedWorker || !amt || amt <= 0) return null;
    const draft = {
      id: '__new__', workforceId: selectedWorker.id, workforceName: selectedWorker.name, amount: amt,
      date: new Date(date).getTime() || Date.now(), paymentMethod, createdAt: Date.now(), createdBy: '',
    };
    return buildWageSplit({ workforce: [selectedWorker], attendance: workerDays, wagePayments: [...wagePayments, draft], payBacks: [] }).get('__new__') || null;
  }, [chosen, selectedWorker, amount, date, paymentMethod, workerDays, wagePayments]);

  const resolvedPayeeName = useMemo(() => {
    if (payeeType === 'workforce') return selectedWorker?.name || '';
    if (payeeType === 'vendor') return selectedVendor?.name || '';
    return otherPayeeName;
  }, [payeeType, selectedWorker, selectedVendor, otherPayeeName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const fail = (m: string) => { setError(m); };
    if (!amount || amount <= 0) return fail('Enter how much was paid.');
    if (payeeType === 'workforce' && !workforceId) return fail('Choose who this was paid to.');
    if (payeeType === 'vendor' && !vendorId) return fail('Choose the shop this was paid to.');
    if (payeeType === 'other' && !otherPayeeName.trim()) return fail('Enter who this was paid to.');
    if (owedItems.length > 0 && !owedKey) return fail('Choose what this payment is for.');
    if (converting && !chosen) return fail(owedItems.length ? 'Choose what it paid.' : 'Nothing is owed to them now, so there is nothing to count it against.');
    if (chosen) {
      const problem = owedProblem(chosen, Number(amount));
      if (problem) return fail(problem);
    } else if (!description) return fail('Write what it was for.');

    setLoading(true);
    try {
      // PAYING WHAT IS OWED: through the proper route, so it comes off what is
      // owed and writes the one Finance expense in the same step.
      if (chosen) {
        const when = new Date(date).getTime();
        const amt = Number(amount);
        // The route writes "Paid <name>" itself; a note saying the same again is dropped
        // (a converted expense's description is usually exactly that).
        const typed = description.trim();
        const note = typed && typed.toLowerCase() !== ('paid ' + resolvedPayeeName).toLowerCase() ? typed : undefined;
        if (chosen.kind === 'contract') {
          const mode = paymentMethod === 'Cash' ? 'cash' : paymentMethod === 'UPI' ? 'UPI' : paymentMethod === 'Cheque' ? 'cheque' : 'bank transfer';
          await useContractorStore.getState().addPayment({
            id: crypto.randomUUID(), assignmentId: chosen.assignmentId, projectId: chosen.projectId,
            workforceId, amount: amt, date: when, paymentMode: mode, notes: note,
            createdAt: Date.now(), createdBy: currentActor().id,
          }, resolvedPayeeName, convertFrom || undefined);
        } else if (chosen.kind === 'wages') {
          // No site: the sites come from the days it pays (lib/wageSplit.ts, 29 Nov 2026).
          await useAttendanceStore.getState().payWages({
            workforceId, workforceName: resolvedPayeeName, amount: amt,
            paymentMethod, notes: note, date: when,
            replacesExpense: convertFrom || undefined,
          });
        } else {
          const open = openBills(bills, vendorId, resolvedPayeeName)
            .filter((o) => chosen.kind === 'bills' || o.bill.id === chosen.billId);
          await payVendorBulk({
            vendorId, vendorName: resolvedPayeeName, allocations: allocatePayment(open, amt).allocations,
            date: when, paymentMode: paymentMethod, paidBy: paidBy as string, notes: note,
            replacesExpense: convertFrom || undefined,
          });
        }
        onClose();
        return;
      }

      const payload: any = {
        category,
        description,
        amount: amountLocked ? expenseToEdit!.amount : Number(amount),
        date: new Date(date).getTime(),
        payeeType,
        payeeId: payeeType === 'workforce' ? workforceId : payeeType === 'vendor' ? vendorId : undefined,
        payeeName: resolvedPayeeName,
        paidBy: paidBy as any,
        paymentMethod,
      };

      if (projectId && !isWagePayment) payload.projectId = projectId;
      if (stageId) payload.stageId = stageId;

      if (isEdit && expenseToEdit) {
        // A correction, not a new expense: the same record changes, and the
        // audit fields record who changed it. Money that came from a wage
        // payment or a bill keeps its link, so nothing is double-counted.
        await updateExpense(expenseToEdit.id, payload);
      } else {
        await addExpense(payload);
      }
      onClose();
    } catch (error: any) {
      console.error(error);
      setError('Could not ' + (isEdit ? 'save the changes' : 'record it') + ': ' + (error?.message || error));
    } finally {
      setLoading(false);
    }
  };

  const projectStages = projectId ? stages[projectId] || [] : [];
  const field = 'mt-1 block w-full border border-gray-300 rounded p-2 text-sm';
  const label = 'block text-sm font-medium text-gray-700';

  return (
    <SheetFrame size="md" panelClassName="p-4 sm:p-6">
        <h2 className="text-xl font-bold mb-4">{isEdit ? 'Edit this expense' : converting ? 'Count it against what is owed' : 'Record Expense'}</h2>
        {converting && (
          <p className="mb-3 text-sm text-navy-900 bg-navy-50 border border-navy-200 rounded p-2.5" data-testid="expense-converting">
            ₹{(convertFrom!.amount || 0).toLocaleString('en-IN')} paid to {convertFrom!.payeeName} on {format(convertFrom!.date, 'dd MMM yyyy')}.
            Choose what it paid: it comes off that, and this expense is replaced, not added again.
          </p>
        )}
        {converting && owedItems.length === 0 && (
          <p className="mb-3 text-sm text-gray-700 bg-gray-50 border rounded p-2.5">Nothing is owed to {convertFrom!.payeeName} right now.</p>
        )}
        {amountLocked && !converting && (
          <p className="mb-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2" data-testid="expense-amount-locked">
            This records paying {expenseToEdit?.wagePaymentId ? 'wages' : expenseToEdit?.contractorPaymentId ? 'a contractor' : expenseToEdit?.advanceId ? 'an advance' : 'a shop bill'},
            so its amount is kept in step with that payment. To change the amount, <strong>Delete</strong> this
            entry and record the payment again. {expenseToEdit?.wagePaymentId ? 'The date and note can still be corrected here; its sites come from the days it paid.' : 'The date, site and note can still be corrected here.'}
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Who this was paid to */}
          <div>
            <label className={label}>This expense was paid to <span className="text-red-500">*</span></label>
            <div className="grid grid-cols-3 gap-2 mt-1">
              {([
                ['workforce', 'Coolie / Staff / Contractor'],
                ['vendor', 'Shop / Vendor'],
                ['other', 'Someone else'],
              ] as const).map(([value, title]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPayeeType(value)}
                  disabled={!!defaultPayeeId || converting}
                  className={`p-2 rounded-md border text-xs font-medium leading-tight transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                    payeeType === value
                      ? 'border-navy-500 bg-navy-50 ring-1 ring-navy-500 text-navy-900'
                      : 'border-gray-300 bg-white hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  {title}
                </button>
              ))}
            </div>

            {payeeType === 'workforce' && (
              <select
                value={workforceId}
                onChange={(e) => setWorkforceId(e.target.value)}
                disabled={!!defaultPayeeId || converting}
                className={`${field} disabled:bg-gray-100`}
              >
                <option value="">-- Select person --</option>
                {workforce.filter((w) => w.isActive).map((w) => (
                  <option key={w.id} value={w.id}>{w.name} — {w.type} ({w.trade})</option>
                ))}
              </select>
            )}

            {payeeType === 'vendor' && (
              <select value={vendorId} onChange={(e) => setVendorId(e.target.value)} disabled={converting} className={`${field} disabled:bg-gray-100`}>
                <option value="">-- Select shop --</option>
                {vendors.filter((v) => v.isActive !== false).map((v) => (
                  <option key={v.id} value={v.id}>{v.name}{v.category ? ` — ${v.category}` : ''}</option>
                ))}
              </select>
            )}

            {payeeType === 'other' && (
              <input
                type="text"
                required
                value={otherPayeeName}
                onChange={(e) => setOtherPayeeName(e.target.value)}
                className={field}
                placeholder="Name of who was paid"
              />
            )}
          </div>

          {/* WHAT DOES THIS PAY? Someone who is owed money is paid AGAINST it, so it
              comes off what he is owed (Ashwath, 19 Nov 2026). */}
          {owedItems.length > 0 && (
            <div data-testid="owed-choices">
              <div className={label}>What does this pay? <span className="text-red-500">*</span></div>
              <div className="mt-1 space-y-1.5">
                {[...owedItems, ...(converting ? [] : [null])].map((item) => {
                  const key = item ? item.key : 'extra';
                  const on = owedKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={'owed-' + key}
                      onClick={() => {
                        setOwedKey(key);
                        if (item && !amount) setAmount(item.left);
                      }}
                      className={`w-full flex items-start justify-between gap-3 rounded-lg border p-2.5 text-left ${on ? 'border-navy-500 bg-navy-50 ring-1 ring-navy-500' : 'border-gray-300 bg-white hover:bg-gray-50'}`}
                    >
                      <span className="flex items-start gap-2 min-w-0">
                        <span className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${on ? 'border-navy-600 bg-navy-600' : 'border-gray-400'}`} />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-gray-900">{item ? item.label : 'Something extra, not part of what is owed'}</span>
                          <span className="block text-xs text-gray-500">{item ? item.detail : 'Counts as a separate expense'}</span>
                        </span>
                      </span>
                      {item && <span className="shrink-0 text-sm font-semibold text-orange-700">₹{item.left.toLocaleString('en-IN')} owed</span>}
                    </button>
                  );
                })}
              </div>
              {chosen && Number(amount) > 0 && Number(amount) <= chosen.left && (
                <p className="mt-1.5 text-sm text-green-700" data-testid="owed-after">
                  After this: ₹{(chosen.left - Number(amount)).toLocaleString('en-IN')} left on it.
                </p>
              )}
            </div>
          )}

          {/* Wages: no site box (Ashwath, 29 Nov 2026) - the money pays his oldest days
              first and each day goes to its own sites. */}
          {isWagePayment && (
            <div data-testid="expense-wage-sites">
              <div className={label}>Sites</div>
              <p className="text-xs text-gray-500 mt-0.5 mb-1.5">From the days it pays, oldest first - each day to the sites marked in attendance.</p>
              {wagePreview && (
                <WageSplitList split={wagePreview} titleOf={(sid) => projects.find((p) => p.id === sid)?.title || 'Site removed'} testId="expense-pay-split" />
              )}
            </div>
          )}

          {!payingOwed && !isWagePayment && (
          <div>
            <label className={label}>Project {!defaultProjectId && '(Optional)'}</label>
            <select
              value={projectId}
              onChange={e => {
                setProjectId(e.target.value);
                setStageId('');
              }}
              disabled={!!defaultProjectId}
              className={`${field} disabled:bg-gray-100`}
            >
              <option value="">-- General Business Expense --</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
          )}

          {!payingOwed && projectId && projectStages.length > 0 && (
            <div>
              <label className={label}>Project Stage (Optional)</label>
              <select
                value={stageId}
                onChange={e => setStageId(e.target.value)}
                className={field}
              >
                <option value="">-- Unassigned to Stage --</option>
                {projectStages.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.status})</option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={payingOwed ? 'hidden' : ''}>
              <label className={label}>Category</label>
              <select
                value={category}
                onChange={e => { setCategory(e.target.value); setCategoryTouched(true); }}
                className={field}
              >
                <option value="Materials">Materials</option>
                <option value="Labour/Contractor">Labour/Contractor</option>
                <option value="Salary">Salary</option>
                <option value="Equipment">Equipment</option>
                <option value="Fuel/Travel">Fuel/Travel</option>
                <option value="Office">Office/Admin</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className={label}>Amount (₹)</label>
              <input
                type="number"
                required
                value={amount}
                onChange={e => setAmount(e.target.value ? Number(e.target.value) : '')}
                disabled={amountLocked}
                className={`${field} disabled:bg-gray-100`}
              />
            </div>
          </div>

          <div>
            <label className={label}>{payingOwed ? 'Note (optional)' : 'Description'}</label>
            <input
              type="text"
              required={!payingOwed}
              value={description}
              onChange={e => setDescription(e.target.value)}
              className={field}
              placeholder="e.g. Cement bags (50x)"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={label}>Paid By</label>
              <select
                value={paidBy}
                onChange={e => setPaidBy(e.target.value as Expense['paidBy'])}
                className={field}
              >
                <option value="Company cash">Company Cash</option>
                <option value="Company bank">Company Bank</option>
                <option value="Owner personally">Owner Personally</option>
                <option value="Staff personally">Staff Personally</option>
              </select>
            </div>
            <div>
              <label className={label}>Method</label>
              <select
                value={paymentMethod}
                onChange={e => setPaymentMethod(e.target.value)}
                className={field}
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div>
            <label className={label}>Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
              className={field}
            />
          </div>

          {error && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2" data-testid="expense-error">{error}</p>
          )}
          <div className="flex justify-end gap-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2.5 border rounded-lg text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2.5 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 disabled:opacity-50" data-testid="expense-save">
              {loading ? 'Saving...' : isEdit ? 'Save changes' : payingOwed ? 'Record payment' : 'Record Expense'}
            </button>
          </div>
        </form>
    </SheetFrame>
  );
}
