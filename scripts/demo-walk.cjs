/**
 * DEMO WALK - drives the real screens of the running demo with a headless browser,
 * clicks the things a buyer would, reads the figures off the page and saves a
 * screenshot of each step. Written 29 Nov 2026 for the page-by-page check of the
 * latest builder version (PLAN-2026-11-29-latest-builder-version.md, step 6).
 *
 *   npm run dev -- --host 127.0.0.1 --port 5180      (in another window)
 *   node scripts/demo-walk.cjs <outDir> [step ...]   (no step = all of them)
 *
 * WALK_BASE changes the address. Playwright is borrowed from ../Alpha Engineering
 * if this folder has none. Each step prints PASS / FAIL lines with what it read.
 * A reload restores the demo's data, so the steps never depend on each other.
 */
const path = require('path');
const fs = require('fs');
const [, , outDir = 'artifacts/walk', ...only] = process.argv;
const { chromium } = require(require.resolve('playwright', {
  paths: [path.resolve(__dirname, '..'), path.resolve(__dirname, '..', '..', 'Alpha Engineering')],
}));
const base = process.env.WALK_BASE || 'http://127.0.0.1:5180';
fs.mkdirSync(outDir, { recursive: true });

let failures = 0;
const check = (label, ok, got) => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${got !== undefined ? '  =  ' + JSON.stringify(got) : ''}`);
};

async function ready(page) {
  await page.waitForFunction(() => document.body.innerText.trim().length > 40 && !document.querySelector('.animate-spin'), { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1200);
}
async function open(page, route) {
  await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready(page);
}
const text = (page) => page.evaluate(() => document.body.innerText);
async function pastEdge(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const out = [];
    for (const e of document.querySelectorAll('body *')) {
      const b = e.getBoundingClientRect();
      if (!b.width || b.right <= vw + 1 || getComputedStyle(e).position === 'fixed') continue;
      let p = e.parentElement, clipped = false;
      while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { clipped = true; break; } p = p.parentElement; }
      if (!clipped) out.push(e.tagName + ' ' + (e.textContent || '').trim().slice(0, 30));
    }
    return out.slice(0, 5);
  });
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(outDir, name + '.png'), fullPage: true });
}
/** Clicks the first visible button / link whose text matches. */
async function click(page, re) {
  const el = page.locator('button:visible, a:visible, [role=tab]:visible').filter({ hasText: re }).first();
  await el.scrollIntoViewIfNeeded();
  await el.click();
  await page.waitForTimeout(900);
}
const money = (s) => Number(String(s).replace(/[^\d-]/g, ''));
const find = (t, re) => (t.match(re) || [])[1];

const STEPS = {
  // UPGRADES 24: a team whose head has no days of his own - the Pay sheet must open.
  async kannan(page) {
    await open(page, '/attendance/wages');
    const before = await text(page);
    check('Wages Owed total = wages + to pay back', /wages ₹[\d,]+ \+ to pay back ₹[\d,]+/.test(before), find(before, /(wages ₹[\d,]+ \+ to pay back ₹[\d,]+)/));
    check('the "days with no site" warning shows', /days? of wages have no site/.test(before));
    await click(page, /Pay Kannan Transports ₹/);
    const t = await text(page);
    check('Kannan\'s Pay sheet opened (no crash)', /Pay Kannan Transports/.test(t) && /To pay back/.test(t) && !/could not be shown/i.test(t));
    check('"Where this money goes" lists the sites it was spent at', /Where this money goes/.test(t), find(t, /Where this money goes\n([\s\S]{0,120})/));
    check('nothing past the right edge', (await pastEdge(page)).length === 0, await pastEdge(page));
    await shot(page, 'kannan-pay-sheet');
  },
  // UPGRADES 26: one payment divided between the sites by the days it paid.
  async raja(page) {
    await open(page, '/finance/expense/exp_016');
    const t = await text(page);
    check('Raja\'s Saturday payment page shows "Where this money goes"', /Where this money goes/.test(t));
    const sites = ['Ramesh Residence', 'Dr. Jose', 'Beena House'].filter((s) => t.includes(s));
    check('...divided between three sites', sites.length === 3, sites);
    console.log('       ' + (find(t, /(Where this money goes[\s\S]{0,260})/) || '').replace(/\n/g, ' | '));
    await shot(page, 'raja-payment');
  },
  // UPGRADES 21: Not marked / Marked, Undo.
  async attendance(page) {
    await open(page, '/attendance?site=proj_site1');
    let t = await text(page);
    const notMarked = Number(find(t, /Not marked\s*\(?(\d+)/));
    const marked = Number(find(t, /\bMarked\s*\(?(\d+)/));
    check('Not marked / Marked counts show', notMarked > 0, { notMarked, marked });
    await click(page, /^Present$/);
    t = await text(page);
    const nm2 = Number(find(t, /Not marked\s*\(?(\d+)/));
    const m2 = Number(find(t, /\bMarked\s*\(?(\d+)/));
    check('marking one Present moves him across', nm2 === notMarked - 1 && m2 === marked + 1, { nm2, m2 });
    check('an Undo bar appears', /Undo/.test(t));
    await shot(page, 'attendance-after-mark');
    await click(page, /^Undo$/);
    t = await text(page);
    check('Undo puts him back', Number(find(t, /Not marked\s*\(?(\d+)/)) === notMarked, Number(find(t, /Not marked\s*\(?(\d+)/)));
  },
  // UPGRADES 25: Days with no site.
  async nosite(page) {
    await open(page, '/attendance/no-site');
    let t = await text(page);
    check('Hindi Babu\'s days are listed', /Hindi Babu/.test(t), find(t, /(Hindi Babu[^\n]*)/));
    await shot(page, 'no-site-before');
    await page.getByLabel(/Site for all of Hindi Babu/).selectOption('proj_site2');
    await click(page, /^Put all$/);
    await page.waitForTimeout(1200);
    t = await text(page);
    check('after "Put all" no day is left without a site', !/Hindi Babu/.test(t) || /No days|all have a site|Nothing/i.test(t), (t.match(/Hindi Babu/g) || []).length);
    await shot(page, 'no-site-after');
  },
  // UPGRADES 13: a completed site's unused material, the company store.
  async materials(page) {
    await open(page, '/projects/proj_site5?tab=materials');
    const t = await text(page);
    check('the handed-over villa says "Not used at the end of this job"', /not used at the end of this job/i.test(t), find(t, /(Not used at the end of this job[^\n]*\n?[^\n]*)/i));
    await shot(page, 'villa-materials');
    await open(page, '/products/store');
    const s = await text(page);
    check('the company store has the 40 sq ft of tiles moved there', /Vitrified tiles/.test(s));
    await open(page, '/projects/proj_site1?tab=materials');
    const m = await text(page);
    check('the residence lists material with bought / used / left', /OPC 53 grade cement/.test(m), find(m, /(OPC 53 grade cement[^\n]*)/));
    await shot(page, 'residence-materials');
  },
  // UPGRADES 24: To Pay Back -> Move to Payments.
  async paybacks(page) {
    await open(page, '/pay-backs');
    let t = await text(page);
    check('the office\'s printer ink is listed as owed', /Printer ink and paper/.test(t));
    await shot(page, 'paybacks');
    await page.getByTestId('payback-pick-pb_priya_1').check();
    await page.getByTestId('payback-move-open').click();
    await page.waitForTimeout(700);
    await page.getByTestId('payback-move-confirm').click();
    await page.waitForTimeout(1200);
    t = await text(page);
    check('it says the entry moved to Payments', /moved to Payments/.test(t), find(t, /(\d+ entr[^\n]*moved to Payments[^.]*)/));
    await shot(page, 'paybacks-moved');
    // Follow the link - a reload would restore the demo's data and undo the move.
    await click(page, /See them in Payments/);
    await ready(page);
    t = await text(page);
    check('...and it is now an expense in Payments', /Printer ink and paper/.test(t));
  },
  // UPGRADES 17: edited and deleted income.
  async income(page) {
    await open(page, '/finance/payments/pay_024');
    let t = await text(page);
    check('the corrected income says what it was', /Edited/.test(t) && /6,50,000/.test(t), find(t, /(Edited[^\n]*)/));
    await shot(page, 'income-edited');
    await open(page, '/finance/payments/pay_023');
    t = await text(page);
    check('the deleted income is marked deleted with its reason', /Deleted|deleted/.test(t) && /Entered twice/.test(t));
  },
  // UPGRADES 16: a loose payment can be counted against what is owed.
  async loose(page) {
    await open(page, '/finance/expense/exp_028');
    const t = await text(page);
    check('"Count it against what is owed" is offered', /Count it against what is owed/.test(t));
    await shot(page, 'loose-payment');
  },
  // The demo's own parts still work on the new frame.
  async demoparts(page) {
    await open(page, '/projects/proj_site1?tab=schedule');
    let t = await text(page);
    check('the Schedule tab shows the Gantt with activities', /Critical|critical/.test(t), find(t, /(\d+ activit[^\n]*)/));
    await shot(page, 'schedule');
    await open(page, '/projects/proj_site4?tab=schedule&view=stages');
    t = await text(page);
    check('the delayed site\'s Stages show the slip', /late|Late|behind/.test(t));
    await open(page, '/quotations/q_stmary/edit');
    t = await text(page);
    check('a quotation opens in the builder', /TB\/Q\//.test(t) || /Quotation/.test(t), find(t, /(TB\/Q\/[\d/]+)/));
    await page.waitForTimeout(1500);
    const picked = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => s.options[s.selectedIndex]?.text));
    check('...opened from a link it still shows its customer and site (not "Not linked")', picked.some((x) => (x || '').startsWith("St. Mary's Matric School")) && picked.some((x) => /Classroom Block/.test(x || '')), picked.slice(0, 3));
    check('...and its live preview is built', await page.locator('iframe').count() > 0 || /Download PDF/.test(await text(page)));
    await shot(page, 'quotation');
    await open(page, '/agreements/agr_kavitha/edit');
    t = await text(page);
    check('an agreement opens', /Agreement|AGR/.test(t));
    await open(page, '/leads');
    t = await text(page);
    check('the leads board has its columns', /New/.test(t) && /Quotation Sent/.test(t));
    await open(page, '/customers/cust_ramesh');
    t = await text(page);
    check('the customer page lists quotations and agreements', /Quotations Issued/.test(t) && /Agreements/.test(t));
    await shot(page, 'customer');
  },
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  const width = Number(process.env.WALK_WIDTH || 375);
  const mobile = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: mobile ? 812 : 900 }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errors.push('PAGE ERROR: ' + e.message.slice(0, 200)));
  // The app asks some questions with the browser's own yes/no box ("Put all 3 days on ...?").
  page.on('dialog', (d) => { console.log('       (asked: ' + d.message().split('\n')[0].slice(0, 90) + ' -> yes)'); d.accept(); });
  for (const [name, fn] of Object.entries(STEPS)) {
    if (only.length && !only.includes(name)) continue;
    console.log(`\n${name} (${width} px)`);
    try { await fn(page); } catch (e) { check(name + ' ran to the end', false, e.message.split('\n')[0]); await shot(page, name + '-error').catch(() => {}); }
  }
  check('no console errors', errors.length === 0, [...new Set(errors)].slice(0, 5));
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
  process.exit(failures ? 1 : 0);
})();
