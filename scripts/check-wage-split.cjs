/**
 * WAGES PAID IN ONE AMOUNT, DIVIDED BETWEEN THE SITES BY THE DAYS IT PAID - proves
 * lib/wageSplit.ts and the oldest-day-first rule in lib/siteLabour.ts.
 *
 * Ashwath, 29 Nov 2026: "Saturday, when my client enters 6,000 rupees ... 900 should
 * reduce from the oldest to the recent one ... and it should properly get divided between
 * the sites he worked in for that day based on the attendance."
 *
 *   npm run test:wagesplit        (pure functions, no Firebase)
 */
const os = require('os');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const lib = path.join(__dirname, '..', 'src', 'lib').split(path.sep).join('/');
const entry = path.join(os.tmpdir(), 'wage-split-entry-' + process.pid + '.ts');
const out = path.join(os.tmpdir(), 'wage-split-' + process.pid + '.cjs');
fs.writeFileSync(entry, [
  `export * from '${lib}/wageSplit';`,
  `export { dayPayments, dayKey } from '${lib}/siteLabour';`,
  `export { buildWageBalances } from '${lib}/ledger';`,
  `export { buildSiteCost, siteMoney } from '${lib}/siteCost';`,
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
const SITES = [A, B, C];
const D = (d) => new Date(2026, 10, d).getTime();
const workforce = [
  { id: 'kumar', name: 'Kumar', type: 'Coolie', isActive: true, dailyWage: 900 },
  { id: 'mason', name: 'Mason Raju', type: 'Subcontractor', isActive: true, dailyWage: 1200 },
  { id: 'man', name: 'Man', type: 'Coolie', isActive: true, dailyWage: 700, worksUnderId: 'mason' },
];
const day = (who, d, site, extra = {}) => ({ id: who + '_' + D(d), workforceId: who, date: D(d), status: 'Present', wagesEarned: who === 'kumar' ? 900 : who === 'mason' ? 1200 : 700, projectId: site, ...extra });

// Kumar, ₹900 a day. Last Saturday unpaid (Workshop), then this week at three sites,
// Monday split half and half, Saturday at Rajiv Nagar.
const kumarDays = [
  day('kumar', 21, C),
  day('kumar', 23, A, { siteParts: [{ projectId: A, share: 0.5 }, { projectId: B, share: 0.5 }] }),
  day('kumar', 24, A),
  day('kumar', 25, B),
  day('kumar', 26, C),
  day('kumar', 27, A),
  day('kumar', 28, B),
];
const pay = (id, who, amount, d, extra = {}) => ({ id, workforceId: who, workforceName: who, amount, date: D(d) + 1, paymentMethod: 'Cash', expenseId: 'e-' + id, createdAt: 0, createdBy: 'x', ...extra });
const expOf = (p) => ({ id: 'e-' + p.id, amount: p.amount, date: p.date, category: 'Labour/Contractor', description: 'Wages', wagePaymentId: p.id, projectId: p.projectId, voided: p.voided });

const siteFigures = (attendance, wagePayments, payBacks, split) => {
  const expenses = wagePayments.map(expOf);
  const rows = {};
  for (const s of SITES) {
    const cost = L.buildSiteCost({ projectId: s, attendance, wagePayments, workforce, bills: [], assignments: [], payBacks, expenses });
    const money = L.siteMoney({ projectId: s, payments: [], expenses, cost, wageSplit: split });
    rows[s] = { labourPaid: money.paidParts.labour, labourPaidByDays: cost.labour.paid, otherPaid: money.paidParts.other, paidOut: money.paidOut };
  }
  return rows;
};

console.log('\n1. Saturday: ₹6,000 for Kumar - oldest day first, each day by its sites');
{
  const p = pay('sat', 'kumar', 6000, 28, { projectId: A }); // an OLD-style payment booked to one site: ignored
  const dp = L.dayPayments({ workforce, attendance: kumarDays, wagePayments: [p] });
  check('last Saturday (oldest) paid in full', dp.get('kumar_' + D(21)).paid, 900);
  check('Monday (split ½ + ½) paid in full', dp.get('kumar_' + D(23)).paid, 900);
  check('this Saturday (newest) part paid', [dp.get('kumar_' + D(28)).paid, dp.get('kumar_' + D(28)).unpaid], [600, 300]);
  const split = L.buildWageSplit({ workforce, attendance: kumarDays, wagePayments: [p], payBacks: [] }).get('sat');
  check('Workshop 900 + 900, Akhas 450 + 900 + 900, Rajiv Nagar 450 + 900 + 600', split.sites, [{ projectId: A, amount: 2250 }, { projectId: B, amount: 1950 }, { projectId: C, amount: 1800 }]);
  check('nothing paid ahead', split.ahead, 0);
  check('the parts add back to ₹6,000', L.splitTotal(split), 6000);
  check('days reached per site: Akhas ½ + 1 + 1, Rajiv Nagar ½ + 1 + this Saturday (part paid)', split.days.map((d) => [d.projectId, d.days, d.partial]), [[C, 2, false], [A, 2.5, false], [B, 2.5, true]]);
  const f = siteFigures(kumarDays, [p], [], L.buildWageSplit({ workforce, attendance: kumarDays, wagePayments: [p], payBacks: [] }));
  check('each site\'s Labour "paid" = what its days have been paid', SITES.map((s) => f[s].labourPaid === f[s].labourPaidByDays), [true, true, true]);
  check('Akhas Paid out (not the whole ₹6,000 the old site box put there)', f[A].paidOut, 2250);
  check('Rajiv Nagar Paid out', f[B].paidOut, 1950);
  check('Workshop Paid out', f[C].paidOut, 1800);
  check('the three sites add up to the payment', f[A].paidOut + f[B].paidOut + f[C].paidOut, 6000);
  const parts = L.expenseParts(expOf(p), L.buildWageSplit({ workforce, attendance: kumarDays, wagePayments: [p], payBacks: [] }));
  check('the expense reads as its sites', L.partsText(parts, (id) => ({ akhas: 'Akhas', rajiv: 'Rajiv Nagar', workshop: 'Workshop' })[id]), 'Akhas ₹2,250 · Rajiv Nagar ₹1,950 · Workshop ₹1,800');
}

console.log('\n2. An advance on Wednesday, then Saturday - the first money pays the oldest days');
{
  const adv = pay('adv', 'kumar', 1000, 25, { isAdvance: true, projectId: B });
  const sat = pay('sat', 'kumar', 6000, 28);
  const m = L.buildWageSplit({ workforce, attendance: kumarDays, wagePayments: [sat, adv], payBacks: [] });
  check('advance: last Saturday Workshop 900 + Monday Akhas 100', m.get('adv').sites, [{ projectId: C, amount: 900 }, { projectId: A, amount: 100 }]);
  check('Saturday: the rest of the week', m.get('sat').sites, [{ projectId: B, amount: 2250 }, { projectId: A, amount: 2150 }, { projectId: C, amount: 900 }]);
  check('Saturday paid ₹700 more than he had earned: ahead, no site yet', m.get('sat').ahead, 700);
  const more = [...kumarDays, day('kumar', 30, C)];
  const m2 = L.buildWageSplit({ workforce, attendance: more, wagePayments: [sat, adv], payBacks: [] });
  check('he works Monday at Workshop: the ₹700 moves onto it by itself', [m2.get('sat').ahead, m2.get('sat').sites.find((s) => s.projectId === C).amount], [0, 1600]);
}

console.log('\n3. A team paid through its head, with money he spent');
{
  const days = [day('mason', 23, A), day('mason', 24, B), day('man', 23, A), day('man', 24, C)];
  const pb = { id: 'pb1', workforceId: 'mason', workforceName: 'Mason Raju', projectId: A, amount: 500, reason: 'Tea', status: 'paid', date: D(23) };
  const p = pay('team', 'mason', 4000, 28, { teamAllocations: [{ workforceId: 'man', workforceName: 'Man', amount: 1400 }], payBackIds: ['pb1'], payBackAmount: 500 });
  const s = L.buildWageSplit({ workforce, attendance: days, wagePayments: [p], payBacks: [pb] }).get('team');
  check('wages: Akhas 1200 + 700, Rajiv Nagar 900 (his Tuesday part paid), Workshop 700', s.sites, [{ projectId: A, amount: 1900 }, { projectId: B, amount: 900 }, { projectId: C, amount: 700 }]);
  check('pay-back to the site it was spent at', s.payBacks, [{ projectId: A, amount: 500 }]);
  check('adds back to ₹4,000', L.splitTotal(s), 4000);
  const f = siteFigures(days, [p], [pb], L.buildWageSplit({ workforce, attendance: days, wagePayments: [p], payBacks: [pb] }));
  check('Akhas: Labour paid 1,900, Other (paid back) 500', [f[A].labourPaid, f[A].otherPaid, f[A].paidOut], [1900, 500, 2400]);
  check('every site\'s Labour paid matches its days', SITES.map((x) => f[x].labourPaid === f[x].labourPaidByDays), [true, true, true]);
}

console.log('\n4. A day saved with no site, then put on a site');
{
  const days = [day('kumar', 23, undefined), day('kumar', 24, A)];
  const p = pay('p', 'kumar', 1800, 28);
  check('no-site day carries "no site"', L.buildWageSplit({ workforce, attendance: days, wagePayments: [p], payBacks: [] }).get('p').sites, [{ projectId: '', amount: 900 }, { projectId: A, amount: 900 }]);
  days[0].projectId = B;
  check('put on Rajiv Nagar: the money moves with it', L.buildWageSplit({ workforce, attendance: days, wagePayments: [p], payBacks: [] }).get('p').sites, [{ projectId: A, amount: 900 }, { projectId: B, amount: 900 }]);
}

console.log('\n5. A deleted payment, and other expenses');
{
  const v = pay('v', 'kumar', 0, 28, { voided: true, originalAmount: 900 });
  check('a deleted payment pays no site', L.buildWageSplit({ workforce, attendance: kumarDays, wagePayments: [v], payBacks: [] }).get('v').sites, []);
  check('a deleted expense is nothing', L.expenseParts({ id: 'x', amount: 900, voided: true, wagePaymentId: 'v' }, new Map()), []);
  check('a shop bill stays at its own site', L.expenseParts({ id: 'b', amount: 5000, projectId: B, billId: 'bill1' }, new Map()), [{ projectId: B, amount: 5000, kind: 'own' }]);
  check('expenseAtSite of a plain expense', L.expenseAtSite({ id: 'c', amount: 300, projectId: C }, C, new Map()), 300);
}

console.log('\n6. What he is owed does not change');
{
  const p = pay('sat', 'kumar', 6000, 28, { projectId: A });
  const bal = L.buildWageBalances({ workforce, attendance: kumarDays, wagePayments: [p] }).find((b) => b.workforceId === 'kumar');
  const dp = L.dayPayments({ workforce, attendance: kumarDays, wagePayments: [p] });
  const unpaid = [...dp.values()].reduce((s, d) => s + d.unpaid, 0);
  check('owed on Wages Owed = his unpaid days', [bal.owed, unpaid], [300, 300]);
}

try { fs.unlinkSync(entry); fs.unlinkSync(out); } catch { /* temp files */ }
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
