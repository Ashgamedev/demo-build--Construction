/**
 * PAY A SHOP ONE AMOUNT — the way the owner actually pays.
 *
 * Ashwath, 30 Sep 2026: "they have to manually click on each of the bills and
 * reduce it one by one. Usually they are not used to doing it like that. They
 * say: for this vendor we need to pay X, so I'm going to give them Y."
 *
 * So: one amount in, and the system works it down the bills from the oldest,
 * filling each to the top before moving on. The split is shown BEFORE anything
 * is saved — which bill comes down by how much, and what is left on it — because
 * an automatic allocation the owner cannot see is worse than doing it by hand.
 *
 * The per-bill "Pay" button is still there for the other case: when the shop
 * says this money is for that particular bill.
 */
import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { X, Loader2, IndianRupee, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useBillStore } from '../../store/billStore';
import { useProjectStore } from '../../store/projectStore';
import { allocatePayment, openBills } from '../../lib/vendorLedger';
import { Vendor } from '../../types';

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

interface Props {
  vendor: Pick<Vendor, 'id' | 'name'>;
  onClose: () => void;
  onDone?: () => void;
}

export function PayShopModal({ vendor, onClose, onDone }: Props) {
  const { bills, payVendorBulk } = useBillStore();
  const { projects } = useProjectStore();

  const open = useMemo(
    () => openBills(bills, vendor.id, vendor.name),
    [bills, vendor.id, vendor.name],
  );
  const outstanding = open.reduce((s, o) => s + o.balance, 0);

  const [amount, setAmount] = useState(String(outstanding));
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [paymentMode, setPaymentMode] = useState('bank transfer');
  const [paidBy, setPaidBy] = useState('Company bank');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entered = Number(amount) || 0;
  const result = useMemo(() => allocatePayment(open, entered), [open, entered]);
  const tooMuch = result.leftOver > 0 && entered > 0;

  const siteTitle = (id?: string) =>
    (id && projects.find(p => p.id === id)?.title) || 'No site';

  const save = async () => {
    setError(null);
    if (entered <= 0) return setError('Enter how much is being paid.');
    if (tooMuch) {
      return setError(
        'That is ' + inr(result.leftOver) + ' more than ' + vendor.name + ' is owed. '
        + 'They are owed ' + inr(outstanding) + ' in total. Lower the amount, or add the new bill first.',
      );
    }
    setSaving(true);
    try {
      await payVendorBulk({
        vendorId: vendor.id,
        vendorName: vendor.name,
        allocations: result.allocations,
        date: new Date(date + 'T00:00:00').getTime(),
        paymentMode,
        paidBy,
        referenceNumber: reference || undefined,
        notes: notes || undefined,
      });
      onDone?.();
      onClose();
    } catch (e) {
      // Never swallow the real reason - it is the only thing that can be sent on.
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  const field = 'mt-1 w-full border border-gray-300 rounded-md p-2 text-sm';

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start sm:items-center justify-center p-3 z-50 overflow-y-auto">
      <div className="bg-white rounded-lg w-full max-w-3xl shadow-xl my-4">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Pay {vendor.name}</h2>
            <p className="text-xs text-gray-500">
              One amount — it comes off the oldest bills first
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm text-gray-700">
            They are owed <strong className="text-gray-900">{inr(outstanding)}</strong>
            {' '}across {open.length} {open.length === 1 ? 'bill' : 'bills'}
          </span>
          {outstanding > 0 && (
            <button
              type="button"
              onClick={() => setAmount(String(outstanding))}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Pay it all
            </button>
          )}
        </div>

        {open.length === 0 ? (
          <div className="p-8 text-center text-gray-500 flex flex-col items-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-green-600" />
            Nothing is outstanding with {vendor.name}.
          </div>
        ) : (
          <div className="p-4 space-y-4">
            {error && (
              <div className="p-3 bg-red-50 text-red-700 text-sm rounded-md border border-red-200 flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-gray-500">How much are you paying?</label>
                <div className="relative">
                  <IndianRupee className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="number" inputMode="numeric" value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className={field + ' pl-7 text-lg font-semibold'}
                    autoFocus
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500">Date</label>
                <input type="date" value={date} onChange={e => setDate(e.target.value)} className={field} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500">How</label>
                <select value={paymentMode} onChange={e => setPaymentMode(e.target.value)} className={field}>
                  <option value="bank transfer">Bank transfer</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500">Paid from</label>
                <select value={paidBy} onChange={e => setPaidBy(e.target.value)} className={field}>
                  <option>Company bank</option>
                  <option>Company cash</option>
                  <option>Company UPI</option>
                  <option>Owner personally</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500">Reference <span className="text-gray-400">(optional)</span></label>
                <input type="text" value={reference} onChange={e => setReference(e.target.value)} className={field} placeholder="cheque / UPI no." />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500">Note <span className="text-gray-400">(optional)</span></label>
                <input type="text" value={notes} onChange={e => setNotes(e.target.value)} className={field} />
              </div>
            </div>

            {/* WHAT THIS PAYMENT DOES — shown before it is saved, never after. */}
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-gray-200 text-sm font-semibold text-gray-700">
                What this payment settles
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-[11px] uppercase tracking-wide text-gray-500 bg-white">
                    <tr className="border-b border-gray-200">
                      <th className="text-left px-3 py-1.5 font-medium">Bill</th>
                      <th className="text-right px-3 py-1.5 font-medium">Owed now</th>
                      <th className="text-right px-3 py-1.5 font-medium">This payment</th>
                      <th className="text-right px-3 py-1.5 font-medium">Left on it</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {open.map(({ bill, balance }) => {
                      const a = result.allocations.find(x => x.billId === bill.id);
                      const applied = a?.applied || 0;
                      return (
                        <tr key={bill.id} className={applied > 0 ? '' : 'opacity-45'}>
                          <td className="px-3 py-2">
                            <div className="text-gray-900">{bill.description || 'Purchase'}</div>
                            <div className="text-[11px] text-gray-500">
                              {format(bill.date, 'dd MMM yyyy')} · {siteTitle(bill.projectId)}
                              {bill.dueDate && <> · due {format(bill.dueDate, 'dd MMM')}</>}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right text-gray-700 whitespace-nowrap">{inr(balance)}</td>
                          <td className="px-3 py-2 text-right font-semibold text-gray-900 whitespace-nowrap">
                            {applied > 0 ? '− ' + inr(applied) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {a?.closes ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
                                <CheckCircle2 className="w-3.5 h-3.5" /> closed
                              </span>
                            ) : (
                              <span className="text-orange-700">{inr(a ? a.balanceAfter : balance)}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 font-semibold text-gray-900">
                    <tr>
                      <td className="px-3 py-2">
                        {result.allocations.length} of {open.length} {open.length === 1 ? 'bill' : 'bills'} touched
                        {result.allocations.filter(a => a.closes).length > 0 && (
                          <span className="font-normal text-green-700">
                            {' · '}{result.allocations.filter(a => a.closes).length} closed
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">{inr(result.outstandingBefore)}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">− {inr(result.applied)}</td>
                      <td className="px-3 py-2 text-right text-orange-700 whitespace-nowrap">{inr(result.outstandingAfter)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {tooMuch && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-sm text-amber-900 flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  That is <strong>{inr(result.leftOver)}</strong> more than {vendor.name} is owed.
                  Lower it to {inr(outstanding)}, or enter the missing bill first — the extra is
                  not recorded as money left with the shop.
                </span>
              </div>
            )}
          </div>
        )}

        <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            One payment, recorded against each bill it settles. Each site keeps its own cost.
          </p>
          <div className="flex gap-2 shrink-0">
            <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">Cancel</button>
            <button
              onClick={save}
              disabled={saving || entered <= 0 || tooMuch || result.allocations.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-md text-sm font-semibold hover:bg-green-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <IndianRupee className="w-4 h-4" />}
              Pay {inr(result.applied)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
