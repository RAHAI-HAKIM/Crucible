# F5 browser checklist: defect report, inbox, detail and triage

**Update, 25 December 2026.** On the current frontend the F5 suites pass again (f5-browser 57/57,
f5-acceptance 129/129, f5-corrections 170/170, nf5-stage2b 70/70, touch targets 396/396 and 61/61, offline-submit
15/15), and UC2 (failed result, critical defect, lot hold, result entry refused while held, QM release with a reason)
passed in ar and fr at 1024 × 768 (touch) and 1366 × 900. The **upload progress display** was verified on a throttled
network (Chrome network emulation, 32 KB/s upload): the progress bar and percentage rise, submit waits, the photo ends
as uploaded, 24/24 in ar and fr at 1024 and 1366. Still not tested: camera capture on a real device and a physical
device pass. Records: `reports/f4-f5-local-verify/REPORT.md` and
`reports/f4-f5-refresh-2853488a/REPORT.md`.

**F5 acceptance audit (22 Dec 2026, on the Stage 6.2.3 baseline `e392601`).** Both scripts were run again
against the real frontend and backend: `e2e/f5-browser.js` 56 of 57 (the same single FAIL, below) and the new
`e2e/f5-acceptance.js` 129 of 129 (sections P to I at the end of this file). The marks below are from these runs.

**Stage 6.2 run (22 Dec 2026).** The list was run in headless Chrome by `e2e/f5-browser.js`, against the live
frontend (Vite, live mode) and Django on a scratch database. Result: 56 of 57 checks passed. Each line below
is marked PASS, FAIL or NOT TESTED. The script's checks and their output are in `e2e/f5-browser.js` and the
Stage 6.2 report. A headless run is not a manual test on a phone or tablet.

**Setup.** Run `seed_demo --password <pw> --pin 1234`, start Django on :8000 and the frontend with
`VITE_API_MODE=live npm run dev` on :5173. Have two or three small JPEG or PNG photos ready, and one file that
is not an image (for example a `.txt` renamed to `.png`).

## A. Report (as inspector QI-0417)

- [x] PASS. The report form lists the codes, categories, lines, shifts, stations of the chosen line and part zones.
      Choosing a code proposes its default severity.
- [x] PASS, except one part. A sixth photo is refused ("5 photos added (maximum)"); the renamed text file is
      refused ("Not an image"). NOT TESTED: the upload progress display (local uploads finish too fast to see it).
- [x] PASS. A detection time in the future is refused with its message.
- [x] PASS. A MAJOR routine defect without a lot is created, and the confirmation shows its reference.
- [x] PASS (on a fresh lot cloned from the seed, not `LOT-24-1183` itself). A CRITICAL defect on `LOT-24-1183` is created and the confirmation says the lot was put on hold.
- [x] PASS. From a FAIL result on the inspection execution page, "log defect" opens the form with the inspection,
      unit, characteristic, lot and proposed code filled in. After saving, the result shows the defect
      reference.

## B. Inbox (`/defects`)

- [x] PASS. The four counters (awaiting triage, critical open, on held lots, possible recurrence) match the list.
- [x] PASS for one preset, the search box, the severity filter, one sort header and paging. NOT TESTED: every
      other filter and the period one by one. Each preset, filter, the search box, the period and the sort headers change the list; paging works.
- [x] PASS (file name, UTF-8 BOM and accents checked in the file; not opened in a spreadsheet program). Export as QM downloads `defects-YYYYMMDD-HHMM.csv`, which opens in a spreadsheet with accents intact.
- [x] Changed in Stage 6.1: the inspector has no Export button at all (PASS), so the message is not reached.
      The 403 itself is covered by the API tests. Export as the inspector shows the "export failed" message (403 by the permission matrix).

## C. Detail and triage (as QM-0102)

- [x] PASS for the photos (both shown, each with an open control; the download returns 200 with an attachment
      header) and the history. NOT TESTED one by one: the description, location, reported values and inspection
      context blocks. The detail page shows the description, location, reported values, photos (each opens or downloads),
      the inspection context when there is one, related defects and the history.
- [x] PASS for classify, history before and after, and reclassify. **FAIL (display)**: the history shows raw
      codes, "MAJOR/— → MINOR/burr" and the event name "RECURRENCE_FLAGGED", instead of translated labels. This is
      the known limitation already listed in status.md; it was not fixed in Stage 6.2 (outside the approved scope). Triage with a category, severity, process area and recurrence classifies the defect; the history shows
      the change with before and after. Triage again (reclassify) works.
- [x] PASS. Triage in two tabs: the second save shows the conflict message and reloads.
- [x] PASS. Reject without a reason is refused; with a reason the defect becomes REJECTED and read-only.
- [x] PASS. Raising a defect on a lot to CRITICAL at triage holds that lot.
- [x] PASS. "Initiate NCR" is unavailable (NCR is deferred).
- [x] PASS. As the inspector, the triage and reject actions are not offered.

## D. Lot page

- [x] PASS (on the fresh lot from part A). `/lots/LOT-24-1183` shows HELD with "Défaut critique DEF-…" and "Système · règle défaut critique", the
      defect in the chain and in related defects. The QM can release it with a reason.

## E. Scoping and roles

- [x] PASS. As the auditor (AU-0050) the inbox and detail are readable, and report and triage are not offered.
- [x] PASS: the list, the defect URL (not found), a photo URL (404) and the export (no Oran rows).
      A user of another site does not see these defects.

## M. Languages and phone layout (added in Stage 6.2)

- [x] PASS. French and Arabic at 390 px on `/defects/new` and `/defects`: no horizontal scroll, translated
      labels, and Arabic is right to left. For information: 5 (fr) and 6 (ar) visible controls on `/defects`
      are smaller than 44×44 px; this is noted, not judged.

## Not tested

- Camera capture on a real phone, and the upload progress display. (Upload progress verified on a throttled network on 25 Dec 2026; see the update at the top.)
- A manual pass on a real phone or tablet.
- Note (24 Dec 2026): printing is no longer an F5 check (decision 39).

## P. Six roles, screen and backend (f5-acceptance.js, Oran)

Each role signed in; the screen was checked, then every F5 endpoint was called with that session, whatever
the screen showed. Expected rights are the backend matrix (spec §5.2 as decided: decisions 2, 23, 26).

| Role | Defects nav and inbox | Report | Export button | Classify | API list/detail | catalogue | report/upload | triage/reject | export | photo |
|---|---|---|---|---|---|---|---|---|---|---|
| Quality manager QM-0102 | PASS shown | PASS shown | PASS shown | PASS shown | 200 | 200 | reach validation | reach validation | 200 | 200 |
| Inspector QI-0417 | PASS shown | PASS shown | PASS hidden | PASS hidden | 200 | 200 | reach validation | 403 | 403 | 200 |
| Supervisor PS-0233 | PASS shown | PASS shown | PASS shown | PASS hidden | 200 | 200 | reach validation | 403 | 200 | 200 |
| Auditor AU-0050 | PASS shown, read-only | PASS hidden | PASS shown | PASS hidden | 200 | 200 | 403 | 403 | 200 | 200 |
| Action owner AO-0311 | PASS refused on screen | PASS refused | n/a | n/a | 403 | 403 | 403 | 403 | 403 | 404 |
| Administrator AD-0007 | PASS refused on screen | PASS refused | n/a (decision 23) | n/a | 403 | 403 | 403 | 403 | 200 | 200 |

- [x] PASS (66 checks). All screen and API results above match the matrix.

## S. Site isolation (f5-acceptance.js, Alger users QM-2001, QI-2014, PS-2030, AU-2090)

- [x] PASS (8 checks). For an Oran defect with a photo: not in the list, detail 404, photo 404, triage refused,
      export without the Oran row; the URL shows "not found" with no Oran data.

## X. Export and its audit (f5-acceptance.js)

- [x] PASS. The QM's export follows the on-screen filter (severity CRITICAL); its rows equal the database count.
- [x] PASS. One `EXPORT` audit event for the QM's site, with the actor, the row count and the filters.
- [x] PASS. Administrator export (API, decision 23): both sites' rows; one event per site with the same export
      id, rows adding up. The administrator has no export screen (open F11 item, decision 23).

## F. Inbox filters, presets and sorting against the database (f5-acceptance.js, QM-0102)

- [x] PASS. Each filter (severity, status NEW/CLASSIFIED/REJECTED, category, line, shift, period 24 h), the
      search box and a combined filter: the on-screen count equals an independent database count.
- [x] PASS. Every preset tab: the list count equals its tab count, or the database for "All", "From
      inspection" and "Routine".
- [x] PASS. Every sortable header (reference, severity, status, lot, detected, quantity), both directions: the
      page order equals the server's order.
- Observed, not a requirement: filters are not kept after a page reload (they are not in the URL).

## U. Photo limits (f5-acceptance.js)

- [x] PASS. Over 10 MB: refused by the server (`errors.file: size`) and by the form with its size message.
- [x] PASS. A renamed text file is refused by content (`errors.file: type`).
- [x] PASS. Six photos on one defect are refused by the server (`max5`) even when the form is bypassed.

## T. Triage rules (f5-acceptance.js)

- [x] PASS. Classify without category and process area is refused on screen and by the server (400).
- [x] PASS. The QM confirms recurrence at triage; the detail shows "Recurrence confirmed"; it appears in the
      recurrence preset.
- [x] PASS. A stale version gives 409 `version_conflict`; no version gives 428; a classified defect cannot be
      rejected (409 `invalid_defect_status`).
- [x] PASS. No prototype "open decision" notes are visible on the live detail page.
- Observed: the history's "Defect classified" entry shows severity/category before and after only; the
  recurrence and process area chosen are stored in the audit event but not shown.

## I. Languages and layouts (f5-acceptance.js)

- [x] PASS. Defect detail in French and Arabic: no English labels; Arabic right to left.
- [x] PASS. Phone 390 px and tablet 768 px: no horizontal scroll on `/defects`, `/defects/new` and the detail.

## Not tested in this audit

- Camera capture on a real device, the upload progress display (verified on a throttled network on 25 Dec
  2026; see the update at the top), a manual pass on a physical phone or tablet. Notification of the supervisor and QM on a critical defect (UC2) belongs to F8, which is not built.
- Note (24 Dec 2026): printing is no longer an F5 check (decision 39).

## N. Spec §7.2 usability on F5 screens (f5-usability.js, tablet 800 px)

- [ ] **FAIL.** Touch targets of at least 44 px on tablets: 24 controls under 44 px on `/defects` (preset tabs,
      sort headers, pagination, "Report defect", search), 7 on `/defects/new`, 5 on the detail page. See
      `reports/f5-acceptance-audit.md`, finding 2.
- [x] PASS from a failed check: 4 actions to log a defect. Routine report: 6 actions (line, station, shift,
      code, review, submit). Whether the five-click target covers the routine path is an open interpretation
      (finding 3).

## O. Corrections C1–C3 (branch `fix/f5-corrections-c1-c3`, script `e2e/f5-corrections.js`)

Re-run after the corrections: `f5-browser.js` 57/57 (the localisation FAIL in C is fixed; the before/after check
now expects translated labels), `f5-acceptance.js` 129/129.

- [x] **PASS** C1: history in en, fr and ar shows translated event names, severity and recurrence values, and the
      category and process-area names; no raw code; before → after (← in Arabic); stored audit text unchanged
      (17/17).
- [x] **PASS** C2: every control on the inbox, report form, review dialog, detail and triage pages is at least
      44 × 44 px and not covered by another, at 800 px, 768 px touch, 1280 px touch and 390 px touch; no
      horizontal overflow; desktop with a mouse unchanged; F4 pages identical at desktop (107/107). This replaces
      the FAIL in section N.
- [x] **PASS** C3 from a failed inspection result: 4 actions.
- [x] **PASS** C3 routine report with remembered line, station and shift: 3 actions; per-user storage, line change,
      tampered values, other site, sign-out, user switch, another site's user, site change (19 checks).
- [x] **PASS** C3 first routine report of a user, single applicable shift: 5 actions; the shift active at the
      detection time is selected and marked "Default" (decision 35).
- [x] **PASS** Decision 35: detection-time change recalculates the default; a picked or remembered shift is kept
      and shown in review; no single shift → nothing selected, shift required, manual choice saved (6 actions).
- [x] **PASS (fixed, approved 22 Dec 2026)** Phone 390 px: the "Reported vs classified" table on a classified
      defect's detail overflowed by 19 px before the corrections. It is now inside the existing horizontal
      scroller (`.tbl-w`): no page overflow in en, fr and ar, and the table scrolls to its last column
      (`reports/f5-corrections/phone-detail-overflow-fix.txt`, screenshots `phone-390-detail-*`). C2 now also
      checks a classified defect: 128/128.
