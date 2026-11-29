/**
 * PROVE WHAT A SITE HAS COST - the case Ashwath raised on 13 Nov 2026:
 * "the labour cost is not visible inside the sites".
 *
 * One site, with everything that used to go missing: a man who worked at two
 * sites and was paid once (booked to the OTHER site), a week of unpaid wages, a
 * part-paid shop bill and an unpaid one, cement moved to another site, a
 * contractor part-paid, money a mason spent from his pocket, a supervisor's cash,
 * and the expenses that only RECORD paying those things - which must not be
 * counted a second time.
 *
 * Run: node scripts/check-site-cost.cjs      (npm run test:sitecost)
 * No emulator, no network, no Firebase.
 */
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');

const out = path.join(os.tmpdir(), 'site-cost-check-' + process.pid + '.cjs');
const fs = require('fs');
const lib = path.join(__dirname, '..', 'src', 'lib').split(path.sep).join('/');
const entry = path.join(os.tmpdir(), 'site-cost-entry-' + process.pid + '.ts');
fs.writeFileSync(entry, `export * from '${lib}/siteCost';
export { buildWageSplit } from '${lib}/wageSplit';`);
esbuild.buildSync({ entryPoints: [entry], outfile: out, bundle: true, platform: 'node', format: 'cjs' });
const { buildSiteCost, buildSiteOtherCosts, siteProfit, isSettlementExpense, siteMoney, buildWageSplit } = require(out);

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

const workforce = [
  { id: 'kumar', name: 'Kumar', type: 'Coolie', dailyWage: 700, isActive: true },
  { id: 'ramesh', name: 'Ramesh', type: 'Subcontractor', dailyWage: 1000, isActive: true },
];

const day = (workforceId, n, projectId, status, wagesEarned, extra = {}) =>
  ({ id: workforceId + '_' + D(n), workforceId, date: D(n), projectId, status, wagesEarned, ...extra });

const attendance = [
  // Kumar: five days at A, two at B.
  day('kumar', 2, A, 'Present', 700), day('kumar', 3, A, 'Present', 700), day('kumar', 4, A, 'Present', 700),
  day('kumar', 5, A, 'Present', 700), day('kumar', 6, A, 'Present', 700),
  day('kumar', 9, B, 'Present', 700), day('kumar', 10, B, 'Present', 700),
  // Ramesh at A: a day with two helpers, a day with overtime, and a day absent.
  day('ramesh', 2, A, 'Present', 1000, { unnamedHelpers: { count: 2, rate: 1000, amounts: [600, 500] } }),
  day('ramesh', 3, A, 'Present', 1000, { overtimeAmount: 200 }),
  day('ramesh', 4, A, 'Absent', 0),
];

// Kumar was handed 2,000 once - and the payment was booked to site B (the old site box;
// since 29 Nov 2026 it decides nothing). Ramesh was given back the 1,200 he spent (p2).
const wagePayments = [
  { id: 'wp1', workforceId: 'kumar', workforceName: 'Kumar', amount: 2000, date: D(10), projectId: B, paymentMethod: 'Cash' },
  { id: 'wp2', workforceId: 'ramesh', workforceName: 'Ramesh', amount: 1200, date: D(3), payBackIds: ['p2'], payBackAmount: 1200, paymentMethod: 'Cash' },
];

const bills = [
  { id: 'b1', vendorName: 'SRK Cements', projectId: A, amount: 100000, paidAmount: 60000, date: D(1), status: 'Partial', payments: [] },
  { id: 'b2', vendorName: 'Anand Steel', projectId: A, amount: 40000, paidAmount: 0, date: D(3), status: 'Unpaid', payments: [] },
  { id: 'b3', vendorName: 'SRK Cements', projectId: B, amount: 30000, paidAmount: 30000, date: D(4), status: 'Paid', payments: [] },
];

// 20 bags of cement went from A to B; one cancelled move must count for nothing.
const transfers = [
  { id: 't1', productId: 'cement', productName: 'Cement', fromSite: A, toSite: B, quantity: 20, rate: 400, amount: 8000, date: D(6) },
  { id: 't2', productId: 'cement', productName: 'Cement', fromSite: A, toSite: B, quantity: 99, rate: 400, amount: 39600, date: D(7), voided: true },
];

const assignments = [
  { id: 'c1', projectId: A, workforceId: 'ganesh', agreedValue: 60000, totalPaid: 20000, status: 'active', progressPercentage: 40 },
];

const payBacks = [
  { id: 'p1', workforceId: 'ramesh', projectId: A, amount: 500, status: 'owed', date: D(3) },
  { id: 'p2', workforceId: 'ramesh', projectId: A, amount: 1200, status: 'paid', date: D(2) },
  { id: 'p3', workforceId: 'ramesh', projectId: A, amount: 300, status: 'owed', date: D(2), voided: true },
];

const supervisorSpends = [
  { id: 's1', workforceId: 'murugan', projectId: A, amount: 4000, date: D(5) },
  { id: 's2', workforceId: 'murugan', projectId: B, amount: 900, date: D(5) },
];

const expenses = [
  // These four only RECORD paying something counted above. None may be added again.
  { id: 'e1', projectId: A, amount: 60000, category: 'Purchases / Bills', billId: 'b1', paymentBatchId: 'x', payeeName: 'SRK' },
  { id: 'e2', projectId: A, amount: 20000, category: 'Labour/Contractor', contractorPaymentId: 'cp1', payeeName: 'Ganesh' },
  { id: 'e3', projectId: B, amount: 2000, category: 'Labour/Contractor', wagePaymentId: 'wp1', payeeName: 'Kumar' },
  { id: 'e4', projectId: A, amount: 20000, category: 'Advance', advanceId: 'adv1', payeeName: 'Murugan' },
  // An old bill payment saved with the category and no link.
  { id: 'e5', projectId: A, amount: 5000, category: 'Purchases / Bills', payeeName: 'SRK' },
  // Real other costs of the site.
  { id: 'e6', projectId: A, amount: 2000, category: 'Transport', payeeName: 'Ravi Transport' },
  { id: 'e7', projectId: A, amount: 0, originalAmount: 600, voided: true, category: 'Food', payeeName: 'Mess' },
  { id: 'e8', amount: 9999, category: 'Office', payeeName: 'No site' },
  { id: 'e9', amount: 1200, category: 'Labour/Contractor', wagePaymentId: 'wp2', payeeName: 'Ramesh' },
];

const input = { attendance, wagePayments, workforce, bills, transfers, assignments, payBacks, supervisorSpends, expenses };
const a = buildSiteCost({ projectId: A, ...input });
const b = buildSiteCost({ projectId: B, ...input });
const wageSplit = buildWageSplit({ workforce, attendance, wagePayments, payBacks });

console.log('--- 1. Labour is counted the day it is worked, at the site it was worked ---');
check('site A labour cost (Kumar 3,500 + Ramesh 2,100 + 1,200)', a.labour.cost, 6800);
check('...man-days at A (absent counts for nothing)', a.labour.days, 7);
check('Kumar earned at A', a.labour.people.find((p) => p.workforceId === 'kumar').earned, 3500);
check('Ramesh earned at A, helpers and overtime included', a.labour.people.find((p) => p.workforceId === 'ramesh').earned, 3300);
check('site B labour cost', b.labour.cost, 1400);

console.log('--- 2. One payment, two sites: it pays his OLDEST days first, wherever (29 Nov 2026) ---');
check('Kumar still owed at A (2,000 pays 2 + 3 Nov and 600 of 4 Nov, all at A: 3,500 - 2,000)', a.labour.people.find((p) => p.workforceId === 'kumar').toPay, 1500);
check('Kumar still owed at B (the site box said B; his B days are newer, so unpaid)', b.labour.people.find((p) => p.workforceId === 'kumar').toPay, 1400);
check('the two sites add back to everything he is owed', a.labour.people.find((p) => p.workforceId === 'kumar').toPay + b.labour.toPay, 2900);
check('labour still to pay at A (Kumar 1,500 + Ramesh 3,300)', a.labour.toPay, 4800);
check('labour paid at A', a.labour.paid, 2000);
check('the 2,000 is on A, the site of the days it paid - not on B where it was booked', wageSplit.get('wp1').sites, [{ projectId: A, amount: 2000 }]);
check('the 1,200 given back is on A, where Ramesh spent it', wageSplit.get('wp2').payBacks, [{ projectId: A, amount: 1200 }]);

console.log('--- 3. Materials are counted when the bill is raised, and move with the material ---');
check('billed for A', a.materials.billed, 140000);
check('moved out of A (the cancelled move ignored)', a.materials.movedOut, 8000);
check('materials cost at A', a.materials.cost, 132000);
check('still to pay the shops for A', a.materials.toPay, 80000);
check('paid to the shops for A: a move out pays nobody', a.materials.paid, 60000);
check('paid for B: material moved IN was not paid for by B', b.materials.paid, 30000);
check('materials cost at B = its bill + what arrived', b.materials.cost, 38000);
check('nothing was created or lost by the move', a.materials.cost + b.materials.cost, 170000);

console.log('--- 4. Contractors, pay-backs and supervisor cash ---');
check('contractor cost at A = what was agreed', a.contractors.cost, 60000);
check('...still to pay him', a.contractors.toPay, 40000);
check('pay-backs at A (cancelled one ignored)', a.payBacks.cost, 1700);
check('...still owed back', a.payBacks.toPay, 500);
check('supervisor cash spent at A', a.siteCash, 4000);

console.log('--- 5. Paying for something is not a second cost ---');
check('a bill payment is a settlement', isSettlementExpense(expenses[0]), true);
check('a contractor payment is a settlement', isSettlementExpense(expenses[1]), true);
check('a wage payment is a settlement', isSettlementExpense(expenses[2]), true);
check('an advance is a settlement', isSettlementExpense(expenses[3]), true);
check('an old unlinked bill payment is a settlement', isSettlementExpense(expenses[4]), true);
check('transport is a real cost', isSettlementExpense(expenses[5]), false);
check('other costs at A = transport only', a.other, 2000);

console.log('--- 5b. The "Other" tile, line by line (its own page, 18 Nov 2026) ---');
const oc = buildSiteOtherCosts({ projectId: A, payBacks, supervisorSpends, expenses, workforce: [...workforce, { id: 'murugan', name: 'Murugan' }] });
// Since UPGRADES 16 (22 Nov 2026) the tile reads paid / to pay back, with supervisor cash
// beside it. e4 is an advance booked to site A by hand: it is money paid out there, so it
// is a line too (else it would be in Paid out and on no list).
check('the lines are: transport, the advance booked to A, supervisor cash, two pay-backs (cancelled ones and payments of other things left out)',
  oc.lines.map((l) => l.kind + ':' + l.id).sort(), ['expense:e4', 'expense:e6', 'payback:p1', 'payback:p2', 'supervisor:s1']);
check('the page lists everything: 2,000 + 20,000 + 4,000 supervisor + 1,700 pay-backs', oc.total, 27700);
check('the lines add up to the page total', oc.lines.reduce((s, l) => s + l.amount, 0), oc.total);
const mA5 = siteMoney({ projectId: A, contract: 300000, payments: [], expenses, cost: a, wageSplit });
check('page "Paid" (expenses + paid back with wages) = the tile\x27s paid = the Other part of the site\x27s Paid out', oc.expenses + oc.payBacks.paid, mA5.paidParts.other);
check('page "To pay back" = the tile\x27s to pay', oc.payBacks.toPay, a.payBacks.toPay);
check('page "Supervisor cash" = the tile\x27s note', oc.siteCash, a.siteCash);
check('the cost model still counts the advance through its spends, not twice', a.other, 2000);
check('still to pay on the page = the tile\'s', oc.lines.reduce((s, l) => s + l.toPay, 0), a.payBacks.toPay);
check('newest first', oc.lines.map((l) => l.date).join() === [...oc.lines].sort((x, y) => y.date - x.date).map((l) => l.date).join(), true);
check('the supervisor is named from the workforce list', oc.lines.find((l) => l.kind === 'supervisor').who, 'Murugan');
check('site B has only its own supervisor cash', buildSiteOtherCosts({ projectId: B, payBacks, supervisorSpends, expenses }).total, 900);

console.log('--- 6. The whole site ---');
check('site A has cost', a.total.cost, 206500);
check('...of which still to pay', a.total.toPay, 125300);
check('...of which paid (cash that actually left)', a.total.paid, 89200);
check('cost = paid + to pay - material moved out', a.total.paid + a.total.toPay - a.materials.movedOut + a.materials.movedIn, a.total.cost);
check('the old screen would have said (cash expenses tagged to A)', expenses.filter((e) => e.projectId === A).reduce((s, e) => s + e.amount, 0), 107000);

console.log('--- 7. What that does to the profit ---');
const p = siteProfit({ contract: 300000, budget: 200000, cost: a.total.cost });
check('planned profit', p.plannedProfit, 100000);
check('gone past the budget by', p.overBudget, 6500);
check('profit as it stands', p.profitNow, 93500);
const within = siteProfit({ contract: 300000, budget: 200000, cost: 150000 });
check('inside the budget: nothing eaten', within.overBudget, 0);
check('...budget left', within.budgetLeft, 50000);
const noBudget = siteProfit({ contract: 300000, cost: a.total.cost });
check('no budget set: contract less cost', noBudget.profitNow, 93500);

console.log('--- 8. The site money as the owner reads it (Ashwath, 19 Nov 2026) ---');
// His client's case on delivery day: a contractor agreed at Rs 10,000 for the site,
// then Rs 5,000 paid to him. Cost so far said Rs 15,000.
const C = 'site-C';
const contract10k = [{ id: 'c1', projectId: C, workforceId: 'ravi', agreedValue: 10000, totalPaid: 0, status: 'active' }];
const loose = [{ id: 'x1', projectId: C, amount: 5000, category: 'Labour/Contractor', payeeType: 'workforce', payeeId: 'ravi' }];
const base = { projectId: C, attendance: [], wagePayments: [], workforce, bills: [], assignments: contract10k, payBacks: [], expenses: loose };
const before = buildSiteCost(base);
check('BEFORE: the old "cost so far" = whole contract + the payment again', before.total.cost, 15000);
const mBefore = siteMoney({ projectId: C, contract: 50000, payments: [{ projectId: C, amount: 20000 }], expenses: loose, cost: before, wageSplit });
check('paid out = only money that left', mBefore.paidOut, 5000);
check('cash in hand = 20,000 received - 5,000 paid', mBefore.cashInHand, 15000);
// Paid the right way: the payment is against his contract, so it comes off it.
const paidRight = [{ ...contract10k[0], totalPaid: 5000 }];
const linked = [{ ...loose[0], contractorPaymentId: 'cp1' }];
const after = buildSiteCost({ ...base, assignments: paidRight, expenses: linked });
const m = siteMoney({ projectId: C, contract: 50000, payments: [{ projectId: C, amount: 20000 }, { projectId: C, amount: 0, voided: true }], expenses: linked, cost: after, wageSplit });
check('paid against the contract: paid out 5,000', m.paidOut, 5000);
check('...left on the contractor = 10,000 - 5,000', m.toPay, 5000);
check('...one line, named', m.toPayParts.map((p) => p.label + ' ' + p.amount), ['Left on contractors 5000']);
check('...used up so far = 5,000 paid + 5,000 promised, not 15,000', m.committed, 10000);
check('a deleted (voided) income adds nothing', m.received, 20000);
check('still to collect from the customer', m.toCollect, 30000);
const mA = siteMoney({ projectId: A, contract: 300000, payments: [], expenses, cost: a, wageSplit });
check('site A: paid out = its expenses + the 2,000 wages its days took + the 1,200 given back for what was spent there (29 Nov 2026)', mA.paidOut, 110200);
check('site A: paid split by what it paid adds back to paid out exactly', mA.paidParts.labour + mA.paidParts.materials + mA.paidParts.contractors + mA.paidParts.other, mA.paidOut);
check('the delivery-day payment, once linked, counts under contractors', m.paidParts, { labour: 0, materials: 0, contractors: 5000, other: 0 });
check('...and while loose it is "other"', mBefore.paidParts.other, 5000);
check('site A: still to pay = wages + bills + contractor + pay back', mA.toPay, a.labour.toPay + a.materials.toPay + a.contractors.toPay + a.payBacks.toPay);

console.log('--- 9. A contractor on a job price is marked present, never paid by the day (UPGRADES 18) ---');
const J = 'site-J';
const jobDay = [{ id: 'j1', projectId: J, workforceId: 'ravi', date: D(3), status: 'Present', wagesEarned: 0, paidByJob: true, menCount: 4 }];
const j = buildSiteCost({ projectId: J, attendance: jobDay, wagePayments: [], workforce, bills: [], assignments: [], payBacks: [], expenses: [] });
check('his day adds no labour days', j.labour.days, 0);
check('...and no labour cost, no wages owed', [j.labour.cost, j.labour.toPay], [0, 0]);

console.log(failures ? '\n' + failures + ' CHECK(S) FAILED' : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
