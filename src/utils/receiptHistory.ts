/**
 * WHAT A RECEIPT SHOWS ABOUT EARLIER PAYMENTS — Ashwath, 19 Nov 2026:
 *
 *   "in receipts for any client ... there should not be the total agreed amount or
 *   the total allocated amount. The project value should not be shown in the
 *   receipts. That's a must. Instead, we can show the payment that's received this
 *   time and the payments that were received the last time and the previous time
 *   before that."
 *
 * So the receipt carries NOTHING about the contract - no contract value and no
 * balance remaining (a balance lets the customer work the contract value out; he
 * chose to drop it too). It shows this payment, the two payments before it, a
 * one-line total for any older ones, and the total received so far.
 *
 * "Before" means earlier on the SAME site, in the order they were received: by
 * date, then by when they were recorded. Deleted (voided) payments never appear.
 * Pure: `npm run test:receipt` proves it.
 */
import type { CustomerPayment } from '../types';

/**
 * `createdAt` is a Firestore Timestamp OBJECT on records read back from the
 * database and a plain number on seeded/older ones. A Timestamp compared with `<`
 * compares a seconds-based string - always wrong (checklist F6) - so normalise.
 */
export function millis(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value && typeof (value as { seconds?: number }).seconds === 'number') {
    return (value as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export interface EarlierPayment {
  id: string;
  date: number;
  amount: number;
  paymentMode?: string;
  receiptId?: string;
  receiptNumber?: string;
}

export interface ReceiptHistory {
  /** The payments shown by name: the last one before this, then the one before that. */
  shown: EarlierPayment[];
  /** Older payments than those, as one line - how many, and how much. */
  olderCount: number;
  olderTotal: number;
  /** Every live payment on the site up to and including this one. */
  totalReceived: number;
}

const order = (p: CustomerPayment) => [p.date || 0, millis(p.createdAt), p.id] as const;
function before(a: CustomerPayment, b: CustomerPayment): boolean {
  const x = order(a);
  const y = order(b);
  if (x[0] !== y[0]) return x[0] < y[0];
  if (x[1] !== y[1]) return x[1] < y[1];
  return x[2] < y[2];
}

export function receiptHistory(payment: CustomerPayment, payments: CustomerPayment[], show = 2): ReceiptHistory {
  const earlier = payments
    .filter((p) => p.projectId === payment.projectId && p.id !== payment.id && !p.voided && (p.amount || 0) > 0)
    .filter((p) => before(p, payment))
    .sort((a, b) => (before(a, b) ? 1 : -1)); // most recent first
  const shown = earlier.slice(0, show).map((p) => ({
    id: p.id, date: p.date, amount: p.amount, paymentMode: p.paymentMode,
    receiptId: p.receiptId, receiptNumber: (p as { receiptNumber?: string }).receiptNumber,
  }));
  const older = earlier.slice(show);
  const sum = (list: CustomerPayment[]) => list.reduce((s, p) => s + (p.amount || 0), 0);
  return {
    shown,
    olderCount: older.length,
    olderTotal: sum(older),
    totalReceived: sum(earlier) + (payment.voided ? 0 : payment.amount || 0),
  };
}
