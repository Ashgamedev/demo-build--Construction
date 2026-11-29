/**
 * CORRECT A RECORDED INCOME — Ashwath, 19 Nov 2026: "there should be an option to
 * edit the received income as well and the receipts as well."
 *
 * Amount, date, how it was paid, and the note. The receipt keeps its number and
 * re-prints with the corrected figures; what it said before is kept on the record
 * (`editHistory`) with who changed it. A payment split across several purposes
 * has each line corrected, and the total is their sum.
 */
import { useState } from 'react';
import { format } from 'date-fns';
import { X } from 'lucide-react';
import { usePaymentStore } from '../../store/paymentStore';
import type { CustomerPayment, PaymentAllocation } from '../../types';
import { SheetFrame } from '../../ui/SheetFrame';

const MODES: CustomerPayment['paymentMode'][] = ['cash', 'UPI', 'bank transfer', 'cheque'];
const PURPOSE: Record<string, string> = {
  milestone: 'Scheduled instalment', advance: 'Advance', variation: 'Variation / addition', general: 'General collection', other: 'Other',
};

export function EditIncomeModal({ payment, onClose }: { payment: CustomerPayment; onClose: () => void }) {
  const { updatePayment } = usePaymentStore();
  const split = (payment.allocations?.length || 0) > 1;
  const [amount, setAmount] = useState(String(payment.amount));
  const [lines, setLines] = useState<PaymentAllocation[]>(payment.allocations || []);
  const [date, setDate] = useState(format(payment.date, 'yyyy-MM-dd'));
  const [mode, setMode] = useState<CustomerPayment['paymentMode']>(payment.paymentMode);
  const [notes, setNotes] = useState(payment.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = split ? lines.reduce((s, l) => s + (Number(l.amount) || 0), 0) : Number(amount) || 0;

  const save = async () => {
    setError(null);
    if (!(total > 0)) return setError('Enter the amount received.');
    setSaving(true);
    try {
      // One line (or none): the line follows the amount, as when it was recorded.
      const allocations = split
        ? lines.map((l) => ({ ...l, amount: Number(l.amount) || 0 }))
        : payment.allocations?.length === 1 ? [{ ...payment.allocations[0], amount: total }] : undefined;
      await updatePayment(payment, {
        amount: total,
        // Noon local time, so the day never slips across midnight in another timezone (F8).
        date: new Date(date + 'T12:00:00').getTime(),
        paymentMode: mode,
        notes: notes.trim() || undefined,
        allocations,
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const field = 'mt-1 w-full border border-gray-300 rounded-lg p-2.5 text-base';
  return (
    <SheetFrame size="md" panelClassName="sm:max-w-md sm:rounded-2xl p-5" onBackdrop={onClose} testid="edit-income">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-900">Edit income</h2>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-4">
          {split ? (
            <div>
              <div className="text-sm font-medium text-gray-700">Amounts</div>
              <div className="mt-1 space-y-2">
                {lines.map((l, i) => (
                  <label key={l.id} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-gray-700">{PURPOSE[l.purpose] || l.purpose}{l.description ? ' — ' + l.description : ''}</span>
                    <input type="number" inputMode="numeric" value={l.amount}
                      onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) } : x)))}
                      className="w-32 border border-gray-300 rounded-lg p-2 text-right text-base" />
                  </label>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-sm font-semibold"><span>Total</span><span>₹{total.toLocaleString('en-IN')}</span></div>
            </div>
          ) : (
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Amount received (₹)</span>
              <input type="number" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} data-testid="edit-income-amount" />
            </label>
          )}
          <label className="block">
            <span className="text-sm font-medium text-gray-700">Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          </label>
          <div>
            <span className="text-sm font-medium text-gray-700">Paid by</span>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {MODES.map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)}
                  className={`rounded-lg border p-2 text-sm capitalize ${mode === m ? 'border-navy-600 bg-navy-50 font-semibold text-navy-800' : 'border-gray-300 text-gray-700'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="text-sm font-medium text-gray-700">Note (optional)</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={field} />
          </label>
          <p className="text-sm text-gray-600">The receipt keeps its number and prints the corrected figures.</p>
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2" data-testid="edit-income-error">{error}</p>}
          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 py-2.5 border rounded-lg text-gray-700">Cancel</button>
            <button onClick={save} disabled={saving} className="flex-1 py-2.5 bg-navy-600 text-white rounded-lg font-medium disabled:opacity-50" data-testid="edit-income-save">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
    </SheetFrame>
  );
}
