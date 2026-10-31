// Named export: correct in the browser AND in Node (scripts/make-pdf-samples.cjs).
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CompanySettings, Project, Customer, CustomerPayment } from '../types';
import { DEFAULT_COMPANY_NAME } from '../lib/companyDefaults';

/**
 * The receipt's file name, as the customer sees it in WhatsApp:
 * `M-P-Industries-Receipt-MP-R-2026-0007.pdf`. Business first, hyphens only,
 * never a database record id (checklist P10, naming rule in Client projects/CLAUDE.md).
 */
export function receiptFileName(companyName: string | undefined, receiptNumber: string | undefined, date: number): string {
  const slug = (v: string) => v.replace(/&/g, ' and ').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const business = slug(companyName?.trim() || DEFAULT_COMPANY_NAME);
  const ref = receiptNumber?.trim() ? slug(receiptNumber) : new Date(date).toISOString().slice(0, 10);
  return `${business}-Receipt-${ref}.pdf`;
}

export function generateReceiptPDF(
  company: CompanySettings,
  customer: Customer,
  project: Project,
  payment: CustomerPayment,
  newBalance: number,
  /** The printed receipt number, e.g. "MP/R/2026/0007". Falls back to the record's
   *  id only when the caller could not look it up - a receipt always carries a reference. */
  receiptNumber?: string
): Blob {
  const doc = new jsPDF();

  // Company Header
  doc.setFontSize(20);
  doc.setTextColor(33, 37, 41);
  doc.text(company.name.toUpperCase(), 14, 22);
  
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  const addressLines = (company.address || '').split('\n').filter(l => l.trim());
  addressLines.forEach((line, index) => {
    doc.text(line, 14, 30 + (index * 5));
  });
  if (company.mobileNumbers?.trim()) doc.text(`Phone: ${company.mobileNumbers.trim()}`, 14, 30 + (addressLines.length * 5));

  // Receipt Title
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text('PAYMENT RECEIPT', 140, 22);
  
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text(`Receipt No: ${receiptNumber?.trim() || payment.id.substring(0, 8).toUpperCase()}`, 140, 30);
  const dateStr = new Date(payment.date).toLocaleDateString('en-IN');
  doc.text(`Date: ${dateStr}`, 140, 35);

  doc.line(14, 45, 196, 45); // Separator

  // Received From
  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  doc.text('Received From:', 14, 55);
  doc.setFontSize(10);
  doc.text(customer.name, 14, 62);
  // Phone is optional on a customer (many have none) - never print "Phone: undefined".
  let custY = 67;
  if (customer.phone?.trim()) { doc.text(`Phone: ${customer.phone.trim()}`, 14, custY); custY += 5; }
  if (customer.email) doc.text(`Email: ${customer.email}`, 14, custY);

  // Towards Project
  doc.setFontSize(11);
  doc.text('Towards Site:', 100, 55);
  doc.setFontSize(10);
  doc.text(project.title, 100, 62);
  if (project.siteAddress) doc.text(doc.splitTextToSize(project.siteAddress, 96), 100, 67);

  // Payment Details Table
  // When the payment has allocations, each is its own row and the payment mode
  // sits in the last column of the totals band. When it's a single flat
  // payment (no breakdown), the legacy single-row form is used.
  const PURPOSE_LABEL: Record<string, string> = {
    milestone: 'Scheduled instalment',
    advance: 'Advance',
    variation: 'Variation / addition',
    general: 'General collection',
    other: 'Other',
  };
  const allocations = payment.allocations || [];
  if (allocations.length > 0) {
    autoTable(doc, {
      startY: 85,
      head: [['Purpose', 'Details', 'Amount']],
      body: [
        ...allocations.map(a => {
          const purpose = PURPOSE_LABEL[a.purpose] || a.purpose;
          const details = [a.description || ''].filter(Boolean).join(' - ') || '-';
          return [purpose, details, `Rs. ${a.amount.toLocaleString('en-IN')}`];
        }),
        [
          { content: `Total  -  ${payment.paymentMode.toUpperCase()}`, colSpan: 2, styles: { fontStyle: 'bold' } } as any,
          { content: `Rs. ${payment.amount.toLocaleString('en-IN')}`, styles: { fontStyle: 'bold' } } as any,
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: [41, 128, 185] },
    });
  } else {
    autoTable(doc, {
      startY: 85,
      head: [['Description', 'Payment Mode', 'Amount']],
      body: [
        [`Payment towards ${project.title}`, payment.paymentMode.toUpperCase(), `Rs. ${payment.amount.toLocaleString('en-IN')}`]
      ],
      theme: 'grid',
      headStyles: { fillColor: [41, 128, 185] },
    });
  }

  const finalY = (doc as any).lastAutoTable.finalY + 10;

  // Balance Details
  doc.setFontSize(10);
  doc.text(`Total Contract Value: Rs. ${(project.agreedValue || 0).toLocaleString('en-IN')}`, 14, finalY);
  doc.text(`Remaining Balance: Rs. ${newBalance.toLocaleString('en-IN')}`, 14, finalY + 6);

  // Footer / Signature
  doc.text(`For ${company.name || DEFAULT_COMPANY_NAME}`, 168, finalY + 25, { align: 'center' });
  doc.line(140, finalY + 20, 196, finalY + 20); // Signature line

  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text('This is a computer-generated receipt.', 105, 280, { align: 'center' });

  return doc.output('blob');
}
