import { payState, rupees } from '../lib/labourFormat';

/** Paid / Unpaid / "₹300 due" for one day or one man. */
export function PayPill({ amount, unpaid }: { amount: number; unpaid: number }) {
  const s = payState(amount, unpaid);
  if (s === 'none') return <span className="text-xs text-gray-400">—</span>;
  const cls = s === 'paid'
    ? 'bg-green-50 text-green-700 border-green-200'
    : s === 'unpaid'
      ? 'bg-orange-50 text-orange-700 border-orange-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';
  const text = s === 'paid' ? 'Paid' : s === 'unpaid' ? 'Unpaid' : rupees(unpaid) + ' due';
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>{text}</span>;
}
