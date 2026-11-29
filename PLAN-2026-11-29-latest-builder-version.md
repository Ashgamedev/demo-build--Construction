# Plan: the sales demo on the latest builder version (29 Nov 2026)

## The goal, in Ashwath's words

> "Bring my sales demo ... up to the latest builder version, so I can open it and test whether the
> software is good enough." Every shared builder upgrade ported; the ones it already has checked as
> really built; keep what makes the demo different (quotations, agreements, Gantt/scheduling, its own
> Firebase stand-in, its invented brand); invented sample data for every new feature.

Done means: every builder upgrade in `upgrades.json` → `done` (or not applicable with a reason he
agreed to); this file has the page-by-page check with the numbers seen; `npm run verify` passes and
its output is pasted; `WORKLOG.md` + `CLAUDE.md` Capabilities updated; committed on
`claude/latest-builder-version`. No push, merge or deploy without his yes.

## What I found when reading (before changing anything)

- The demo is **Deepthi Construction as of 31 Oct** (`git diff` against Deepthi's `src/`: identical
  except the brand, the schedule feature, the Firebase stand-in and three small PDF fixes).
- Deepthi is a **team-less** builder: no team heads, no unnamed helpers, no To Pay Back, no
  products/materials, no company store. It took upgrades 1, 2, 4, 5, 9, 10 in a cut-down form.
- **Upgrades 11–26 were all built on JB Builders' model** (team heads, helpers, pay-backs, categories,
  products, materials, site parts), which Alpha Engineering carries. Alpha's commit `1a0bd77` (= HEAD
  `5b0999c`, notes only after it) is the newest builder: the reference copy for 11–15 and 24–26,
  and it already holds Green Valley's 16–23 (merged into it 22 and 27 Nov, without Green Valley's
  check-in times).
- Of the demo's 142 source files, 89 also exist in Alpha; 21 of those are byte-identical, the rest
  differ (Attendance 1,137 changed lines, ProjectDetails 877, labourSheet 766, types 678 ...).
  53 files exist only in the demo (quotations, agreements, schedule, leads, case studies, PDF
  templates, the stand-in); 68 only in Alpha (the new look, Home, labour/money/material pages).

### The approach this decides

Porting 16 upgrades one by one into Deepthi's older, team-less screens would mean redoing JB's whole
team model first and then re-solving every merge Alpha already solved. Instead:

1. **Take Alpha's `src/` at `1a0bd77` as the new base for every shared screen and library** — it
   already carries 1–5, 11–26 (and JB's teams/helpers/pay-backs from 3) as one proven whole.
2. **Put the demo's own parts back on top**, by hand, file by file: Leads, Quotations (layers,
   versions, four kinds + letter-pad), Agreements (stamp paper, letter-pad), Case Studies + the
   shared progress page, the Stages / Schedule (Gantt, critical path, baselines) / Plans & Ideas
   tabs, project progress %, the customer page's quotations and agreements, the Dashboard's leads
   and quick links, quotation settings (signature, saved measurement columns), PDF templates.
3. **Keep the demo's stand-in** (`src/demo/`, `lib/firebase.ts`, the vite/tsconfig aliases) and add
   the database calls Alpha's code needs that it lacks (`deleteField`, merge inside a transaction).
4. **Keep the invented brand**; the new look (23) in Thiran's colours; `rebrand.cjs` still guards it.
5. **Rewrite the seed** in Alpha's data model, keeping all the demo's existing stories, and add
   invented data for every new feature (list below).
6. Bring Alpha's pure-function checks into `verify` (labour sheet, shop ledger, site cost, site
   labour, split day, wage split, materials, paying what is owed, receipt) with demo data.

## What must NOT change

- Quotations, agreements, schedule/Gantt/critical path/baselines, leads, case studies, Plans & Ideas,
  the shared progress link, Publish to website — every route and button in the inventory below.
- No backend, no credentials, no network: still opens straight in, a reload restores the demo.
- Brand: Thiran Builders & Developers, `TB/Q/` and `TB/R/` numbers, invented address/phones, the
  three sign-in-as logins (owner / office / supervisor).
- No real client's name, data or detail anywhere (`rebrand.cjs --check` + seed test).

## Ledger — every builder upgrade

| # | Upgrade | Demo today | Decision |
|---|---|---|---|
| 1 | Who is at this site | Deepthi's team-less version | Superseded by 21 (Alpha's) |
| 2 | Labour sheet as a grid | team-less (no helper rows) | Port Alpha's (helpers, teams, split days) |
| 3 | Standard builder version (JB teams/helpers/pay-backs) | **missing** | Port with the Alpha base |
| 4 | Pay a shop oldest-first, shop page | yes (Deepthi, expense delete model) | Take Alpha's (void model + 14's fixes) |
| 5 | WhatsApp sends the PDF | yes (receipts, quotations, agreements) | Keep; Alpha's receipt pieces + demo's SharePdfButton |
| 6 | Stickers | — | **Not applicable?** (shop systems only) — question 2 |
| 7 | One brand per paperwork | — | **Not applicable?** (one brand) — question 2 |
| 8 | Clear scan warnings | scan clean today | Keep clean |
| 9 | Editor fits its panel | yes (`lib/layout.ts`) | Keep (quotation/agreement builders untouched) |
| 10 | Quotations in layers | yes | Keep; re-check on screen |
| 11–26 | Alpha / Green Valley recipes | **missing** | Port with the Alpha base, demo data for each |

Green Valley's check-in / check-out times and overtime: **left out** (that client's own).

## Inventory BEFORE (saved 29 Nov, before any change)

Machine copies: `artifacts/redesign/inventory-before.json` (1 test id, 37 link targets, 1,071
pieces of wording — compared afterwards with `node scripts/redesign-inventory.cjs`) and
`artifacts/redesign/buttons-before.txt` (every button/link label per screen file).

Menu (15): Dashboard · Leads · Customers · Quotations · Agreements · Projects · Case Studies ·
Workforce · Attendance · Purchases · Shops · Settlements · Finance · Reports · Settings (owner).

| Route | Page | Main buttons / parts |
|---|---|---|
| `/` | Dashboard | Collected, Pending, Contract revenue, Active projects, New leads; Add New Lead, Create Quotation, Record Expense, Record Payment; alerts |
| `/login` | Sign in | sign in as owner / office / supervisor (any password) |
| `/supervisor` | Supervisor's phone screen | cash in hand, spends per site |
| `/shared/project/:id/stages` | Customer's progress link | stages, read-only |
| `/leads` | Leads board | five columns, add/edit/move lead |
| `/customers`, `/customers/:id` | Customers, customer page | New Customer; projects, Quotations Issued (5 + View all by project), agreements, payments (5 + View all) |
| `/quotations` (+ `/customer/:c`, `/…/project/:p`, `/…/type/:t`, `/new`, `/:id/edit`) | Quotation layers + builder | four kinds, versions, Save / Save as new version, EN/TA, Editor/Live Preview, PDF, WhatsApp |
| `/agreements` (+ `/new`, `/:id/edit`) | Agreements | New Letter-pad Agreement, Edit / View, Delete, stamp paper, PDF |
| `/projects`, `/projects/:id` | Projects, project page | New Project, edit; tabs Overview & Staff · Schedule · Stages · Plans & Ideas · Finances · Contractors; Share progress |
| `/projects/:pid/contractors/:aid` | Contractor's job | Save Activity, Save Payment |
| `/case-studies` | Case studies | filter chips, publish/unpublish |
| `/settlements`, `/settlements/:group` | Saturday settle-up | Pay wages, Pay shops, View full list |
| `/workforce`, `/workforce/:id` | Workforce, person page | add/edit person, supervisor access |
| `/attendance`, `/attendance/wages` | Daily entry, Wages owed | mark, Record Advance, All time / By week, Record Payment |
| `/purchases` | Purchases | new purchase, pay, Pay a shop |
| `/vendors`, `/vendors/:id` | Shops, shop page | Pay this shop, Print statement, three tabs |
| `/finance` (+ `/payments`, `/payments/:id`, `/expenses`, `/breakdown/:m`) | Money | tiles open their records, Record Payment / Expense, receipt Download / WhatsApp |
| `/reports` (+ `/progress`, `/labour`, `/saved`) | Reports | Export CSV, labour sheet PDF, Print |
| `/settings` | Settings (owner) | company, letterhead, signature, quotation defaults |

After the port the inventory must still hold every one of these, plus Alpha's: Home, Overview,
To Pay Back, Products + company store, Days with no site, the site's Labour / Materials tabs and
its four money list pages, a man-at-a-site page, expense page, edit income.

## Decisions that are Ashwath's (asked together, 29 Nov) - ANSWERED "Yes, all three" (29 Nov)

1. **Colours of the new look (23).** Recommendation: the top bar and side menu in the logo's navy
   `#12324f`, buttons in a lighter navy-blue from the same family, and the logo's amber `#f2a33a`
   for highlights (the open menu item, the Saturday tile, badges). Alternative: amber buttons with
   dark text.
2. **6 (stickers) and 7 (one brand per paperwork) not applicable** — both are for shop systems with
   stickers / several trading names; the demo has neither. Recommendation: mark them so.
3. **Retire Deepthi's `npm run sync:demo`.** After this the demo's shared screens are Alpha's; that
   script would copy Deepthi's older screens straight over them. Recommendation: from now the demo
   takes upgrades like every builder (the "still owes" list), and a few lines in Deepthi's
   `scripts/sync-demo.cjs` (a tool, not the app; nothing published) make it refuse with that reason.

Decided myself (tell him, carry on): Alpha's model wins wherever both have one (a deleted payment is
kept marked "deleted", not erased); Leads / Quotations / Agreements / Case Studies get a **Sales**
group in the menu and icons on Home; the demo opens on Home like every builder (the old dashboard is
"Overview", with the leads tile and quick links kept); supervisor cash stays shown beside a site's
Other figure exactly as in Alpha (Alpha's open question T10 is Alpha's to answer).

## Steps (each: do it → check on screen → tick here → commit)

- [x] 0. Before walk (29 Nov): 24 routes x 2 widths, no console errors, nothing past the right edge;
       at 375 px small text (11-12 px) on almost every page - fixed by UPGRADES 19. Shots in the scratchpad.
- [x] 1. Base swap: Alpha `1a0bd77` src in; Header/Sidebar/siteCrew/receiptBalance/ReceiptPDF/pwa removed;
       stand-in gained `deleteField()` and merge inside batch/transaction `set`. tsc clean.
- [x] 2. Demo parts back: quotation/agreement types + settings fields; routes (leads, quotations,
       agreements, case studies, shared progress link); a Sales menu group (Home icons follow);
       site page: Schedule tab (Schedule | Stages | Plans & Ideas), Work done card, Quotations +
       Share case study in the top bar; site cards show % done; customer page merged (5 + View all);
       Overview keeps New Leads + Add New Lead / Create Quotation; Reports keeps Project Progress;
       Settings keeps the signature and "when to print it".
- [x] 3. Brand: navy #12324F bar, navy-blue #1D5D93 buttons, amber #F2A33A open-menu marker + badges;
       BrandMark = /images/logo-mark.png; brandLogo.ts from logo-letterhead.png (scripts/gen-brand-logo.cjs);
       PDFs navy + navy-blue, amber rule under the letterhead; companyDefaults = invented Thiran details.
- [x] 4. Seed in Alpha's model (attendance ids `<man>_<date>`, no site on wage payments) + team,
       helpers, pay-backs, split days, no-site days, job-price men, products/counts/moves/return,
       one-amount bill, edited + deleted income, loose payment. seed.test.ts 55/55.
- [x] 5. Checks into verify: Alpha's nine pure-function checks (labour sheet, shop ledger, site cost,
       site labour, split day, wage split, materials, paying what is owed, receipt) as `npm run
       test:checks`; `rebrand.cjs --check` now also refuses Alpha's / Green Valley's / JB's identity.
       `npm run verify` exit 0 (29 Nov): tsc, lint, build, scan clean, brand clean, 72 vitest
       (17 schedule + 55 seed), 9 checks ALL PASSED (386 PASS lines, 0 FAIL).
- [x] 6. Page-by-page walk at 375 and 1280 (table below) + `scripts/demo-walk.cjs` (clicks the new
       features on the real screens) ALL PASSED at both widths; inventory compared (below).
- [x] 7. Write back: upgrades.json (nothing owed), CLAUDE.md, WORKLOG, Client projects/CLAUDE.md row,
       DECISIONS.md, UPGRADES / CHECKLIST lines; Deepthi's sync:demo refuses to run; commit.

### Sample data the seed must show (invented)

- A man's day split between two sites (½ + ½) and one split three ways (⅓ each).
- Days with no site (a coolie, three old days) + a monthly staff day with no site (allowed).
- A team: head mason with two named men and unnamed helpers on different amounts, paid as a team,
  with To Pay Back entries (money he spent for us), one paid back, some still owed.
- One wage payment covering days at three sites ("Where this money goes").
- A head with only pay-backs (the Pay sheet must open).
- Products, bills with item lines, material counts, a move between sites, a move to the company
  store, a return to the shop, an old one-amount bill ("Add the items"), a completed site with
  material not used.
- A job-price contractor marked present with men; a contractor on a day rate.
- Income edited once (receipt shows "Edited"), one deleted income, receipts with earlier payments.
- Six+ payments and expenses at one site (five shown + "View full list").
- A loose payment to someone who is owed ("Count it against what is owed").
- Everything already in the demo: 7 projects incl. delayed + handed over, leads, 11 quotations,
  4 agreements, schedule, case studies, supervisor cash, shops with overdue bills.

## Published (29 Nov 2026, on Ashwath's "Publish after finishing it.")

`npm run verify` exit 0 (377 PASS lines, 0 FAIL) → `main` fast-forwarded to `34588f5` and pushed →
Vercel rebuilt https://demo-build-construction.vercel.app by itself: all six live files (index.html, the
css and four js files) byte-identical to the verified local build; `scripts/demo-walk.cjs` against the
live address ALL PASSED at 375 px (deep links opened straight from the address bar work). The built site
carries no real client's name (checked: "Alpha Engineering", Deepthi, Green Valley, JB, Real View - 0).

## Page-by-page check (filled in at step 6, 29 Nov 2026 - a Sunday, so nobody is marked "today")

Method: `scripts/redesign-shots.cjs` on every route at 375 and 1280 px (screenshot, anything past the
right edge, text under 13 px on a phone, console errors), then `scripts/demo-walk.cjs` clicking the
new features. "OK" = no sideways scroll, no small text, no console error.

| Page | 375 px | 1280 px | Numbers seen | Fixed / open |
|---|---|---|---|---|
| Home `/` | OK | OK | Sites 3 running · 16 not marked today · Saturday ₹9,04,245 to pay; Sales group icons | - |
| Overview `/overview` | OK | OK | New Leads tile, Add New Lead / Create Quotation | Money In and Overall Contract Value now open their breakdowns (Contract Value opened Purchases - same in Alpha) |
| Sites `/projects` | OK | OK | each card "N% done" bar | - |
| Site Overview | OK | OK | Cash in hand ₹11,45,646 = received ₹25,75,000 − paid out ₹14,29,354; still to pay ₹3,24,095 (wages ₹625, shop bills ₹2,42,870, contractors ₹80,000, pay back ₹600); was ₹37,50,000 | 6th tab read "Contra…" on a phone - tab bar now edge to edge, all six fit |
| Site Schedule tab (Schedule / Stages / Plans) | OK | OK | forecast handover 10 Feb 2027, 21 critical activities, 66% complete | Gantt "Today" label was 9 px - raised |
| Site Money / Labour / Materials / Contractors tabs | OK | OK | Labour: 5 people, 30⅔ days, wages ₹34,559, ₹625 unpaid | - |
| Man at a site, Other page, money in/out/bills lists, materials history | OK | OK | - | - |
| Handed-over villa, Materials | OK | OK | "Not used at the end of this job ₹5,440" (80 sq ft × ₹68) | - |
| Contractor's job page | OK | OK | - | - |
| Attendance | OK | OK | Not marked 16 / Marked 0 → mark one Present → 15 / 1 → Undo → 16 | - |
| Wages Owed | OK | OK | total ₹15,525 = wages ₹9,125 + to pay back ₹6,400; "3 days of wages have no site" | - |
| Pay sheet, Kannan's team (pay-backs only) | OK | OK | opens; Dr. Jose ₹3,900 + Sunrise ₹650 = ₹4,550 | - |
| Days with no site | OK | OK | Hindi Babu 3 days → Put all on Dr. Jose → 0 left | - |
| Saturday + full lists | OK | OK | - | - |
| Workforce, a person | OK | OK | - | - |
| Purchases, Shops, a shop | OK | OK | - | - |
| To Pay Back | OK | OK | printer ink ₹1,250 → Move to Payments → "1 entry (₹1,250) moved", now in Payments | - |
| Products, company store | OK | OK | 40 sq ft vitrified tiles in the store | - |
| Payments, income, expense pages, breakdowns | OK | OK | Raja's ₹5,700 = Ramesh ₹1,150 + Dr. Jose ₹2,500 + Beena ₹2,050; edited income "was ₹6,50,000"; deleted income with reason; loose ₹10,000 offers "Count it against what is owed" | - |
| Customers, a customer | OK | OK | sites, payments, quotations, agreements - 5 each + View all | merged page |
| Leads | OK | OK | five columns | title moved into the top bar |
| Quotations (4 levels), builder | OK | OK | TB/Q/2026/0001 · version 2 of 2, live preview builds | opened from a link it showed "Not linked to a customer" and Save would have unlinked it - fixed (also in agreements) |
| Agreements, agreement builder | OK | OK | - | titles into the top bar |
| Case studies | OK | OK | 2 published | - |
| Reports: money, progress, labour sheet, saved | OK | OK | labour sheet: Joseph's Wednesday "RR3 ⅓ DJCB ⅓ SG ⅓", adv 2,000 | - |
| Settings | OK | OK | signature + "when to print it" kept | - |
| Supervisor view, shared progress link | OK | OK | - | - |

Not checked on a real phone (only emulated 375 px): the WhatsApp share sheet attaching the PDF.

**PDFs, downloaded from the running demo and read by eye (29 Nov, later the same day):**
- Receipt TB/R/2026/0026: Thiran logo, navy, amber rule; no contract value, no balance; earlier payments
  ₹1,50,000 + ₹7,50,000 + "3 earlier payments ₹13,25,000" + this ₹3,50,000 = total received ₹25,75,000.
- Corrected income's receipt TB/R/2026/0024 prints the corrected ₹6,00,000; total ₹24,60,000.
- Labour sheet (6 pages, landscape): labour ₹39,600 + other costs ₹7,550 = ₹47,150; Joseph's ⅓ + ⅓ + ⅓;
  Saravanan's team ₹22,025 vs ₹22,250 paid = ₹225 paid ahead. **Fixed:** an advance on a day nobody
  worked printed "ad / v 1 / ,00 / 0" in a 7mm column; a man's row was cut across a page (UPGRADES 27).
- Shop statement, Ganapathy Steels: ₹1,22,400 + ₹1,63,300 + ₹45,700 + ₹81,000 = ₹4,12,400, running balance right.
- Quotation TB/Q/2026/0004 (Rev 3) and the agreement (₹37,50,000; schedule adds up to it): **fixed** the
  letterhead's leftover Deepthi blues (name now navy, rule amber, like the receipt).
- "Kannan Transports's team" read badly - the invented name is now "Kannan K".

## Inventory compared with before (`node scripts/redesign-inventory.cjs`, 29 Nov)

Before 1 test id / 37 links / 1,071 texts; now 232 / 40 / 5,357. 138 old items no longer appear word
for word (`artifacts/redesign/inventory-compare.txt`). All are deliberate, by group:
- **Replaced by the upgrade that changed them:** the old receipt template (17: no contract value or
  balance on a receipt); "Only the people put on this site", "nobody put him on this site" and the
  site's "People working at this site" list (21: attendance is the record); "Against project" /
  "-- Not specific --" (26); "Remaining Balance" (17); the offline-error box (22, now "could not be
  loaded" + Try again); Correct / Delete buttons on expense rows (15/17: the row opens the expense,
  which has Edit / Delete); From Date / To Date / Clear Filters (the period and money filters).
- **Same thing, Alpha's words:** Projects → Sites, Finances → Money, Settlements → Saturday,
  Profitability → Profit (budget, paid + still to pay, budget left), Pending Amount → Still to
  collect, Total Amount Collected → Money In (Income), Trade / Skill → line of work, Leads Pipeline
  → Leads · Pipeline, Share Case Study → Share case study, Daily Entry / History → Mark the day /
  History.
- **Still there, checked:** CSV export (money report), the summary by line of work and the PDF on the
  labour sheet, search on customers / sites / workforce, shop links from Saturday.
- **Dropped on purpose:** the old Money screen's Contracted Value / Cash Position tiles (Alpha's
  Money screen is one list where every entry opens); their breakdown pages stay and the Overview's
  figures now open them. Typed "Progress (%)" on a new site: progress comes from its stages.
