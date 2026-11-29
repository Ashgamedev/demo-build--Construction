// Named export: correct in the browser AND in Node (UPGRADES.md, "Worth knowing before you copy either PDF").
import { jsPDF } from 'jspdf';
import { format } from 'date-fns';
import autoTable from 'jspdf-autotable';
import { CompanySettings, Project, Customer, CustomerPayment } from '../types';
import { BRAND_LOGO_DATA_URI, BRAND_LOGO_W, BRAND_LOGO_H } from '../lib/brandLogo';
import { DEFAULT_COMPANY_NAME } from '../lib/companyDefaults';
import type { ReceiptHistory } from './receiptHistory';

/**
 * The receipt's file name, as the customer sees it in WhatsApp:
 * `Alpha-Engineering-Receipt-AE-R-2026-0007.pdf`. Business first, hyphens only,
 * never a database record id (checklist P10, naming rule in Client projects/CLAUDE.md).
 * Ported from M P Industries, 23 Oct 2026.
 */
export function receiptFileName(companyName: string | undefined, receiptNumber: string | undefined, date: number): string {
  const slug = (v: string) => v.replace(/&/g, ' and ').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const business = slug(companyName?.trim() || DEFAULT_COMPANY_NAME);
  // The local day, not UTC (toISOString named an early-morning receipt after yesterday - F8).
  const ref = receiptNumber?.trim() ? slug(receiptNumber) : format(new Date(date), 'yyyy-MM-dd');
  return `${business}-Receipt-${ref}.pdf`;
}

/** The company's own colours, matching the app (tailwind.config.js). */
const NAVY: [number, number, number] = [18, 50, 79]; // #12324F, the demo logo's navy (Thiran - invented brand)
const ORANGE: [number, number, number] = [29, 93, 147]; // #1D5D93, the demo's button navy-blue; name kept from the JVJ copy
const AMBER: [number, number, number] = [242, 163, 58]; // #F2A33A, the logo's amber - the rule under the letterhead only
const INK: [number, number, number] = [33, 37, 41];
const MUTED: [number, number, number] = [110, 118, 130];

export function generateReceiptPDF(
  company: CompanySettings,
  customer: Customer,
  project: Project,
  payment: CustomerPayment,
  /** Earlier payments on this site and the total received (utils/receiptHistory.ts).
   *  NEVER the contract value or a balance - Ashwath, 19 Nov 2026. */
  history: ReceiptHistory,
  /** The printed receipt number, e.g. "AE/R/2026/0007". Falls back to the record's
   *  id when a caller has not looked it up - a receipt always carries a reference. */
  receiptNumber?: string
): Blob {
  const doc = new jsPDF();

  // ---- Letterhead -------------------------------------------------------
  // The client's real logo, left; his details beside it; the receipt's own
  // reference block on the right. Sizes are in mm (jsPDF's default unit).
  const LOGO_W = 26;
  const LOGO_H = (LOGO_W * BRAND_LOGO_H) / BRAND_LOGO_W;
  const TEXT_X = 14 + LOGO_W + 6;
  try {
    doc.addImage(BRAND_LOGO_DATA_URI, 'PNG', 14, 12, LOGO_W, LOGO_H);
  } catch {
    // A missing logo must never stop a customer getting his receipt.
  }

  // The name may never run into "PAYMENT RECEIPT" on the right (Alpha, 27 Nov 2026:
  // "ALPHA ENGINEERING CONSTRUCTION" printed over it). It gets the room left of the
  // title: 16pt if it fits, smaller down to 12pt, then two lines.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  const titleW = doc.getTextWidth('PAYMENT RECEIPT');
  const nameMaxW = 196 - titleW - 6 - TEXT_X;
  const companyName = company.name.trim().toUpperCase();
  let nameSize = 16;
  doc.setFontSize(nameSize);
  while (nameSize > 12 && doc.getTextWidth(companyName) > nameMaxW) {
    nameSize -= 0.5;
    doc.setFontSize(nameSize);
  }
  const nameLines: string[] = doc.getTextWidth(companyName) > nameMaxW
    ? doc.splitTextToSize(companyName, nameMaxW).slice(0, 2)
    : [companyName];
  doc.setTextColor(...NAVY);
  nameLines.forEach((line, i) => doc.text(line, TEXT_X, 19 + i * nameSize * 0.42));

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  let y = 25 + (nameLines.length - 1) * nameSize * 0.42;
  company.address.split('\n').filter(l => l.trim()).forEach((line) => {
    doc.text(line, TEXT_X, y);
    y += 4.2;
  });
  // Each line only when it is set: a letterhead reading "Phone:" with nothing
  // after it looks broken, and not every client is GST registered.
  const contact = [
    company.mobileNumbers?.trim() ? `Phone: ${company.mobileNumbers.trim()}` : '',
    company.email?.trim() || '',
  ].filter(Boolean).join('   ');
  if (contact) { doc.text(contact, TEXT_X, y); y += 4.2; }
  if (company.gstNumber?.trim()) {
    doc.setTextColor(...INK);
    doc.text(`GSTIN: ${company.gstNumber.trim()}`, TEXT_X, y);
    y += 4.2;
  }

  // Receipt reference block, right-aligned against the page margin.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...ORANGE);
  doc.text('PAYMENT RECEIPT', 196, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const ref = receiptNumber?.trim() || payment.id.substring(0, 8).toUpperCase();
  doc.text(`Receipt No: ${ref}`, 196, 26, { align: 'right' });
  const dateStr = new Date(payment.date).toLocaleDateString('en-IN');
  doc.text(`Date: ${dateStr}`, 196, 31, { align: 'right' });

  // A navy rule across the page with an orange lead-in, so the letterhead reads
  // as one band rather than text floating above the body.
  const ruleY = Math.max(y + 3, LOGO_H + 14);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(14, ruleY, 196, ruleY);
  doc.setDrawColor(...AMBER);
  doc.setLineWidth(1.6);
  doc.line(14, ruleY, 52, ruleY);
  doc.setLineWidth(0.2);
  doc.setDrawColor(0, 0, 0);

  // ---- Who paid, and what for -------------------------------------------
  // Both columns hang off the rule, so a longer letterhead never collides with them.
  const bodyTop = ruleY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text('RECEIVED FROM', 14, bodyTop);
  doc.text('TOWARDS SITE', 110, bodyTop);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text(customer.name, 14, bodyTop + 7);
  doc.text(project.title, 110, bodyTop + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  doc.text(`Phone: ${customer.phone}`, 14, bodyTop + 12.5);
  if (customer.email) doc.text(`Email: ${customer.email}`, 14, bodyTop + 17.5);
  doc.text(doc.splitTextToSize(project.siteAddress || '', 86), 110, bodyTop + 12.5);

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
      startY: bodyTop + 26,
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
      headStyles: { fillColor: NAVY, textColor: 255 },
    });
  } else {
    autoTable(doc, {
      startY: bodyTop + 26,
      head: [['Description', 'Payment Mode', 'Amount']],
      body: [
        [`Payment towards ${project.title}`, payment.paymentMode.toUpperCase(), `Rs. ${payment.amount.toLocaleString('en-IN')}`]
      ],
      theme: 'grid',
      headStyles: { fillColor: NAVY, textColor: 255 },
    });
  }

  let finalY = (doc as any).lastAutoTable.finalY + 8;

  // ---- Earlier payments on this site, and the total received ------------
  // Ashwath, 19 Nov 2026: no contract value and no balance on a receipt - this
  // payment, the last two before it, and the total received so far.
  const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString('en-IN')}`;
  const earlierRows: any[] = history.shown.map((p) => [
    p.receiptNumber || '-',
    new Date(p.date).toLocaleDateString('en-IN'),
    (p.paymentMode || '').toUpperCase(),
    rs(p.amount),
  ]);
  if (history.olderCount > 0) {
    earlierRows.push([
      { content: `${history.olderCount} earlier payment${history.olderCount === 1 ? '' : 's'}`, colSpan: 3 },
      rs(history.olderTotal),
    ]);
  }
  if (earlierRows.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('EARLIER PAYMENTS ON THIS SITE', 14, finalY);
    autoTable(doc, {
      startY: finalY + 2.5,
      head: [['Receipt No', 'Date', 'Mode', 'Amount']],
      body: earlierRows,
      theme: 'striped',
      headStyles: { fillColor: [234, 240, 247], textColor: INK, fontStyle: 'bold', fontSize: 8.5 },
      bodyStyles: { fontSize: 9, textColor: INK },
      columnStyles: { 3: { halign: 'right' } },
      // The Amount heading sits over its figures (columnStyles only reach the body).
      didParseCell: (data: any) => { if (data.section === 'head' && data.column.index === 3) data.cell.styles.halign = 'right'; },
      margin: { left: 14, right: 14 },
    });
    finalY = (doc as any).lastAutoTable.finalY + 8;
  }

  // The figure the customer looks for, in a tinted band.
  doc.setFillColor(241, 245, 250);
  doc.rect(14, finalY - 5, 182, 11, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text('Total received so far', 18, finalY + 2);
  doc.setTextColor(...NAVY);
  doc.text(rs(history.totalReceived), 192, finalY + 2, { align: 'right' });
  finalY += 8;

  // Signature
  doc.setDrawColor(...MUTED);
  doc.setLineWidth(0.3);
  doc.line(140, finalY + 20, 196, finalY + 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`For ${company.name}`, 168, finalY + 26, { align: 'center' });

  doc.setFontSize(8);
  doc.setTextColor(160, 165, 172);
  doc.text('This is a computer-generated receipt.', 105, 283, { align: 'center' });

  return doc.output('blob');
}
