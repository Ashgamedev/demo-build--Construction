/**
 * THE WEEK'S LABOUR SHEET AS A PRINTOUT — the page the staff hands the owner.
 *
 * Rebuilt 28 Sep 2026 to print the client's own layout: a grid with a column per
 * day, the site written inside the day's box, and the sum spelled out the way he
 * writes it (`1,300 × 6 = 7,800`) so he can check the arithmetic himself.
 *
 * Landscape, because seven days plus the money columns do not fit across a
 * portrait page without shrinking the type past reading size on paper.
 *
 * Kept out of the screen component on purpose: building the document is the part
 * that can silently come out wrong (a missing column, an unbalanced total), and
 * a plain function can be called and looked at without clicking through the app.
 */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { BRAND_LOGO_DATA_URI, BRAND_LOGO_W, BRAND_LOGO_H } from './brandLogo';
import { LabourSheet, LabourSheetCell, calculationText, weekBalanceText } from './labourSheet';
import { fmtDays } from './labourFormat';

const inr = (n: number) => 'Rs. ' + n.toLocaleString('en-IN');
const num = (n: number) => n.toLocaleString('en-IN');

/** One head's block on the second page: labour lines, other costs, subtotals. */
export interface LabourPdfGroup {
  title: string;
  labour: { label: string; detail: string; amount: number }[];
  other: { label: string; detail: string; amount: number }[];
  labourTotal: number;
  otherTotal: number;
  total: number;
  paid: number;
  owed: number;
}

// The demo brand's colours (tailwind.config.js navy-600 / brand-500). Hard-coded RGB, so
// they must be changed here by hand whenever the palette changes (checklist I12).
const NAVY: [number, number, number] = [18, 50, 79]; // #12324F, the demo logo's navy (Thiran - invented brand)
const ACCENT: [number, number, number] = [29, 93, 147]; // #1D5D93, the demo's button navy-blue
// The logo's amber (#F2A33A) - only for the rule under the letterhead; too pale for text or fills.
const AMBER: [number, number, number] = [242, 163, 58];
const HELPER_TINT: [number, number, number] = [254, 247, 232];
const BAND: [number, number, number] = [242, 242, 246];

/**
 * jspdf-autotable defaults to a 40mm margin on EVERY side. Passing only left and
 * right therefore left a 40mm dead band at the foot of each page and pushed the
 * summary onto a second sheet with half of the first one empty.
 */
const PAGE_MARGIN = { left: 14, right: 14, top: 14, bottom: 16 };

/**
 * Fractions in PLAIN text for the PDF: the embedded font has no ⅓ or ⅔, and a missing
 * character prints as nothing at all (checklist P - the discount that lost its minus).
 * A day split between sites gives part days (27 Nov 2026), so "6.333333" must read "6 1/3".
 */
const ASCII_FRACTIONS: [string, string][] = [['½', ' 1/2'], ['¼', ' 1/4'], ['¾', ' 3/4'], ['⅓', ' 1/3'], ['⅔', ' 2/3']];
function plain(text: string): string {
  let out = text;
  for (const [f, a] of ASCII_FRACTIONS) out = out.split(f).join(a);
  return out.replace(/^ /, '').replace(/ {2,}/g, ' ');
}
function daysPlain(n: number): string {
  return plain(fmtDays(n));
}

/** What goes inside one box of the grid. */
function boxText(cell: LabourSheetCell, showSite: boolean): string {
  if (!cell.worked && !cell.advance) return '-';
  const lines: string[] = [];
  if (cell.worked) lines.push(cell.units === 1 ? 'X' : 'X ' + daysPlain(cell.units));
  // The four-letter TAG, not the name. A single long site name written into
  // every box forces the day column three times wider than its figures need,
  // and the whole sheet shrinks to fit. The legend under the grid spells them
  // out. (Ashwath, 29 Sep 2026, from a printout he could barely read.)
  if (cell.worked && showSite && cell.siteTag) lines.push(plain(cell.siteTag));
  if (cell.worked && cell.amount > 0) lines.push(num(cell.amount));
  if (cell.advance > 0) lines.push('adv ' + num(cell.advance));
  return lines.join('\n');
}

export function buildLabourPdf(params: {
  companyName: string;
  companyAddress?: string;
  from: number;
  to: number;
  siteName: string;
  /** True when the period spans more than one site, so boxes name the site. */
  showSiteInCell: boolean;
  sheet: LabourSheet;
  groups?: LabourPdfGroup[];
}): jsPDF {
  const { companyName, companyAddress, from, to, siteName, showSiteInCell, sheet, groups } = params;
  const doc = new jsPDF({ orientation: 'landscape' });
  const PAGE_W = doc.internal.pageSize.getWidth();
  const PAGE_H = doc.internal.pageSize.getHeight();
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  // ---- Letterhead --------------------------------------------------------
  const LOGO_H = 16;
  const LOGO_W = (BRAND_LOGO_W / BRAND_LOGO_H) * LOGO_H;
  const X = 14 + LOGO_W + 5;
  doc.addImage(BRAND_LOGO_DATA_URI, 'PNG', 14, 9, LOGO_W, LOGO_H);

  // A long name shrinks to fit the page rather than running off it (27 Nov 2026).
  doc.setFontSize(15);
  doc.setTextColor(33, 37, 41);
  const heading = companyName.trim().toUpperCase();
  for (let size = 15; size > 10 && doc.getTextWidth(heading) > PAGE_W - 14 - X; size -= 0.5) doc.setFontSize(size - 0.5);
  doc.text(heading, X, 15);
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text('Labour sheet  -  ' + siteName, X, 21);
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text(format(from, 'dd MMM yyyy') + '  to  ' + format(to, 'dd MMM yyyy'), X, 26.5);
  if (companyAddress) doc.text(companyAddress.split('\n')[0], X, 31);

  doc.setDrawColor(...AMBER);
  doc.setLineWidth(0.8);
  doc.line(14, 34, PAGE_W - 14, 34);

  // ---- The grid, one table per week of columns ---------------------------
  // Seven day-columns is what fits across a landscape page at a size an owner
  // can read on paper. A longer range simply prints as more grids.
  const CHUNK = 7;
  const chunks: number[][] = [];
  for (let i = 0; i < sheet.days.length; i += CHUNK) {
    chunks.push(sheet.days.map((_, idx) => idx).slice(i, i + CHUNK));
  }

  let y = 39;
  // A day nobody worked gets a thin column - UNLESS cash was handed over that day: an
  // advance on a Sunday printed "ad / v 1 / ,00 / 0" in the 7mm column (found in the
  // demo, 29 Nov 2026). Such a day is as wide as a worked one.
  const wideDay = (i: number) => sheet.days[i].worked || sheet.rows.some((r) => (r.cells[i]?.advance || 0) > 0);
  chunks.forEach((idxs, ci) => {
    const head = [[
      'SL', 'NAME', 'CATEGORY',
      // A day nobody worked gets a 7mm column (below), too narrow for "11/10 SUN"
      // - it wrapped into "11/ 10 SU N". It gets "11" over "SU" instead.
      // (Found in Deepthi, 19 Oct 2026.)
      ...idxs.map((i) => wideDay(i)
        ? sheet.days[i].dateLabel + '\n' + sheet.days[i].dayName
        : sheet.days[i].dateLabel.split('/')[0] + '\n' + sheet.days[i].dayName.slice(0, 2)),
      'Calculation', 'Amount',
    ]];

    const body = sheet.rows.map((r, n) => {
      const cells = idxs.map((i) => r.cells[i]);
      const amounts = cells.filter((c) => c.worked).map((c) => c.amount);
      return [
        String(n + 1),
        r.kind === 'helper' ? '  ' + r.name + '\n  (with ' + r.headName + ')' : r.name,
        r.kind === 'helper' ? 'no name' : r.category,
        ...cells.map((c) => boxText(c, showSiteInCell)),
        calculationText(amounts),
        inr(amounts.reduce((s, a) => s + a, 0)),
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
      inr(sheet.rows.reduce(
        (t, r) => t + idxs.reduce((s, i) => s + (r.cells[i].worked ? r.cells[i].amount : 0), 0),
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
      // With 29 men the grid runs over three pages, and autoTable repeats the
      // foot on each of them - so every page showed the WHOLE period's total as
      // if it were that page's. It belongs on the last page only.
      showFoot: 'lastPage',
      // A man's row is never cut in half at the bottom of a page: his X marks landed on
      // one page and the site and wage under them on the next (found in the demo, 29 Nov 2026).
      rowPageBreak: 'avoid',
      headStyles: { fillColor: NAVY, fontSize: 8, halign: 'center', valign: 'middle' },
      footStyles: { fillColor: [225, 225, 235], textColor: 20, fontStyle: 'bold', fontSize: 8, halign: 'center' },
      styles: { fontSize: 8, cellPadding: 1.5, valign: 'top', lineColor: [215, 215, 220] },
      // A day nobody worked only ever holds a dash, so it gets a thin column and
      // the width goes to the days that carry figures. Without this, five empty
      // days in a week ate a third of the page and squeezed the two real ones.
      columnStyles: (() => {
        const FIXED = 8 + 30 + 22 + 32 + 22;
        const usable = PAGE_W - 28 - FIXED;
        const idle = idxs.filter((i) => !wideDay(i)).length;
        const busy = idxs.length - idle;
        const IDLE_W = 7;
        const busyW = busy > 0 ? Math.max(12, (usable - idle * IDLE_W) / busy) : IDLE_W;
        const cols: Record<number, object> = {
          0: { cellWidth: 8, halign: 'center', textColor: [140, 140, 140] },
          1: { cellWidth: 30, fontStyle: 'bold' },
          2: { cellWidth: 22 },
          [3 + idxs.length]: { cellWidth: 32, fontSize: 6.8 },
          [4 + idxs.length]: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
        };
        idxs.forEach((dayIdx, n) => {
          cols[3 + n] = { cellWidth: wideDay(dayIdx) ? busyW : IDLE_W };
        });
        return cols;
      })(),
      // Day boxes are centred; a helper's row is tinted so the eye reads the
      // men a mason brought as belonging to him rather than as extra staff.
      didParseCell: (data) => {
        // The compact heading of an idle day, in type small enough for 7mm.
        if (data.section === 'head') {
          const col = data.column.index;
          if (col >= 3 && col < 3 + idxs.length && !wideDay(idxs[col - 3])) {
            data.cell.styles.fontSize = 6.5;
            data.cell.styles.cellPadding = 0.6;
          }
        }
        if (data.section === 'body') {
          const col = data.column.index;
          if (col >= 3 && col < 3 + idxs.length) data.cell.styles.halign = 'center';
          const row = sheet.rows[data.row.index];
          if (row && row.kind === 'helper') {
            data.cell.styles.fillColor = HELPER_TINT;
            data.cell.styles.textColor = [120, 72, 12];
          }
        }
      },
      margin: PAGE_MARGIN,
    });
    y = lastY() + 6;
  });

  // ---- Who is owed what, once, for the whole period ----------------------
  if (y > PAGE_H - 60) { doc.addPage(); y = 16; }
  doc.setFontSize(10);
  doc.setTextColor(33, 37, 41);
  doc.text('What each man comes to for the whole period', 14, y + 3);

  autoTable(doc, {
    startY: y + 6,
    head: [['NAME', 'CATEGORY', 'Days', 'Where he worked - days and money per site', 'Calculation', 'Amount', 'Paid', 'Balance this week']],
    body: sheet.rows.map((r) => [
      r.kind === 'helper' ? '  ' + r.name + ' (with ' + r.headName + ')' : r.name,
      r.kind === 'helper' ? 'no name' : r.category,
      daysPlain(r.days),
      // WHICH site, for how many days, for how much. A comma-separated list of
      // names told the owner nothing about which money belonged to which job.
      r.bySite.length
        ? r.bySite.map((b) => b.name + '  ' + daysPlain(b.days) + 'd  ' + inr(b.amount)).join('\n')
        : '-',
      r.calculation,
      inr(r.amount),
      r.kind === 'helper' ? 'with ' + r.payWith : inr(r.paid),
      r.kind === 'helper' ? '-' : weekBalanceText(r.balance, inr),
    ]) as never,
    foot: [[
      'TOTAL', '', daysPlain(sheet.totals.days), '', '',
      inr(sheet.totals.labour), inr(sheet.totals.paid), weekBalanceText(sheet.totals.balance, inr),
    ]] as never,
    theme: 'grid',
    showFoot: 'lastPage',
    headStyles: { fillColor: NAVY, fontSize: 8 },
    footStyles: { fillColor: [225, 225, 235], textColor: 20, fontStyle: 'bold', fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 1.5, lineColor: [215, 215, 220] },
    columnStyles: {
      2: { halign: 'center', cellWidth: 14 },
      3: { cellWidth: 62, fontSize: 7 },
      5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && sheet.rows[data.row.index]?.kind === 'helper') {
        data.cell.styles.fillColor = HELPER_TINT;
        data.cell.styles.textColor = [120, 72, 12];
      }
    },
    margin: PAGE_MARGIN,
  });
  y = lastY() + 6;

  // ---- The dated extras, in the staff's own words ------------------------
  if (sheet.extras.length) {
    if (y > PAGE_H - 50) { doc.addPage(); y = 16; }
    doc.setFontSize(10);
    doc.setTextColor(33, 37, 41);
    doc.text('Other costs on these days', 14, y + 3);
    autoTable(doc, {
      startY: y + 6,
      head: [['Date', 'What for', 'Who paid it', 'Site', 'Amount', '']],
      body: sheet.extras.map((e) => [
        e.dateLabel, e.reason, e.who, e.siteName || '-', inr(e.amount),
        e.status === 'paid' ? 'Repaid' : 'Still owed',
      ]),
      foot: [[{ content: 'Other costs subtotal', colSpan: 4, styles: { halign: 'right' as const } }, inr(sheet.totals.extras), '']] as never,
      theme: 'grid',
      headStyles: { fillColor: ACCENT, fontSize: 8 },
      footStyles: { fillColor: [255, 237, 222], textColor: 20, fontStyle: 'bold', fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 1.5, lineColor: [215, 215, 220] },
      columnStyles: { 4: { halign: 'right' } },
      margin: PAGE_MARGIN,
    });
    y = lastY() + 6;
  }

  // ---- The figure at the bottom of his sheet -----------------------------
  if (y > PAGE_H - 26) { doc.addPage(); y = 16; }
  doc.setFillColor(...NAVY);
  doc.rect(14, y, PAGE_W - 28, 11, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text(
    'TOTAL   labour ' + inr(sheet.totals.labour)
    + (sheet.totals.extras ? '  +  other costs ' + inr(sheet.totals.extras) : ''),
    18, y + 7,
  );
  doc.setFontSize(12);
  doc.text(inr(sheet.totals.grand), PAGE_W - 18, y + 7.4, { align: 'right' });
  y += 16;

  // ---- Team by team ------------------------------------------------------
  if (groups && groups.length) {
    groups.forEach((g) => {
      const body: (string | { content: string; colSpan?: number; styles?: object })[][] = [];
      body.push([{ content: 'Labour', colSpan: 3, styles: { fontStyle: 'bold', fillColor: BAND } }]);
      if (!g.labour.length) body.push(['  (no days in this period)', '', '']);
      g.labour.forEach((l) => body.push(['  ' + l.label, l.detail, inr(l.amount)]));
      body.push([
        { content: 'Labour subtotal', colSpan: 2, styles: { fontStyle: 'bold' } },
        { content: inr(g.labourTotal), styles: { fontStyle: 'bold' } },
      ]);

      body.push([{ content: 'Other costs - travel, food, materials, rent', colSpan: 3, styles: { fontStyle: 'bold', fillColor: BAND } }]);
      if (!g.other.length) body.push(['  (none)', '', '']);
      g.other.forEach((l) => body.push(['  ' + l.label, l.detail, inr(l.amount)]));
      body.push([
        { content: 'Other costs subtotal', colSpan: 2, styles: { fontStyle: 'bold' } },
        { content: inr(g.otherTotal), styles: { fontStyle: 'bold' } },
      ]);

      body.push([
        { content: g.title + ' - total', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [225, 225, 235] } },
        { content: inr(g.total), styles: { fontStyle: 'bold', fillColor: [225, 225, 235] } },
      ]);
      body.push([{ content: 'Already paid', colSpan: 2 }, inr(g.paid)]);
      body.push([
        { content: 'Still to pay', colSpan: 2, styles: { fontStyle: 'bold' } },
        { content: weekBalanceText(g.owed, inr), styles: { fontStyle: 'bold' } },
      ]);

      if (y > PAGE_H - 45) { doc.addPage(); y = 16; }
      autoTable(doc, {
        startY: y,
        head: [[{ content: g.title, colSpan: 3, styles: { halign: 'left' } }]],
        body: body as never,
        theme: 'grid',
        headStyles: { fillColor: NAVY },
        styles: { fontSize: 8, cellPadding: 1.6, lineColor: [215, 215, 220] },
        columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 90 }, 2: { halign: 'right' } },
        margin: PAGE_MARGIN,
      });
      y = lastY() + 6;
    });
  }

  // ---- Footnote on every page -------------------------------------------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(150, 150, 150);
    doc.text(
      'X = present that day.  X 1/2 = half day.  The figure under X is that day\'s wage.  '
      + '"adv" is cash handed over that day.  Helpers are the men a mason brought; their money is paid to him.',
      14, PAGE_H - 8,
    );
    // The legend belongs on EVERY page, not once in the middle: a tag in a box
    // is only readable while the reader can see what it stands for, and the grid
    // runs over several pages as soon as the firm has more than ten men.
    if (showSiteInCell && sheet.siteLegend.length) {
      doc.setTextColor(60, 60, 70);
      doc.text(
        'Sites:   ' + sheet.siteLegend.map((l) => l.tag + ' = ' + l.name).join('     '),
        14, PAGE_H - 12,
      );
      doc.setTextColor(150, 150, 150);
    }
    doc.text(String(p) + ' / ' + String(pages), PAGE_W - 14, PAGE_H - 8, { align: 'right' });
  }

  return doc;
}

/** The file name, so two weeks' reports never overwrite each other. */
export function labourPdfName(companyName: string, from: number, to: number): string {
  return companyName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')
    + '-Labour-' + format(from, 'yyyy-MM-dd') + '-to-' + format(to, 'yyyy-MM-dd') + '.pdf';
}
