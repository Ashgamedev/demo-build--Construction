# MOBILE-LAYOUT-PLAN — every screen looks designed on a phone (19 Dec 2026)

## The goal, in Ashwath's words (19 Dec 2026)

"Wordings going outside of the screen, not compacted and put in proper place, chunked up in a lot
of places, in different modules ... in mobile view especially it's not properly designed." If the
intro videos are recorded like that, "it looks like improper work or unprofessional software".
The videos are recorded on Sun 20 Dec at a phone-sized screen (430 x 860, `Lds marketing/tools/app-record`).

**Change the LAYOUT only.** No feature, wording or data changes; nothing renamed.

## What must not change

- Every feature, button, field, list and route in the inventory below.
- Every wording (`npm run inventory` compares the screens' text with the 26 Nov baseline).
- Computer layout at 1024 and 1280 px (checked after every step).
- The money and labour checks (`npm run verify`).

## Inventory — every page, tab, sheet and list (walked at 375 px with the seed data)

| Area | Pages / tabs / pop-ups |
|---|---|
| Home | Home (`/`), Overview (`/overview`), Overview breakdowns (`/finance/breakdown/collected`, `/contracted`, `/expenses`) |
| Sites | Sites list; a site: Overview · Schedule (Schedule / Stages / Plans) · Money · Labour · Materials · Contractors tabs; money in / money out / bills / other costs pages; a man at a site; contractor's job page; materials history; add/edit site sheet |
| Attendance | Attendance (Not marked / Marked), Wages Owed, pay sheet, Days with no site, a person's days |
| Saturday | Saturday settle-up, full lists (people / shops / contractors) |
| Workforce | Workforce list, a person's page, add/edit person sheet, supervisor access |
| Payments | Payments (money list), Income list, Expense list, a payment, an expense, Record Income / Record Expense / edit income sheets |
| Purchases & shops | Purchases, add purchase / pay shop / return sheets, Shops list, a shop (open bills, payments made, statement) |
| To Pay Back | To Pay Back |
| Sales | Leads board, Quotations (customer › project › kind › versions), quotation builder, Agreements, agreement builder, Case studies |
| Records | Customers, a customer, Products, company store, Reports (Money, Progress, Labour week sheet, Saved) |
| Business | Settings |
| Other people | Supervisor's own screen, shared progress link |

## Faults found at 375 px (before, 19 Dec) — before/after pictures of 9 key screens in `artifacts/mobile-layout/`

Found with a crawler that opens every page reachable from the menu and the seed's records
(58 pages) and reports text cut off, text spilling out of its card, figures broken over two
lines, boxes scrolling sideways, squeezed text columns and small text; then every key page
looked at by eye.

| # | Where | Fault | Cause |
|---|---|---|---|
| 1 | Every page's top bar (site pages worst) | "Ramesh Residence — 3..." and the subtitle cut off | `PageTitle` forces one line (`truncate`) |
| 2 | Payments money list, Saturday, Labour tab, Quotations, Customers, Purchases, Workforce, a man at a site ... (71 places) | names, sites and descriptions cut with "..." | `truncate` on phone cards |
| 3 | Wages Owed (both tables), Agreements, Overview breakdowns, a shop's bills/payments, a person's page, Reports money list, Saturday full lists, Materials table, payment/expense detail lines | tables wider than the phone: last columns cut off or scroll sideways, names one word a line | desktop tables shown on a phone |
| 4 | Shops list | the shop's name squeezed to one word a line beside its amount | name and amount side by side with the amount not allowed to shrink |
| 5 | Wages Owed header card | "Pay any amount, any day ..." squeezed into a narrow column | same side-by-side cause |
| 6 | Filter chips (site money lists: All dates · This month · ...) | last chip half off the screen | chip row scrolls sideways |
| 7 | Labour week sheet (Reports) | day cells cut off | wide grid inside a box that hides overflow |
| 8 | Leads board | columns run off to the right | board scrolls sideways (kept: a board is swiped; checked it reads as one) |

## Fixes — centrally, once

| Step | Fix | Where | Done |
|---|---|---|---|
| 1 | Top-bar title and subtitle wrap to two lines on a phone | `ui/PageTitle.tsx` | ✅ |
| 2 | Below 768 px `truncate` wraps instead of cutting; `keep-truncate` keeps one line where it must (schedule rows lined up with the Gantt) | `index.css` "TIDY ON A PHONE" | ✅ |
| 3 | `stack-table`: on a phone each row becomes a card (first column = heading, every other cell "Column ...... value", labels taken from the table's own header by `lib/stackTables.ts`, started once in `main.tsx`); 26 tables marked | `index.css`, `lib/stackTables.ts`, pages | ✅ |
| 4 | Chip rows wrap by default | `ui/controls.tsx` `Chips` | ✅ |
| 5 | Shops list row and Wages Owed header stack on a phone | `VendorList.tsx`, `WageCalculator.tsx` | ✅ |
| 6 | Re-walk every page at 375, look, fix what is left (loop up to 3) | crawler, 90 pages at 375 + 430, three passes | ✅ |
| 7 | 430 (recording size), 1024 and 1280 not broken | 1024/1280: same findings as the public copy before the change (nothing new) | ✅ |
| 8 | `npm run verify` exit 0, inventory compare | verify exit 0 (72 tests + 9 checks); wording: only `className` lines removed in the diff | ✅ |
| 9 | Before/after screenshots to Ashwath → his yes → push `main` → check the live copy | main = `ad1c0c3`, live 22 Dec | ✅ |
| 10 | UPGRADES 40 registered; Capabilities + WORKLOG lines | | ✅ |

## Progress log

- 19 Dec 2026: plan written, steps 1–5 built.
- 19–21 Dec: re-walk at 375 + 430 (three passes). Fixed on the way: To Pay Back dates, Log Payment, Plans "Add New", quotation labour rows, the 45% value column on list rows.
- 22 Dec: last four pages (timed out when the laptop slept) clean at 375 + 430. Two-column team tables on Wages Owed and the settle-up put back as rows (stacking them only made them taller). The top bar now grows to two lines on a phone so a long site name shows in full ("Ramesh Residence — 3BHK", was "Ramesh Residence — 3..."). 1024 / 1280 crawled: the only findings are the same as on the public copy before any change (wide tables that scroll inside their box, the Gantt, the leads board). `npm run verify` exit 0. Typecheck clean after the last edits. Before/after pictures in `artifacts/mobile-layout/` (before = the public copy today, after = this branch). 
- Still imperfect, on purpose: the Gantt, the leads board and the week labour sheet scroll sideways on a phone (a timeline and a board are swiped); not checked on a real phone, only in a 375/430 px browser.
- 22 Dec: **PUBLISHED.** Ashwath's yes ("Yes, publish the construction demo fix" in the root chat, then "push it" here). `main` 7e53dc2 → `ad1c0c3`; Vercel rebuilt by itself in ~1 minute; the live JS and CSS are byte-identical to the local build (index.html identical apart from line endings). Live site crawled at 375 + 430 (10 key pages each): all clean; Shops list and the full site title seen on the live address.
