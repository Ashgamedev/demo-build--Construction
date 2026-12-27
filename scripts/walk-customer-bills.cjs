/**
 * BILLS TO THE CUSTOMER, walked on the real screens (BILLING-PLAN.md).
 *
 *   npm run dev -- --host 127.0.0.1 --port 5180        (in another window)
 *   node scripts/walk-customer-bills.cjs <outDir> [width ...]     default 375 1280
 *
 * Makes a stage bill, changes it, takes a part payment and the rest, tries the things that
 * must be refused, and reads Cash in hand before and after each. Widths run side by side.
 * The demo's data lives in the page, so moving between screens is done by clicking or by
 * in-page navigation: a reload would restore it.
 */
const path = require('path');
const fs = require('fs');
const [, , outDir = 'artifacts/customer-bills', ...widths] = process.argv;
const { chromium } = require(require.resolve('playwright', {
  paths: [path.resolve(__dirname, '..'), path.resolve(__dirname, '..', '..', 'Alpha Engineering')],
}));
const base = process.env.WALK_BASE || 'http://127.0.0.1:5180';
fs.mkdirSync(outDir, { recursive: true });

async function walk(browser, width) {
  const out = [];
  let failures = 0;
  const check = (label, got, want) => {
    const ok = want === undefined ? !!got : JSON.stringify(got) === JSON.stringify(want);
    if (!ok) failures++;
    out.push(`  ${ok ? 'PASS' : 'FAIL'}  ${label}  =  ${JSON.stringify(got)}${ok || want === undefined ? '' : `  (wanted ${JSON.stringify(want)})`}`);
  };
  const page = await browser.newPage({ viewport: { width, height: 812 }, acceptDownloads: true });
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 200)); });
  page.on('dialog', (d) => { problems.push('pop-up: ' + d.message()); d.accept(); });
  const t = (id) => page.getByTestId(id);
  const money = async (id) => Number((await t(id).first().innerText()).replace('−', '-').replace(/[^\d.-]/g, ''));
  const settle = () => page.waitForTimeout(700);
  const go = async (route) => {
    await page.evaluate((r) => { history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')); }, route);
    await settle();
  };
  const shot = async (name) => {
    // The page scrolls inside <main>: grow the window to its height, or only the top is seen.
    const tall = await page.evaluate(() => { const m = document.querySelector('main'); return window.innerHeight + Math.max(0, m.scrollHeight - m.clientHeight); });
    await page.setViewportSize({ width, height: tall });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(outDir, `${name}-${width}.png`) });
    const faults = await page.evaluate((phone) => {
      const out = [];
      for (const e of document.querySelectorAll('main *')) {
        const b = e.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        const words = (e.textContent || e.tagName).trim().slice(0, 40);
        if (b.right > window.innerWidth + 1 || b.left < -1) out.push('past the edge: ' + words);
        if (/^(BUTTON|A)$/.test(e.tagName) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push('cut off: ' + words);
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (phone && own && parseFloat(getComputedStyle(e).fontSize) < 12.9) out.push('small text: ' + words);
      }
      return [...new Set(out)].slice(0, 6);
    }, width < 768);
    check(`${name}: whole page fits (${tall} px tall)`, faults, []);
    await page.setViewportSize({ width, height: 812 });
  };
  const cash = async (site) => { await go(`/projects/${site}`); await t('site-cash-in-hand').waitFor(); await settle(); return money('site-cash-in-hand'); };

  try {
    await page.goto(base + '/customer-bills', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await t('bill-row-cbill_jose_slab').waitFor({ timeout: 60000 });
    await settle();
    check('list: billed / received / due', [await money('bill-list-billed'), await money('bill-list-received'), await money('bill-list-due')], [3888470, 2000000, 1888470]);
    await shot('01-list');
    await t('bill-status-part').click();
    check('list: part paid only', await page.locator('[data-testid^="bill-row-"]').count(), 2);

    const before = await cash('proj_site1');
    // The sample days are counted from today and skip Sundays, so on a Sunday one day of wages
    // (₹700) sits at another site. Proved for 22-28 Dec 2026.
    check('site 1 cash in hand as it always was', before, new Date().getDay() === 0 ? 1145646 : 1144946);

    // 1. A stage of the agreement -> a bill.
    await go('/agreements/agr_ramesh/edit');
    await t('stage-bills').waitFor();
    await t('stage-bills').scrollIntoViewIfNeeded();
    check('agreement: the slab stage shows its bill', /First floor roof slab[\s\S]*TB\/B\/[\s\S]*Part paid/.test(await t('stage-bills').innerText()));
    await t('stage-bills').screenshot({ path: path.join(outDir, `02-stages-${width}.png`) });
    await t('bill-stage-proj_site1_ms3').click();
    await t('bill-form').waitFor(); await settle();
    check('form: filled from the stage', [await t('bill-title').inputValue(), await money('bill-total')], ['Ground floor roof slab', 750000]);
    check('form: the words', await t('bill-line-description').first().inputValue());
    await shot('03-form');
    // Refusals.
    await t('bill-line-rate').first().fill('0'); await t('bill-save').click();
    check('refused: a line of 0', await t('bill-error').innerText());
    await t('bill-line-rate').first().fill('500000');
    await t('bill-gst-onTop').click();
    check('GST on top of 5,00,000', await money('bill-total'), 590000);
    await t('bill-gst-included').click();
    check('GST included in 5,00,000', await money('bill-total'), 500000);
    await t('bill-gst-none').click();
    await t('bill-save').click();
    await t('bill-page').waitFor(); await settle();
    const url = new URL(page.url()).pathname;
    check('bill saved as raised', [await t('bill-status').innerText(), await money('bill-page-total'), await money('bill-due')], ['Raised', 500000, 500000]);
    await shot('04-bill');
    check('a raised bill is NOT cash', await cash('proj_site1'), before);

    // 2. Change it: version 2, and version 1 still opens as it was.
    await go(url); await t('bill-change').click(); await t('bill-form').waitFor(); await settle();
    check('change: only the same side of GST is offered', await t('bill-gst-onTop').count(), 0);
    await t('bill-line-rate').first().fill('520000');
    await t('bill-save').click();
    check('change: a reason is asked', await t('bill-error').innerText());
    await t('bill-reason').fill('Portico slab added'); await t('bill-save').click();
    await t('bill-page').waitFor(); await settle();
    check('version 2 is the bill', await money('bill-page-total'), 520000);
    await t('bill-version-1').click(); await t('old-version').waitFor();
    check('version 1 opens as it was', /5,00,000/.test(await t('bill-paper').innerText()) && !/5,20,000/.test(await t('bill-paper').innerText()));
    check('version 1 cannot take a payment', await t('bill-record-payment').count(), 0);
    await shot('05-old-version');

    // 3. Part payment, then the rest.
    await go(url); await t('bill-record-payment').click(); await t('pay-against-bill').waitFor();
    const pay = page.locator('form').filter({ has: t('pay-against-bill') });
    const amount = pay.locator('input[type=number]').first();
    check('payment: filled with what is due', await amount.inputValue(), '520000');
    await page.screenshot({ path: path.join(outDir, `06-pay-${width}.png`) });
    await amount.fill('600000'); await pay.getByRole('button', { name: 'Record payment' }).click(); await settle();
    check('refused: more than is due', /still due on this bill/.test(await page.locator('body').innerText()));
    await amount.fill('200000'); await pay.getByRole('button', { name: 'Record payment' }).click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="pay-against-bill"]'));
    await settle();
    await page.screenshot({ path: path.join(outDir, `07-receipt-${width}.png`) });
    check('one receipt offered, for this money', /TB\/R\//.test(await page.locator('body').innerText()));
    await go('/customer-bills'); await go(url); await t('bill-page').waitFor(); await settle();
    check('part paid', [await t('bill-status').innerText(), await money('bill-received'), await money('bill-due')], ['Part paid', 200000, 320000]);
    await shot('08-part-paid');
    check('cash moved by exactly the payment', await cash('proj_site1'), before + 200000);
    await go(url); await t('bill-cancel').click(); await t('bill-cancel-refused').waitFor();
    check('refused: cancelling a bill with money on it', await t('bill-cancel-refused').innerText());
    await go('/customer-bills'); await go(url); await t('bill-record-payment').click(); await t('pay-against-bill').waitFor();
    await pay.getByRole('button', { name: 'Record payment' }).click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="pay-against-bill"]'));
    await go('/customer-bills'); await go(url); await t('bill-page').waitFor(); await settle();
    check('paid', [await t('bill-status').innerText(), await money('bill-due'), await t('bill-record-payment').count()], ['Paid', 0, 0]);
    check('cash after both payments', await cash('proj_site1'), before + 520000);

    // 4. The site and the customer pages.
    await go('/projects/proj_site1?tab=finances'); await t('bills-block').waitFor(); await settle();
    check('site: billed / received / due', [await money('bills-block-billed'), await money('bills-block-received'), await money('bills-block-due')], [2020000, 1620000, 400000]);
    await shot('09-site');
    await go('/customers/cust_ramesh'); await t('bills-block').waitFor(); await settle();
    check('customer: the same figures', [await money('bills-block-billed'), await money('bills-block-received'), await money('bills-block-due')], [2020000, 1620000, 400000]);
    await shot('10-customer');

    // 5. From a quotation.
    await go('/customer-bills/new?quotation=q_ramesh_extra'); await t('bill-form').waitFor(); await settle();
    check('quotation: its lines and total', [await t('bill-line').count(), await money('bill-total'), await t('bill-site').inputValue()]);
    await shot('11-from-quotation');
    await t('bill-save').click(); await t('bill-page').waitFor(); await settle();
    check('quotation bill saved', await money('bill-page-total'));
    await t('bill-cancel').click(); await t('bill-cancel-reason').fill('Made to try it'); await t('bill-cancel-confirm').click(); await settle();
    check('cancelled', /Made to try it/.test(await t('bill-cancelled').innerText()));
    await shot('12-cancelled');

    // 5b. The intro video's row 17: a finished stage, its quotation becomes the bill, then send.
    await go('/projects/proj_site3?tab=stages');
    const makeBill = t('finished-stage-make-bill-proj_site3_ms5');
    await makeBill.waitFor(); await settle();
    check('stages: "Completed" can be seen on the finished ones', await page.locator('main').getByText('Completed', { exact: true }).filter({ visible: true }).count(), 4);
    check('stages: only one stage is waiting for a bill', await page.locator('[data-testid^="finished-stage-make-bill-"]').count(), 1);
    check('stages: a paid one shows its bill', /Steel columns and roof trusses[\s\S]*TB\/B\/[\s\S]*Paid/.test(await t('finished-stage-bill').nth(1).innerText()));
    await shot('14-stages');
    const sunrise = await cash('proj_site3');
    await go('/projects/proj_site3?tab=stages'); await makeBill.click(); await t('bill-form').waitFor(); await settle();
    check('form: the stage and its amount', [await t('bill-title').inputValue(), await money('bill-total'), await t('bill-site').inputValue()], ['Electrical and plumbing complete', 295000, 'proj_site3']);
    check('form: names the quotation', /From quotation TB\/Q\//.test(await t('bill-from-quotation').innerText()));
    await shot('15-stage-form');
    await t('bill-save').click(); await t('bill-page').waitFor(); await settle();
    check('bill: raised, names its quotation, can be sent', [await t('bill-status').innerText(), /quotation TB\/Q\//.test(await t('bill-made-from').innerText()), await page.getByText('Send on WhatsApp').isVisible()], ['Raised', true, true]);
    await shot('16-stage-bill');
    check('still not cash', await cash('proj_site3'), sunrise);
    await go('/projects/proj_site3?tab=stages'); await t('finished-stage-bill').nth(3).waitFor(); await settle();
    check('stages: the button is gone, the bill is there', [await makeBill.count(), /TB\/B\/[\s\S]*Raised/.test(await t('finished-stage-bill').nth(3).innerText())], [0, true]);

    // 5c. A payment line on an agreement can be tied to a work stage.
    await go('/agreements/agr_sunrise/edit'); await t('due-when-stage').first().waitFor(); await settle();
    check('agreement: the picker on each payment line', [await t('due-when-stage').count(), await t('due-when-stage').first().inputValue(), await t('due-when-stage').nth(4).inputValue()], [6, '', 'proj_site3_stage_4']);
    await shot('17-agreement');

    // 6. A GST bill's PDF comes down.
    await go('/customer-bills/cbill_kavitha_site'); await t('bill-page').waitFor(); await settle();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
    await file.saveAs(path.join(outDir, `gst-bill-${width}.pdf`));
    check('PDF downloaded', file.suggestedFilename());
    await shot('13-gst');
  } catch (e) {
    failures++;
    out.push(`  FAIL  stopped: ${String(e.message).split('\n').slice(0, 3).join(' | ')}  at ${page.url()}`);
    await page.screenshot({ path: path.join(outDir, `stopped-${width}.png`) }).catch(() => {});
  }
  check('no error on any screen', problems, []);
  await page.close();
  console.log(`\n${width} px\n${out.join('\n')}`);
  return failures;
}

(async () => {
  const browser = await chromium.launch();
  const failed = await Promise.all((widths.length ? widths : ['375', '1280']).map((w) => walk(browser, Number(w))));
  await browser.close();
  const n = failed.reduce((a, b) => a + b, 0);
  console.log(n ? `\n${n} FAILED` : '\nALL PASSED');
  process.exit(n ? 1 : 0);
})();
