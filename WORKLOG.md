# Worklog — demo-builder (construction sales demo, "Thiran Builders & Developers")

## STATUS
IN PROGRESS
Last run: 2026-11-29 · Session: side session from Alpha Engineering - bringing the demo to the latest
builder version (branch `claude/latest-builder-version`). Plan + inventory:
`PLAN-2026-11-29-latest-builder-version.md`. Waiting on Ashwath's 3 answers (colours, 6/7 not
applicable, retire Deepthi's sync:demo); no app code changed yet.

## THE GOAL
A construction demo that is current with the live builder system and opens full on every
screen, so Ashwath can demo it at a door, record tutorial videos and make screen recordings
without typing anything first. Invented brand and data only; nothing from a real client.

## NEXT
<nothing queued - wait for Ashwath's feedback after he records with it>

## IN PROGRESS
- [2026-11-29] Latest builder version (upgrades 11-26 + JB's teams/helpers/pay-backs). Approach:
  Alpha Engineering `1a0bd77` as the base for every shared screen, the demo's own parts (quotations,
  agreements, schedule, leads, case studies, stand-in, brand) put back on top, seed rewritten. Read +
  plan + before-inventory done (`artifacts/redesign/inventory-before.json`, `buttons-before.txt`).
  Next: step 0 (walk the old demo at 375/1280 in the browser), then step 1 of the plan.

## DONE
- [2026-10-31] Synced every Deepthi change since 8 Oct (labour grid Sun-Sat, pay a shop oldest
  first + shop pages + statement, receipt/quotation/agreement PDF on WhatsApp, quotation
  layers + real versions + printed number). Project page merged by hand to keep the Schedule tab.
- [2026-10-31] Rebranded to the invented "Thiran Builders & Developers" (Ashwath's choice):
  logo `brand/*.svg` -> `public/images/`, signature, `rebrand.cjs` (run by Deepthi's
  `sync-demo.cjs` after every copy; `--check` in verify). Deepthi's logo files removed from public/.
- [2026-10-31] `src/demo/seed.ts` rewritten: 7 projects (running, delayed, starting, handed over),
  11 quotations, 4 agreements, 23 payments + receipts, 16 shop bills, 3 weeks of attendance,
  wages, contractors, supervisor cash, case studies, plans & ideas images, notifications, 3 logins.
- [2026-10-31] Fixed: store whole-document writes kept serverTimestamp() placeholders; schedule
  types never defined (now `src/types/schedule.ts`); Schedule tab % disagreed with Overview;
  rupee sign and digit grouping in two PDF templates (checklist P15); scheduleStore bypassed
  firestoreSafe (scan B5b); added .eslintrc.cjs.
- [2026-10-31] Verified: `npm run verify` exit 0 (tsc, lint, build, scan clean, brand check,
  52 tests). Every menu page walked in the browser, no console errors, nothing scrolls sideways
  at 375 px. Quotation PDFs (all four kinds) and an agreement PDF rendered and read.

## QUEUE
1. When Deepthi's PDF fix (checklist P15) is approved and made there, re-run `npm run sync:demo`
   from Deepthi and confirm `npm run verify` here still passes.
2. Optional: agreements are numbered `AGR-<timestamp>` by the app (Deepthi too) - a readable
   `TB/A/2026/0001` series would look better on camera. Needs a change in Deepthi first.

## BLOCKED
<none>

## OPEN QUESTIONS FOR ASHWATH
- Fix the rupee-sign / digit-grouping PDF fault in Deepthi's LIVE system too (and M P)? Blocks QUEUE 1.
