# Billing to the customer (stage bills) — plan

Started 22 Dec 2026. Approved by Ashwath on 19 Dec 2026 (root `DECISIONS.md`, 19 Dec: "Builders get BILLING TO THE
CUSTOMER, built in `demo-builder` after the layout fix"). Built in the demo first. Once built it is a catalogue PART
for builders (`_core/modules/catalogue.md`, reference copy demo-builder), not an owed upgrade. Offering it to live
clients is Ashwath's call.

## The goal, in plain words

A builder raises a bill to his customer: "Roof slab — 20% of ₹25,00,000 = ₹5,00,000". He sends it as a PDF on
WhatsApp. When the customer pays, he records the payment against that bill, and the bill moves from Raised to
Part paid to Paid. A raised bill is a request for money. It is **not** money in hand.

## What must NOT change

- **Cash in hand, Received, Paid out, profit and Still to collect on a site** stay worked out exactly as today
  (`lib/siteCost.ts` `siteMoney`). Raising a bill adds nothing to any of them.
- **Old income records** (payments with no bill) count exactly as before, everywhere.
- **Receipts** never show the contract value or a balance (19 Nov 2026 rule). A payment on a bill produces the same
  receipt as today, with one extra line ("Against bill TB/B/26-27/0003 — Roof slab").
- **Payments are recorded only through `recordPaymentAndGenerateReceipt`**, with one payment record and its receipt
  in one save, as today. Paying a bill never makes a second income record.
- Quotations, agreements and their PDFs are unchanged, except for the new "Make bill" / "Bill this stage" buttons.

## Inventory — what exists today that this touches (read 22 Dec 2026)

| Area | Today | Files |
|---|---|---|
| Customer payments (income) | `payments` + `receipts`, saved together in one transaction; receipt number `TB/R/<year>/0001` from `settings/receiptCounter`; a payment can be split by purpose (milestone / advance / variation / general / other), with an optional stage; edit with history; delete | `store/paymentStore.ts`, `pages/Finance/AddPaymentModal.tsx`, `types/index.ts` `CustomerPayment`, `PaymentReceipt` |
| Site money | Received, Paid out, Cash in hand, Still to pay (wages, shop bills, contractors, pay-backs), Contract value, Still to collect, profit | `lib/siteCost.ts` `siteMoney`, `pages/Projects/ProjectDetails.tsx` (Overview card, Money tab) |
| Customer page | His sites, quotations, payments | `pages/Customers/CustomerDetails.tsx` |
| Quotations | Customer › site › kind › versions; four kinds; PDF; Web Share | `pages/Quotations/*`, `store/quotationStore.ts` |
| Agreements | Versions, each with a `paymentSchedule` (description, %, amount, due date, linked stage) | `pages/Agreements/*`, `store/agreementStore.ts` |
| Shop bills ("bills" in the code) | Bills FROM shops — a different thing. Customer bills must not reuse `billStore` / `VendorBill` | `store/billStore.ts` |
| Menu | Work · Money (Payments, Purchases, Shops, To Pay Back) · Sales (Leads, Quotations, Agreements, Case Studies) · Records · Business | `app/nav.ts` |
| PDFs | Letterhead from `companyDefaults` + `brandLogo.ts`; fonts embedded; ₹ and minus must print (checklist P) | `components/pdf/`, `utils/receiptDocument.ts` |
| Version pattern to copy | MKR's bill versions: version 1 kept read-only, same number, "Version 2 of 3", reason for the change, latest 5 + "Show all" | `../mkr tiles/src/pages/bills/`, `src/lib/versionList.ts` |
| GST per bill pattern to copy | Galaxy / MKR: Without / Included / On top, own number series for GST bills | `../Galaxy enterprises`, `../mkr tiles/src/lib/` totals |

## Design

**Data (new, demo-owned):**
- `customerBills/{id}`: `number`, `gstSeries` (bool), `customerId`, `projectId`, `source` (`quotation` | `stage` |
  `blank`, plus `quotationId` / `agreementId` + `stageLineId`), `currentVersion`, `status` (`raised` | `cancelled`),
  `createdAt/By`.
- `customerBills/{id}/versions/{n}`: frozen copy: date, lines (description, qty, unit, rate, amount), GST mode
  (`none` | `included` | `onTop`) + rate (default 18), totals (subtotal, GST, total, round-off), notes, reason for
  the change, who / when.
- A payment on a bill = the normal `CustomerPayment` with `customerBillId` (+ the bill number frozen on the receipt).
- **Paid / Part paid / Raised is WORKED OUT** from the live payments that carry `customerBillId`, never stored, so it
  can never disagree with the money. A deleted payment drops out by itself.

**Numbers:** `TB/B/26-27/0001` without GST, `TB/T/26-27/0001` with GST (own unbroken series, like Galaxy's
`GE/T/`), restarting each April, taken in the same transaction as the bill (counter docs in `settings`).

**Screens:**
1. **Bills to customers** list (Money group, after Payments): Raised / Part paid / Paid / Cancelled with counts,
   search, totals Billed / Received / Still due, the latest 50 with "Show more".
2. **New bill**, from three doors: a quotation ("Make bill" on a version), an agreement stage ("Bill this stage" on
   each schedule line, which fills "Roof slab — 20% of ₹25,00,000 = ₹5,00,000"), or blank (customer + site picked).
   Every box is editable. GST: Without / Included / On top, rate 18% editable.
3. **Bill page**: status, the lines, totals, versions (latest 5 + Show all), payments against it, Download PDF,
   Share PDF (the file via Web Share), Change bill (new version, same number, reason asked), Cancel bill (refused
   while it has live payments), Record payment.
4. **Record payment** opens the normal payment form with the bill and the balance due filled in, so it still
   creates exactly ONE income record and its receipt.
5. **Site page** (Money tab) and **customer page**: a "Bills" block with Billed / Received against bills / Still due
   and the latest 5 bills + "View full list". The Overview's Cash in hand, Received and Still to collect are
   untouched.

**Seed (invented):** Ramesh Residence: "Plinth — 15%" bill paid in full; "Roof slab — 20%" part paid. Kavitha
Residence: one bill just raised, with GST on top. Plus one changed bill (version 2) and one blank bill.

## Steps (each: build → check at 375 + 1280 with real numbers → tick → commit)

| # | Step | Done when | Done |
|---|---|---|---|
| 0 | This plan + inventory | file written | ✅ |
| 1 | Types + store: create (3 sources), new version, cancel, number series, worked-out status | pure checks pass (`scripts/check-customer-bills.cjs`): totals for all 3 GST modes by hand, status from payments, cancel refused with payments | ✅ 24 Dec (`npm run test:customerbills`, 46 checks) |
| 2 | Bill form (new / change) + bill page | a stage bill of ₹5,00,000 made from the agreement and changed to v2; v1 still opens as it was | ✅ 24 Dec: ₹5,00,000 → ₹5,20,000 as version 2; version 1 opens at ₹5,00,000 |
| 3 | Record payment on a bill → one payment + receipt | ₹2,00,000 on the ₹5,00,000 bill: Part paid, ₹3,00,000 due; site Cash in hand up by exactly ₹2,00,000, nothing counted twice | ✅ 24 Dec: ₹11,44,946 → ₹13,44,946 after ₹2,00,000, → ₹16,64,946 after the rest (bill at ₹5,20,000) |
| 4 | PDF + Web Share | PDF rendered and looked at: letterhead, ₹ and minus print, GST lines right | ✅ 24 Dec: ₹66,500 + 18% = ₹78,470 |
| 5 | List page, site + customer blocks, menu item | Billed / Received / Still due add up across list, site and customer pages | ✅ 24 Dec: site and customer both ₹20,20,000 / ₹16,20,000 / ₹4,00,000 |
| 6 | Seed the two sites; seed checks | `seed.test.ts` proves each story | ✅ 24 Dec, 61 tests; all bills ₹38,88,470 / ₹20,00,000 / ₹18,88,470 |
| 7 | Walk at 375, 430, 1024, 1280; `npm run verify` exit 0 | crawler clean, verify output shown | ✅ 24 Dec: all four widths ALL PASSED, older demo walk ALL PASSED, verify exit 0 (78 tests) |
| 8 | Capabilities + WORKLOG + catalogue part; screenshots to Ashwath → his yes → push `main` | | |

## Decisions made here (ordinary calls, noted)

- Status is worked out, not stored (it cannot drift from the money).
- Cancel is refused while live payments are on the bill (move or delete the payment first), as with MKR.
- "Received" in the Bills block = money paid against bills. The site's overall Received (all income, bills or not)
  stays where it is, so old income is never lost from view.
- A bill from an agreement stage carries the stage's linked project stage, and its payment's allocation is
  `milestone` with that stage, so the existing receipt wording still reads right.

## Progress log

- 22 Dec 2026: plan + inventory written (step 0). Waiting on the phone-layout publish before building.
- 24 Dec 2026: steps 1-7 done. Fixed after looking: WhatsApp button on two lines, "Lump sum" cut off, measured lines had no unit (now cu.ft / sq.ft / rft from their sizes), site picker cut the customer's name. Step 8 waits for Ashwath's yes to publish.
- 27 Dec 2026: step 8 DONE. Published on Ashwath's "yes, publish billing" (main = `dd76053`); live files match the local build, live click-through at 375, 430 and 1280 px. One check was wrong, not the app: cash in hand at Ramesh's site is ₹700 higher on Sundays (sample wages are dated from today).
- 27 Dec 2026: the intro video's row 17, built, NOT PUBLISHED: a finished stage says "Completed" on a phone and has "Make bill"; the bill names its quotation; a payment line on an agreement can be tied to a work stage; Sunrise Godown got an agreement and one finished, un-billed stage (₹2,95,000).
