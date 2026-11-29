/**
 * PROVE THE SHOP ARITHMETIC — the scenario Ashwath described, in numbers.
 *
 * "JB Builders need to pay three lakhs worth out of five lakhs worth of bills
 * for a shop. Right now they have to click each bill and reduce it one by one.
 * They are used to saying: for this vendor we need to pay X, so I'm going to
 * give them Y — which sometimes equals X and sometimes does not."
 *
 * So this builds exactly that: five lakhs across five bills, three lakhs handed
 * over, and asserts which bills close, which is left part-paid, and that not one
 * rupee is created or lost on the way.
 *
 * Run: node scripts/check-vendor-ledger.cjs
 * No emulator, no network, no Firebase.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');

const out = path.join(os.tmpdir(), 'vendor-ledger-check-' + process.pid + '.cjs');
esbuild.buildSync({
  entryPoints: [path.join(__dirname, '..', 'src', 'lib', 'vendorLedger.ts')],
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'cjs',
});
const {
  allocatePayment, openBills, vendorTotals, vendorStatement, paymentBatches, billBalance,
} = require(out);

let failures = 0;
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log('  PASS  ' + label + '  =  ' + a);
  } else {
    failures++;
    console.log('  FAIL  ' + label + '\n        expected ' + e + '\n        got      ' + a);
  }
}

// ---- five lakhs across five bills, oldest 1 Sep ------------------------
const day = (d) => new Date(2026, 8, d, 10, 0, 0).getTime();
const L = 100000;

const bill = (id, d, amount, paidAmount, extra) => ({
  id, vendorId: 'v-srk', vendorName: 'SRK Cements',
  description: 'Bill ' + id, amount, paidAmount,
  date: day(d), status: paidAmount >= amount ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid',
  payments: [], createdAt: day(d), updatedAt: day(d), createdBy: 'x',
  ...(extra || {}),
});

const bills = [
  bill('b1', 1, 1.2 * L, 0, { projectId: 'p1', dueDate: day(15) }),
  bill('b2', 5, 0.8 * L, 0, { projectId: 'p1' }),
  bill('b3', 9, 1.5 * L, 0, { projectId: 'p2' }),
  bill('b4', 14, 0.5 * L, 0, { projectId: 'p2' }),
  bill('b5', 20, 1.0 * L, 0, { projectId: 'p1' }),
  // Another shop entirely - must never be touched.
  { ...bill('x1', 3, 99999, 0), vendorId: 'v-other', vendorName: 'Anand Steel' },
];

const siteTitle = (id) => (id === 'p1' ? 'Kariyamanikkapuram' : id === 'p2' ? 'VIP Garden' : 'No site');

console.log('\n--- 1. What the shop is owed ---');
const t0 = vendorTotals({ bills, vendorId: 'v-srk' });
check('billed', t0.billed, 5 * L);
check('paid', t0.paid, 0);
check('outstanding', t0.outstanding, 5 * L);
check('another shop is not counted', vendorTotals({ bills, vendorId: 'v-other' }).billed, 99999);

const open = openBills(bills, 'v-srk');
check('five open bills', open.length, 5);
check('oldest first', open.map((o) => o.bill.id), ['b1', 'b2', 'b3', 'b4', 'b5']);

console.log('\n--- 2. Hand over three lakhs of the five ---');
const r = allocatePayment(open, 3 * L);
check('it lands on three bills', r.allocations.map((a) => a.billId), ['b1', 'b2', 'b3']);
check('amounts applied', r.allocations.map((a) => a.applied), [1.2 * L, 0.8 * L, 1.0 * L]);
check('b1 and b2 close, b3 does not', r.allocations.map((a) => a.closes), [true, true, false]);
check('b3 is left part-paid', r.allocations[2].balanceAfter, 0.5 * L);
check('all of it was applied', r.applied, 3 * L);
check('nothing left over', r.leftOver, 0);
check('outstanding falls to two lakhs', r.outstandingAfter, 2 * L);
check('nothing is created or lost', r.applied + r.leftOver, 3 * L);
check('the untouched bills keep their money',
  open.filter((o) => !r.allocations.some((a) => a.billId === o.bill.id)).map((o) => o.bill.id), ['b4', 'b5']);

console.log('\n--- 3. Paying exactly what is owed, and paying too much ---');
const exact = allocatePayment(open, 5 * L);
check('everything closes', exact.allocations.every((a) => a.closes), true);
check('nothing is owed after', exact.outstandingAfter, 0);
check('nothing left over', exact.leftOver, 0);

const over = allocatePayment(open, 5.2 * L);
check('it still only applies what is owed', over.applied, 5 * L);
check('the excess is reported, never invented onto a bill', over.leftOver, 0.2 * L);
check('no bill goes negative', over.allocations.every((a) => a.balanceAfter >= 0), true);

const small = allocatePayment(open, 50000);
check('a small payment touches only the oldest', small.allocations.map((a) => a.billId), ['b1']);
check('...and leaves the rest of it open', small.allocations[0].balanceAfter, 70000);

console.log('\n--- 4. A bill already part-paid is topped up first ---');
const partly = [
  { ...bill('b1', 1, 1.2 * L, 1.0 * L), status: 'Partial' },
  bill('b2', 5, 0.8 * L, 0),
];
const p = allocatePayment(openBills(partly, 'v-srk'), 50000);
check('the old part-paid bill comes first', p.allocations.map((a) => a.billId), ['b1', 'b2']);
check('it is filled to the top before moving on', p.allocations.map((a) => a.applied), [20000, 30000]);
check('and then it closes', p.allocations[0].closes, true);

console.log('\n--- 5. Zero and nonsense amounts do nothing ---');
check('zero touches nothing', allocatePayment(open, 0).allocations.length, 0);
check('a negative amount touches nothing', allocatePayment(open, -5000).allocations.length, 0);
check('no open bills, nothing to do', allocatePayment([], 3 * L).allocations.length, 0);

console.log('\n--- 6. After the payment is recorded ---');
// What the bills look like once payVendorBulk has written the three allocations.
const batchId = 'batch-1';
const afterPay = bills.map((b) => {
  const a = r.allocations.find((x) => x.billId === b.id);
  if (!a) return b;
  const paidAmount = b.paidAmount + a.applied;
  return {
    ...b,
    paidAmount,
    status: paidAmount >= b.amount ? 'Paid' : 'Partial',
    payments: [{ id: 'pay-' + b.id, amount: a.applied, date: day(25), paymentMode: 'bank transfer', batchId }],
  };
});

const t1 = vendorTotals({ bills: afterPay, vendorId: 'v-srk' });
check('billed is unchanged', t1.billed, 5 * L);
check('paid is exactly what was handed over', t1.paid, 3 * L);
check('outstanding is the rest', t1.outstanding, 2 * L);
check('two bills are closed', afterPay.filter((b) => b.vendorId === 'v-srk' && b.status === 'Paid').length, 2);
check('three bills still carry money',
  afterPay.filter((b) => b.vendorId === 'v-srk' && billBalance(b) > 0).map((b) => b.id), ['b3', 'b4', 'b5']);

console.log('\n--- 7. The statement reads like the shop’s own book ---');
const st = vendorStatement({ bills: afterPay, vendorId: 'v-srk', siteTitle });
check('every bill and every payment is a line', st.rows.length, 5 + 3);
check('it is in date order', st.rows.map((x) => x.date).every((d, i, arr) => i === 0 || d >= arr[i - 1]), true);
check('the closing balance is what is owed', st.closingBalance, 2 * L);
check('the running balance peaks at the full five lakhs',
  Math.max(...st.rows.map((x) => x.runningBalance)), 5 * L);
check('a payment line carries its site', st.rows.find((x) => x.kind === 'payment').siteName, 'Kariyamanikkapuram');

console.log('\n--- 8. One handover, shown as ONE payment ---');
const batches = paymentBatches(st.rows);
check('the three lines are one payment', batches.length, 1);
check('...adding up to what was handed over', batches[0].total, 3 * L);
check('...across three bills', batches[0].lines.length, 3);

console.log('\n--- 9. A period statement starts from the truth, not from zero ---');
const windowed = vendorStatement({
  bills: afterPay, vendorId: 'v-srk', from: day(10), to: day(30), siteTitle,
});
// b1 (1 Sep), b2 (5 Sep) and b3 (9 Sep) all fall before the window opens, and
// the payments against them were made on the 25th, so 3.5 lakhs was owed going in.
check('what was owed before the window', windowed.openingBalance, 3.5 * L);
check('only the lines inside it are shown', windowed.rows.length, 5);
// b4 on the 14th and b5 on the 20th, then the three payment lines on the 25th.
check('...which is b4, b5 and the three payment lines',
  windowed.rows.map((x) => x.kind), ['bill', 'bill', 'payment', 'payment', 'payment']);
check('opening + billed in - paid in = closing',
  windowed.openingBalance
  + windowed.rows.reduce((s, x) => s + x.charged, 0)
  - windowed.rows.reduce((s, x) => s + x.paid, 0),
  windowed.closingBalance);
check('the closing balance still agrees', windowed.closingBalance, 2 * L);

console.log('\n--- 10. One site at a time ---');
const site1 = vendorTotals({ bills: afterPay, vendorId: 'v-srk', projectId: 'p1' });
check('Kariyamanikkapuram billed', site1.billed, 3 * L);
check('...paid', site1.paid, 2 * L);
check('...still to pay', site1.outstanding, 1 * L);
const site2 = vendorTotals({ bills: afterPay, vendorId: 'v-srk', projectId: 'p2' });
check('the two sites add back to the whole', site1.billed + site2.billed, t1.billed);
check('...and so does the money paid', site1.paid + site2.paid, t1.paid);

console.log('\n--- 11. Old bills with a typed name and no id still belong to the shop ---');
const legacy = [...afterPay, { ...bill('old1', 2, 25000, 0), vendorId: undefined }];
check('a name-only bill is counted',
  vendorTotals({ bills: legacy, vendorId: 'v-srk', vendorName: 'SRK Cements' }).billed, 5 * L + 25000);
check('...and it is payable like any other',
  openBills(legacy, 'v-srk', 'SRK Cements').some((o) => o.bill.id === 'old1'), true);
check('but not without the name to match on',
  vendorTotals({ bills: legacy, vendorId: 'v-srk' }).billed, 5 * L);

fs.unlinkSync(out);
console.log('\n' + (failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'));
process.exit(failures === 0 ? 0 : 1);
