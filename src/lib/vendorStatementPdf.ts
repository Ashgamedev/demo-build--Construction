/**
 * A SHOP'S STATEMENT AS A PRINTOUT — the page taken to the shop.
 *
 * Every shop keeps its own book. The argument at the counter is always the same:
 * "you say five lakhs, I say four-twenty." This is the page that settles it —
 * every bill and every payment in date order, with the balance after each line,
 * on the company's own letterhead.
 *
 * Portrait, not landscape: six columns fit comfortably, and a statement is
 * something that gets filed.
 */
// Named export: correct in the browser AND in Node, where a script that renders
// the PDF to look at it would otherwise die (UPGRADES.md, jsPDF v4 note).
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { StatementRow, VendorTotals } from './vendorLedger';

const inr = (n: number) => 'Rs. ' + n.toLocaleString('en-IN');

// M P Industries' own blues (tailwind.config.js brand-900 / brand-500). Ported
// from JB Builders 13 Oct 2026 - its logo and red were JB's, not this company's.
const NAVY: [number, number, number] = [26, 60, 84];
const RED: [number, number, number] = [36, 108, 164];

export function buildVendorStatementPdf(params: {
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  vendorName: string;
  vendorPhone?: string;
  rangeLabel: string;
  siteLabel: string;
  rows: StatementRow[];
  openingBalance: number;
  closingBalance: number;
  totals: VendorTotals;
}): jsPDF {
  const {
    companyName, companyAddress, companyPhone, vendorName, vendorPhone,
    rangeLabel, siteLabel, rows, openingBalance, closingBalance, totals,
  } = params;

  const doc = new jsPDF();
  const PAGE_W = doc.internal.pageSize.getWidth();
  const PAGE_H = doc.internal.pageSize.getHeight();
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  // ---- Letterhead --------------------------------------------------------
  // No logo yet (checklist I8 - the client's logo is still to be supplied), so
  // the name carries the letterhead on its own.
  const X = 14;
  doc.setFontSize(15);
  doc.setTextColor(...NAVY);
  doc.text(companyName.toUpperCase(), X, 17);
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 110);
  const contactLine = [
    (companyAddress || '').split('\n').map(l => l.trim()).filter(Boolean).join(', '),
    companyPhone?.trim() ? 'Ph: ' + companyPhone.trim() : '',
  ].filter(Boolean).join('   ');
  if (contactLine) doc.text(doc.splitTextToSize(contactLine, PAGE_W - 28)[0], X, 22.5);

  doc.setDrawColor(...RED);
  doc.setLineWidth(0.8);
  doc.line(14, 31, PAGE_W - 14, 31);

  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('Account statement - ' + vendorName, 14, 39);
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 110);
  doc.text(
    rangeLabel + '   -   ' + siteLabel + (vendorPhone ? '   -   ' + vendorPhone : ''),
    14, 44.5,
  );

  // ---- The three figures the owner checks first --------------------------
  const boxW = (PAGE_W - 28 - 8) / 3;
  const boxes: [string, string, [number, number, number]][] = [
    ['Total billed', inr(totals.billed), [240, 240, 244]],
    ['Paid', inr(totals.paid), [232, 245, 233]],
    ['Still to pay', inr(totals.outstanding), totals.outstanding > 0 ? [253, 237, 226] : [232, 245, 233]],
  ];
  boxes.forEach(([label, value, fill], i) => {
    const x = 14 + i * (boxW + 4);
    doc.setFillColor(...fill);
    doc.roundedRect(x, 49, boxW, 16, 1.5, 1.5, 'F');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 110, 110);
    doc.text(label.toUpperCase(), x + 3, 54.5);
    doc.setFontSize(11);
    doc.setTextColor(33, 37, 41);
    doc.text(value, x + 3, 61);
  });

  // ---- The statement -----------------------------------------------------
  const body: (string | { content: string; colSpan?: number; styles?: object })[][] = [];
  if (openingBalance !== 0) {
    body.push([
      { content: 'Owed before this period', colSpan: 5, styles: { fontStyle: 'italic', textColor: [110, 110, 110] } },
      { content: inr(openingBalance), styles: { fontStyle: 'bold' } },
    ]);
  }
  for (const r of rows) {
    body.push([
      format(r.date, 'dd MMM yyyy'),
      r.description + (r.kind === 'bill' && r.status === 'Paid' ? '  (closed)' : ''),
      r.siteName,
      r.charged ? inr(r.charged) : '-',
      r.paid ? inr(r.paid) : '-',
      inr(r.runningBalance),
    ]);
  }

  autoTable(doc, {
    startY: 70,
    head: [['Date', 'What', 'Site', 'Billed', 'Paid', 'Balance']],
    body: body as never,
    foot: [[
      { content: 'Still to pay ' + vendorName, colSpan: 3, styles: { halign: 'right' as const } },
      inr(totals.billed), inr(totals.paid), inr(closingBalance),
    ]] as never,
    // A long account runs over pages; the closing figure belongs on the last one.
    showFoot: 'lastPage',
    theme: 'grid',
    headStyles: { fillColor: NAVY, fontSize: 8.5 },
    footStyles: { fillColor: [225, 225, 235], textColor: 20, fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 1.8, lineColor: [215, 215, 220] },
    columnStyles: {
      0: { cellWidth: 21 },
      2: { cellWidth: 34, fontSize: 7.2, textColor: [110, 110, 110] },
      3: { halign: 'right', cellWidth: 24 },
      4: { halign: 'right', cellWidth: 24 },
      5: { halign: 'right', cellWidth: 26, fontStyle: 'bold' },
    },
    // A payment line is tinted, so the eye finds the money going out.
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const offset = openingBalance !== 0 ? 1 : 0;
      const row = rows[data.row.index - offset];
      if (row && row.kind === 'payment') data.cell.styles.fillColor = [240, 250, 242];
    },
    margin: { left: 14, right: 14, top: 14, bottom: 18 },
  });

  let y = lastY() + 8;
  if (y > PAGE_H - 30) { doc.addPage(); y = 20; }
  doc.setFontSize(9);
  doc.setTextColor(33, 37, 41);
  doc.text(
    'Balance owed to ' + vendorName + ': ' + inr(closingBalance),
    14, y,
  );

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(150, 150, 150);
    doc.text(
      'Balance is what we owed this shop after each line. A payment may cover several bills, '
      + 'oldest first.',
      14, PAGE_H - 9,
    );
    doc.text(String(p) + ' / ' + String(pages), PAGE_W - 14, PAGE_H - 9, { align: 'right' });
  }

  return doc;
}

/** So two shops' statements never overwrite each other in the downloads folder. */
export function vendorStatementPdfName(companyName: string, vendorName: string): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return clean(companyName) + '-Statement-' + clean(vendorName)
    + '-' + format(new Date(), 'yyyy-MM-dd') + '.pdf';
}
