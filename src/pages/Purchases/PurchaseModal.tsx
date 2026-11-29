import { useState, useEffect, useMemo } from 'react';
import { useBillStore } from '../../store/billStore';
import { useVendorStore } from '../../store/vendorStore';
import { useProjectStore } from '../../store/projectStore';
import { useWorkforceStore } from '../../store/workforceStore';
import { useProductStore } from '../../store/productStore';
import { db } from '../../lib/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { createdStamp, currentActor } from '../../lib/audit';
import { PurchaseLineItem, VendorBill } from '../../types';
import { X, Loader2, Plus, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { SheetFrame } from '../../ui/SheetFrame';

interface Props {
  onClose: () => void;
  /** When supplied, the modal edits this bill in place instead of creating one.
   *  The payments section is disabled in edit mode - retroactively rewriting
   *  what was already paid belongs in a separate audit action, not a form. */
  editBill?: VendorBill;
  /**
   * Opened from "Add the items" on an old bill saved as one amount: starts on the
   * item list, and the items must add up to that bill's own total, so what is
   * owed to the shop cannot change by accident (13 Nov 2026).
   */
  itemise?: boolean;
}

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/**
 * Waits for the returns already recorded against the bill being edited, because
 * the new total depends on them: a return lowered the bill, and an edit that
 * recalculated the total from the item lines used to put that money back
 * (found 14 Nov 2026).
 */
export function PurchaseModal(props: Props) {
  const bill = props.editBill;
  // Read once, for this bill only - not the shared returns list, whose "loading"
  // flag can be left set by another screen and would keep this open for ever.
  const [returnedOnBill, setReturnedOnBill] = useState<number | null>(bill ? null : 0);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    if (!bill) return;
    let alive = true;
    getDocs(query(collection(db, 'materialReturns'), where('billId', '==', bill.id)))
      .then((snap) => {
        if (!alive) return;
        setReturnedOnBill(snap.docs
          .map((d) => d.data())
          .filter((r) => !r.voided)
          .reduce((s, r) => s + (Number(r.amount) || 0), 0));
      })
      .catch((e) => alive && setLoadError(e?.message || String(e)));
    return () => { alive = false; };
  }, [bill]);

  if (returnedOnBill === null) {
    return (
      <SheetFrame size="md" panelClassName="p-6 text-sm text-gray-700">
          {loadError ? (
            <>
              <p className="text-red-700 mb-3">Could not open the bill: {loadError}</p>
              <button onClick={props.onClose} className="px-4 py-2 border border-gray-300 rounded-md">Close</button>
            </>
          ) : (
            <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Opening the bill…</span>
          )}
      </SheetFrame>
    );
  }
  return <PurchaseForm {...props} returnedOnBill={returnedOnBill} />;
}

const blankLine = (): PurchaseLineItem => ({
  id: crypto.randomUUID(),
  description: '',
  quantity: 1,
  unit: '',
  rate: 0,
  amount: 0,
});

function PurchaseForm({ onClose, editBill, itemise = false, returnedOnBill = 0 }: Props & { returnedOnBill?: number }) {
  const isEditing = !!editBill;
  const returned = isEditing ? returnedOnBill : 0;
  // What the shop's own bill said, before anything went back.
  const billFullValue = isEditing ? (editBill!.amount || 0) + returned : 0;
  // Putting items on a bill that was saved as one amount: the items must add up
  // to that bill, or the shop's balance would change without anyone deciding it.
  const addingItemsToOldBill = isEditing && !editBill!.lineItems?.length;
  const { createBill, updateBill } = useBillStore();
  const { vendors, subscribeVendors, findOrCreateByName } = useVendorStore();
  const { projects, subscribeProjects } = useProjectStore();
  const { workforce, subscribeWorkforce } = useWorkforceStore();
  const { products, subscribeProducts, findOrCreateByName: findOrCreateProduct } = useProductStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seedLines = editBill?.lineItems && editBill.lineItems.length ? editBill.lineItems : [blankLine()];
  // A NEW purchase starts on the item list: that is what puts the material on
  // the site (lib/siteMaterials.ts). One amount is still a tap away for things
  // like transport. Before 14 Nov 2026 one amount was the default, so a client's
  // first purchases never reached the site's materials.
  const toDateInput = (ms?: number) => (ms ? format(new Date(ms), 'yyyy-MM-dd') : '');

  const [vendorId, setVendorId] = useState(editBill?.vendorId || '');
  const [newVendorName, setNewVendorName] = useState('');
  const [projectId, setProjectId] = useState(editBill?.projectId || '');
  const [purchasedById, setPurchasedById] = useState(editBill?.purchasedById || '');
  const [description, setDescription] = useState(editBill?.description || '');
  const [date, setDate] = useState(editBill ? toDateInput(editBill.date) : format(new Date(), 'yyyy-MM-dd'));
  const [dueDate, setDueDate] = useState(toDateInput(editBill?.dueDate));
  const [lineItems, setLineItems] = useState<PurchaseLineItem[]>(seedLines);
  const [useLineItems, setUseLineItems] = useState(editBill ? (itemise || !!editBill.lineItems?.length) : true);
  // The one-amount box shows the bill as the shop wrote it; returns are taken off on save.
  const [lumpSum, setLumpSum] = useState(editBill && !editBill.lineItems?.length ? String(billFullValue) : '');

  // Settlement is only meaningful when creating a new bill. In edit mode the
  // history of what was actually paid is authoritative and lives in payments -
  // rewriting it from a form would silently destroy the audit trail.
  const [settlement, setSettlement] = useState<'credit' | 'paid' | 'partial'>('credit');
  const [amountPaidNow, setAmountPaidNow] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [referenceNumber, setReferenceNumber] = useState('');

  useEffect(() => {
    const unsubs = [subscribeVendors(), subscribeProjects(), subscribeWorkforce(), subscribeProducts()];
    return () => unsubs.forEach((u) => typeof u === 'function' && u());
  }, [subscribeVendors, subscribeProjects, subscribeWorkforce, subscribeProducts]);

  // What the shop's bill says (items, or the one amount)...
  const billTotal = useMemo(() => {
    if (!useLineItems) return Number(lumpSum) || 0;
    return lineItems.reduce((sum, li) => sum + (Number(li.quantity) || 0) * (Number(li.rate) || 0), 0);
  }, [useLineItems, lumpSum, lineItems]);
  // ...and what is still counted after anything already sent back.
  const total = Math.max(0, billTotal - returned);
  const itemsMustMatch = addingItemsToOldBill && useLineItems;
  const itemsMatch = Math.round(billTotal) === Math.round(billFullValue);

  const paidNow =
    settlement === 'paid' ? total : settlement === 'partial' ? Number(amountPaidNow) || 0 : 0;
  const pending = Math.max(0, total - paidNow);

  const selectedVendor = vendors.find((v) => v.id === vendorId);

  // Pre-fill the due date from the shop's usual credit terms.
  useEffect(() => {
    if (selectedVendor?.defaultCreditDays && !dueDate) {
      const d = new Date(date);
      d.setDate(d.getDate() + selectedVendor.defaultCreditDays);
      setDueDate(format(d, 'yyyy-MM-dd'));
    }
  }, [selectedVendor, date, dueDate]);

  const updateLine = (id: string, patch: Partial<PurchaseLineItem>) => {
    setLineItems((prev) =>
      prev.map((li) => {
        if (li.id !== id) return li;
        const next = { ...li, ...patch };
        next.amount = (Number(next.quantity) || 0) * (Number(next.rate) || 0);
        return next;
      })
    );
  };

  // Item field types-ahead against the Products catalogue. When a saved product
  // is picked, its usual unit fills in automatically.
  const onItemChange = (id: string, value: string) => {
    const match = products.find((p) => p.name.trim().toLowerCase() === value.trim().toLowerCase());
    updateLine(id, match?.unit ? { description: value, unit: match.unit } : { description: value });
  };

  /**
   * Ties every line to its product (rule: store the link, not the typed name).
   * A name already in Products gets that product's id; a new name is ADDED to
   * Products, so nothing blocks the save. Without the id a site cannot add up
   * "how much cement came here" - "Cement", "cement bag" and "Cemnt" would be
   * three materials (found 13 Nov 2026: lines stored only what was typed).
   */
  const linkedLines = async (): Promise<PurchaseLineItem[]> => {
    const kept = lineItems.filter((li) => li.description.trim());
    const out: PurchaseLineItem[] = [];
    for (const li of kept) {
      const product = await findOrCreateProduct(li.description, li.unit || undefined);
      out.push({ ...li, description: li.description.trim(), productId: product.id });
    }
    return out;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!vendorId && !newVendorName.trim()) return setError('Choose a shop or enter a new one.');
    if (billTotal <= 0) return setError('Enter the purchase amount.');
    if (useLineItems && lineItems.some((li) => !li.description.trim() && (Number(li.quantity) || 0) * (Number(li.rate) || 0) > 0)) {
      return setError('Every item with an amount needs a name - or remove that row.');
    }
    if (itemsMustMatch && !itemsMatch) {
      return setError(
        'The items add up to ' + inr(billTotal) + ', but this bill is ' + inr(billFullValue) + '. '
        + 'Change a quantity or rate until they match - adding the items must not change what is owed to the shop.'
      );
    }
    if (isEditing && returned > 0 && billTotal < returned) {
      return setError(inr(returned) + ' of this bill has already gone back to the shop. The bill cannot be less than that.');
    }
    if (!isEditing && settlement === 'partial' && (paidNow <= 0 || paidNow >= total)) {
      return setError('Amount paid now must be more than zero and less than the total.');
    }
    // If the total was reduced below what has already been paid, the balance
    // would flip negative silently. Block it and explain.
    if (isEditing && total < (editBill!.paidAmount || 0)) {
      return setError(
        `You have already recorded ₹${(editBill!.paidAmount).toLocaleString('en-IN')} paid on this bill`
        + (returned > 0 ? `, and ${inr(returned)} went back to the shop` : '')
        + `. What is left to count (${inr(total)}) cannot be lower than what was paid. Refund the difference from the payments list first.`
      );
    }

    setLoading(true);
    try {
      const vendor = vendorId
        ? vendors.find((v) => v.id === vendorId)!
        : await findOrCreateByName(newVendorName);

      const actor = currentActor();
      const purchaser = workforce.find((w) => w.id === purchasedById);
      const savedLines = useLineItems ? await linkedLines() : undefined;

      if (isEditing) {
        const alreadyPaid = editBill!.paidAmount || 0;
        const nextStatus: VendorBill['status'] =
          alreadyPaid >= total ? 'Paid' : alreadyPaid > 0 ? 'Partial' : 'Unpaid';

        await updateBill(editBill!.id, {
          vendorId: vendor.id,
          vendorName: vendor.name,
          description,
          lineItems: savedLines,
          amount: total,
          date: new Date(date).getTime(),
          dueDate: dueDate ? new Date(dueDate).getTime() : undefined,
          status: nextStatus,
          projectId: projectId || undefined,
          purchasedById: purchasedById || undefined,
          purchasedByName: purchaser?.name || undefined,
          updatedBy: actor.id,
          updatedByName: actor.name,
        } as Partial<VendorBill>);
      } else {
        const status: VendorBill['status'] = pending === 0 ? 'Paid' : paidNow > 0 ? 'Partial' : 'Unpaid';

        await createBill({
          vendorId: vendor.id,
          vendorName: vendor.name,
          description,
          lineItems: savedLines,
          amount: total,
          date: new Date(date).getTime(),
          dueDate: dueDate ? new Date(dueDate).getTime() : undefined,
          status,
          paidAmount: paidNow,
          payments: paidNow
            ? [{
                id: crypto.randomUUID(),
                amount: paidNow,
                date: new Date(date).getTime(),
                paymentMode,
                referenceNumber: referenceNumber || undefined,
                recordedBy: actor.id,
                recordedByName: actor.name,
              }]
            : [],
          projectId: projectId || undefined,
          purchasedById: purchasedById || undefined,
          purchasedByName: purchaser?.name || undefined,
          ...createdStamp(),
        } as any);
      }

      onClose();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const field = 'w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-navy-500 focus:border-navy-500 outline-none';
  const label = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <SheetFrame size="xl" panelClassName="flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            {itemise ? 'Add the items on this bill' : isEditing ? 'Edit Purchase' : 'Add Purchase'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-md border border-red-200">{error}</div>
          )}

          {/* Shop + project */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={label}>Shop / Supplier <span className="text-red-500">*</span></label>
              <select value={vendorId} onChange={(e) => { setVendorId(e.target.value); setNewVendorName(''); }} className={field}>
                <option value="">-- Select shop --</option>
                {vendors.filter(v => v.isActive !== false).map((v) => (
                  <option key={v.id} value={v.id}>{v.name}{v.category ? ` — ${v.category}` : ''}</option>
                ))}
                <option value="">+ New shop (type below)</option>
              </select>
              {!vendorId && (
                <input
                  type="text"
                  value={newVendorName}
                  onChange={(e) => setNewVendorName(e.target.value)}
                  className={`${field} mt-2`}
                  placeholder="New shop name, e.g. SRK Cements"
                />
              )}
            </div>

            <div>
              <label className={label}>Project</label>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={field}>
                <option value="">-- General / not project-specific --</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={label}>Purchased by</label>
            <select value={purchasedById} onChange={(e) => setPurchasedById(e.target.value)} className={field}>
              <option value="">-- Not recorded --</option>
              {workforce.filter(w => w.isActive).map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({w.trade})</option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">Who physically bought this, for site accountability.</p>
          </div>

          {/* What was bought */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className={label}>What was purchased</label>
              <button
                type="button"
                onClick={() => setUseLineItems(!useLineItems)}
                className="text-xs text-navy-600 hover:text-navy-800 font-medium"
              >
                {useLineItems ? 'Use single amount' : 'Add itemised list'}
              </button>
            </div>

            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={field}
              placeholder="e.g. Cement and steel for first floor slab"
            />

            {useLineItems ? (
              <div className="mt-3 space-y-2">
                {/* Type-ahead suggestions from the saved Products catalogue. */}
                <datalist id="mp-products">
                  {products.filter((p) => p.isActive !== false).map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
                {lineItems.map((li) => (
                  <div key={li.id} className="grid grid-cols-12 gap-2 items-start">
                    <input
                      className={`${field} col-span-5`} placeholder="Item — type to search"
                      list="mp-products"
                      value={li.description}
                      onChange={(e) => onItemChange(li.id, e.target.value)}
                    />
                    <input
                      className={`${field} col-span-2`} type="number" placeholder="Qty" min="0"
                      value={li.quantity || ''}
                      onChange={(e) => updateLine(li.id, { quantity: Number(e.target.value) })}
                    />
                    <input
                      className={`${field} col-span-2`} placeholder="Unit"
                      value={li.unit || ''}
                      onChange={(e) => updateLine(li.id, { unit: e.target.value })}
                    />
                    <input
                      className={`${field} col-span-2`} type="number" placeholder="Rate" min="0"
                      value={li.rate || ''}
                      onChange={(e) => updateLine(li.id, { rate: Number(e.target.value) })}
                    />
                    <button
                      type="button"
                      onClick={() => setLineItems((p) => p.filter((x) => x.id !== li.id))}
                      className="col-span-1 p-2 text-gray-400 hover:text-red-600"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setLineItems((p) => [...p, blankLine()])}
                  className="inline-flex items-center gap-1 text-sm text-navy-600 hover:text-navy-800 font-medium"
                >
                  <Plus className="w-4 h-4" /> Add item
                </button>
                {itemsMustMatch && (
                  <div
                    data-testid="items-match"
                    className={`text-sm rounded-md border px-3 py-2 ${itemsMatch ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}
                  >
                    Items add up to <b>{inr(billTotal)}</b> of this bill&rsquo;s <b>{inr(billFullValue)}</b>
                    {itemsMatch ? ' — they match.' : ' — ' + inr(Math.abs(billFullValue - billTotal)) + (billTotal < billFullValue ? ' still to list.' : ' too much.')}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3">
                <label className={label}>Total amount (₹) <span className="text-red-500">*</span></label>
                <input
                  type="number" min="0" required value={lumpSum}
                  onChange={(e) => setLumpSum(e.target.value)}
                  className={field}
                />
              </div>
            )}
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={label}>Purchase date <span className="text-red-500">*</span></label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={field} />
            </div>
            <div>
              <label className={label}>Payment due date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={field} />
              <p className="text-xs text-gray-500 mt-1">You'll be reminded 3 days, 1 day and 1 hour before.</p>
            </div>
          </div>

          {/* Settlement - shown only when creating. In edit mode the recorded
              payment history is authoritative; use Log Payment on the bill row
              to add a new payment, or open a payment to refund it. */}
          {isEditing ? (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-600">
              {returned > 0 && (
                <p className="mb-2" data-testid="bill-returned-note">
                  Bill {inr(billTotal)} − already sent back {inr(returned)} = <b className="text-gray-900">{inr(total)}</b> still counted.
                </p>
              )}
              <p className="font-medium text-gray-800 mb-1">Payments cannot be changed here.</p>
              <p>
                Already paid on this bill: <b className="text-gray-900">₹{(editBill?.paidAmount || 0).toLocaleString('en-IN')}</b>.
                To add another payment, close this and press <b>Log Payment</b> on the row.
              </p>
            </div>
          ) : (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <label className={label}>How is this being paid?</label>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {([
                ['credit', 'On credit', 'Nothing paid yet'],
                ['partial', 'Advance paid', 'Part now, rest later'],
                ['paid', 'Paid in full', 'Settled now'],
              ] as const).map(([value, title, sub]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSettlement(value)}
                  className={`p-2 rounded-md border text-left transition-colors ${
                    settlement === value
                      ? 'border-navy-500 bg-navy-50 ring-1 ring-navy-500'
                      : 'border-gray-300 bg-white hover:bg-gray-50'
                  }`}
                >
                  <span className="block text-sm font-medium text-gray-900">{title}</span>
                  <span className="block text-xs text-gray-500">{sub}</span>
                </button>
              ))}
            </div>

            {settlement === 'partial' && (
              <div className="mb-3">
                <label className={label}>Amount paid now (₹)</label>
                <input
                  type="number" min="0" value={amountPaidNow}
                  onChange={(e) => setAmountPaidNow(e.target.value)}
                  className={field}
                />
              </div>
            )}

            {settlement !== 'credit' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={label}>Paid by</label>
                  <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className={field}>
                    <option>Cash</option>
                    <option>UPI</option>
                    <option>Bank Transfer</option>
                    <option>Cheque</option>
                  </select>
                </div>
                <div>
                  <label className={label}>Reference no.</label>
                  <input value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} className={field} placeholder="Optional" />
                </div>
              </div>
            )}

            {total > 0 && (
              <div className="mt-3 pt-3 border-t border-gray-200 flex justify-between text-sm">
                <span className="text-gray-600">
                  Total ₹{total.toLocaleString('en-IN')}
                  {paidNow > 0 && <> · Paid ₹{paidNow.toLocaleString('en-IN')}</>}
                </span>
                <span className={`font-semibold ${pending > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                  {pending > 0 ? `₹${pending.toLocaleString('en-IN')} pending` : 'Fully settled'}
                </span>
              </div>
            )}
          </div>
          )}

          <div className="pt-4 flex justify-end gap-3 border-t border-gray-100">
            <button type="button" onClick={onClose} disabled={loading} className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={loading} className="px-4 py-2 bg-navy-600 text-white rounded-md text-sm font-medium hover:bg-navy-700 disabled:opacity-50 flex items-center">
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {isEditing ? 'Save Changes' : 'Save Purchase'}
            </button>
          </div>
        </form>
    </SheetFrame>
  );
}
