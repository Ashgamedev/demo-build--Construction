/**
 * Puts the DEMO brand on the demo — and keeps it there after every sync.
 *
 * The demo used to show Deepthi Construction, a real paying client: its logo,
 * its real address and its real phone numbers on every PDF. Fine at a door,
 * wrong in a public video. On 31 Oct 2026 Ashwath chose an invented brand,
 * "Thiran Builders & Developers" (not a real company), for the whole demo.
 *
 * The source project's files are copied over the demo by `npm run sync:demo`
 * in Deepthi Construction, which would bring Deepthi's name straight back. So
 * that script runs this one at the end, and this one is safe to run any number
 * of times. Run it by hand too:  node rebrand.cjs
 * `node rebrand.cjs --check` changes nothing and fails if anything would change
 * (part of npm run verify).
 *
 * The logo itself is in public/images (drawn from brand/*.svg). The company
 * name, address and phones the app shows also come from settings/companyProfile,
 * which the demo seeds (src/demo/seed.ts) — these replacements cover the
 * fallbacks, the hard-coded headings and the document number prefixes.
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CHECK = process.argv.includes('--check');

/** [find, replace] — applied in order, literally. */
const REPLACE = [
  ['Deepthi Construction CRM', 'Thiran Builders CRM'],
  ['DEEPTHI CONSTRUCTION', 'THIRAN BUILDERS & DEVELOPERS'],
  ['DEEPTHI CONST.', 'THIRAN BUILDERS'],
  ["DEFAULT_COMPANY_NAME = 'Deepthi Construction'", "DEFAULT_COMPANY_NAME = 'Thiran Builders & Developers'"],
  ["'No. 562-C6, M.S. Road, Vetturnimadam, Nagercoil\\nVetturnimadam Post, Kanyakumari - 629 003'",
   "'No. 18, Court Road, Nagercoil\\nKanyakumari District - 629 001'"],
  ["DEFAULT_COMPANY_PHONE = '9003676384, 9543676384'", "DEFAULT_COMPANY_PHONE = '98765 43210, 04652 200 100'"],
  ['`DC/R/${', '`TB/R/${'],
  ['`DC/Q/${', '`TB/Q/${'],
  ["prefix: 'DC/Q'", "prefix: 'TB/Q'"],
];

/** Real client details that must never reach the demo's screens or paper.
 *  Since 29 Nov 2026 the demo's shared screens come from Alpha Engineering (a real,
 *  live client), so its name, logo, colours and dev login are refused too. Comments
 *  naming Alpha as the reference copy are fine - only these exact forms are refused. */
const FORBIDDEN = [
  /Vetturnimadam/, /9003676384/, /9543676384/, /DEEPTHI/, /'Deepthi Construction'/,
  /'Alpha Engineering'/, /ALPHA ENGINEERING'/, /alpha-logo/, /owner@alpha/, /#07234[bB]/, /#0[eE]70[cC]7/,
  /'Green Valley Interiors'/, /'JB Builders'/, /theodarvijay/,
];

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'demo' ? [] : walk(full);
    return /\.(tsx?|html)$/.test(e.name) ? [full] : [];
  });

const files = [...walk(path.join(ROOT, 'src')), path.join(ROOT, 'index.html')];
let changed = 0;
const leftovers = [];

for (const file of files) {
  const before = fs.readFileSync(file, 'utf8');
  let after = before;
  for (const [a, b] of REPLACE) after = after.split(a).join(b);
  if (after !== before) {
    if (!CHECK) fs.writeFileSync(file, after);
    changed++;
    console.log(CHECK ? 'NEEDS REBRAND' : 'rebranded', path.relative(ROOT, file));
  }
  after.split('\n').forEach((line, i) => {
    if (FORBIDDEN.some((re) => re.test(line))) leftovers.push(`${path.relative(ROOT, file)}:${i + 1}: ${line.trim()}`);
  });
}

console.log(`${changed} file(s) ${CHECK ? 'still carry the old brand' : 'changed'}.`);
if (CHECK && changed) process.exit(1);
if (leftovers.length) {
  console.error('\nREAL CLIENT DETAILS STILL IN THE DEMO - add a replacement above:');
  leftovers.forEach((l) => console.error('  ' + l));
  process.exit(1);
}
console.log('No real client name, address or phone left in src/ or index.html.');
