# F4 browser checklist: execution and review pages

**Run on 21 December 2026** in headless Chrome 158 (Playwright scripts) against the real frontend in live mode
(Vite on :5173) and this backend (Django on :8000, fresh database `crucible_browser`, seeded as below).
Desktop width 1366 px; the 390 px phone width was used only for the navigation check. Tablet width (1024 px)
was **not** tried. Each line is marked **PASS**, **FAIL**, **PASS with note** or **NOT EXECUTED**; unmarked
means not executed. Issues found are listed at the end. Screenshots are in
`reports/browser-2026-12-21/` of the project folder.

**Update, 25 December 2026.** The lines below marked NOT EXECUTED (or partly executed) on 21 December were run on
25 December in headless Chrome against the real frontend in live mode, on a scratch copy of the database, in Arabic
at 1024 × 768 with touch events and in French at 1366 × 900 (`reports/f4-f5-local-verify/REPORT.md`,
section 6). Results:
schedule filters and counters PASS; resume after reload PASS; exact-limit value 20.20 saved as PASS; too many
decimals shows the message and saves nothing PASS; correction asks for a reason and the history shows the old and
new value PASS; serial assignment and the duplicate-serial message PASS; two-tab conflict message with no data lost
PASS; three wrong PINs lock the PIN PASS (Arabic run only); arrow keys mirrored in Arabic PASS; P key **FAIL** after
Enter on a variable (focus lost), fixed by fix B and then PASS in ar and fr, mouse and touch
(`reports/f4-sampling-pkey-fix/REPORT.md`). Tablet width (1024 px) and the offline state are covered by the 25 Dec
UC1 runs, the decision 38 checks and the offline suites. The full UC1 path (task, start, sampling, results, review,
PIN, hold, QM release; accept path) passed in ar and fr at 1024 and 1366 on the current frontend
(`reports/f4-f5-refresh-2853488a/REPORT.md`). A headless run is not a physical-tablet test: see docs/status.md,
"Remaining work".

**Setup.** Run `seed_demo --password <pw> --pin 1234`. Set `inspections.task_due_delay_minutes` (for
example 120) and run `generate_inspection_tasks`, as in the README section "Verify F4". Start Django on :8000
and the frontend with `VITE_API_MODE=live npm run dev` on :5173. Use a desktop browser, plus a tablet width
(about 1024 px), because inspectors use tablets.

## A. Start (as inspector QI-0417)

- [ ] **NOT EXECUTED** (list opened as auditor and supervisor only; filters, sort and counters not checked). `/inspections` lists the generated tasks with due time, shift, lot and status. The status, line,
      priority and shift filters and the sort headers change the list, and the counters match.
- [x] **PASS** (inspector, earlier in the run; plan shown, lands on the inspection page). Opening the task of `LOT-24-1188` and starting it shows the eligibility check with plan
      `IP-DS20-FINAL v1`. Starting the inspection lands on the inspection page.
- [ ] **PASS with note**: sampling page opens with the server values; the standard label "ISO 2859-1 (table not verified)" is English text from the backend and stays English in the French UI (issue 4). Values n/Ac/Re seen on the review (Ac 1, Re 2). The sampling page shows lot size 500, letter H, n = 50, Ac 1, Re 2. It shows the standard "ISO 2859-1
      (table not verified)" and the line saying the table is provisional and for dev, tests and demos only.

## B. Execution page (`/inspections/:id/execute`)

- [ ] **NOT EXECUTED** (reload resume not checked). The page opens on unit 01 and the first characteristic. After a reload it opens where you left off.
- [x] **PASS** (results recorded through the page for INS-0001..0004). Variable value inside the limits: the provisional verdict is PASS, and after saving the server shows
      PASS with "recorded by" and the time.
- [ ] **PASS with note**: outside the limits gives FAIL (20.00 against 41.95 to 42.05 on INS-0005); the exact-limit value was not tried. A value exactly on a limit is PASS. A value outside the limits is FAIL, and the unit chip turns red.
- [ ] **NOT EXECUTED**. A value with too many decimals shows the precision message, and nothing is saved.
- [ ] **NOT EXECUTED** (buttons used, P key not tried). Attribute PASS/FAIL buttons and the P key record the result.
- [x] **PASS**. **Not measured:** "cannot measure" opens the reason dialog. After confirming, the notice shows "Not
      measured" with the reason, and the chip shows "?" in warning colour.
- [ ] **PASS with note**: button labels correct in fr, en and ar; the dialog saved and the result became FAIL; the "Corrected 1 time(s)" text was not seen because the page moved to the next characteristic after saving; offline-disabled state NOT EXECUTED. **Measure now:** the notice shows a **"Measure now"** button (fr "Mesurer maintenant", ar "قياس
      الآن"). It opens the existing correction dialog. A value plus a reason saves, the result becomes
      PASS or FAIL, and "Corrected 1 time(s)" appears. The button is disabled when offline.
- [ ] **NOT EXECUTED** (history view not opened). Correcting a recorded value asks for a reason. The correction history shows the old value, the new
      value, who and when.
- [ ] **NOT EXECUTED**. Assigning a serial works. Reusing the same serial on another unit shows the duplicate-serial message.
- [ ] **NOT EXECUTED**. Two tabs on the same result: the second save gets the "changed by someone else" message and no data is
      lost.
- [ ] **PASS with note**: right to left and readable numbers on the review and "Measure now"; arrow keys NOT EXECUTED. Arabic: the page reads right to left, the arrow keys move the right way, and numbers stay readable.

## C. Review page (`/inspections/:id/review`)

- [x] **PASS** (fr, en, ar). While any unit is missing a result or is "not measured", the proposal shows "not available" with the
      number of incomplete units, and **Sign** is disabled.
- [x] **PASS**. After "Measure now" fixes the last one, the proposal shows ACCEPT (or REJECT), Ac/Re and the failed
      units with their characteristics.
- [ ] **PASS with note**: wrong PIN shows "2 essai(s) restant(s)", PIN 1234 completes; the three-wrong-PIN lock was NOT EXECUTED (it would lock the demo account for the rest of the run). Sign opens the PIN dialog. A wrong PIN shows the remaining attempts. Three wrong PINs show the lock
      message. The right PIN (1234) completes the inspection.
- [x] **PASS** (single tile, no reason field, signs "Signer pour accepter"). **Override, inspector (QI-0417):** the decision area shows only the proposal tile; there is no way to
      pick the other decision and no reason field.
- [x] **PASS** (fr signed; en and ar form checked). Also: Sign stays disabled with a whitespace-only reason; going back to the proposal clears the reason; the recommendation card keeps showing the system proposal whatever is picked (fixed during the run, see issue 1). **Override, QM (QM-0102):** the decision area shows Accept and Reject, the proposal preselected with
      "System proposal". Picking the other decision shows the required reason field; Sign stays disabled until
      it has text. The PIN dialog title matches the chosen decision. After signing, the lot hold reason shows
      "Rejeté contre la proposition : <reason>" (for a reject against an accept proposal).
- [x] **PASS** (no tiles, no reason field, Sign disabled). **Override, supervisor (PS-0233):** no Sign button is enabled.
- [x] **PASS** (fr, en, ar; a fourth string `againstTag` was added during the run, see issue 2). The three new strings read correctly in French, Arabic (right to left) and English.
- [x] **PASS** (completion page, lot ACCEPTED, task "Terminé"). After an accept, the completion page shows ACCEPTED, the lot is ACCEPTED, the task shows as
      completed, and execution is read-only.
- [x] **PASS** (INS-0004 on LOT-24-1188). Reject path (fail units on another lot until nonconforming ≥ Re): signing shows that the lot is held,
      the hold banner appears in the header, and `/lots/<code>` shows the hold record with the reason, "placed
      by" and the history.
- [ ] **PASS with note**: QM release requires a reason (empty submit shows "Obligatoire"), then RELEASED. For the inspector the release button is shown but disabled, with the tooltip that only the quality manager releases. As QM-0102, the lot page offers release. Release needs a reason, then the lot shows RELEASED. As the
      inspector, the release button is shown **disabled** with an explanation (wording corrected in Stage 6.1, L6: this is the intended UI; the backend refuses the release).

## D. Roles

- [ ] **PASS with note**: Sign disabled on review; recording results as supervisor not tried. Supervisor PS-0233 can record results, but Sign stays disabled on review.
- [x] **PASS (Stage 6.1, 21 December 2026)**: detail, results matrix, sampling and now the **review page** open read-only (decision 22); no Sign, tiles, reason field, Continue, Log defect, Open, stepper or breadcrumb link into execution; `/execute` still refused. Earlier run: the review route was refused (frontend guard `inspection.execute`). Auditor AU-0050 can open the inspection and the results matrix, but cannot start, record or sign.
- [x] **PASS (Stage 6.1, 21 December 2026)**: no Inspections entry in the sidebar or the phone bottom bar, and no dashboard link to inspection, lot or defect pages for either role; both land on the dashboard. Earlier run: the bottom bar and the admin dashboard linked to `/inspections` (issue 6, fixed). Administrator AD-0007 and action owner AO-0311 don't see the inspection pages.

## Issues found in the browser run (21 December 2026)

Fixed during the run (frontend files already approved for decision 18):

1. A regression from the 21 December override change: the recommendation card followed the decision the QM picked (it said "Reject" while the system proposed
   Accept). It now always shows the system proposal. `InspectionReviewPage.tsx`.
2. The tile for the decision against the proposal carried the caption "signing confirms the system
   recommendation". It now says "Against the proposal: reason required" (new key
   `inspections.review.againstTag` in en, fr, ar).
3. A reason typed for an override stayed in the hidden form after switching back to the proposal. It is now
   cleared when the proposal tile is picked.

Reported, not changed (outside the approved files):

4. **Fixed in Stage 6.1 (L4).** Backend text "ISO 2859-1 (table not verified)" was shown in English in the French and Arabic UI.
5. **Fixed in Stage 6.1 (L5).** The lot history showed the raw code `STATUS_CHANGED` and raw statuses; the
   drill-down showed raw statuses (`REJECTED`, `PENDING`).
6. **Fixed in Stage 6.1.** The phone bottom bar (`AppShell.tsx`) showed Inspections to every role; the admin
   dashboard's recent inspections panel linked to `/inspections`.
7. **Fixed in Stage 6.1 (L2).** The schedule showed the site UUID under the task reference.
8. On the lot page the release button is disabled, not hidden, for the inspector. **Kept by decision (Stage 6.1, L6).**
9. **Fixed in Stage 6.1 (L8).** The Django login page asked for `/favicon.ico` and got 404; it now links the frontend's `/favicon.svg`.
