# Worklog — demo-builder (construction sales demo, "Thiran Builders & Developers")

## STATUS
READY
Last run: 2026-11-29 · Session: side session from Alpha Engineering. The demo is on the latest
builder version (every shared upgrade, nothing owed). **PUBLISHED 29 Nov 2026 on Ashwath's "Publish
after finishing it."**: `claude/latest-builder-version` fast-forwarded into `main` and pushed to
GitHub (`main` = `34588f5`, the branch pushed too); `npm run verify` exit 0 just before. The public
copy is https://demo-build-construction.vercel.app (Vercel, built from this repo).
Plan, page-by-page check and inventory: `PLAN-2026-11-29-latest-builder-version.md`.

## THE GOAL
A construction demo that is current with the live builder system and opens full on every
screen, so Ashwath can demo it at a door, record tutorial videos and make screen recordings
without typing anything first. Invented brand and data only; nothing from a real client.

## NEXT
1. Wait for Ashwath's feedback after he tests it (locally `npm run dev`, or the public address above).
2. The next builder upgrade arrives through the session-start "still owes" list - merge it in, verify,
   and publish only on his yes on the content (push to `main`).

## IN PROGRESS
<none>

## DONE
- [2026-12-28] **Ready to film** (faults the Intro videos chat found at 430 px). Screens: "Pay ₹17,300" (was "₹ ₹17,300"), a chip for
  Delayed so the Sites chips add up, a split day says "⅓ of his day was at this site: ₹367 of ₹1,100", the schedule table fits a phone
  (no cut "No sl"), Overdue is red only when something is overdue. Sample data: numbers carry the year the paper was made; handover date
  = the plan's last day on every screen; the godown, clinic and school have their own specification (godown 2,950 sq ft at ₹1,000 =
  ₹29,50,000) and the godown its own plan; no shop bill past due; every material at Ramesh Residence counted; Beena House below the running
  sites. Shared part = UPGRADES 42. Checked for every start date 28 Dec - 26 Feb. **NOT PUBLISHED - waiting for Ashwath's yes.**
- [2026-12-27] **"Saturday" is now called "Settlement"** on every button and title (Ashwath, in the Intro videos chat; the video voice says it).
  Demo only, no client system. Goes out with the finished-stage bill. **NOT PUBLISHED - waiting for Ashwath's yes.**
- [2026-12-27] **Finished stage -> bill** (intro video row 17; `lib/customerBill.ts` `stageDues`, `CustomerBills/useStageDues.ts`).
  Flow to record: Sunrise Godown -> Plan -> Stages -> Electrical & Plumbing "Completed" -> Make bill -> Save bill -> Send on WhatsApp.
  Money already received for a stage without a bill is not asked for again. **NOT PUBLISHED - waiting for Ashwath's yes.**
- [2026-12-24] **Bills to the customer** (`BILLING-PLAN.md`, asked by Ashwath 19 Dec): from an agreement stage, a quotation or
  blank; GST per bill; versions; PDF on WhatsApp; payments on the bill; blocks on the site and customer pages; seven seeded
  bills. Catalogue part `customer-bills`. Clicked through with `scripts/walk-customer-bills.cjs` at 375, 430, 1024 and 1280.
  **PUBLISHED 27 Dec 2026 on Ashwath's yes** (main `dd76053`; live files match, live click-through passed).
- [2026-12-22] **Tidy on a phone (UPGRADES 40, plan `MOBILE-LAYOUT-PLAN.md`).** Asked 19 Dec, before the intro videos: nothing cut off with "..." below 768 px (`.truncate` wraps; `.keep-truncate` on the Gantt), 25 wide tables become labelled cards (`stack-table` + `src/lib/stackTables.ts`), top-bar titles wrap to two lines, chip rows wrap, list rows cap their value column at 45%, Shops list / Wages Owed header / Plans header / purchase buttons / quotation labour rows / To Pay Back dates fixed. Layout only - no wording, feature or data changed. Walked by a crawler at 375 and 430 (every page clean except the Gantt, the leads board and the week labour sheet, which scroll sideways on purpose) and at 1024 / 1280. **PUBLISHED 22 Dec 2026** on Ashwath's yes: main `ad1c0c3`, live files byte-identical, live crawl clean at 375 + 430.
- [2026-11-29] **Latest builder version.** Alpha Engineering `1a0bd77` taken as the base for every
  shared screen (UPGRADES 1-5, 11-26, JB's teams / helpers / To Pay Back, Green Valley's 16-23
  without check-in times); the demo's own quotations, agreements, schedule (Gantt, critical path,
  baselines), stages, Plans & Ideas, leads, case studies, shared progress link and stand-in kept and
  merged back (site page: a Schedule tab with Schedule / Stages / Plans & Ideas, a Work done card,
  Quotations + Share case study in the top bar; customer page; Overview; Reports; Settings).
  Ashwath's three answers (29 Nov, "Yes, all three"): navy bar + navy-blue buttons + amber
  highlights; 6 and 7 not applicable (shop systems); Deepthi's `sync:demo` retired.
- [2026-11-29] Stand-in: `deleteField()`, merge inside batch / transaction `set`.
- [2026-11-29] Seed rewritten in the new model: attendance ids `<man>_<date>` (so Undo works on a
  seeded day), wage payments with no site, a team with helpers and pay-backs, a three-site wage
  payment, halves and thirds, days with no site, a head with only pay-backs, job-price men,
  products / counts / moves / a return / a one-amount bill / unused material at a handed-over site,
  edited + deleted income, a loose payment. `seed.test.ts` 55/55.
- [2026-11-29] Checks into verify: Alpha's nine (`npm run test:checks`); `rebrand.cjs --check` also
  refuses Alpha / Green Valley / JB identity. `npm run verify` exit 0 (72 vitest + 9 checks ALL PASSED).
- [2026-11-29] Walked every page at 375 and 1280 (`npm run shots`) and clicked the new features
  (`scripts/demo-walk.cjs`, ALL PASSED at both widths). Fixed on the way: the site page's 6th tab
  was cut off on a phone; the Gantt "Today" label was 9 px; the demo's own pages had a second title
  under the top bar and old bright-blue buttons; the Overview's Contract Value tile opened Purchases;
  **the quotation builder opened from a link showed "Not linked to a customer" and Save would have
  unlinked it** (same read in `agreementStore`) - fixed, and the same code is in Deepthi (LIVE),
  M P and Jimmy (checklist P18).
- [2026-11-29] PDFs downloaded from the running demo and read by eye (receipt, corrected receipt,
  labour sheet, shop statement, quotation, agreement) - figures in the plan. Fixed: an advance on a day
  nobody worked broke apart in the labour PDF's narrow column; a man's row was cut across a page;
  quotation / agreement letterhead still in Deepthi's blues. The two labour-PDF fixes and the Overview
  link are registered as **UPGRADES 27** for every builder (reference copy: this folder).
- [2026-11-29] **Published** on Ashwath's "Publish after finishing it.": main = `34588f5` on GitHub; the public copy https://demo-build-construction.vercel.app rebuilt by itself, 6 live files byte-identical, walk-through ALL PASSED on the live address.
- [2026-11-29] Deepthi's `scripts/sync-demo.cjs` refuses to run (edited in Deepthi's folder, NOT
  committed there - that repo had other people's uncommitted changes).
- [2026-10-31] Synced every Deepthi change since 8 Oct (labour grid Sun-Sat, pay a shop oldest
  first + shop pages + statement, receipt/quotation/agreement PDF on WhatsApp, quotation
  layers + real versions + printed number). Project page merged by hand to keep the Schedule tab.
- [2026-10-31] Rebranded to the invented "Thiran Builders & Developers" (Ashwath's choice):
  logo `brand/*.svg` -> `public/images/`, signature, `rebrand.cjs` (`--check` in verify).
- [2026-10-31] `src/demo/seed.ts` rewritten: 7 projects (running, delayed, starting, handed over),
  11 quotations, 4 agreements, 23 payments + receipts, 16 shop bills, 3 weeks of attendance,
  wages, contractors, supervisor cash, case studies, plans & ideas images, notifications, 3 logins.
- [2026-10-31] Fixed: store whole-document writes kept serverTimestamp() placeholders; schedule
  types never defined (now `src/types/schedule.ts`); Schedule tab % disagreed with Overview;
  rupee sign and digit grouping in two PDF templates (checklist P15); scheduleStore bypassed
  firestoreSafe (scan B5b); added .eslintrc.cjs.

## QUEUE
1. Optional: agreements are numbered `AGR-<timestamp>` by the app (Deepthi too) - a readable
   `TB/A/2026/0001` series would look better on camera.
2. The next builder upgrade (27, 28 ...) arrives through the session-start "still owes" list, like
   every builder client. Merge it into the demo's files; never copy a client file over.

## BLOCKED
<none>

## OPEN QUESTIONS FOR ASHWATH
- Merge the branch into `main` and push to GitHub once you have tested it?
- (Unchanged from 31 Oct) Fix the rupee-sign / digit-grouping PDF fault in Deepthi's LIVE system
  too (and M P)? The demo has its own fixed copy.

## NOTES
- The dev server must be started with `npx vite --host 127.0.0.1 --port 5180 --strictPort` for the
  shots / walk scripts (or set SHOTS_BASE / WALK_BASE). A reload restores the demo's data, so a walk
  step that checks the result of an action must click through, never reload.
- Today being a Sunday means nobody is marked "today" in the seed (the rota has Sundays off).
