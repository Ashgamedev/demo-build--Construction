/**
 * ONE way to build a customer's receipt, used by every screen that prints or
 * shares one (Income list, Income detail, Record Income).
 *
 * Before 13 Oct 2026 each screen built it itself, and two of the three got the
 * balance wrong the same way: `agreedValue - thisPayment`, which ignores every
 * earlier payment (the JVJ bug, checklist F6). They also printed the record's
 * internal id instead of the JVJ/R/... number on the customer's copy.
 */
import { CompanySettings, Customer, CustomerPayment, Project } from '../types';
import { usePaymentStore } from '../store/paymentStore';
import { generateReceiptPDF, receiptFileName } from './pdfGenerator';
import { receiptHistory, type ReceiptHistory } from './receiptHistory';

export interface PreparedReceipt {
  blob: Blob;
  fileName: string;
  /** The printed number, e.g. AE/R/2026/0007. Empty for an old payment with no receipt record. */
  receiptNumber: string;
  /** Earlier payments and the total received, as printed. */
  history: ReceiptHistory;
}

/**
 * Build a receipt for a payment already saved. The site's payments are read
 * fresh from the database every time - never a screen's copy, which may not hold
 * them all (or the one just recorded) - and the earlier ones shown carry their
 * own printed receipt numbers.
 */
export async function prepareReceipt(
  settings: CompanySettings,
  customer: Customer,
  project: Project,
  payment: CustomerPayment,
): Promise<PreparedReceipt> {
  const store = usePaymentStore.getState();
  const [info, sitePayments] = await Promise.all([
    payment.receiptId ? store.getReceiptInfo(payment.receiptId) : Promise.resolve({ receiptNumber: '', remainingBalance: null }),
    store.fetchProjectPayments(payment.projectId),
  ]);
  const all = sitePayments.some((p) => p.id === payment.id) ? sitePayments : [...sitePayments, payment];
  const history = receiptHistory(payment, all);
  // The two earlier payments printed by name: their own receipt numbers.
  history.shown = await Promise.all(history.shown.map(async (p) => (
    p.receiptNumber || !p.receiptId ? p : { ...p, receiptNumber: (await store.getReceiptInfo(p.receiptId)).receiptNumber }
  )));
  const receiptNumber = (payment as { receiptNumber?: string }).receiptNumber || info.receiptNumber;
  return buildReceipt(settings, customer, project, payment, history, receiptNumber);
}

/** Build a receipt when the number and history are already known. */
export function buildReceipt(
  settings: CompanySettings,
  customer: Customer,
  project: Project,
  payment: CustomerPayment,
  history: ReceiptHistory,
  receiptNumber: string,
): PreparedReceipt {
  const blob = generateReceiptPDF(settings, customer, project, payment, history, receiptNumber);
  return { blob, fileName: receiptFileName(settings.name, receiptNumber, payment.date), receiptNumber, history };
}

/** The line that travels with the PDF on WhatsApp. */
export function receiptShareText(customerName: string, amount: number, siteTitle: string, companyName: string): string {
  return `Hello ${customerName}, thank you - we have received Rs ${amount.toLocaleString('en-IN')}/- towards ${siteTitle}. Your receipt is attached.\n- ${companyName}`;
}
