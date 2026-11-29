/**
 * PROVE A SITE'S LABOUR RECORDS - Ashwath, 26 Nov 2026: attendance marked against
 * a site is the record of who worked there; the site shows each man's days, what
 * each day earned, and whether it is paid.
 *
 * The rule under test (lib/siteLabour.ts -> dayPayments):
 *   every payment pays his oldest unpaid day first, then the next, wherever the days
 *   were (29 Nov 2026 - before then a payment booked to a site paid that site first).
 * And the promise that makes it safe: a man's unpaid days ALWAYS add up to what the
 * wages screen says he is owed (buildWageBalances) - checked on 300 random cases.
 *
 * Run: node scripts/check-site-labour.cjs      (npm run test:sitelabour)
 * No emulator, no network, no Firebase.
 */
const os = require('os');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const entry = path.join(os.tmpdir(), 'site-labour-entry-' + process.pid + '.ts');
const out = path.join(os.tmpdir(), 'site-labour-check-' + process.pid + '.cjs');
const lib = path.join(__dirname, '..', 'src', 'lib').replace(/\\/g, '/');
fs.writeFileSync(entry, [
  `export * from '${lib}/siteLabour';`,
  `export { buildWageBalances } from '${lib}/ledger';`,
  `export { buildSiteCost } from '${lib}/siteCost';`,
].join('\n'));
esbuild.buildSync({ entryPoints: [entry], outfile: out, bundle: true, platform: 'node', format: 'cjs' });
const { dayPayments, buildSiteLabour, dayKey, buildWageBalances, buildSiteCost } = require(out);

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
const day = (workforceId, n, projectId, status, wagesEarned, extra = {}) =>
  ({ id: workforceId + '_' + D(n), workforceId, date: D(n), projectId, status, wagesEarned, ...extra });
const pay = (id, workforceId, amount, n, extra = {}) =>
  ({ id, workforceId, workforceName: workforceId, amount, date: D(n), paymentMethod: 'Cash', ...extra });

const workforce = [
  { id: 'kumar', name: 'Kumar', type: 'Coolie', dailyWage: 700, isActive: true },
  { id: 'murugan', name: 'Murugan', type: 'Subcontractor', dailyWage: 1000, isActive: true },
  { id: 'raja', name: 'Raja', type: 'Coolie', dailyWage: 700, worksUnderId: 'murugan', isActive: true },
  { id: 'selvi', name: 'Selvi', type: 'Coolie', dailyWage: 601, isActive: true },
  { id: 'ganesh', name: 'Ganesh', type: 'Contractor', isActive: true },
  { id: 'anbu', name: 'Anbu', type: 'Coolie', dailyWage: 800, isActive: true },
];

// ---------------------------------------------------------------------------
console.log('--- 1. A payment pays his OLDEST days first ---');
{
  const attendance = [
    day('kumar', 2, A, 'Present', 700), day('kumar', 3, A, 'Present', 700), day('kumar', 4, A, 'Present', 700),
    day('kumar', 5, A, 'Present', 700), day('kumar', 6, A, 'Present', 700),
    day('kumar', 9, B, 'Present', 700), day('kumar', 10, B, 'Present', 700),
  ];
  const m = dayPayments({ workforce, attendance, wagePayments: [pay('w1', 'kumar', 2000, 7)] });
  const at = (n) => m.get('kumar_' + D(n));
  check('2 Nov paid in full', at(2), { amount: 700, paid: 700, unpaid: 0 });
  check('3 Nov paid in full', at(3), { amount: 700, paid: 700, unpaid: 0 });
  check('4 Nov part paid (2,000 - 1,400 = 600)', at(4), { amount: 700, paid: 600, unpaid: 100 });
  check('5 Nov not paid', at(5).unpaid, 700);
  check('10 Nov (site B) not paid', at(10).unpaid, 700);
  const owed = buildWageBalances({ workforce, attendance, wagePayments: [pay('w1', 'kumar', 2000, 7)] }).find((b) => b.workforceId === 'kumar').owed;
  check('his unpaid days add up to what the wages screen says he is owed', [...m.values()].reduce((s, d) => s + d.unpaid, 0), owed);
}

// ---------------------------------------------------------------------------
// Until 29 Nov 2026 a payment booked to a site paid that site's days first. The site box
// is gone (Ashwath: "900 should reduce from the oldest to the recent one"), and an OLD
// payment's saved site decides nothing either.
console.log('--- 2. A payment saved against a site still pays his OLDEST days first ---');
{
  const attendance = [
    day('kumar', 2, A, 'Present', 700), day('kumar', 3, A, 'Present', 700),
    day('kumar', 9, B, 'Present', 700), day('kumar', 10, B, 'Present', 700),
  ];
  const m = dayPayments({ workforce, attendance, wagePayments: [pay('w1', 'kumar', 2000, 10, { projectId: B })] });
  check('2 Nov at A (oldest) paid', m.get('kumar_' + D(2)).unpaid, 0);
  check('3 Nov at A paid', m.get('kumar_' + D(3)).unpaid, 0);
  check('9 Nov at B part paid (2,000 - 1,400 = 600)', m.get('kumar_' + D(9)), { amount: 700, paid: 600, unpaid: 100 });
  check('10 Nov at B (newest) not paid', m.get('kumar_' + D(10)).unpaid, 700);
}

// ---------------------------------------------------------------------------
console.log('--- 3. Paid through the head; pay-backs are not wages ---');
{
  const attendance = [
    day('murugan', 2, A, 'Present', 1000, { unnamedHelpers: { count: 1, rate: 600, amounts: [600] } }),
    day('murugan', 3, A, 'Present', 1000),
    day('raja', 2, A, 'Present', 700, { headId: 'murugan' }), day('raja', 3, A, 'Present', 700, { headId: 'murugan' }),
  ];
  // 3,000 handed to Murugan: 1,400 of it is Raja's, 200 repays an auto fare Murugan paid.
  const payments = [pay('w1', 'murugan', 3000, 4, { teamAllocations: [{ workforceId: 'raja', workforceName: 'Raja', amount: 1400 }], payBackAmount: 200 })];
  const m = dayPayments({ workforce, attendance, wagePayments: payments });
  check('Murugan 2 Nov (1,000 + helper 600) paid from his own 1,400', m.get('murugan_' + D(2)), { amount: 1600, paid: 1400, unpaid: 200 });
  check('Murugan 3 Nov not paid', m.get('murugan_' + D(3)).unpaid, 1000);
  check('Raja both days paid by his share through the head', [m.get('raja_' + D(2)).unpaid, m.get('raja_' + D(3)).unpaid], [0, 0]);
  const bal = buildWageBalances({ workforce, attendance, wagePayments: payments });
  check('Murugan unpaid = what the wages screen says', m.get('murugan_' + D(2)).unpaid + m.get('murugan_' + D(3)).unpaid, bal.find((b) => b.workforceId === 'murugan').owed);
}

// ---------------------------------------------------------------------------
console.log('--- 4. Paid ahead, half days, absent, job price, cancelled payments ---');
{
  const attendance = [
    day('selvi', 2, A, 'Present', 601), day('selvi', 3, A, 'Half-day', 300.5), day('selvi', 4, A, 'Absent', 0),
    day('anbu', 2, A, 'Present', 800), day('anbu', 3, A, 'Present', 800),
    day('ganesh', 2, A, 'Present', 0, { paidByJob: true, menCount: 4 }),
  ];
  const payments = [
    pay('w1', 'anbu', 5000, 1, { isAdvance: true }),
    pay('w2', 'selvi', 0, 3, { voided: true, originalAmount: 900 }),
  ];
  const m = dayPayments({ workforce, attendance, wagePayments: payments });
  check('an advance bigger than his days: every day paid', [m.get('anbu_' + D(2)).unpaid, m.get('anbu_' + D(3)).unpaid], [0, 0]);
  check('a cancelled payment pays nothing', m.get('selvi_' + D(2)).unpaid, 601);
  check('a half day carries its own amount', m.get('selvi_' + D(3)).amount, 300.5);
  check('an absent day is not a wage day', m.has('selvi_' + D(4)), false);
  check('a job-price contractor day is not a wage day', m.has('ganesh_' + D(2)), false);
}

// ---------------------------------------------------------------------------
console.log('--- 5. The promise: unpaid days always = what he is owed (300 random cases) ---');
{
  // mulberry32 - a plain multiply-and-modulo loses its low bits to floating point in JS.
  let seed = 7;
  const rnd = (n) => {
    seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return (((x ^ (x >>> 14)) >>> 0) % n);
  };
  const sites = [A, B, undefined];
  let broken = 0;
  let compared = 0;
  let withUnpaidAndPaid = 0;
  for (let t = 0; t < 300; t++) {
    const attendance = [];
    const payments = [];
    for (const w of workforce) {
      for (let n = 1; n <= 20; n++) {
        if (rnd(3) === 0) continue;
        const status = ['Present', 'Present', 'Half-day', 'Absent'][rnd(4)];
        const wage = status === 'Absent' ? 0 : status === 'Half-day' ? (w.dailyWage || 0) / 2 : (w.dailyWage || 0);
        const extra = {};
        if (rnd(5) === 0) extra.overtimeAmount = 50 * rnd(6);
        if (w.id === 'murugan' && rnd(3) === 0) extra.unnamedHelpers = { count: 2, rate: 600, amounts: [600, 500] };
        if (w.id === 'ganesh') { extra.paidByJob = true; extra.menCount = rnd(5); }
        attendance.push(day(w.id, n, sites[rnd(3)], status, wage, extra));
      }
      for (let k = 0; k < rnd(4); k++) {
        const extra = { projectId: sites[rnd(3)] };
        if (w.id === 'murugan' && rnd(2) === 0) extra.teamAllocations = [{ workforceId: 'raja', workforceName: 'Raja', amount: 100 * rnd(20) }];
        if (rnd(6) === 0) extra.payBackAmount = 100;
        if (rnd(10) === 0) { extra.voided = true; payments.push(pay('v' + t + w.id + k, w.id, 0, 1 + rnd(20), extra)); continue; }
        payments.push(pay('p' + t + w.id + k, w.id, 100 * (5 + rnd(60)), 1 + rnd(20), extra));
      }
    }
    const m = dayPayments({ workforce, attendance, wagePayments: payments });
    for (const b of buildWageBalances({ workforce, attendance, wagePayments: payments })) {
      const unpaid = attendance.filter((a) => a.workforceId === b.workforceId).reduce((s, a) => s + (m.get(dayKey(a))?.unpaid || 0), 0);
      const expected = Math.max(0, Math.min(b.totalEarned, b.owed));
      compared++;
      if (expected > 0 && expected < b.totalEarned) withUnpaidAndPaid++;
      if (Math.abs(unpaid - expected) > 0.001) { broken++; if (broken < 4) console.log('        case ' + t + ' ' + b.name + ': unpaid ' + unpaid + ' vs owed ' + b.owed); }
    }
    // No day is ever paid more than it earned, or less than nothing.
    for (const d of m.values()) if (d.paid < -0.001 || d.unpaid < -0.001) broken++;
  }
  check('people compared (5 a case, 300 cases)', compared >= 1500, true);
  console.log('        (' + compared + ' compared, ' + withUnpaidAndPaid + ' part paid)');
  check('...hundreds of them part paid, so the split really is tested', withUnpaidAndPaid > 300, true);
  check('cases where unpaid days and what he is owed disagree', broken, 0);
}

// ---------------------------------------------------------------------------
console.log('--- 6. One site\'s records: per person, per contractor, per date ---');
{
  const attendance = [
    day('kumar', 2, A, 'Present', 700), day('kumar', 3, A, 'Half-day', 350), day('kumar', 4, A, 'Absent', 0),
    day('kumar', 9, B, 'Present', 700),
    day('selvi', 3, A, 'Present', 601, { overtimeAmount: 100 }),
    day('ganesh', 2, A, 'Present', 0, { paidByJob: true, menCount: 4 }),
    day('ganesh', 3, A, 'Present', 0, { paidByJob: true, menCount: 3 }),
    day('ganesh', 4, A, 'Absent', 0, { paidByJob: true }),
  ];
  const wagePayments = [pay('w1', 'kumar', 700, 3)];
  const assignments = [
    { id: 'c1', projectId: A, workforceId: 'ganesh', agreedValue: 40000, totalPaid: 15000, status: 'active' },
    { id: 'c2', projectId: B, workforceId: 'ganesh', agreedValue: 99999, totalPaid: 0, status: 'active' },
  ];
  const dayPay = dayPayments({ workforce, attendance, wagePayments });
  const s = buildSiteLabour({ projectId: A, workforce, attendance, assignments, dayPay });
  const kumar = s.people.find((p) => p.workforceId === 'kumar');
  check('Kumar at A: 1.5 days (absent not counted)', kumar.days, 1.5);
  check('...earned 1,050, paid 700 (his oldest day), unpaid 350', [kumar.earned, kumar.paid, kumar.unpaid], [1050, 700, 350]);
  check('...three days marked here, newest first, absent included', kumar.dayList.map((d) => d.record.status), ['Absent', 'Half-day', 'Present']);
  check('...his day at B is not on A', kumar.dayList.some((d) => d.record.projectId === B), false);
  check('Selvi: wage + overtime, unpaid', [s.people.find((p) => p.workforceId === 'selvi').earned, s.people.find((p) => p.workforceId === 'selvi').unpaid], [701, 701]);
  const g = s.jobs.find((j) => j.workforceId === 'ganesh');
  check('Ganesh is under "paid by the job", not wages', s.people.some((p) => p.workforceId === 'ganesh'), false);
  check('...2 days here, 7 men brought', [g.days, g.menDays], [2, 7]);
  check('...his contract HERE only: agreed 40,000, paid 15,000, left 25,000', [g.agreed, g.paid, g.left], [40000, 15000, 25000]);
  check('totals: 3 people, 2.5 wage days, 1,751 earned, 1,051 unpaid', [s.totals.people, s.totals.days, s.totals.earned, s.totals.unpaid], [3, 2.5, 1751, 1051]);
  const d3 = s.dates.find((d) => d.date === D(3));
  check('3 Nov register: 2 present (Selvi, Ganesh), 1 half (Kumar), 3 men with Ganesh', [d3.present, d3.half, d3.men], [2, 1, 3]);
  check('...wages that day (Kumar 350 + Selvi 701)', d3.wages, 1051);
  check('dates newest first', s.dates.map((d) => new Date(d.date).getDate()), [4, 3, 2]);

  const ranged = buildSiteLabour({ projectId: A, workforce, attendance, assignments, dayPay, from: D(3), to: D(3) });
  check('date range 3 Nov only: Kumar 0.5 days, 350 unpaid', [ranged.people.find((p) => p.workforceId === 'kumar').days, ranged.people.find((p) => p.workforceId === 'kumar').unpaid], [0.5, 350]);
  check('...the range does not change whether a day is paid', ranged.people.find((p) => p.workforceId === 'kumar').paid, 0);

  const cost = buildSiteCost({ projectId: A, attendance, wagePayments, workforce, bills: [], assignments, payBacks: [], expenses: [] });
  check('the site cost "labour still to pay" is the same figure', cost.labour.toPay, s.totals.unpaid);
}

console.log('');
try { fs.unlinkSync(entry); fs.unlinkSync(out); } catch { /* temp files */ }
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL CHECKS PASSED');
