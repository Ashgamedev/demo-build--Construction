/**
 * ONE way to build a customer's receipt, used by every screen that prints or
 * shares one (Income list, Income detail, Record Income).
 *
 * Before 13 Oct 2026 each screen built it itself, and two of the three got the
 * balance wrong the same way: `agreedValue - thisPayment`, which ignores every
 * earlier payment (the JVJ bug, checklist F6). They also printed the record's
 * internal id instead of the MP/R/... number on the customer's copy.
 */
import { CompanySettings, Customer, CustomerPayment, Project } from '../types';
import { usePaymentStore } from '../store/paymentStore';
import { generateReceiptPDF, receiptFileName } from './pdfGenerator';
import { balanceAsAt } from './receiptBalance';

export interface PreparedReceipt {
  blob: Blob;
  fileName: string;
  /** The printed number, e.g. MP/R/2026/0007. Empty for an old payment with no receipt record. */
  receiptNumber: string;
  /** What the customer still owed on the site after this payment. */
  balance: number;
}

/**
 * Build a receipt for a payment already saved. The receipt record's own number
 * and balance win (that is what the customer's copy says); only a payment with
 * no receipt record falls back to counting every payment up to this one.
 */
export async function prepareReceipt(
  settings: CompanySettings,
  customer: Customer,
  project: Project,
  payment: CustomerPayment,
  allPayments: CustomerPayment[],
): Promise<PreparedReceipt> {
  const info = payment.receiptId
    ? await usePaymentStore.getState().getReceiptInfo(payment.receiptId)
    : { receiptNumber: '', remainingBalance: null };
  const balance = info.remainingBalance ?? balanceAsAt(project, allPayments, payment);
  return buildReceipt(settings, customer, project, payment, balance, info.receiptNumber);
}

/** Build a receipt when the number and balance are already known (just recorded). */
export function buildReceipt(
  settings: CompanySettings,
  customer: Customer,
  project: Project,
  payment: CustomerPayment,
  balance: number,
  receiptNumber: string,
): PreparedReceipt {
  const blob = generateReceiptPDF(settings, customer, project, payment, balance, receiptNumber);
  return { blob, fileName: receiptFileName(settings.name, receiptNumber, payment.date), receiptNumber, balance };
}

/** The line that travels with the PDF on WhatsApp. */
export function receiptShareText(customerName: string, amount: number, siteTitle: string, companyName: string): string {
  return `Hello ${customerName}, thank you - we have received Rs ${amount.toLocaleString('en-IN')}/- towards ${siteTitle}. Your receipt is attached.\n- ${companyName}`;
}
