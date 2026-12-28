# demo-builder — sales demo

**Not a client project. Not deployed to any client. No backend.**

**Public copy:** https://demo-build-construction.vercel.app (live = `dd76053`, bills to the customer, published 27 Dec 2026 on Ashwath's yes) — Vercel rebuilds it from GitHub `main`
by itself (seen 29 Nov 2026: the push of `34588f5` was live, byte-identical to the local build, about
two minutes later). So **pushing to `main` publishes the demo** — only on Ashwath's yes on the content.

**Repo:** https://github.com/Ashgamedev/demo-build--Construction (branch `main`).
This folder is a git repo in its own right - it is deliberately NOT a branch of the client
project, so a demo can never be deployed to a client or reach client data.

### What is deliberately NOT in the repo

`website/` — **deleted from this folder on 22 Aug 2026, and gitignored so it cannot come
back.** It was a copied-in Next.js public site that nothing in `src/` imports and the demo
builds fine without. It was ~900MB, and the real reason it had to go: `website/.env.local`
inside it held a **live Firebase Admin private key for the client's real project.** A demo
folder is the last place that should live.

The real one is still at `Deepthi Construction/website/`, untouched — that is where it
belongs, and the client project's admin scripts read their credentials from it.

So "this build needs no credentials" is now true of the folder as well as the app. Keep it
that way: the ignore rules refuse any `.env` file at any depth. If you are ever asked to
force-add a file here or widen those rules, stop and check what you are about to publish.

Also kept out for the same reason: the four old scripts that pointed at the client's live
database (one of them deleted documents), plus `firebase.json`, `firestore.rules`,
`storage.rules` and `.env.example`, which described a backend this build does not have.
**`scripts/` exists again since 29 Nov 2026 but holds only offline tools** - the money and
labour checks (pure functions, no database), the screenshot / walk-through scripts that drive
the running demo, and the inventory. Never put a script that reaches a real database here.

A sales demo of the **latest builder system**, used to show builders and construction firms
what a site-and-money system looks like — labour and attendance, wages and teams, material per
site, shops, customer payments — **plus a sales side no client has**: leads, quotations,
agreements, a schedule with Gantt and critical path, case studies.

## The latest builder version (29 Nov 2026) - read this before changing anything

Until 29 Nov 2026 the demo was a copy of `Deepthi Construction` (synced 31 Oct). On 29 Nov it was
moved onto the **newest builder system: Alpha Engineering at `1a0bd77`**, which carries every
shared builder upgrade (UPGRADES 1-5 and 11-26, JB's teams / helpers / To Pay Back, Green Valley's
16-23 without its check-in times). The demo's own parts were put back on top by hand. Plan and the
page-by-page check: `PLAN-2026-11-29-latest-builder-version.md`.

- **The demo now takes upgrades like every builder client**: the session start prints what it
  still owes (`upgrades.json`), the reference copy is whatever `_core/UPGRADES.md` names. Merge,
  never copy a client file over a demo file (`_core/CHECKING-FOR-UPDATES.md`).
- **Deepthi's `npm run sync:demo` is RETIRED** (Ashwath, 29 Nov 2026): it would copy Deepthi's
  older screens straight over these. Its script refuses to run. A quotation / agreement fix made
  in Deepthi is merged into the demo's own files by hand.
- **Demo-only files** (no client has them - keep them): `src/demo/` (the stand-in), `lib/firebase.ts`,
  quotations (`pages/Quotations/`, `store/quotationStore.ts`, `lib/quotationTree.ts`, the PDF
  templates in `components/pdf/`), agreements (`pages/Agreements/`, `store/agreementStore.ts`),
  leads, case studies + `SharedProjectStagesView`, the schedule (`lib/cpm.ts`,
  `store/scheduleStore.ts`, `types/schedule.ts`, `pages/Projects/schedule/`), `ProjectStagesTab`,
  `PlansIdeasTab`, `PublishToWebsiteModal`, `FreeformTableEditor`, `translateService`.
- **Shared files with demo parts merged in** (merge by hand, never overwrite): `types/index.ts`
  (quotation / agreement types at the end, settings fields), `App.tsx` (sales routes),
  `app/nav.ts` (the Sales group), `pages/Projects/ProjectDetails.tsx` (Schedule tab, Work done
  card, Quotations + Share case study in the bar), `ProjectList.tsx` (% done),
  `pages/Customers/CustomerDetails.tsx`, `pages/Dashboard.tsx` (leads tile, quick links, figures
  open breakdowns), `pages/Reports/index.tsx` (Project Progress), `pages/Settings/index.tsx`
  (signature), `lib/companyDefaults.ts` (invented identity + `generatedByLine`), the three PDFs'
  colours, `tailwind.config.js`.

## How this build differs from the client build

There is **no Firebase**. `firebase/firestore`, `firebase/auth` and `firebase/storage` are
aliased in `vite.config.ts` (and `tsconfig.json` paths) to stand-ins in `src/demo/`, backed by
an in-memory store seeded on load from `src/demo/seed.ts`.

The stand-in supports every call the builder screens make, including `deleteField()` and
`set(..., { merge: true })` inside a batch or a transaction (added 29 Nov 2026).

The client build reads `VITE_FIREBASE_*` env vars, so **no credentials were ever hardcoded** —
the copied `.env` was deleted, and this build needs none.

Same reasoning as `demo-hvac`: works offline at a door, no credentials in the bundle, every
refresh restores a clean demo state, and no Firebase project to create or pay for.

Signs in as the company owner automatically, so it opens on Home (the dashboard is the
"Overview" icon). Other team members can be signed in as - see *Signing in as someone else* below.

## This shim is the fuller one

Unlike `demo-hvac`, this app is built on realtime stores, so the shim here adds:

- **`onSnapshot`** — fires immediately, then again on any write to that collection, via a
  watcher set in `src/demo/store.ts`. This is what makes a change in one screen appear in
  another without a reload, exactly as the client build behaves.
- **`runTransaction`** — runs the body straight against the store. There is no concurrency in
  a single tab against an in-memory map, so no retry loop is needed.
- **`connectFirestoreEmulator` / `connectAuthEmulator` / `connectStorageEmulator`** — no-ops.
- **`signInAnonymously`** — the client build uses it for dev auto-login.

If `demo-hvac` ever needs realtime, copy the shim from here rather than rewriting it.

## Rules

- **Never put real client data in here.** Everything in `seed.ts` is invented — customers,
  sites, workers, vendors, rupee figures. Invent more rather than copying anything real.
- Changes flow **source → demo, never demo → source.**
- Dates are computed from `Date.now()`, so sites, attendance and bills always look current.
  Keep it that way — don't replace with fixed dates.

## The brand is INVENTED: Thiran Builders & Developers (31 Oct 2026)

Until 31 Oct 2026 the demo showed **Deepthi Construction**, a real paying client: its logo, its
real address and its real phone numbers on every PDF. Ashwath chose an invented brand so the
demo can be used in public videos and screen recordings. **Thiran Builders & Developers is not
a real company.** Proprietor "Er. Vasanth Kumar", No. 18, Court Road, Nagercoil, phones
98765 43210 / 04652 200 100, all invented. Logo (navy roof over an amber T) drawn in
`brand/*.svg`, rendered into `public/images/`; invented signature `public/images/signature.png`.

**`rebrand.cjs` keeps it that way.** `npm run verify` runs `rebrand.cjs --check`, which fails if
Deepthi's name, address or phones - or, since 29 Nov 2026, Alpha Engineering's, Green Valley's
or JB's name, logo or colours - are anywhere in `src/` or `index.html`. Document numbers are
`TB/Q/...` (quotations) and `TB/R/...` (receipts; the prefix is worked out from the name).

**Colours (Ashwath's choice, 29 Nov 2026):** the top bar and side menu in the logo's navy
`#12324F`, buttons in a lighter navy-blue `#1D5D93`, the logo's amber `#F2A33A` for highlights
only (the open menu item, badges, the rule under the PDF letterhead). Tailwind's `blue-*` is
pointed at the navy-blue, so the demo's own pages follow without edits. On-screen logo
`/images/logo-mark.png`; the PDFs' logo is `src/lib/brandLogo.ts` (`node scripts/gen-brand-logo.cjs`).

## Signing in as someone else (for videos)

The demo opens as the owner. Log out, then sign in with any password as:

| Email | Who | Shows |
|---|---|---|
| `vasanth@thiranbuilders.demo` | Owner (any other email too) | everything |
| `priya@thiranbuilders.demo` | Office staff | the office view |
| `murugan@thiranbuilders.demo` | Site supervisor | his phone screen: cash in hand ₹8,100 of ₹25,000, spends per site |

A reload always returns to a fresh demo signed in as the owner.

## What the seed contains (29 Nov 2026 additions - every new feature has something to show)

Rewritten in the newest builder's data model (attendance saved as `<man>_<date>`, the way the
app saves it, so Undo / Remove work on seeded days; wage payments carry no site). Added:
- **A team**: Saravanan K (head mason, paid by the day) with Bala and Selvi under him and one or
  two unnamed helpers a day on different amounts; paid as ONE Saturday payment with his men's
  shares and two pay-backs he was owed (₹300 + ₹850). Pay-backs still owed: ₹420, ₹180.
- **One wage payment across three sites**: Raja's ₹5,700 last Saturday = Ramesh ₹1,150 +
  Dr. Jose ₹2,500 + Beena ₹2,050 (a Thursday split ½ + ½), ₹400 short so his newest day is part paid.
- **A day split three ways**: Joseph's Wednesdays, ⅓ each at three sites.
- **Days with no site**: Hindi Babu's first three days (the "Days with no site" page and the
  warning on Wages Owed); Priya (office, monthly) marked with no site - allowed, not listed.
- **A head with only pay-backs**: Kannan K (lorry and material agent) and his driver Velu (₹2,400 + ₹1,500 + ₹650).
- **A company expense typed in as a pay-back**: Priya's printer ink ₹1,250 (Move to Payments).
- **Job-price contractors marked present with their men**: Kumar (electrical) at the godown,
  Stephen (plumbing) at the clinic - never a wage.
- **Products and materials**: every bill line tied to a product; counts at three sites; 10 bags
  moved godown → clinic; 10 bags returned to the shop off a bill; an old one-amount bill ("Add the
  items"); the handed-over villa with 120 sq ft of tiles counted and 40 moved to the company store
  → "Not used at the end of this job ₹5,440".
- **Income**: six payments at the residence (five shown + View full list), one corrected
  (₹6,50,000 → ₹6,00,000, history kept), one deleted (entered twice), receipts on the payments.
- **A loose payment**: ₹10,000 cash to Kumar typed as a plain expense ("Count it against what is owed").
- Seven lines of work (categories). `src/demo/seed.test.ts` (55 checks) proves each story with the
  app's own rule functions (unpaid days = what Wages Owed says, the three-site split, ₹5,440 ...).

**Sunrise Godown (27 Dec 2026)** has a signed agreement in round sums (₹29,50,000); its Electrical & Plumbing stage is finished and
un-billed on purpose (₹2,95,000) - the intro video's "finished stage -> bill -> send".

**Set for filming (28 Dec 2026, `seed.test.ts` "ready to film" holds each one):** no shop bill is past due - the shops give longer
credit, and Ganapathy Steels still has four open bills, the oldest (₹1,22,400) due this week, for "oldest bills first". Every material at
Ramesh Residence is counted (the "Never counted here" box still shows at the clinic and the godown). Beena House is still Delayed, with
its reason and slip, but stands below the running sites in the Sites list. Sunrise Godown has its own plan: the electricity board's
connection decides the handover, so its Finishing stage has slack and no "Critical"; Ramesh shows the critical path.

**Bills to customers (24 Dec 2026), 7 bills:** Ramesh's plinth paid, his first floor slab ₹3,50,000 of ₹7,50,000; Dr. Jose's
slab ₹12,40,000 just raised; Beena's kitchen bill at version 2 (loft shelves added), part paid; Kavitha's ₹78,470 with GST on
top, just raised; Sunrise one paid, one cancelled ("Made twice by mistake"). The money on them is the payments that were
already there, so no total moved. Left un-billed to show live: Ramesh's ground floor slab stage and his "Extra work" quotation.
The company has no GST number (inventing one could hit a real firm's), so a GST bill prints "BILL", not "TAX INVOICE".

## What the seed contained before (31 Oct 2026 - still all there)

`src/demo/seed.ts`, all invented, dates relative to today:
- **7 projects**: 3 running, 1 delayed (Beena renovation - the critical-path moment), 1 about
  to start (Kavitha, agreement sent), 2 handed over with warranty (Priya & Arun villa,
  St. Mary's classroom block), which are also the 2 published **case studies**.
- **8 customers**, **11 leads** on the five board columns (the board shows only New /
  Contacted / Site Visit / Quotation Sent / Converted; any other status is invisible).
- **11 quotation families** in all four kinds, several with 2-3 versions, one pre-sale with
  no project, one rejected; **4 agreements** (signed, sent for signing on stamp paper,
  letter-pad).
- **13 people**: 3 on salary, 7 masons/helpers on a day rate, 3 contractors; **3 weeks of
  attendance** at midnight dates (today marked only at Ramesh's site, so a day can be marked
  live); Saturday settle-ups, a mid-week advance, one helper unpaid for last week.
- **7 shops, 16 bills**: paid, part-paid, due this week, later, cash (none overdue since 28 Dec 2026); one handover
  split across two bills; Ganapathy Steels with 4 open bills for the pay-oldest-first demo.
- **23 customer payments**, each with its receipt and printed balance; contractor scopes with
  work logs and payments; salaries, office costs, fuel, equipment; a supervisor advance.
- Plans & Ideas drawings in `public/demo-media/` (invented SVG plan, elevation, renders).

Every linked money record is written the way the app writes it (a shop/wage/contractor payment
also has its Expense). **`src/demo/seed.test.ts`** (35 checks) proves it: bills = payment
lines = money out, receipts count down, every project's progress is its stages' progress,
nobody is marked at a site he is not on, no real client detail anywhere.

## Verified working (29 Nov 2026 - the latest builder version)

`npm run verify` = typecheck + lint + build + `_core` scan + brand check + 72 vitest (17
schedule, 55 seed) + 9 money / labour checks (`npm run test:checks`). Exit 0. Every page at 375
and 1280 px: nothing past the edge, no text under 13 px on a phone, no console errors
(`npm run shots -- <outDir> 375,1280 <routes>`). `node scripts/demo-walk.cjs <outDir>` clicks the
new features on the real screens - ALL PASSED at both widths. Both need the dev server on
127.0.0.1:5180 and borrow Playwright from `../Alpha Engineering`.

**Fixed here on 29 Nov 2026, worth knowing in Deepthi (LIVE), M P and Jimmy:** the quotation
builder read the quotation's customer and project from the list, which had not arrived when the
page was opened from a link or reloaded - it showed "Not linked to a customer" and Save would have
unlinked the quotation. Now read directly when missing (also in `agreementStore.createFromQuotation`).

## Verified working (31 Oct 2026)

`npm run verify` = typecheck + lint + build + `_core` scan + brand check + 52 tests (17
schedule, 35 seed). Exit 0. Walked every menu page in the browser with no console errors; no
page scrolls sideways at 375 px. Quotation (all four kinds) and agreement PDFs rendered and read.

**Fixed here on 31 Oct 2026:**
- The store's whole-document writes (setDoc/addDoc/batch.set) stored `serverTimestamp()` as a
  placeholder object, so anything recorded live in a demo got a broken date. Now resolved.
- Schedule types now live in `src/types/schedule.ts` (demo-owned, on the sync's PROTECTED
  list). They were never defined anywhere; `tsc` now passes with 0 errors.
- The Schedule tab's "work complete" uses the same rule as Overview and the project list.
- `TypeCMeasurement` printed ₹ (missing from Helvetica) as a stray mark; `AgreementPDF`
  printed 37,50,000 as 3,750,000. Both fixed here (checklist P15). **Still present in
  Deepthi (LIVE), M P and Jimmy**; a sync from Deepthi brings the fault back until Deepthi is
  fixed.

Still true: `setDoc(ref, data, { merge: true })` must merge, never replace (agreementStore and
attendanceStore rely on it).

## Capabilities

What this demo can show a buyer, in the words they would use.

Brought up to the latest builder version on 29 Nov 2026 (everything every builder client has now):

- **Looks and works like a phone app** — dark top bar with the page's name and Back, four tabs
  along the bottom of a phone (Home · Sites · Attendance · Payments), a side menu on a computer,
  a Home page with every part of the system as an icon; the old dashboard is "Overview".
- **Attendance in two lists** — "Not marked" and "Marked", one tap moves a man across, Undo for a
  few seconds; a wrong mark can be removed; nobody has to be "put on a site" first.
- **One man's day split between two or three sites** — the pay does not change, each site carries
  its part ("₹950 = ⅓ + ⅓ + ⅓").
- **Days with no site** — a page that puts old days on the right site in one tap.
- **Teams paid through their head** — the head, the men he brings by name, unnamed helpers on
  their own amounts, all paid in one Saturday amount.
- **To Pay Back** — money a worker spent for the company is added to his pay; entries that were
  really company expenses can be moved to Payments.
- **One wage payment divided between the sites** by the days it paid — "Where this money goes"
  before saving, and every site's money carries exactly its own wages.
- **Each site's real money** — Cash in hand, Paid out, Still to pay (wages, shop bills, what is
  left on contractors, pay-backs), and profit against the budget.
- **A Labour tab on every site** and a page for one man at one site, each day Paid / Unpaid / part due.
- **Materials at each site and a company store** — bought, moved, returned, used and left, from
  counts; "Not used at the end of this job ₹X" on a finished site.
- **A payment says what it pays** — a contract, wages or a shop bill; a loose payment can be
  "counted against what is owed".
- **Receipts without the contract value** — they list the earlier payments; income can be edited
  and deleted, the receipt follows.
- **Contractors on a job price marked present with their men**, never a wage.
- **Readable on a phone** — no small text, cards instead of sideways tables, explanations behind "?".
- **Every screen tidy on a phone** — names, sites and titles are written out in full instead of cut off with "...", every table becomes a card on a phone with each figure labelled, and filter buttons and dates never run off the edge or break across lines. *(19 Dec 2026, UPGRADES 40 — live 22 Dec 2026)*
- **Bill the customer stage by stage** — "Bill this stage" on the agreement writes the bill for you ("Roof slab — 20% of
  ₹25,00,000 = ₹5,00,000"); or make one from a quotation, or from scratch. Every box can be changed. *(24 Dec 2026)*
- **Finish a stage, bill it in one tap** — a finished stage on the site shows "Make bill" with its amount filled in, and the
  bill names the quotation it came from. A stage already paid is not asked for again. *(27 Dec 2026, not live yet)*
- **GST chosen on each bill** — without, included in the price, or added on top, at any percentage.
- **Change a bill and keep the old one** — same number, version 2; version 1 still opens as it was sent.
- **Send the bill itself on WhatsApp** as a PDF on the company's letterhead.
- **Record a payment on a bill** — one income, one receipt; the bill shows Raised, Part paid or Paid by itself.
- **Billed, received and still due** for every site and every customer; a bill is never counted as money in hand.
- **The schedule, stages and drawings in one "Schedule" tab** on each site, and the site's
  quotations one tap away from its top bar.

- **Project schedule with calculated dates.** Activities have a duration and a
  list of what they wait for; the system works out every start and finish date.
  Change one duration and everything downstream moves.
- **Critical path.** Shows the chain of work that decides the handover date, and
  how many days of slack every other activity has.
- **Gantt chart** with dependency arrows, a today line, month/week/day zoom, and
  milestone markers.
- **Plan vs actual.** Save a baseline, then see "12 days late" against it, per
  activity and per stage, with a recorded reason for the delay.
- **Stages roll up from the schedule** — stage dates, progress, slack and
  slippage are all computed, not typed in.

Mirrored in from the live client system on 22 Aug 2026 — all of it is buyer-visible:

- **Weekly settlement screen** (the button is called "Settlement" since 27 Dec 2026, it was "Saturday"; not live yet). Everything owed right now in one place, split into
  our people, shops and contractors, with a warning for bills due in 7 days.
  This is the screen that answers "who do I pay on Saturday".
- **Every finance figure opens up.** Tap a number on the dashboard and see the
  records it was built from. Good demo moment — it answers "where did that come from".
- **Works on a phone.** Worth showing on your own phone at the door; the tools
  these firms compare against are desktop-only in practice.
- **New logo** throughout, including the login screen and the PDF letterhead.

Brought up to date with the live client system on 31 Oct 2026 (everything Deepthi had gained
since 8 Oct):

- **The week's labour sheet as a grid** — every man, every day, the site in each box, the sum
  written out (`1,100 × 4 + 550 × 1 = 4,950`), paid and balance; prints and saves as PDF.
- ~~**Who is at this site**~~ — replaced on 29 Nov 2026 (UPGRADES 21): attendance lists everyone and
  the site chosen is where the day is recorded; nobody has to be put on a site first.
- **Wages owed opens into the dated days** behind each amount, on Wages and on Settlements.
- **Pay a shop one amount** — it is worked down that shop's oldest bills first, split shown
  before saving; one handover can be cancelled in one go.
- **A page per shop** with its own account, overdue amount, site filter and a printable statement;
  **shop spend per site** on each project's Finances tab.
- **Receipts with real numbers** (`TB/R/2026/0001`) and the right balance, sent on WhatsApp as
  the PDF file itself; quotations and agreements are sent the same way.
- **Quotations in layers** — customer › project › kind of quotation › versions; "Save as new
  version" keeps the history; the printed quotation carries its number and revision.
- **Budget and profit per project** (owner only), and the history of the contract value.
- **Sign in as the office or the site supervisor** to show their screens (see above).

### Why this exists — read before changing it

Built after a prospect who uses **Primavera P6** dismissed the old Stages tab as
"basic". It was: a checklist with hand-typed dates that calculated nothing.

The pitch is NOT "we replace Primavera". It is that **Primavera has no answer for
money** — it does not know the vendor bill, the coolie wages or what the customer
actually paid, and those live in Excel at every firm around here. This demo puts a
credible schedule and the finance in one system. The finance section is the part
that prospect already liked.

Also confirmed while researching: **P6 has no inventory or stock tracking** (it has
resource loading against activities, which is a different thing). That is open
ground if a buyer asks.

Design note: the layout follows scheduling-software convention on purpose — table
left, timeline right, critical path in a hot colour — because that is why it is
readable without explanation. Gantt charts and CPM are both long out of patent.
The styling, palette and typography are ours; nothing is taken from Oracle's
visual assets, and their name is not used anywhere in the UI.

Schedule maths lives in `src/lib/cpm.ts` and is covered by `src/lib/cpm.test.ts`
(17 tests — run `npx vitest run src/lib/cpm.test.ts`). If you change the engine,
run them.
