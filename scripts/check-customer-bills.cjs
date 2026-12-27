/**
 * PROVE THE BILLS TO CUSTOMERS (BILLING-PLAN.md, 24 Dec 2026). Every figure on the right was
 * worked out by hand.
 *
 * 1. Totals: without GST, GST included, GST on top, odd paise and the round-off.
 * 2. Numbers: two series, a new year in April, at most 16 characters.
 * 3. Raised / Part paid / Paid, worked out from the payments; a deleted payment drops out.
 * 4. A raised bill is not money: the site's cash in hand, received and still to collect do
 *    not move, and a payment on it counts exactly once.
 * 5. Starting a bill from a stage and from each kind of quotation.
 * 6. The finished PDFs, read back: the bill's figures print; the receipt for a payment on a
 *    bill names the bill and carries no contract value and no balance.
 *
 * Run: node scripts/check-customer-bills.cjs      (npm run test:customerbills)
 * No emulator, no network, no Firebase.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const esbuild = require('esbuild');

const src = (f) => JSON.stringify(path.join(__dirname, '..', 'src', f).replace(/\\/g, '/'));
const out = path.join(os.tmpdir(), `cbill-check-${process.pid}.cjs`);
const entry = path.join(os.tmpdir(), `cbill-entry-${process.pid}.ts`);
fs.writeFileSync(entry, `export * from ${src('lib/customerBill.ts')};
export { siteMoney } from ${src('lib/siteCost.ts')};
export { receiptHistory } from ${src('utils/receiptHistory.ts')};
export { generateReceiptPDF } from ${src('utils/pdfGenerator.ts')};
export { generateCustomerBillPDF, customerBillFileName } from ${src('utils/customerBillPdf.ts')};`);
esbuild.buildSync({ entryPoints: [entry], outfile: out, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error' });
const b = require(out);

let failures = 0;
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) console.log(`  PASS  ${label}  =  ${a}`);
  else { failures++; console.log(`  FAIL  ${label}\n        expected ${e}\n        got      ${a}`); }
}
const D = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
const lines = (...amounts) => amounts.map((amount) => ({ amount }));

console.log('\n1. Totals');
check('without GST', b.billTotals(lines(500000), 'none', 18), { linesTotal: 500000, taxable: 500000, gst: 0, roundOff: 0, total: 500000 });
check('GST on top, 18%', b.billTotals(lines(450000), 'onTop', 18), { linesTotal: 450000, taxable: 450000, gst: 81000, roundOff: 0, total: 531000 });
check('GST included, 18%', b.billTotals(lines(118000), 'included', 18), { linesTotal: 118000, taxable: 100000, gst: 18000, roundOff: 0, total: 118000 });
check('GST included, not a round figure', b.billTotals(lines(100000), 'included', 18), { linesTotal: 100000, taxable: 84745.76, gst: 15254.24, roundOff: 0, total: 100000 });
check('rounded down 40 paise', b.billTotals(lines(1000.25, 0.15), 'none', 0), { linesTotal: 1000.4, taxable: 1000.4, gst: 0, roundOff: -0.4, total: 1000 });
check('GST on top at 5%, rounded up', b.billTotals(lines(1234.5), 'onTop', 5), { linesTotal: 1234.5, taxable: 1234.5, gst: 61.73, roundOff: -0.23, total: 1296 });
check('a line, 183.5 x 62', b.lineAmount(183.5, 62), 11377);

console.log('\n2. Numbers');
check('31 March is the old year', b.financialYear(D(2027, 3, 31)), '26-27');
check('1 April is the new year', b.financialYear(D(2027, 4, 1)), '27-28');
check('without GST', b.billNumber('TB', b.billSeries('none'), '26-27', 3), 'TB/B/26-27/0003');
check('GST on top has its own series', b.billNumber('TB', b.billSeries('onTop'), '26-27', 1), 'TB/T/26-27/0001');
check('GST included is in the same GST series', b.billSeries('included'), 'T');
check('at most 16 characters', b.billNumber('TB', 'T', '26-27', 9999).length <= 16, true);

console.log('\n3. Raised, part paid, paid');
const bill = { id: 'b1', total: 500000 };
const pay = (amount, more = {}) => ({ projectId: 's1', customerBillId: 'b1', amount, ...more });
check('no money yet', b.billState(bill, []), { status: 'raised', received: 0, due: 500000 });
check('2,00,000 of 5,00,000', b.billState(bill, [pay(200000)]), { status: 'part', received: 200000, due: 300000 });
check('the rest', b.billState(bill, [pay(200000), pay(300000)]), { status: 'paid', received: 500000, due: 0 });
check('one of them deleted', b.billState(bill, [pay(200000), pay(0, { voided: true, originalAmount: 300000 })]), { status: 'part', received: 200000, due: 300000 });
check('other bills and plain income do not count', b.billState(bill, [pay(70000, { customerBillId: 'b2' }), { projectId: 's1', amount: 90000 }]), { status: 'raised', received: 0, due: 500000 });
check('cancelled', b.billState({ ...bill, cancelled: true }, []), { status: 'cancelled', received: 0, due: 0 });
check('Billed / Received / Still due', b.summariseBills([bill, { id: 'b2', total: 80000 }, { id: 'b3', total: 99999, cancelled: true }], [pay(200000), pay(80000, { customerBillId: 'b2' })]),
  { billed: 580000, received: 280000, due: 300000, count: 2 });
check('cancel refused while money is on it', b.whyNotCancel(200000).includes('₹2,00,000'), true);
check('cancel allowed with none', b.whyNotCancel(0), '');
check('smaller than what was received: refused', b.whyNotTotal(150000, 200000).includes('₹2,00,000'), true);
check('smaller, but not below it: allowed', b.whyNotTotal(200000, 200000), '');
check('a ₹0 bill: refused', b.whyNotTotal(0, 0) !== '', true);

console.log('\n4. A bill is not money in hand');
const cost = { labour: { toPay: 0 }, materials: { toPay: 0 }, contractors: { toPay: 0 }, payBacks: { toPay: 0 } };
const site = (payments) => {
  const m = b.siteMoney({ projectId: 's1', contract: 2500000, payments, expenses: [], cost, wageSplit: new Map() });
  return { received: m.received, toCollect: m.toCollect, cashInHand: m.cashInHand };
};
const old = [{ projectId: 's1', amount: 375000 }];
check('before any payment on the bill', site(old), { received: 375000, toCollect: 2125000, cashInHand: 375000 });
check('2,00,000 on the bill moves each by exactly 2,00,000', site([...old, pay(200000)]), { received: 575000, toCollect: 1925000, cashInHand: 575000 });

console.log('\n5. Starting a bill');
const stage = b.linesFromStage({ description: 'Roof slab', percentage: 20, amount: 500000 }, 2500000);
check('a stage: the name', stage.title, 'Roof slab');
check('a stage: the line', stage.lines, [{ description: 'Roof slab — 20% of ₹25,00,000', quantity: 1, unit: '', rate: 500000, amount: 500000 }]);
check('measurement', b.linesFromQuotation({ type: 'measurement', subject: 'Extra work', measurementGroups: [{ name: 'Front', items: [{ description: 'Compound wall', totalQuantity: 120, unitRate: 450, dimensions: [{ length: "24'", width: "5'", height: '' }] }] }] }).lines,
  [{ description: 'Front — Compound wall', quantity: 120, unit: 'sq.ft', rate: 450, amount: 54000 }]);
check('labour: the area is left for the person to type', b.linesFromQuotation({ type: 'labour', labourItems: [{ floor: 'Ground Floor', ratePerSqft: 410 }] }).lines,
  [{ description: 'Labour — Ground Floor', quantity: 0, unit: 'sq.ft', rate: 410, amount: 0 }]);
check('letter-pad: amounts read, the total row left out', b.linesFromQuotation({
  type: 'freeform',
  freeformColumns: [{ id: 'c1', name: 'S.No' }, { id: 'c2', name: 'Description of work' }, { id: 'c4', name: 'Amount (Rs.)', align: 'right' }],
  freeformRows: [{ id: 'r1', cells: { c1: '1', c2: 'Wall tiles', c4: '1,18,000' } }, { id: 'r2', cells: { c2: 'Total', c4: '1,18,000' } }],
}).lines, [{ description: 'Wall tiles', quantity: 1, unit: '', rate: 118000, amount: 118000 }]);
check('an amount written the local way', ['Rs. 96,000', '550/-', '₹1,250', 'Lump sum', ''].map(b.readAmount), [96000, 550, 1250, null, null]);

console.log('\n5b. A finished stage: what is due for it');
{
  const L = (id, amount, linkedStageId) => ({ agreementId: 'a1', line: { id, description: id, percentage: 0, amount, linkedStageId } });
  const lines = [L('advance', 100000), L('slab1', 300000, 's2'), L('slab2', 300000, 's2'), L('walls', 200000, 's3'), L('zero', 0, 's3')];
  const pay = (amount, stageId, over = {}) => ({ allocations: [{ amount, stageId }], ...over });
  const billOn = (line, over = {}) => ({ id: 'b-' + line, total: 1, source: { kind: 'stage', agreementId: 'a1', scheduleLineId: line }, ...over });
  const due = (stage, bills, payments) => b.stageDues(stage, lines, bills, payments).map((d) => [d.line.id, d.canBill, d.alreadyReceived, d.bills.length]);
  check('nothing asked for yet: both lines can be billed', due('s2', [], []), [['slab1', true, 0, 0], ['slab2', true, 0, 0]]);
  check('a line with no amount, or tied to no stage, is not offered', due('s3', [], []), [['walls', true, 0, 0]]);
  check('billed: shows the bill, not the button', due('s3', [billOn('walls')], []), [['walls', false, 0, 1]]);
  check('its bill was cancelled: can be billed again', due('s3', [billOn('walls', { cancelled: true })], []), [['walls', true, 0, 0]]);
  check('another agreement\'s bill does not count', due('s3', [{ ...billOn('walls'), source: { kind: 'stage', agreementId: 'a2', scheduleLineId: 'walls' } }], []), [['walls', true, 0, 0]]);
  check('paid before there were bills: not asked for again', due('s3', [], [pay(200000, 's3')]), [['walls', false, 200000, 0]]);
  check('4,00,000 loose: covers slab1, 1,00,000 of slab2', due('s2', [], [pay(400000, 's2')]), [['slab1', false, 300000, 0], ['slab2', true, 100000, 0]]);
  check('a deleted payment and one on a bill are not loose money', due('s3', [], [pay(200000, 's3', { voided: true }), pay(200000, 's3', { customerBillId: 'x' })]), [['walls', true, 0, 0]]);
}

console.log('\n6. The papers');
/** Every string a jsPDF file draws. */
async function pdfText(blob) {
  const buf = Buffer.from(await blob.arrayBuffer());
  const raw = buf.toString('latin1');
  let text = '';
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let s = m[1];
    try { s = zlib.inflateSync(Buffer.from(s, 'latin1')).toString('latin1'); } catch { /* not compressed */ }
    for (const x of s.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) text += x[1].replace(/\\([()\\])/g, '$1') + '\n';
  }
  return text;
}
const company = { name: 'Thiran Builders & Developers', address: 'No. 18, Court Road\nNagercoil', proprietor: '', mobileNumbers: '98765 43210' };
const version = (gstMode, over = {}) => ({
  id: '1', version: 1, title: 'Roof slab', date: D(2026, 12, 24), gstMode, gstRate: gstMode === 'none' ? 0 : 18, notes: '',
  lines: stage.lines.map((l, i) => ({ ...l, id: String(i) })), ...b.billTotals(stage.lines, gstMode, 18),
  customer: { name: 'Ramesh Kumar', phone: '94430 11111', address: 'Vadasery' }, site: { title: 'Ramesh Residence', address: 'Plot 14' },
  company, createdAt: 0, createdBy: 'x', ...over,
});
const has = (text, ...words) => words.filter((w) => !text.includes(w));

(async () => {
  const plain = await pdfText(b.generateCustomerBillPDF(version('none'), 'TB/B/26-27/0003'));
  check('bill: all of it prints', has(plain, 'BILL', 'TB/B/26-27/0003', '24/12/2026', 'Ramesh Kumar', 'Roof slab - 20% of Rs. 25,00,000', 'Rs. 5,00,000'), []);
  check('bill without GST says nothing about GST', /GST/.test(plain), false);
  const top = await pdfText(b.generateCustomerBillPDF(version('onTop'), 'TB/T/26-27/0001'));
  check('GST on top: both halves and the total', has(top, 'CGST 9%', 'SGST 9%', 'Rs. 45,000', 'Rs. 5,90,000'), []);
  check('no GSTIN: not called a tax invoice', top.includes('TAX INVOICE'), false);
  const tax = await pdfText(b.generateCustomerBillPDF(version('onTop', { company: { ...company, gstNumber: '33TESTONLY' } }), 'TB/T/26-27/0001'));
  check('with a GSTIN it is', has(tax, 'TAX INVOICE', 'GSTIN: 33TESTONLY'), []);
  const odd = [{ id: '1', description: 'Extra steel', quantity: 12.5, unit: 'kg', rate: 80.03, amount: b.lineAmount(12.5, 80.03) }];
  const minus = await pdfText(b.generateCustomerBillPDF(version('none', { lines: odd, ...b.billTotals(odd, 'none', 0) }), 'TB/B/26-27/0004'));
  check('quantity, rate and a round-off with its minus sign', has(minus, '12.5 kg', 'Rs. 80.03', 'Rs. 1,000.38', '- Rs. 0.38', 'Rs. 1,000'), []);
  check('a changed bill says so', has(await pdfText(b.generateCustomerBillPDF(version('none', { version: 2 }), 'TB/B/26-27/0003')), 'Revision 2'), []);
  check('a cancelled bill says so', has(await pdfText(b.generateCustomerBillPDF(version('none'), 'TB/B/26-27/0003', true)), 'CANCELLED'), []);
  const long = Array.from({ length: 60 }, (_, i) => ({ id: String(i), description: `Work item ${i + 1}`, quantity: 1, unit: '', rate: 1000, amount: 1000 }));
  const many = await pdfText(b.generateCustomerBillPDF(version('none', { lines: long, ...b.billTotals(long, 'none', 0) }), 'TB/B/26-27/0005'));
  check('60 lines: the last line, the total and the page numbers', has(many, 'Work item 60', 'Rs. 60,000', 'page 1 of'), []);
  check('the file name', b.customerBillFileName(version('none', { version: 2 }), 'TB/B/26-27/0003'), 'Thiran-Builders-and-Developers-Bill-TB-B-26-27-0003-Rev2.pdf');

  const payment = {
    id: 'p1', projectId: 's1', customerId: 'c1', amount: 200000, date: D(2026, 12, 24), paymentMode: 'UPI', createdAt: 1,
    allocations: [{ id: 'a', amount: 200000, purpose: 'milestone', description: b.againstBill({ number: 'TB/B/26-27/0003', title: stage.title }) }],
  };
  const receipt = await pdfText(b.generateReceiptPDF(company, { name: 'Ramesh Kumar', phone: '94430 11111' },
    { title: 'Ramesh Residence', siteAddress: 'Plot 14', agreedValue: 2500000 }, payment, b.receiptHistory(payment, [payment]), 'TB/R/2026/0009'));
  check('the receipt names the bill', has(receipt.replace(/\n/g, ' '), 'TB/B/26-27/0003', 'Roof slab', 'Rs. 2,00,000'), []);
  check('the receipt has no contract value and no balance', /25,00,000|3,00,000|5,00,000|balance|due/i.test(receipt), false);

  fs.rmSync(out, { force: true });
  fs.rmSync(entry, { force: true });
  console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
  process.exit(failures ? 1 : 0);
})();
