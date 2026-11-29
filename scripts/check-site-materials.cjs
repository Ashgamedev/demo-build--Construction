/**
 * PROVE THE MATERIALS ARITHMETIC - bought, moved, sent back, counted, used, left.
 *
 * Ashwath, 13 Nov 2026: nobody types daily usage. Someone counts what is left
 * and the system works out the rest. This walks one site's cement through every
 * step and asserts each figure, plus the cases that must never lie: a material
 * that was never counted, a count entered the same day as a delivery, a count
 * that finds more than the books say, and cancelled records.
 *
 * Run: node scripts/check-site-materials.cjs      (npm run test:materials)
 * No emulator, no network, no Firebase.
 */
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');

const out = path.join(os.tmpdir(), 'site-materials-check-' + process.pid + '.cjs');
esbuild.buildSync({
  entryPoints: [path.join(__dirname, '..', 'src', 'lib', 'siteMaterials.ts')],
  outfile: out, bundle: true, platform: 'node', format: 'cjs',
});
const { buildSiteMaterials, availableQty, summariseMaterials, STORE_ID, placeOf, millis } = require(out);

let failures = 0;
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) console.log('  PASS  ' + label + '  =  ' + a);
  else { failures++; console.log('  FAIL  ' + label + '\n        expected ' + e + '\n        got      ' + a); }
}

const D = (n) => new Date(2026, 10, n).getTime(); // November 2026
const A = 'site-A';
const B = 'site-B';

const products = [
  { id: 'cement', name: 'Cement', unit: 'bag', isActive: true },
  { id: 'steel', name: 'TMT Steel', unit: 'kg', isActive: true },
  { id: 'sand', name: 'M-Sand', unit: 'load', isActive: true },
];

const line = (description, quantity, rate, productId) =>
  ({ id: description + quantity, description, quantity, rate, amount: quantity * rate, ...(productId ? { productId } : {}) });

const bill1 = {
  id: 'b1', vendorName: 'SRK', projectId: A, date: D(1), createdAt: D(1) + 1000, amount: 71000, paidAmount: 0, payments: [],
  lineItems: [
    line('Cement', 100, 400, 'cement'),
    line('tmt steel', 500, 60),          // typed, not picked: must still be matched by name
    line('Binding wire', 10, 100),       // matches no product: listed, money only
  ],
};
const bill2 = { id: 'b2', vendorName: 'SRK', projectId: A, date: D(5), createdAt: D(5) + 1000, amount: 21000, paidAmount: 0, payments: [], lineItems: [line('Cement', 50, 420, 'cement')] };
const bill3 = { id: 'b3', vendorName: 'SRK', projectId: A, date: D(8), createdAt: D(8) + 1000, amount: 12300, paidAmount: 0, payments: [], lineItems: [line('Cement', 30, 410, 'cement')] };
const billStore = { id: 'b4', vendorName: 'Sand yard', date: D(2), createdAt: D(2), amount: 15000, paidAmount: 0, payments: [], lineItems: [line('M-Sand', 3, 5000, 'sand')] };
const billNoLines = { id: 'b5', vendorName: 'Hardware', projectId: A, date: D(2), createdAt: D(2), amount: 8000, paidAmount: 0, payments: [] };

const count = (id, projectId, productId, productName, quantityLeft, n, made, extra = {}) =>
  ({ id, projectId, productId, productName, quantityLeft, date: D(n), createdAt: D(n) + made, ...extra });

const at = (place, o) => buildSiteMaterials({ place, products, transfers: [], counts: [], returns: [], ...o });
const cementOf = (rows) => rows.find((r) => r.productId === 'cement');
const steelOf = (rows) => rows.find((r) => r.productId === 'steel');

console.log('--- 1. Bought, and not yet counted: nothing is guessed ---');
let rows = at(A, { bills: [bill1, bill2, billNoLines] });
let c = cementOf(rows);
check('cement bought', c.boughtQty, 150);
check('...for', c.boughtAmount, 61000);
check('...average rate (61,000 / 150)', Math.round(c.avgRate * 100) / 100, 406.67);
check('on the books', c.bookQty, 150);
check('counted yet', c.counted, false);
check('left is unknown, not 150', c.leftQty, null);
check('used is unknown, not 0', c.usedQty, null);
check('a typed name is matched to its product', steelOf(rows).boughtQty, 500);
check('...and counts as linked', steelOf(rows).linked, true);
const wire = rows.find((r) => r.key === 'name::binding wire');
check('an item in no product list is still listed', wire && wire.boughtAmount, 1000);
check('...but not as a tracked material', wire.linked, false);
check('a bill with no lines adds no material rows', rows.length, 3);

console.log('--- 2. Counted: 40 bags left on the 6th ---');
const c1 = count('k1', A, 'cement', 'Cement', 40, 6, 5000);
rows = at(A, { bills: [bill1, bill2], counts: [c1] });
c = cementOf(rows);
check('left', c.leftQty, 40);
check('used = 150 - 40', c.usedQty, 110);
check('value lying there (40 x 406.67)', c.leftValue, 16267);

console.log('--- 3. 30 more bags arrive after the count ---');
rows = at(A, { bills: [bill1, bill2, bill3], counts: [c1] });
c = cementOf(rows);
check('left = 40 + 30', c.leftQty, 70);
check('used is unchanged', c.usedQty, 110);
check('on the books', c.bookQty, 180);

console.log('--- 4. 20 bags move to site B, 10 go back to the shop ---');
const move = { id: 't1', productId: 'cement', productName: 'Cement', unit: 'bag', fromSite: A, toSite: B, quantity: 20, rate: 407.22, amount: 8144, date: D(9), createdAt: D(9) };
const cancelledMove = { ...move, id: 't2', quantity: 999, amount: 1, voided: true };
const back = { id: 'r1', billId: 'b3', projectId: A, productId: 'cement', productName: 'Cement', quantity: 10, amount: 4100, date: D(10), createdAt: D(10), reason: 'extra' };
const cancelledReturn = { ...back, id: 'r2', quantity: 500, voided: true };
const moneyOnlyReturn = { id: 'r3', billId: 'b1', projectId: A, amount: 2000, date: D(10), createdAt: D(10), reason: 'damaged' };
rows = at(A, { bills: [bill1, bill2, bill3], counts: [c1], transfers: [move, cancelledMove], returns: [back, cancelledReturn, moneyOnlyReturn] });
c = cementOf(rows);
check('moved out', c.movedOutQty, 20);
check('returned', c.returnedQty, 10);
check('left = 70 - 20 - 10', c.leftQty, 40);
check('used is STILL 110 - moving and returning is not using', c.usedQty, 110);
check('in - out - used - left = 0', c.boughtQty + c.movedInQty - c.movedOutQty - c.returnedQty - c.usedQty - c.leftQty, 0);
check('can leave the site now', availableQty(c), 40);

console.log('--- 5. The other end of the move ---');
const rowsB = at(B, { bills: [bill1, bill2, bill3], transfers: [move, cancelledMove] });
const cb = cementOf(rowsB);
check('arrived at B', cb.movedInQty, 20);
check('...carrying its cost', cb.movedInAmount, 8144);
check('B has bought none itself', cb.boughtQty, 0);
check('B has not counted, so it can move out what the books say', availableQty(cb), 20);

console.log('--- 6. A newer count replaces the older one; a cancelled count is ignored ---');
const c2 = count('k2', A, 'cement', 'Cement', 25, 11, 0);
const cancelledCount = count('k3', A, 'cement', 'Cement', 0, 12, 0, { voided: true });
rows = at(A, { bills: [bill1, bill2, bill3], counts: [c1, c2, cancelledCount], transfers: [move], returns: [back] });
c = cementOf(rows);
check('left is what was last counted', c.leftQty, 25);
check('used = 180 - 30 - 25', c.usedQty, 125);

console.log('--- 7. Counted the same day as a delivery, after it was entered ---');
const sameDay = count('k4', A, 'steel', 'TMT Steel', 480, 1, 9000); // bill1 was made at +1000 that day
rows = at(A, { bills: [bill1], counts: [sameDay] });
let s = steelOf(rows);
check('the delivery is NOT added on top of the count', s.leftQty, 480);
check('used', s.usedQty, 20);
const before = count('k5', A, 'steel', 'TMT Steel', 0, 1, 10);   // counted before the bill was entered
rows = at(A, { bills: [bill1], counts: [before] });
s = steelOf(rows);
check('counted BEFORE the delivery was entered: it is added', s.leftQty, 500);

console.log('--- 7b. Bill dated by the purchase screen (UTC midnight) and counted the same day ---');
// new Date('2026-11-01').getTime() = UTC midnight, 05:30 in India; a count is saved at local midnight.
const utcBill = { ...bill1, id: 'b1u', date: new Date('2026-11-01').getTime(), createdAt: D(1) + 1000 };
rows = at(A, { bills: [utcBill], counts: [count('k4u', A, 'steel', 'TMT Steel', 300, 1, 9000)] });
s = steelOf(rows);
check('a same-day bill entered before the count is NOT added on top', s.leftQty, 300);
check('...used', s.usedQty, 200);

console.log('--- 7c. A linked line while the Products list is still loading ---');
rows = buildSiteMaterials({ place: A, bills: [utcBill], products: [], transfers: [], counts: [count('k4v', A, 'steel', 'TMT Steel', 300, 1, 9000)] });
s = rows.find((r) => r.key === 'steel');
check('still tracked by its stored link', s && s.linked, true);
check('...and its count still applies', s && s.leftQty, 300);

console.log('--- 8. A count that finds more than could be there ---');
rows = at(A, { bills: [bill1], counts: [count('k6', A, 'steel', 'TMT Steel', 600, 3, 0)] });
s = steelOf(rows);
check('flagged', s.overCount, true);
check('used is never negative', s.usedQty, 0);

console.log('--- 9. The company store ---');
check('a purchase with no site belongs to the store', placeOf(undefined), STORE_ID);
const store = at(STORE_ID, { bills: [bill1, billStore] });
check('only the store purchase is there', store.map((r) => r.name), ['M-Sand']);
check('...3 loads', store[0].boughtQty, 3);

console.log('--- 10. What is lying at the site, in rupees ---');
rows = at(A, { bills: [bill1, bill2, bill3], counts: [c2], transfers: [move], returns: [back] });
const sum = summariseMaterials(rows);
check('counted and left (25 bags x 407.22)', sum.leftValue, 10181);
check('materials never counted here', sum.uncounted, 1);
check('...their value on the books (500 kg steel)', sum.uncountedValue, 30000);

console.log('--- 11. Old and new timestamps compare correctly (checklist F6) ---');
check('a plain number', millis(1700000000000), 1700000000000);
check('a Firestore Timestamp', millis({ toMillis: () => 1700000000000 }), 1700000000000);
check('a serialised Timestamp', millis({ seconds: 1700000000, nanoseconds: 0 }), 1700000000000);

console.log(failures ? '\n' + failures + ' CHECK(S) FAILED' : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
