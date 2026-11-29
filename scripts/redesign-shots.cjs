// REDESIGN-PLAN.md: full-page screenshots + a phone audit (past the edge, text under 13px).
//   node scripts/redesign-shots.cjs "<this folder>" <outDir> 375,1280 / /projects /attendance ...
// Demo: needs the dev server on 127.0.0.1:5180 (SHOTS_BASE to change). Playwright is borrowed from ../Alpha Engineering/node_modules if this folder has none.
// Screenshots of app routes at given widths (emulator only), for looking at the redesign.
//   node shots.cjs <projectDir> <outDir> <w1,w2> <route1> <route2> ...
// Each route is opened in one browser (signed in once by the dev auto-login), waits for text,
// then saves <outDir>/<w>-<slug>.png (full page). Also reports any element past the right edge
// and any text under 13px at phone width.
const path = require('path');
const fs = require('fs');
const [, , projectDir, outDir, widthsArg, ...routes] = process.argv;
const { chromium } = require(require.resolve('playwright', { paths: [path.resolve(projectDir), path.resolve(__dirname, '..'), path.resolve(__dirname, '..', '..', 'Alpha Engineering')] }));
const base = process.env.SHOTS_BASE || 'http://127.0.0.1:5180';
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const w of widthsArg.split(',').map(Number)) {
    const mobile = w < 768;
    const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 812 : 900 }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
    for (const r of routes) {
      await page.goto(base + r, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => document.body.innerText.trim().length > 40 && !document.querySelector('.animate-spin'), { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(3500);
      const slug = (r.replace(/[/?=&]+/g, '_').replace(/^_|_$/g, '') || 'home').slice(0, 60);
      const file = path.join(outDir, `${w}-${slug}.png`);
      await page.screenshot({ path: file, fullPage: true });
      const audit = await page.evaluate((phone) => {
        const vw = window.innerWidth;
        const past = [];
        const small = [];
        for (const e of document.querySelectorAll('body *')) {
          const b = e.getBoundingClientRect();
          if (b.width && b.right > vw + 1 && getComputedStyle(e).position !== 'fixed') {
            let p = e.parentElement, clipped = false;
            while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { clipped = true; break; } p = p.parentElement; }
            if (!clipped) past.push(e.tagName + ' ' + (e.textContent || '').trim().slice(0, 30));
          }
          if (phone && e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
            const fs = parseFloat(getComputedStyle(e).fontSize);
            if (fs < 12.9 && b.width) small.push(fs + 'px ' + e.textContent.trim().slice(0, 30));
          }
        }
        return { past: past.slice(0, 5), small: [...new Set(small)].slice(0, 6), docW: document.documentElement.scrollWidth, vw };
      }, mobile);
      console.log(`${w} ${r} -> ${path.basename(file)} | doc ${audit.docW}/${audit.vw}` +
        (audit.past.length ? ' | PAST EDGE: ' + audit.past.join(' ; ') : '') +
        (audit.small.length ? ' | SMALL: ' + audit.small.join(' ; ') : ''));
    }
    if (errors.length) console.log(`  console errors at ${w}:`, [...new Set(errors)].slice(0, 5));
    await ctx.close();
  }
  await browser.close();
})();
