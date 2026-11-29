/**
 * PROVE THE LABOUR SHEET against the client's own Excel.
 *
 * Ashwath sent two photographs of the sheet JB Builders actually keeps
 * (28 Sep 2026). This rebuilds the exact week in those photos — the same names,
 * the same sites, the same rates — and asserts that our grid produces the same
 * numbers, in the same shape, including the per-man helper rows their Excel
 * cannot express.
 *
 * Run: node scripts/check-labour-sheet.cjs
 * No emulator, no network, no Firebase. Pure arithmetic on the real layout.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');

// ---- compile the module under test -------------------------------------
const out = path.join(os.tmpdir(), 'labour-sheet-check-' + process.pid + '.cjs');
esbuild.buildSync({
  entryPoints: [path.join(__dirname, '..', 'src', 'lib', 'labourSheet.ts')],
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'cjs',
});
const { buildLabourSheet, personDayLines, calculationText, siteTags: siteTagsExport } = require(out);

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

// ---- the week in the client's photographs -------------------------------
// Sun 13 Sep 2026 .. Sat 19 Sep 2026.
const day = (d) => new Date(2026, 8, d, 9, 0, 0).getTime();
const SUN = day(13), MON = day(14), TUE = day(15), WED = day(16), THU = day(17), FRI = day(18), SAT = day(19);

const projects = [
  { id: 'p1', title: 'Thamaraikulam' },
  { id: 'p2', title: 'Krishnankovil' },
  { id: 'p3', title: 'Tharavilai' },
  { id: 'p4', title: 'Balagarden' },
];

const workforce = [
  { id: 'w1', name: 'rajan', type: 'Coolie', trade: 'c.mason', isActive: true },
  { id: 'w2', name: 'suresh', type: 'Coolie', trade: 'c.mason', isActive: true, worksUnderId: 'w1' },
  { id: 'w3', name: 'anbu', type: 'Coolie', trade: 'mason', isActive: true },
  { id: 'w4', name: 'Francis', type: 'Coolie', trade: 'mason', isActive: true },
];

let n = 0;
const att = (workforceId, date, projectId, wagesEarned, unnamedHelpers) => ({
  id: 'a' + (++n), workforceId, date, projectId, status: 'Present', wagesEarned,
  ...(unnamedHelpers ? { unnamedHelpers } : {}),
});

const records = [
  // rajan — c.mason at 1300, six days across TWO sites in one week.
  att('w1', MON, 'p1', 1300), att('w1', TUE, 'p2', 1300),
  // Wednesday he brings three men, and they are NOT all worth the same.
  att('w1', WED, 'p2', 1300, { count: 3, rate: 600, amounts: [600, 500, 700] }),
  att('w1', THU, 'p1', 1300), att('w1', FRI, 'p1', 1300), att('w1', SAT, 'p1', 1300),

  // suresh — c.mason at 1300, six days, comes under rajan.
  att('w2', MON, 'p1', 1300), att('w2', TUE, 'p2', 1300), att('w2', WED, 'p2', 1300),
  att('w2', THU, 'p1', 1300), att('w2', FRI, 'p1', 1300), att('w2', SAT, 'p1', 1300),

  // anbu — one day only, at a fourth site.
  att('w3', SAT, 'p4', 1200),

  // Francis — 1200 x 6 across three sites.
  att('w4', MON, 'p1', 1200), att('w4', TUE, 'p2', 1200), att('w4', WED, 'p2', 1200),
  att('w4', THU, 'p3', 1200), att('w4', FRI, 'p3', 1200), att('w4', SAT, 'p3', 1200),
];

// The dated lines under their grid, from the first photograph.
const payBacks = [
  { id: 'pb1', workforceId: 'w1', workforceName: 'rajan', projectId: 'p2', projectName: 'Krishnankovil', date: TUE, amount: 8000, reason: 'concrete 6 labour', status: 'owed', createdAt: TUE, createdBy: 'x' },
  { id: 'pb2', workforceId: 'w1', workforceName: 'rajan', projectId: 'p2', projectName: 'Krishnankovil', date: THU, amount: 650, reason: '5 kg binding wire + 10 plade', status: 'owed', createdAt: THU, createdBy: 'x' },
  { id: 'pb3', workforceId: 'w4', workforceName: 'Francis', projectId: 'p3', projectName: 'Tharavilai', date: SAT, amount: 2100, reason: 'bus 100 x 21', status: 'owed', createdAt: SAT, createdBy: 'x' },
];

// One advance, to prove it lands on its own day rather than a lump at the end.
const wagePayments = [
  { id: 'wp1', workforceId: 'w4', workforceName: 'Francis', amount: 2000, date: THU, paymentMethod: 'Cash', isAdvance: true, createdAt: THU, createdBy: 'x' },
];

const sheet = buildLabourSheet({
  from: new Date(2026, 8, 13).getTime(),
  to: new Date(2026, 8, 19, 23, 59, 59).getTime(),
  workforce, records, wagePayments, payBacks, projects,
  categoryOf: (p) => p.trade,
});

const row = (name) => sheet.rows.find((r) => r.name === name && r.kind === 'person');
const helpersOf = (personName) => sheet.rows.filter((r) => r.kind === 'helper' && r.headName === personName);

console.log('\n--- 1. The grid has a column per day, named the way they name them ---');
check('number of day columns', sheet.days.length, 7);
check('first column', sheet.days[0].dateLabel + ' ' + sheet.days[0].dayName, '13/09 SUN');
check('last column', sheet.days[6].dateLabel + ' ' + sheet.days[6].dayName, '19/09 SAT');
check('Sunday is flagged', sheet.days[0].isSunday, true);

console.log('\n--- 2. The calculation is spelled out the way the owner writes it ---');
check("rajan's calculation", row('rajan').calculation, '1,300 × 6 = 7,800');
check("rajan's amount", row('rajan').amount, 7800);
check("Francis's calculation", row('Francis').calculation, '1,200 × 6 = 7,200');
check("anbu's calculation (one day)", row('anbu').calculation, '1,200 × 1 = 1,200');
check('a week at two rates', calculationText([1300, 1300, 1300, 1300, 1200, 1200]), '1,300 × 4 + 1,200 × 2 = 7,600');

console.log('\n--- 3. Which SITE, on which DAY — the thing the old report never showed ---');
check('rajan Monday site', row('rajan').cells[1].siteName, 'Thamaraikulam');
check('rajan Tuesday site', row('rajan').cells[2].siteName, 'Krishnankovil');
check('rajan Wednesday site', row('rajan').cells[3].siteName, 'Krishnankovil');
check('rajan Thursday site', row('rajan').cells[4].siteName, 'Thamaraikulam');
check('rajan Sunday — not worked', row('rajan').cells[0].worked, false);
check('rajan worked two sites this week', row('rajan').sites, ['Thamaraikulam', 'Krishnankovil']);
check('Francis worked three sites', row('Francis').sites.length, 3);
check('the sheet knows to print site names', sheet.multiSite, true);

console.log('\n--- 4. Each unnamed helper gets his OWN row and his OWN amount ---');
check('rajan brought 3 men -> 3 rows', helpersOf('rajan').length, 3);
check('their amounts, one per man', helpersOf('rajan').map((r) => r.amount), [600, 500, 700]);
check('helper 1 name', helpersOf('rajan')[0].name, 'Helper 1');
check('helper 3 calculation', helpersOf('rajan')[2].calculation, '700 × 1 = 700');
check('helper 2 worked Wednesday only', helpersOf('rajan')[1].cells.map((c) => c.worked),
  [false, false, false, true, false, false, false]);
check('helper 2 was at Krishnankovil', helpersOf('rajan')[1].cells[3].siteName, 'Krishnankovil');
check('a helper carries no balance of his own', helpersOf('rajan').map((r) => r.balance), [0, 0, 0]);
check('he is paid through his head', helpersOf('rajan')[0].payWith, 'rajan');

console.log('\n--- 5. Money is counted ONCE ---');
const rowsTotal = sheet.rows.reduce((s, r) => s + r.amount, 0);
const fromRecords = records.reduce((s, r) => {
  const h = r.unnamedHelpers;
  const helpers = h ? (h.amounts || Array.from({ length: h.count }, () => h.rate)).slice(0, h.count).reduce((a, b) => a + b, 0) : 0;
  return s + (r.wagesEarned || 0) + helpers;
}, 0);
check('every row added up', rowsTotal, 7800 + 7800 + 1200 + 7200 + 1800);
check('...equals what the attendance records say', rowsTotal, fromRecords);
check("rajan's own row excludes his helpers", row('rajan').amount, 7800);
check("...but his row remembers them", row('rajan').helperAmount, 1800);

console.log('\n--- 6. The dated lines under the grid, and the TOTAL ---');
check('extras, in date order', sheet.extras.map((e) => e.dateLabel + ' ' + e.reason), [
  '15-09-2026 concrete 6 labour',
  '17-09-2026 5 kg binding wire + 10 plade',
  '19-09-2026 bus 100 x 21',
]);
check('other costs subtotal', sheet.totals.extras, 10750);
check('labour total', sheet.totals.labour, 25800);
check('TOTAL at the bottom', sheet.totals.grand, 36550);
check('days worked in the week', sheet.totals.days, 19);

console.log('\n--- 7. An advance shows on the day it was handed over ---');
check('Francis, Thursday', row('Francis').cells[4].advance, 2000);
check('...and nowhere else', row('Francis').cells.map((c) => c.advance), [0, 0, 0, 0, 2000, 0, 0]);
check('it comes off what he is still owed', row('Francis').balance, 7200 + 2100 - 2000);

console.log('\n--- 8. The per-trade summary: how many MEN each day ---');
const cat = (name) => sheet.categoryRows.find((r) => r.category === name);
check('c.mason on Monday', cat('c.mason').cells[1].units, 2);
check('c.mason on Sunday', cat('c.mason').cells[0].worked, false);
check('mason on Saturday (anbu + Francis)', cat('mason').cells[6].units, 2);
check('the men with no name are their own line', cat('Helper (no name)').cells[3].units, 3);
check('a trade row reads as man-days', cat('c.mason').calculation, '12 man-days = 15,600');
check('c.mason total for the week', cat('c.mason').amount, 15600);

console.log('\n--- 9. One site at a time still works (the first photograph) ---');
const kk = buildLabourSheet({
  from: new Date(2026, 8, 13).getTime(),
  to: new Date(2026, 8, 19, 23, 59, 59).getTime(),
  workforce, records, wagePayments, payBacks, projects,
  categoryOf: (p) => p.trade,
  siteId: 'p2',
});
check('only Krishnankovil days count', kk.rows.find((r) => r.name === 'rajan').calculation, '1,300 × 2 = 2,600');
check('one site -> no site names in the boxes', kk.multiSite, false);
check("Krishnankovil's labour cost", kk.totals.labour, 2600 + 2600 + 2400 + 1800);
check('only that site’s other costs', kk.totals.extras, 8650);

console.log('\n--- 10. One man’s breakdown, for the Saturday settle-up ---');
const lines = personDayLines({ personId: 'w1', records, wagePayments, payBacks, projects });
check('his own days', lines.filter((l) => l.kind === 'own').length, 6);
check('the men he brought, one line each', lines.filter((l) => l.kind === 'helper').map((l) => l.amount), [600, 500, 700]);
check('helper lines are named', lines.filter((l) => l.kind === 'helper').map((l) => l.what),
  ['Helper 1 he brought', 'Helper 2 he brought', 'Helper 3 he brought']);
check('what he spent for us', lines.filter((l) => l.kind === 'spent').map((l) => l.amount), [8000, 650]);
check('every line carries a site', lines.every((l) => !!l.siteName), true);
check('lines are in date order', lines.map((l) => l.date).every((d, i, a) => i === 0 || d >= a[i - 1]), true);

console.log('\n--- 11. Old data does not disappear ---');
// A day recorded before sites existed at all: no projectId on the record.
const legacy = buildLabourSheet({
  from: new Date(2026, 8, 13).getTime(),
  to: new Date(2026, 8, 19, 23, 59, 59).getTime(),
  workforce,
  records: [...records, att('w3', MON, undefined, 900)],
  wagePayments, payBacks, projects,
  categoryOf: (p) => p.trade,
});
check('a day with no site still counts', legacy.rows.find((r) => r.name === 'anbu').amount, 2100);
check('...and its box is simply blank of a site', legacy.rows.find((r) => r.name === 'anbu').cells[1].siteName, '');

console.log('\n--- 12. The sheet has to stay READABLE on paper ---');
// Ashwath, 29 Sep 2026: with ten men and two days marked the printout was
// already cramped. A long site name written into every box is what does it.
const tagOf = (name) => (sheet.siteLegend.find((l) => l.name === name) || {}).tag;
check('a long one-word name shrinks to four letters', tagOf('Krishnankovil'), 'KRIS');
check('...the real one the client uses, too',
  siteTagsExport(['Kariyamanikkapuram']).get('Kariyamanikkapuram'), 'KARI');
check('a two-word name becomes its initials', tagOf('Thamaraikulam'), 'THAM');
check('every tag is at most four characters', sheet.siteLegend.every((l) => l.tag.length <= 4), true);
check('every tag points at exactly one site',
  new Set(sheet.siteLegend.map((l) => l.tag)).size, sheet.siteLegend.length);
check('the boxes carry the tag, not the name', row('rajan').cells[1].siteTag, tagOf('Thamaraikulam'));
check('...and still remember the full name', row('rajan').cells[1].siteName, 'Thamaraikulam');
check('a day nobody worked is flagged, so it gets a thin column',
  sheet.days.map((d) => d.worked), [false, true, true, true, true, true, true]);

console.log('\n--- 13. "Where he worked" splits the money per site ---');
// A mason works Site A Monday and Tuesday and Site B on Wednesday. Listing both
// names told the owner nothing about which money belongs to which job.
check('rajan worked two sites', row('rajan').bySite.map((b) => b.name), ['Thamaraikulam', 'Krishnankovil']);
check('...with the days split', row('rajan').bySite.map((b) => b.days), [4, 2]);
check('...and the money split', row('rajan').bySite.map((b) => b.amount), [5200, 2600]);
check('the split adds back to his total',
  row('rajan').bySite.reduce((t, b) => t + b.amount, 0), row('rajan').amount);
check('a one-site man has one line', row('anbu').bySite.length, 1);
check('a helper carries the split too', helpersOf('rajan')[0].bySite.map((b) => b.name), ['Krishnankovil']);
// Tag collisions must not silently merge two sites into one.
const clash = siteTagsExport(['Kottar Villa', 'Kariyamanikkapuram', 'Kadayal', 'Karungal']);
check('four names starting KA do not collide', [...new Set(clash.values())].length, 4);
check('...and the collisions are numbered', clash.get('Karungal'), 'KARU');

fs.unlinkSync(out);
console.log('\n' + (failures === 0
  ? 'ALL CHECKS PASSED'
  : failures + ' CHECK(S) FAILED'));
process.exit(failures === 0 ? 0 : 1);
