/**
 * PROVE THE "WHAT DOES THIS PAY?" CHOICES - from Green Valley Interiors (19 Nov 2026), ported to Alpha 22 Nov 2026.
 *
 * His client's case on delivery day: a contractor agreed Rs 10,000 at a site, then
 * Rs 5,000 recorded in Payments did not come off it. A payment to someone who is
 * owed must offer what he is owed - each contract per site, his wages, each unpaid
 * shop bill - with what is left on each, and refuse more than is left.
 *
 * Run: node scripts/check-paying-owed.cjs      (npm run test:owed)
 * No emulator, no network, no Firebase.
 */
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');

const out = path.join(os.tmpdir(), 'paying-owed-check-' + process.pid + '.cjs');
esbuild.buildSync({
  entryPoints: [path.join(__dirname, '..', 'src', 'lib', 'owedTo.ts')],
  outfile: out, bundle: true, platform: 'node', format: 'cjs',
});
const { owedToWorker, owedToShop, owedProblem } = require(out);

let failures = 0;
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) console.log('  PASS  ' + label + '  =  ' + a);
  else { failures++; console.log('  FAIL  ' + label + '\n        expected ' + e + '\n        got      ' + a); }
}

const sites = { villa: 'Kottar Villa', duplex: 'Vadasery Duplex' };
const siteName = (id) => sites[id] || 'No site';
const D = (n) => new Date(2026, 10, n).getTime();

console.log('A contractor with two contracts');
const assignments = [
  { id: 'a1', workforceId: 'ravi', projectId: 'villa', assignedScope: 'plumbing', agreedValue: 10000, totalPaid: 0, status: 'active', createdAt: D(1) },
  { id: 'a2', workforceId: 'ravi', projectId: 'duplex', assignedScope: 'tiling', agreedValue: 8000, totalPaid: 2000, status: 'active', createdAt: D(3) },
  { id: 'a3', workforceId: 'ravi', projectId: 'duplex', agreedValue: 5000, totalPaid: 5000, status: 'active', createdAt: D(2) },
  { id: 'a4', workforceId: 'ravi', projectId: 'villa', agreedValue: 9000, totalPaid: 1000, status: 'terminated', createdAt: D(2) },
  { id: 'b1', workforceId: 'someone-else', projectId: 'villa', agreedValue: 4000, totalPaid: 0, status: 'active', createdAt: D(1) },
];
const ravi = owedToWorker({ workforceId: 'ravi', assignments, siteName });
check('offers each live contract with money left, oldest first', ravi.map((i) => i.label + ' ' + i.left), ['Kottar Villa — plumbing 10000', 'Vadasery Duplex — tiling 6000']);
check('a fully paid contract is not offered', ravi.some((i) => i.key === 'contract:a3'), false);
check('a terminated contract is not offered', ravi.some((i) => i.key === 'contract:a4'), false);
check('another man\'s contract is never offered', ravi.some((i) => i.key === 'contract:b1'), false);
check('the contract carries its site, so the payment lands there', ravi[0].projectId, 'villa');
check('5,000 against the 10,000 contract is fine', owedProblem(ravi[0], 5000), null);
check('...and 11,000 is refused, saying by how much', owedProblem(ravi[0], 11000), 'That is ₹1,000 more than is owed on this (₹10,000). Lower the amount, or pay the extra as "Something extra".');
check('nothing entered is refused', owedProblem(ravi[0], 0), 'Enter how much is being paid.');

console.log('A coolie who is owed wages');
const kumar = owedToWorker({ workforceId: 'kumar', assignments, siteName, wagesOwed: 3500 });
check('wages owed offered', kumar.map((i) => i.kind + ' ' + i.left), ['wages 3500']);
check('nothing owed = nothing offered (a plain expense, as before)', owedToWorker({ workforceId: 'kumar', assignments, siteName, wagesOwed: 0 }), []);
check('overpaid (negative balance) = nothing offered', owedToWorker({ workforceId: 'kumar', assignments, siteName, wagesOwed: -200 }), []);

console.log('A shop with unpaid bills');
const bills = [
  { id: 'x2', vendorId: 'srk', vendorName: 'SRK Traders', description: 'Cement 50 bags', amount: 20000, paidAmount: 5000, date: D(5), projectId: 'villa' },
  { id: 'x1', vendorId: 'srk', vendorName: 'SRK Traders', description: 'Steel', amount: 30000, paidAmount: 0, date: D(2), projectId: 'duplex' },
  { id: 'x3', vendorId: 'srk', vendorName: 'SRK Traders', description: 'Sand', amount: 4000, paidAmount: 4000, date: D(1), projectId: 'villa' },
  { id: 'y1', vendorId: 'other', vendorName: 'Other Shop', description: 'Paint', amount: 9000, paidAmount: 0, date: D(1), projectId: 'villa' },
];
const srk = owedToShop({ vendorId: 'srk', vendorName: 'SRK Traders', bills, siteName, formatDate: (ms) => new Date(ms).getDate() + ' Nov' });
check('first choice: all unpaid bills, oldest first, with the total', [srk[0].label, srk[0].left], ['Unpaid bills, oldest first', 45000]);
check('then each unpaid bill, oldest first, with what is left', srk.slice(1).map((i) => i.label + ' ' + i.left), ['Steel — Vadasery Duplex 30000', 'Cement 50 bags — Kottar Villa 15000']);
check('a paid bill is not offered', srk.some((i) => i.key === 'bill:x3'), false);
check('another shop\'s bill is never offered', srk.some((i) => i.key === 'bill:y1'), false);
check('one bill only: no separate "oldest first" line', owedToShop({ vendorId: 'other', vendorName: 'Other Shop', bills, siteName, formatDate: () => '' }).map((i) => i.kind), ['bill']);
check('a shop owed nothing: nothing offered', owedToShop({ vendorId: 'none', vendorName: 'Nobody', bills, siteName, formatDate: () => '' }), []);
check('16,000 on the cement bill (15,000 left) is refused', owedProblem(srk[2], 16000) !== null, true);

console.log('');
if (failures) { console.log(failures + ' FAILED'); process.exit(1); }
console.log('ALL PASSED');
