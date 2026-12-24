/**
 * The customer's bill as a PDF, on the same letterhead as the receipt (utils/pdfGenerator.ts).
 * Built from ONE frozen version, so an old version prints exactly as it did the day it was sent.
 *
 * It is titled TAX INVOICE only when the bill has GST and the company's GSTIN is set - a
 * business without one must not issue a tax invoice (the rule in Galaxy and MKR).
 * Everything goes through pdfSafe(): the PDF fonts have no ₹, long dash or true minus.
 */
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { BRAND_LOGO_DATA_URI, BRAND_LOGO_W, BRAND_LOGO_H } from '../lib/brandLogo';
import { DEFAULT_COMPANY_NAME } from '../lib/companyDefaults';
import { allLumpSum, pdfSafe } from '../lib/customerBill';
import type { CustomerBillVersion } from '../types';

const NAVY: [number, number, number] = [18, 50, 79];
const BLUE: [number, number, number] = [29, 93, 147];
const AMBER: [number, number, number] = [242, 163, 58];
const INK: [number, number, number] = [33, 37, 41];
const MUTED: [number, number, number] = [110, 118, 130];
const PALE: [number, number, number] = [241, 245, 250];

const L = 14;
const R = 196;

const rs = (n: number) => {
  const whole = Number.isInteger(n);
  const figure = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '- ' : ''}Rs. ${figure}`;
};

/** `Thiran-Builders-and-Developers-Bill-TB-B-26-27-0003.pdf`, `-Rev2` from the second version. */
export function customerBillFileName(v: CustomerBillVersion, number: string): string {
  const slug = (t: string) => t.replace(/&/g, ' and ').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${slug(v.company.name || DEFAULT_COMPANY_NAME)}-Bill-${slug(number)}${v.version > 1 ? `-Rev${v.version}` : ''}.pdf`;
}

/** The line that goes with the file on WhatsApp. */
export function customerBillShareText(v: CustomerBillVersion, number: string): string {
  return `Dear ${v.customer.name}, please find bill ${number} for ${v.title} (${v.site.title}): ₹${v.total.toLocaleString('en-IN')}. - ${v.company.name}`;
}

export function generateCustomerBillPDF(v: CustomerBillVersion, number: string, cancelled = false): Blob {
  const doc = new jsPDF();
  const t = (s: string) => pdfSafe(s);
  const withGst = v.gstMode !== 'none';
  const gstin = v.company.gstNumber?.trim();
  const heading = withGst && gstin ? 'TAX INVOICE' : 'BILL';

  // ---- Letterhead ---------------------------------------------------------
  const logoW = 26;
  const logoH = (logoW * BRAND_LOGO_H) / BRAND_LOGO_W;
  const textX = L + logoW + 6;
  try {
    doc.addImage(BRAND_LOGO_DATA_URI, 'PNG', L, 12, logoW, logoH);
  } catch (e) {
    // A missing logo must never stop a customer getting his bill.
    console.error('The bill was made without the logo:', e);
  }
  doc.setFont('helvetica', 'bold');
  const name = t(v.company.name.trim().toUpperCase());
  const nameMax = R - 48 - textX; // room for the number on the right
  let size = 16;
  doc.setFontSize(size);
  while (size > 12 && doc.getTextWidth(name) > nameMax) { size -= 0.5; doc.setFontSize(size); }
  const nameLines: string[] = doc.splitTextToSize(name, nameMax).slice(0, 2);
  doc.setTextColor(...NAVY);
  nameLines.forEach((line, i) => doc.text(line, textX, 19 + i * size * 0.42));
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  let y = 25 + (nameLines.length - 1) * size * 0.42;
  const put = (line: string) => { doc.text(t(line), textX, y); y += 4.2; };
  v.company.address.split('\n').filter((x) => x.trim()).forEach(put);
  const contact = [v.company.mobileNumbers?.trim() ? `Phone: ${v.company.mobileNumbers.trim()}` : '', v.company.email?.trim() || '']
    .filter(Boolean).join('   ');
  if (contact) put(contact);
  if (gstin) put(`GSTIN: ${gstin}`);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...BLUE);
  doc.text(heading, R, 19, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text(`No: ${number}`, R, 26, { align: 'right' });
  doc.setTextColor(...MUTED);
  doc.text(`Date: ${format(v.date, 'dd/MM/yyyy')}`, R, 31, { align: 'right' });
  if (v.version > 1) doc.text(`Revision ${v.version}`, R, 36, { align: 'right' });

  const ruleY = Math.max(y + 3, logoH + 14, 40);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(L, ruleY, R, ruleY);
  doc.setDrawColor(...AMBER);
  doc.setLineWidth(1.6);
  doc.line(L, ruleY, 52, ruleY);

  // ---- Who it is for ------------------------------------------------------
  const top = ruleY + 10;
  const block = (label: string, title: string, lines: string[], x: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(label, x, top);
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    const head: string[] = doc.splitTextToSize(t(title), 86);
    doc.text(head, x, top + 6.5);
    let at = top + 6.5 + head.length * 4.8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    for (const line of lines.filter((s) => s.trim())) {
      const wrapped: string[] = doc.splitTextToSize(t(line), 86);
      doc.text(wrapped, x, at);
      at += wrapped.length * 4.4;
    }
    return at;
  };
  const under = Math.max(
    block('BILL TO', v.customer.name, [v.customer.address, v.customer.phone ? `Phone: ${v.customer.phone}` : ''], L),
    block('SITE', v.site.title, [v.site.address], 110),
  );

  // ---- The work -----------------------------------------------------------
  const lump = allLumpSum(v.lines);
  const right = { halign: 'right' as const };
  autoTable(doc, {
    startY: under + 5,
    head: [lump ? ['No', 'Description', 'Amount'] : ['No', 'Description', 'Quantity', 'Rate', 'Amount']],
    body: v.lines.map((l, i) => {
      const amount = rs(l.amount);
      return lump
        ? [String(i + 1), t(l.description), amount]
        : [String(i + 1), t(l.description), t(`${l.quantity.toLocaleString('en-IN')} ${l.unit}`.trim()), rs(l.rate), amount];
    }),
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: 255 },
    bodyStyles: { textColor: INK, fontSize: 9.5, cellPadding: 2.6 },
    columnStyles: lump
      ? { 0: { cellWidth: 11 }, 2: { cellWidth: 38, ...right } }
      : { 0: { cellWidth: 11 }, 2: { cellWidth: 27, ...right }, 3: { cellWidth: 29, ...right }, 4: { cellWidth: 34, ...right } },
    didParseCell: (d) => { if (d.section === 'head' && d.column.index >= 2) d.cell.styles.halign = 'right'; },
    margin: { left: L, right: 210 - R, bottom: 20 },
  });
  let at = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  // The totals, the words and the signature stay together on one page.
  const notes: string[] = v.notes.trim() ? doc.splitTextToSize(t(v.notes.trim()), 176) : [];
  if (at + 62 + notes.length * 4.4 > 280) { doc.addPage(); at = 22; }

  // ---- Totals -------------------------------------------------------------
  const row = (label: string, value: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    doc.text(label, 118, at);
    doc.setTextColor(...INK);
    doc.text(value, R - 4, at, { align: 'right' });
    at += 5.6;
  };
  if (withGst) {
    // The work is in Tamil Nadu, so GST is half central, half state. The second half takes
    // the odd paisa: the two always add up to the GST on the bill.
    const half = Math.round(v.gst * 50) / 100;
    const inside = v.gstMode === 'included' ? ' (included)' : '';
    row(v.gstMode === 'included' ? 'Value before GST' : 'Total of the work', rs(v.taxable));
    row(`CGST ${v.gstRate / 2}%${inside}`, rs(half));
    row(`SGST ${v.gstRate / 2}%${inside}`, rs(Math.round((v.gst - half) * 100) / 100));
  }
  if (v.roundOff) row('Round off', rs(v.roundOff));
  if (withGst || v.roundOff) at += 1;
  doc.setFillColor(...PALE);
  doc.rect(114, at - 5, R - 114, 11, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...NAVY);
  doc.text('Bill total', 118, at + 2);
  doc.text(rs(v.total), R - 4, at + 2, { align: 'right' });
  at += 14;

  if (notes.length) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('NOTES', L, at);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK);
    doc.text(notes, L, at + 5);
    at += 5 + notes.length * 4.4;
  }

  doc.setDrawColor(...MUTED);
  doc.setLineWidth(0.3);
  doc.line(136, at + 20, R, at + 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(doc.splitTextToSize(t(`For ${v.company.name}`), 60), 166, at + 25, { align: 'center' });

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    if (cancelled) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(54);
      doc.setTextColor(236, 200, 196);
      doc.text('CANCELLED', 105, 170, { align: 'center', angle: 30 });
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(pages > 1 ? `Bill ${number} - page ${p} of ${pages}` : 'This is a computer-generated bill.', 105, 288, { align: 'center' });
  }
  return doc.output('blob');
}
