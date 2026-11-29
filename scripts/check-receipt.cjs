/**
 * PROVE THE RECEIPT - from Green Valley Interiors (19 Nov 2026), ported to Alpha 22 Nov 2026.
 *
 * Ashwath: "The project value should not be shown in the receipts. That's a must.
 * Instead ... show the payment that's received this time and the payments that
 * were received the last time and the previous time before that."
 *
 * 1. Which earlier payments a receipt lists (same site only, in the order they were
 *    received, deleted ones never) and the total received so far.
 * 2. The finished PDF itself: built here and its text read back - it must carry the
 *    earlier payments and the total, and must NOT carry the contract value or a
 *    balance anywhere.
 *
 * Run: node scripts/check-receipt.cjs      (npm run test:receipt)
 * No emulator, no network, no Firebase.
 */
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');

const out = path.join(os.tmpdir(), 'receipt-check-' + process.pid + '.cjs');
const entry = path.join(os.tmpdir(), 'receipt-entry-' + process.pid + '.ts');
require('fs').writeFileSync(entry, `export * from ${JSON.stringify(path.join(__dirname, '..', 'src', 'utils', 'receiptHistory.ts').replace(/\\/g, '/'))};
export { generateReceiptPDF } from ${JSON.stringify(path.join(__dirname, '..', 'src', 'utils', 'pdfGenerator.ts').replace(/\\/g, '/'))};`);
esbuild.buildSync({ entryPoints: [entry], outfile: out, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error' });
const { receiptHistory, generateReceiptPDF } = require(out);

let failures = 0;
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) console.log('  PASS  ' + label + '  =  ' + a);
  else { failures++; console.log('  FAIL  ' + label + '\n        expected ' + e + '\n        got      ' + a); }
}

const D = (m, d) => new Date(2026, m - 1, d, 12).getTime();
const ts = (ms) => ({ seconds: Math.floor(ms / 1000), toMillis: () => ms }); // a Firestore Timestamp
const villa = 'villa';
const payments = [
  { id: 'p1', projectId: villa, amount: 200000, date: D(9, 10), paymentMode: 'UPI', receiptNumber: 'AE/R/2026/0001', createdAt: D(9, 10) },
  { id: 'p2', projectId: villa, amount: 150000, date: D(10, 2), paymentMode: 'cash', receiptNumber: 'AE/R/2026/0003', createdAt: ts(D(10, 2)) },
  { id: 'p3', projectId: villa, amount: 50000, date: D(10, 20), paymentMode: 'UPI', receiptNumber: 'AE/R/2026/0004', createdAt: ts(D(10, 20)) },
  { id: 'gone', projectId: villa, amount: 0, originalAmount: 90000, voided: true, date: D(11, 1), paymentMode: 'UPI', createdAt: ts(D(11, 1)) },
  { id: 'other', projectId: 'duplex', amount: 70000, date: D(10, 25), paymentMode: 'UPI', createdAt: ts(D(10, 25)) },
  { id: 'p4', projectId: villa, amount: 100000, date: D(11, 19), paymentMode: 'UPI', receiptNumber: 'AE/R/2026/0007', createdAt: ts(D(11, 19)) },
  // Recorded later, but received the SAME day as p4 - comes after it.
  { id: 'p5', projectId: villa, amount: 10000, date: D(11, 19), paymentMode: 'cash', createdAt: ts(D(11, 19) + 3600000) },
];
const byId = (id) => payments.find((p) => p.id === id);

console.log('Which earlier payments a receipt lists');
const h4 = receiptHistory(byId('p4'), payments);
check('the last two before it, most recent first', h4.shown.map((p) => p.receiptNumber), ['AE/R/2026/0004', 'AE/R/2026/0003']);
check('older ones as one line: how many', h4.olderCount, 1);
check('...and how much', h4.olderTotal, 200000);
check('total received so far = 2,00,000 + 1,50,000 + 50,000 + this 1,00,000', h4.totalReceived, 500000);
check('a deleted payment never appears or counts', h4.shown.some((p) => p.id === 'gone'), false);
check('another site\'s payment never appears', h4.shown.some((p) => p.id === 'other'), false);
check('the first receipt on a site lists nothing earlier', receiptHistory(byId('p1'), payments).shown, []);
check('...and its total is just itself', receiptHistory(byId('p1'), payments).totalReceived, 200000);
check('same day: the one recorded later lists the earlier one first', receiptHistory(byId('p5'), payments).shown[0].id, 'p4');
check('an earlier receipt does not count a later payment', receiptHistory(byId('p2'), payments).totalReceived, 350000);
const edited = payments.map((p) => (p.id === 'p3' ? { ...p, amount: 60000 } : p));
check('an edited earlier payment prints its corrected amount', receiptHistory(byId('p4'), edited).shown[0].amount, 60000);

console.log('The finished PDF');
(async () => {
  const company = { name: 'Thiran Builders & Developers', address: 'Test address', mobileNumbers: '', email: '', gstNumber: '' };
  const customer = { id: 'c', name: 'Raman', phone: '9000000000' };
  const project = { id: villa, title: 'Kottar Villa', siteAddress: 'Kottar', agreedValue: 1234567 };
  const blob = generateReceiptPDF(company, customer, project, byId('p4'), h4, 'AE/R/2026/0007');
  const text = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  const has = (s) => text.includes(s);
  check('says "Total received so far"', has('Total received so far'), true);
  check('prints the total, Rs. 5,00,000', has('Rs. 5,00,000'), true);
  check('lists the earlier receipt numbers', has('AE/R/2026/0004') && has('AE/R/2026/0003'), true);
  check('says "1 earlier payment" for the oldest', has('1 earlier payment'), true);
  check('does NOT print the contract value (12,34,567)', has('12,34,567'), false);
  check('does NOT say "contract" anywhere', /contract/i.test(text), false);
  check('does NOT say "Balance" anywhere', /balance/i.test(text), false);
  console.log('');
  if (failures) { console.log(failures + ' FAILED'); process.exit(1); }
  console.log('ALL PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
