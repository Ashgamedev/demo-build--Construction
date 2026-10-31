/**
 * What a customer still owed on a site at the moment one payment was taken.
 *
 * ⚠ THE BUG THIS EXISTS TO STOP (found 24 Sep 2026, JVJ):
 * Ported into M P Industries 13 Oct 2026 (it had the same bug).
 * Re-printing a receipt computed the balance as `agreedValue - thisPayment`, which
 * silently ignores every earlier payment. On a ₹8,00,000 site with ₹3,00,000 already
 * paid, a ₹1,50,000 receipt printed "Balance remaining ₹6,50,000" instead of
 * ₹3,50,000 — a customer handed that receipt is being told he owes ₹3,00,000 he has
 * already paid. The receipt created at the till was right; only the re-print was wrong,
 * so the two copies of one receipt disagreed.
 *
 * The receipt document stores the balance as it stood when it was issued, and that
 * stored figure always wins — it is what the customer's copy says. This is the
 * fallback for a payment that has no receipt (older records, and seeded data).
 */
import { CustomerPayment, Project } from '../types';

/**
 * Milliseconds from whatever a record actually carries.
 *
 * `createdAt` is written with serverTimestamp(), so a record that came back from
 * Firestore holds a Timestamp OBJECT, while seeded and older records hold a plain
 * number. Comparing the two directly is not just imprecise, it is wrong in a way
 * that looks fine: a Timestamp's valueOf() is a seconds-based STRING, so
 * `timestamp <= millis` compares ~1.79e9 against ~1.79e12 and is always true -
 * which made a later payment count towards an earlier receipt's balance.
 */
function millis(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value && typeof (value as { seconds?: number }).seconds === 'number') {
    return (value as { seconds: number }).seconds * 1000;
  }
  return 0;
}

/**
 * Balance on `project` counting every payment up to and including `payment`.
 * Voided payments never count - that money was taken back.
 */
export function balanceAsAt(
  project: Pick<Project, 'agreedValue'>,
  payments: CustomerPayment[],
  payment: CustomerPayment
): number {
  const cutoff = millis(payment.createdAt) || millis(payment.date);
  const paid = payments
    .filter((p) => {
      if (p.projectId !== payment.projectId) return false;
      if ((p as { isVoided?: boolean }).isVoided || p.voided) return false;
      if (p.id === payment.id) return true;
      return (millis(p.createdAt) || millis(p.date)) <= cutoff;
    })
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  return (project.agreedValue || 0) - paid;
}
