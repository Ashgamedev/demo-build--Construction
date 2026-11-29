/**
 * REDESIGN INVENTORY - "did I miss something?", answered by a machine (REDESIGN-PLAN.md P0).
 *
 * Ashwath, 26 Nov 2026: the redesign must change how the app LOOKS, never what it can DO.
 * This reads every screen's source and lists what a user can see or reach:
 *   - testids      every data-testid (the e2e suite and verify.config use them)
 *   - links        every route a screen links or navigates to
 *   - texts        every visible piece of wording: JSX text, and title= / label= /
 *                  placeholder= / aria-label= strings
 *
 *   node scripts/redesign-inventory.cjs --save      write the baseline (before the redesign)
 *   node scripts/redesign-inventory.cjs             compare now against the baseline
 *
 * The compare lists everything in the baseline that no longer appears ANYWHERE in the app
 * (text may move between files - a title moving into the top bar is not a loss). Each line
 * it prints is either a real loss to put back, or a deliberate change to note in the plan.
 * No network, no Firebase.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const BASE = path.join(ROOT, 'artifacts', 'redesign', 'inventory-before.json');

function files(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...files(full));
    else if (/\.tsx$/.test(e.name)) out.push(full);
  }
  return out;
}

function scan() {
  const inv = { testids: {}, links: {}, texts: {} };
  const add = (kind, value, file) => {
    const v = value.replace(/\s+/g, ' ').trim();
    if (!v) return;
    (inv[kind][v] = inv[kind][v] || []).includes(file) || inv[kind][v].push(file);
  };
  for (const full of files(SRC)) {
    const file = path.relative(ROOT, full).split(path.sep).join('/');
    const src = fs.readFileSync(full, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    // testids - the static part of a template literal is enough to recognise it.
    for (const m of src.matchAll(/data-testid=\{?\s*["'`]([^"'`$]+)/g)) add('testids', m[1], file);
    for (const m of src.matchAll(/data-testid=\{\s*['"]([^'"]+)['"]\s*\+/g)) add('testids', m[1] + '*', file);
    // links and navigation targets
    for (const m of src.matchAll(/\bto=\{?\s*["'`]([^"'`$?]+)/g)) add('links', m[1], file);
    for (const m of src.matchAll(/navigate\(\s*["'`]([^"'`$?]+)/g)) add('links', m[1], file);
    for (const m of src.matchAll(/\bhref=\{?\s*["'`](\/[^"'`$?]*)/g)) add('links', m[1], file);
    // wording in attributes
    for (const m of src.matchAll(/\b(?:title|label|placeholder|aria-label)=\s*["']([^"']*[A-Za-z][^"']*)["']/g)) add('texts', m[1], file);
    // Redesigned screens hand wording to the screen parts as values (amountSub="Contract Value",
    // sub={'No customer linked'}), which the two rules here miss. Collect every quoted string with
    // a word in it - only into the "now" side: the baseline was saved with the rules above, and a
    // wider net now can only find more of it, never report a false loss. (26 Nov 2026)
    if (!process.argv.includes('--save')) {
      for (const m of src.matchAll(/(["'`])((?:(?!\1)[^\\\n$])*[A-Za-z]{2,}(?:(?!\1)[^\\\n$])*)\1/g)) add('texts', m[2], file);
      // Test ids handed to a screen part: testid="x", testid: 'x', countTestid: 'x', testid={'x-' + id}.
      for (const m of src.matchAll(/\b(?:testid|countTestid)\s*[=:]\s*\{?\s*["'`]([^"'`$]+)/g)) add('testids', m[1], file);
      // Places a page still sends you, written as values: backTo="/customers", a tab's value: '/reports'.
      for (const m of src.matchAll(/\b(?:backTo|value)\s*[=:]\s*\{?\s*["'`](\/[^"'`$?]*)/g)) add('links', m[1], file);
    }
    // JSX text between tags: at least two letters, not code
    for (const m of src.matchAll(/>\s*([^<>{}\n]*[A-Za-z]{2,}[^<>{}\n]*?)\s*(?=<|\{)/g)) {
      const t = m[1];
      if (/[=;]|=>|\bconst\b|\breturn\b|&&|\|\|/.test(t)) continue;
      add('texts', t, file);
    }
  }
  return inv;
}

const now = scan();
const count = (inv) => Object.fromEntries(Object.entries(inv).map(([k, v]) => [k, Object.keys(v).length]));

if (process.argv.includes('--save')) {
  fs.mkdirSync(path.dirname(BASE), { recursive: true });
  fs.writeFileSync(BASE, JSON.stringify(now, null, 1) + '\n');
  console.log('Baseline saved:', count(now), '->', path.relative(ROOT, BASE));
  process.exit(0);
}

if (!fs.existsSync(BASE)) { console.log('No baseline yet. Run with --save before changing anything.'); process.exit(1); }
const before = JSON.parse(fs.readFileSync(BASE, 'utf8'));
// Lines removed on purpose, each with its reason (artifacts/redesign/deliberate.json).
const DELIB_FILE = path.join(ROOT, 'artifacts', 'redesign', 'deliberate.json');
const DELIBERATE = fs.existsSync(DELIB_FILE) ? JSON.parse(fs.readFileSync(DELIB_FILE, 'utf8')) : {};
let missing = 0;
for (const kind of ['testids', 'links', 'texts']) {
  // A test id built from a prefix ('att-view-' + key, recorded as "att-view-" / "att-view-*") is
  // still there when any id now starts with that prefix.
  const nowKeys = Object.keys(now[kind]);
  const present = (k) =>
    k in now[kind] ||
    (kind === 'testids' && /[-*]$/.test(k) && nowKeys.some((n) => n.startsWith(k.replace(/\*$/, ''))));
  const allGone = Object.keys(before[kind]).filter((k) => !present(k));
  const meant = allGone.filter((k) => k in (DELIBERATE[kind] || {}));
  for (const k of meant) console.log(kind + ': gone on purpose - ' + JSON.stringify(k) + ': ' + DELIBERATE[kind][k]);
  const gone = allGone.filter((k) => !meant.includes(k));
  if (!gone.length) { console.log(kind + ': nothing missing'); continue; }
  missing += gone.length;
  console.log(kind + ': ' + gone.length + ' no longer anywhere in the app');
  for (const g of gone) console.log('   - ' + JSON.stringify(g) + '   (was in ' + before[kind][g].join(', ') + ')');
}
console.log('\nnow:', count(now), '| before:', count(before));
console.log(missing ? '\n' + missing + ' ITEM(S) TO EXPLAIN - put each back, or note it as a deliberate change in REDESIGN-PLAN.md' : '\nNOTHING MISSING');
process.exit(missing ? 1 : 0);
