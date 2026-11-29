/**
 * Material going back to the shop.
 *
 * The screen tells the staff, before he saves, WHICH of the two things will
 * happen to the money — the bill comes down, or the shop holds a credit —
 * because that is exactly what the owner will be asked about later.
 */
import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, X, Undo2 } from 'lucide-react';
import { useReturnStore } from '../../store/returnStore';
import { VendorBill } from '../../types';
import { SheetFrame } from '../../ui/SheetFrame';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

export function ReturnModal({ bill, onClose }: { bill: VendorBill; onClose: () => void }) {
  const { recordReturn, returns, subscribe } = useReturnStore();
  useEffect(() => subscribe(), [subscribe]);
  const [amount, setAmount] = useState<number | ''>('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  // WHAT went back. On a bill with items this must be answered (14 Nov 2026):
  // a material and how much - it comes off the site's stock (lib/siteMaterials.ts)
  // so returned bags are not counted as used - or, said on purpose, "nothing went
  // back" for a price correction or damage. Left optional, a money-only return
  // lowered the cost but not the stock, and the count then showed bags as used.
  const MONEY_ONLY = '__money__';
  const returnable = (bill.lineItems || []).filter(li => li.productId);
  const [lineId, setLineId] = useState('');
  const [qtyBack, setQtyBack] = useState<number | ''>('');
  const line = returnable.find(li => li.id === lineId);
  // How much of that material already went back on this bill.
  const alreadyBack = line
    ? returns.filter(r => r.billId === bill.id && !r.voided && r.productId === line.productId)
        .reduce((s, r) => s + (Number(r.quantity) || 0), 0)
    : 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string>('');

  const outstanding = Math.max(0, bill.amount - (bill.paidAmount || 0));
  const value = Number(amount) || 0;
  const offBill = Math.min(value, outstanding);
  const credit = Math.max(0, value - offBill);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (returnable.length > 0 && !lineId) {
        throw new Error('Choose what went back - or "Nothing went back" if this is only a price correction or damage.');
      }
      if (line && !(Number(qtyBack) > 0)) {
        throw new Error('How much ' + line.description + ' went back?');
      }
      if (line && Number(qtyBack) + alreadyBack > Number(line.quantity)) {
        throw new Error(
          'Only ' + line.quantity + ' ' + (line.unit || '') + ' of ' + line.description + ' was on this bill'
          + (alreadyBack ? ', and ' + alreadyBack + ' already went back.' : '.'),
        );
      }
      const settlement = await recordReturn({
        bill,
        amount: Number(amount),
        reason,
        date: new Date(date).getTime(),
        projectId: bill.projectId,
        productId: line?.productId,
        productName: line?.description,
        quantity: line ? Number(qtyBack) || undefined : undefined,
        unit: line?.unit,
      });
      setDone(settlement === 'shopCredit'
        ? 'Recorded. ' + inr(credit) + ' is now credit with ' + bill.vendorName + '.'
        : 'Recorded. What you owe ' + bill.vendorName + ' came down by ' + inr(value) + '.');
      setTimeout(onClose, 1600);
    } catch (err) {
      // The real reason, on screen.
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const field = 'mt-1 block w-full border border-gray-300 rounded p-2';

  return (
    <SheetFrame size="md" panelClassName="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Undo2 className="w-5 h-5 text-navy-700" /> Send material back
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          {bill.vendorName} · bill {inr(bill.amount)} · paid {inr(bill.paidAmount || 0)} · still to pay {inr(outstanding)}
        </p>

        {done ? (
          <div className="bg-green-50 border border-green-200 text-green-900 rounded p-3 text-sm">{done}</div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700">Day it went back</label>
                <input type="date" required value={date} onChange={e => setDate(e.target.value)} className={field} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Value of what went back (₹)</label>
                <input type="number" min="1" required value={amount} onChange={e => setAmount(e.target.value ? Number(e.target.value) : '')} className={field} />
              </div>
            </div>

            {returnable.length > 0 && (
              <div className="grid grid-cols-2 gap-3" data-testid="return-what">
                <div>
                  <label className="block text-sm font-medium text-gray-700">What went back <span className="text-red-500">*</span></label>
                  <select
                    value={lineId}
                    onChange={e => {
                      setLineId(e.target.value);
                      setQtyBack('');
                    }}
                    className={field}
                  >
                    <option value="">-- Choose --</option>
                    {returnable.map(li => (
                      <option key={li.id} value={li.id}>{li.description} ({li.quantity} {li.unit || ''} on the bill)</option>
                    ))}
                    <option value={MONEY_ONLY}>Nothing went back (price correction / damaged)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">How much{line?.unit ? ' (' + line.unit + ')' : ''}</label>
                  <input
                    type="number" min="0" step="any" disabled={!line}
                    value={qtyBack}
                    onChange={e => {
                      const q = e.target.value ? Number(e.target.value) : '';
                      setQtyBack(q);
                      // The value follows the quantity at the bill's own rate; it stays editable.
                      if (line && q !== '') setAmount(Math.round(Number(q) * (Number(line.rate) || 0)));
                    }}
                    className={field + (line ? '' : ' bg-gray-50')}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700">Why</label>
              <input
                type="text"
                required
                value={reason}
                onChange={e => setReason(e.target.value)}
                className={field}
                placeholder="e.g. 8 bags extra, tiles damaged, wrong size"
              />
            </div>

            {/* What will actually happen to the money - said before saving. */}
            {value > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded p-3 text-sm space-y-1">
                {offBill > 0 && (
                  <div>What you owe {bill.vendorName} comes down by <strong>{inr(offBill)}</strong>.</div>
                )}
                {credit > 0 && (
                  <div>
                    {bill.vendorName} keeps <strong>{inr(credit)}</strong> as credit for your next purchase
                    {offBill > 0 ? ' (that part was already paid).' : ' — this bill is already paid.'}
                  </div>
                )}
                <div className="text-xs text-gray-500">
                  The site&rsquo;s material cost drops by {inr(value)}, dated {format(new Date(date), 'dd MMM yyyy')}.
                </div>
              </div>
            )}

            {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={busy} className="px-4 py-2 bg-navy-600 text-white rounded hover:bg-navy-700 disabled:opacity-50 inline-flex items-center gap-2">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Record the return
              </button>
            </div>
          </form>
        )}
    </SheetFrame>
  );
}
