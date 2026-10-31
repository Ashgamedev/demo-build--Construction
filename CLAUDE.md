# demo-builder — sales demo

**Not a client project. Not deployed to any client. No backend.**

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

Also kept out for the same reason: `scripts/`, which held four scripts pointing at the
client's live database (one of them deletes documents), plus `firebase.json`,
`firestore.rules`, `storage.rules` and `.env.example`, which described a backend this build
does not have. They all still exist in the client project.

A sales copy of `Deepthi Construction`, used to show builders and construction firms what a
site-and-money system looks like — material spend per site, labour attendance, customer
payments, stage progress.

## How this build differs from the client build

There is **no Firebase**. `firebase/firestore`, `firebase/auth` and `firebase/storage` are
aliased in `vite.config.ts` (and `tsconfig.json` paths) to stand-ins in `src/demo/`, backed by
an in-memory store seeded on load from `src/demo/seed.ts`.

Demo-owned (never copied over by the sync): `src/lib/firebase.ts`, the alias config, `src/demo/`,
the schedule feature (`lib/cpm.ts`, `store/scheduleStore.ts`, `types/schedule.ts`,
`pages/Projects/schedule/`), plus `rebrand.cjs`, `brand/` and `public/`.

The client build reads `VITE_FIREBASE_*` env vars, so **no credentials were ever hardcoded** —
the copied `.env` was deleted, and this build needs none.

Same reasoning as `demo-hvac`: works offline at a door, no credentials in the bundle, every
refresh restores a clean demo state, and no Firebase project to create or pay for.

Signs in as the company owner automatically, so it opens on the dashboard. Other team
members can be signed in as - see *Signing in as someone else* below.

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

**`rebrand.cjs` keeps it that way.** `npm run sync:demo` (in Deepthi) copies Deepthi's files
over this folder, which brings Deepthi's name back, so that script now runs `rebrand.cjs` at
the end, and `npm run verify` runs `rebrand.cjs --check`, which fails if Deepthi's name,
address or phones are anywhere in `src/` or `index.html`. Document numbers are `TB/Q/...`
(quotations) and `TB/R/...` (receipts).

## Signing in as someone else (for videos)

The demo opens as the owner. Log out, then sign in with any password as:

| Email | Who | Shows |
|---|---|---|
| `vasanth@thiranbuilders.demo` | Owner (any other email too) | everything |
| `priya@thiranbuilders.demo` | Office staff | the office view |
| `murugan@thiranbuilders.demo` | Site supervisor | his phone screen: cash in hand ₹8,100 of ₹25,000, spends per site |

A reload always returns to a fresh demo signed in as the owner.

## What the seed contains (rebuilt 31 Oct 2026 - every screen opens full)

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
- **7 shops, 16 bills**: paid, part-paid, overdue, due this week, later, cash; one handover
  split across two bills; Ganapathy Steels with 4 open bills for the pay-oldest-first demo.
- **23 customer payments**, each with its receipt and printed balance; contractor scopes with
  work logs and payments; salaries, office costs, fuel, equipment; a supervisor advance.
- Plans & Ideas drawings in `public/demo-media/` (invented SVG plan, elevation, renders).

Every linked money record is written the way the app writes it (a shop/wage/contractor payment
also has its Expense). **`src/demo/seed.test.ts`** (35 checks) proves it: bills = payment
lines = money out, receipts count down, every project's progress is its stages' progress,
nobody is marked at a site he is not on, no real client detail anywhere.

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

- **Weekly settlement screen.** Everything owed right now in one place, split into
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
- **Who is at this site** — choosing a site on Daily Entry lists only the people put on it.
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
