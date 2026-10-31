/**
 * THE WEEK'S LABOUR SHEET AS A PRINTOUT — the page the office hands the owner.
 *
 * Prints the client's own layout: a column per day, the site's tag inside the
 * day's box, and the sum spelled out the way he writes it (`1,300 × 6 = 7,800`)
 * so he can check the arithmetic himself.
 *
 * LANDSCAPE, because seven days plus the money columns do not fit across a
 * portrait page without shrinking the type past reading size on paper.
 *
 * Kept out of the screen component on purpose: building the document is the part
 * that can silently come out wrong (a missing column, an unbalanced total), and a
 * plain function can be called and looked at without clicking through the app.
 *
 * Ported from JB Builders (_core/UPGRADES.md entry 2, including the round-two
 * readability fixes), minus the helper rows and team blocks M P Industries has
 * no data for (taken from Jimmy Builders' adaptation, 13 Oct 2026). The letterhead follows this project's own house style — a text heading
 * from Company Settings, as `utils/pdfGenerator.ts` already does.
 */
// jsPDF v4 is ESM: the constructor is the NAMED export. The default export is a
// namespace object, so `new (default)()` throws "not a constructor".
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { LabourSheet, LabourSheetCell, calculationWithOvertime, weekBalanceText } from './labourSheet';

const inr = (n: number) => 'Rs. ' + Math.round(n).toLocaleString('en-IN');
const num = (n: number) => Math.round(n).toLocaleString('en-IN');

/** M P Industries' own blues (tailwind.config.js brand-900 / brand-500). */
const NAVY: [number, number, number] = [26, 60, 84];
const AMBER: [number, number, number] = [36, 108, 164];

/**
 * jspdf-autotable defaults to a 40mm margin on EVERY side. Passing only left and
 * right leaves a dead band at the foot of each page and pushes the summary onto
 * a second sheet with half of the first one empty.
 */
const PAGE_MARGIN = { left: 14, right: 14, top: 14, bottom: 16 };

/** What goes inside one box of the grid. */
function boxText(cell: LabourSheetCell, showSite: boolean): string {
  if (!cell.worked && !cell.advance) return '-';
  const lines: string[] = [];
  if (cell.worked) lines.push(cell.units === 1 ? 'X' : 'X 1/2');
  // The four-letter TAG, not the name: one long site name written into every box
  // forces the day column three times wider than its figures need, and the whole
  // sheet shrinks to fit. The legend under the grid spells them out.
  if (cell.worked && showSite && cell.siteTag) lines.push(cell.siteTag);
  if (cell.worked && cell.amount > 0) lines.push(num(cell.amount));
  if (cell.overtime > 0) lines.push('ot ' + num(cell.overtime));
  if (cell.advance > 0) lines.push('adv ' + num(cell.advance));
  return lines.join('\n');
}

export function buildLabourPdf(params: {
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  siteName: string;
  /** True when the period spans more than one site, so the boxes name it. */
  showSiteInCell: boolean;
  sheet: LabourSheet;
}): jsPDF {
  const { companyName, companyAddress, companyPhone, siteName, showSiteInCell, sheet } = params;
  const doc = new jsPDF({ orientation: 'landscape' });
  const PAGE_W = doc.internal.pageSize.getWidth();
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  // ---- Letterhead --------------------------------------------------------
  doc.setFontSize(16);
  doc.setTextColor(33, 37, 41);
  doc.text(companyName.toUpperCase(), 14, 16);

  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text('Labour sheet  -  ' + siteName, 14, 22);

  doc.setFontSize(9);
  doc.setTextColor(110, 110, 110);
  doc.text(format(sheet.from, 'dd MMM yyyy') + '  to  ' + format(sheet.to, 'dd MMM yyyy'), 14, 27);
  if (companyAddress) doc.text(companyAddress.split('\n')[0], PAGE_W - 14, 16, { align: 'right' });
  if (companyPhone) doc.text(String(companyPhone), PAGE_W - 14, 21, { align: 'right' });

  doc.setDrawColor(...AMBER);
  doc.setLineWidth(0.8);
  doc.line(14, 30, PAGE_W - 14, 30);

  // ---- The grid, seven day-columns at a time -----------------------------
  // Seven is what fits across a landscape page at a size an owner can read on
  // paper. A longer range simply prints as more grids.
  const CHUNK = 7;
  const chunks: number[][] = [];
  for (let i = 0; i < sheet.days.length; i += CHUNK) {
    chunks.push(sheet.days.map((_, idx) => idx).slice(i, i + CHUNK));
  }

  let y = 35;
  chunks.forEach((idxs, ci) => {
    const head = [[
      'SL', 'NAME', 'CATEGORY',
      // A day nobody worked gets a 7mm column (below), too narrow for "11/10 SUN"
      // - it wrapped into "11/ 10 SU N". It gets "11" over "SU" instead.
      ...idxs.map((i) => sheet.days[i].worked
        ? sheet.days[i].dateLabel + '\n' + sheet.days[i].dayName
        : sheet.days[i].dateLabel.split('/')[0] + '\n' + sheet.days[i].dayName.slice(0, 2)),
      'Calculation', 'Amount',
    ]];

    const body = sheet.rows.map((r, n) => {
      const cells = idxs.map((i) => r.cells[i]);
      const amounts = cells.filter((c) => c.worked).map((c) => c.amount);
      // Overtime is part of what he is owed for these days, so it is written
      // into the sum and the amount (K2) - not left in the boxes alone.
      const ot = cells.reduce((s, c) => s + (c.overtime || 0), 0);
      return [
        String(n + 1),
        r.name,
        r.category,
        ...cells.map((c) => boxText(c, showSiteInCell)),
        calculationWithOvertime(amounts, ot),
        inr(amounts.reduce((s, a) => s + a, 0) + ot),
      ];
    });

    // How many men were on site each day - the line the owner reads first.
    const foot = [[
      { content: 'Men on site', colSpan: 3, styles: { halign: 'left' as const } },
      ...idxs.map((i) => {
        const men = sheet.rows.reduce((t, r) => t + (r.cells[i].worked ? 1 : 0), 0);
        return men ? String(men) : '-';
      }),
      '',
      // Overtime included, so this equals the rows above and the TOTAL band below.
      inr(sheet.rows.reduce(
        (t, r) => t + idxs.reduce((s, i) => s + (r.cells[i].worked ? r.cells[i].amount : 0) + (r.cells[i].overtime || 0), 0),
        0,
      )),
    ]];

    if (ci > 0) {
      doc.addPage();
      y = 16;
    }

    autoTable(doc, {
      startY: y,
      head: head as never,
      body: body as never,
      foot: foot as never,
      theme: 'grid',
      // autoTable repeats the foot on every page, so a multi-page grid showed the
      // WHOLE period's total as if it were that page's. It belongs on the last.
      showFoot: 'lastPage',
      headStyles: { fillColor: NAVY, fontSize: 8, halign: 'center', valign: 'middle' },
      footStyles: { fillColor: [228, 228, 234], textColor: 20, fontStyle: 'bold', fontSize: 8, halign: 'center' },
      styles: { fontSize: 8, cellPadding: 1.5, valign: 'top', lineColor: [215, 215, 220] },
      // A day nobody worked only ever holds a dash, so it gets a thin column and
      // the width goes to the days that carry figures. Without this, five idle
      // days in a week ate a third of the page.
      columnStyles: (() => {
        const FIXED = 8 + 32 + 22 + 34 + 24;
        const usable = PAGE_W - 28 - FIXED;
        const idle = idxs.filter((i) => !sheet.days[i].worked).length;
        const busy = idxs.length - idle;
        const IDLE_W = 7;
        const busyW = busy > 0 ? Math.max(12, (usable - idle * IDLE_W) / busy) : IDLE_W;
        const cols: Record<number, object> = {
          0: { cellWidth: 8, halign: 'center', textColor: [140, 140, 140] },
          1: { cellWidth: 32, fontStyle: 'bold' },
          2: { cellWidth: 22 },
          [3 + idxs.length]: { cellWidth: 34, fontSize: 6.8 },
          [4 + idxs.length]: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
        };
        idxs.forEach((dayIdx, n) => {
          cols[3 + n] = { cellWidth: sheet.days[dayIdx].worked ? busyW : IDLE_W };
        });
        return cols;
      })(),
      didParseCell: (data) => {
        // The compact heading of an idle day, in type small enough for 7mm.
        if (data.section === 'head') {
          const col = data.column.index;
          if (col >= 3 && col < 3 + idxs.length && !sheet.days[idxs[col - 3]].worked) {
            data.cell.styles.fontSize = 6.5;
            data.cell.styles.cellPadding = 0.6;
          }
        }
        if (data.section === 'body') {
          const col = data.column.index;
          if (col >= 3 && col < 3 + idxs.length) data.cell.styles.halign = 'center';
          // A Sunday is tinted, as it is on the client's own sheet.
          if (col >= 3 && col < 3 + idxs.length && sheet.days[idxs[col - 3]].isSunday) {
            data.cell.styles.fillColor = [253, 248, 234];
          }
        }
      },
      margin: PAGE_MARGIN,
    });
    y = lastY() + 6;
  });

  // ---- The totals band ---------------------------------------------------
  autoTable(doc, {
    startY: y,
    body: [[
      `TOTAL  -  ${sheet.totals.men} ${sheet.totals.men === 1 ? 'man' : 'men'}, ${sheet.totals.days} days`,
      'Labour ' + inr(sheet.totals.labour + sheet.totals.overtime),
      'Paid ' + inr(sheet.totals.paid),
      'Balance this week ' + weekBalanceText(sheet.totals.balance, inr),
    ]] as never,
    theme: 'grid',
    styles: { fontSize: 10, fontStyle: 'bold', fillColor: NAVY, textColor: 255, cellPadding: 3 },
    margin: PAGE_MARGIN,
  });
  y = lastY() + 6;

  // ---- The same week by line of work -------------------------------------
  if (sheet.trades.length) {
    autoTable(doc, {
      startY: y,
      head: [['CATEGORY', ...sheet.days.map((d) => d.dateLabel), 'Amount']] as never,
      body: sheet.trades.map((t) => [
        t.name,
        ...t.cells.map((c) => (c.worked ? String(c.units) : '-')),
        inr(t.amount + t.overtime),
      ]) as never,
      theme: 'grid',
      headStyles: { fillColor: [228, 228, 234], textColor: 40, fontSize: 7.5, halign: 'center' },
      styles: { fontSize: 8, cellPadding: 1.5, halign: 'center' },
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' }, [sheet.days.length + 1]: { halign: 'right' } },
      margin: PAGE_MARGIN,
    });
  }

  // ---- Footnote on EVERY page -------------------------------------------
  // The site legend printed once, in the middle of a multi-page document, is the
  // same as not printing it: the reader is on page three when he meets a tag.
  const legend = sheet.siteLegend.map((s) => s.tag + ' = ' + s.name).join('   ');
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    const H = doc.internal.pageSize.getHeight();
    doc.setFontSize(7.5);
    doc.setTextColor(120, 120, 120);
    doc.text('X = a full day   X 1/2 = a half day   adv = cash given that day   ot = overtime', 14, H - 9);
    if (legend) doc.text('Sites:  ' + legend, 14, H - 5.5);
    doc.text(`Page ${i} of ${pages}`, PAGE_W - 14, H - 5.5, { align: 'right' });
  }

  return doc;
}

/** `M-P-Industries-Labour-2026-09-14-to-2026-09-20.pdf` — named so two are never confused. */
export function labourPdfName(companyName: string, from: number, to: number): string {
  const slug = companyName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug}-Labour-${format(from, 'yyyy-MM-dd')}-to-${format(to, 'yyyy-MM-dd')}.pdf`;
}
