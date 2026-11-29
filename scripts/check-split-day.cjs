/**
 * A DAY SPLIT BETWEEN SITES - proves the arithmetic of lib/siteParts.ts everywhere it is used.
 *
 * Ashwath, 27 Nov 2026, from Alpha's client: a man works half a day at one site and half at
 * another, or a part at each of three. The day's pay must not change; each site carries its
 * part; every figure must still add back to the whole (₹1,000 in thirds = 333 + 333 + 334).
 *
 *   npm run test:splitday        (pure functions, no Firebase)
 */
const os = require('os');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const lib = path.join(__dirname, '..', 'src', 'lib').split(path.sep).join('/');
const entry = path.join(os.tmpdir(), 'split-day-entry-' + process.pid + '.ts');
const out = path.join(os.tmpdir(), 'split-day-' + process.pid + '.cjs');
fs.writeFileSync(entry, [
  `export * from '${lib}/siteParts';`,
  `export { dayPayments, buildSiteLabour } from '${lib}/siteLabour';`,
  `export { buildWageBalances } from '${lib}/ledger';`,
  `export { buildSiteCost } from '${lib}/siteCost';`,
  `export { buildLabourSheet, personDayLines } from '${lib}/labourSheet';`,
  `export { buildTeams } from '${lib}/teams';`,
].join('\n'));
esbuild.buildSync({ entryPoints: [entry], outfile: out, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error' });
const L = require(out);

let failures = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}  =  ${JSON.stringify(got)}${ok ? '' : '   (wanted ' + JSON.stringify(want) + ')'}`);
};

const A = 'akhas', B = 'rajiv', C = 'workshop';
const projects = [{ id: A, title: 'Akhas Vethanager' }, { id: B, title: 'Rajiv Nagar' }, { id: C, title: 'Workshop' }];
const workforce = [
  { id: 'kumar', name: 'Kumar', type: 'Coolie', isActive: true, dailyWage: 900 },
  { id: 'ravi', name: 'Ravi', type: 'Coolie', isActive: true, dailyWage: 1000 },
  { id: 'mason', name: 'Mason Raju', type: 'Subcontractor', isActive: true, dailyWage: 1200 },
  { id: 'man', name: 'Man', type: 'Coolie', isActive: true, dailyWage: 700, worksUnderId: 'mason' },
];
const D = (d) => new Date(2026, 10, d).getTime();
const att = [
  // Kumar: one day split half and half.
  { workforceId: 'kumar', date: D(23), status: 'Present', wagesEarned: 900, projectId: A, siteParts: [{ projectId: A, share: 0.5 }, { projectId: B, share: 0.5 }] },
  // Ravi: ₹1,000 in thirds - must come back to 1,000 exactly.
  { workforceId: 'ravi', date: D(23), status: 'Present', wagesEarned: 1000, projectId: A, siteParts: [{ projectId: A, share: 1 / 3 }, { projectId: B, share: 1 / 3 }, { projectId: C, share: 1 / 3 }] },
  // An ordinary day, never split - must behave exactly as before.
  { workforceId: 'ravi', date: D(24), status: 'Present', wagesEarned: 1000, projectId: B },
  // A head with two helpers, the day ¾ at Akhas and ¼ at Rajiv Nagar.
  { workforceId: 'mason', date: D(24), status: 'Present', wagesEarned: 1200, projectId: A, unnamedHelpers: { count: 2, rate: 600, amounts: [600, 600] }, siteParts: [{ projectId: A, share: 0.75 }, { projectId: B, share: 0.25 }] },
];

console.log('\n1. The parts');
check('½ + ½ of 900', L.splitAmount(900, L.partsOf(att[0])), [450, 450]);
check('thirds of 1,000 add back to 1,000', L.splitAmount(1000, L.partsOf(att[1])), [333, 333, 334]);
check('a day without parts is wholly at its site', L.partsOf(att[2]), [{ projectId: B, share: 1 }]);
check('Kumar\'s day is at Rajiv Nagar too', L.isAtSite(att[0], B), true);
check('label', L.partsLabel(att[0], (id) => projects.find((p) => p.id === id).title), 'Akhas Vethanager ½ · Rajiv Nagar ½');
check('changing one part keeps a whole day', L.withShare(L.partsOf(att[0]), A, 0.75).map((p) => p.share), [0.75, 0.25]);
check('adding a third site makes thirds', L.withSite([{ projectId: A, share: 0.5 }, { projectId: B, share: 0.5 }], C).map((p) => +p.share.toFixed(3)), [0.333, 0.333, 0.333]);
check('removing a site gives the rest the day', L.withoutSite(L.partsOf(att[1]), C).map((p) => p.share), [0.5, 0.5]);

console.log('\n2. What each man is owed does not change');
const bal = L.buildWageBalances({ workforce, attendance: att, wagePayments: [] });
const owed = Object.fromEntries(bal.map((b) => [b.workforceId, b.owed]));
check('Kumar owed', owed.kumar, 900);
check('Ravi owed', owed.ravi, 2000);
check('Mason owed (his 1,200 + helpers 1,200)', owed.mason, 2400);
check('Kumar\'s sites', bal.find((b) => b.workforceId === 'kumar').projectIds, [A, B]);

console.log('\n3. Each site carries its part');
const dayPay = L.dayPayments({ workforce, attendance: att, wagePayments: [] });
const site = (id) => L.buildSiteLabour({ projectId: id, workforce, attendance: att, assignments: [], dayPay });
const a = site(A), b = site(B), c = site(C);
check('Akhas wages = 450 + 333 + (1,200 + 1,200) × ¾', a.totals.earned, 450 + 333 + 1800);
check('Rajiv Nagar wages = 450 + 333 + 1,000 + 2,400 × ¼', b.totals.earned, 450 + 333 + 1000 + 600);
check('Workshop wages = 334', c.totals.earned, 334);
check('all sites together = everything owed', a.totals.earned + b.totals.earned + c.totals.earned, 900 + 2000 + 2400);
check('Kumar\'s days at Akhas', a.people.find((p) => p.workforceId === 'kumar').days, 0.5);

const cost = (id) => L.buildSiteCost({ projectId: id, attendance: att, wagePayments: [], workforce, bills: [], assignments: [], payBacks: [], expenses: [], dayPay });
check('site cost labour, Akhas', cost(A).labour.cost, 2583);
check('site cost labour, Rajiv Nagar', cost(B).labour.cost, 2383);
check('site cost labour, Workshop', cost(C).labour.cost, 334);

console.log('\n4. Paying the man pays every part');
const pay = [{ id: 'p1', workforceId: 'kumar', workforceName: 'Kumar', amount: 500, date: D(25), paymentMethod: 'Cash' }];
const dp2 = L.dayPayments({ workforce, attendance: att, wagePayments: pay });
const a2 = L.buildSiteLabour({ projectId: A, workforce, attendance: att, assignments: [], dayPay: dp2 });
const b2 = L.buildSiteLabour({ projectId: B, workforce, attendance: att, assignments: [], dayPay: dp2 });
const kA = a2.people.find((p) => p.workforceId === 'kumar'), kB = b2.people.find((p) => p.workforceId === 'kumar');
check('Kumar unpaid at Akhas + Rajiv Nagar = his 400 still owed', kA.unpaid + kB.unpaid, 400);
check('...split by the parts', [kA.unpaid, kB.unpaid], [200, 200]);

console.log('\n5. The week\'s labour sheet');
const sheet = L.buildLabourSheet({ from: D(22), to: D(28), workforce, records: att, wagePayments: [], payBacks: [], projects, categoryOf: () => 'labour' });
const kRow = sheet.rows.find((r) => r.personId === 'kumar');
const kCell = kRow.cells.find((x) => x.worked);
check('the box keeps the whole day', [kCell.amount, kCell.units], [900, 1]);
check('...with both parts', kCell.parts.map((p) => [p.siteName, p.amount]), [['Akhas Vethanager', 450], ['Rajiv Nagar', 450]]);
check('...and both tags in the box', /½.*½/.test(kCell.siteTag), true);
check('Kumar by site', kRow.bySite.map((s) => [s.name, s.days, s.amount]), [['Akhas Vethanager', 0.5, 450], ['Rajiv Nagar', 0.5, 450]]);
const sheetA = L.buildLabourSheet({ from: D(22), to: D(28), siteId: A, workforce, records: att, wagePayments: [], payBacks: [], projects, categoryOf: () => 'labour' });
const kA3 = sheetA.rows.find((r) => r.personId === 'kumar');
check('Akhas sheet: only Akhas\'s half', [kA3.amount, kA3.days], [450, 0.5]);
const helpersA = sheetA.rows.filter((r) => r.kind === 'helper').reduce((s, r) => s + r.amount, 0);
check('Akhas sheet: ¾ of the mason\'s helpers', helpersA, 900);

console.log('\n6. A man\'s breakdown and his team');
const lines = L.personDayLines({ personId: 'kumar', records: att, wagePayments: [], payBacks: [], projects });
check('site column says both parts', lines[0].siteName, 'Akhas Vethanager ½ · Rajiv Nagar ½');
const linesB = L.personDayLines({ personId: 'kumar', records: att, wagePayments: [], payBacks: [], projects, siteId: B });
check('at Rajiv Nagar only its half', linesB[0].amount, 450);
const owedLookup = new Map(bal.map((x) => [x.workforceId, x]));
const team = L.buildTeams({ workforce, owedLookup, payBacks: [], records: att, projects }).find((t) => t.head.id === 'mason');
check('team per-site split', team.siteRows.map((r) => [r.title, r.wages]).sort(), [['Akhas Vethanager', 1800], ['Rajiv Nagar', 600]]);

console.log('');
if (failures) { console.log(failures + ' FAILED'); process.exit(1); }
console.log('ALL CHECKS PASSED');
