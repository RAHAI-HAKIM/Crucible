# Stage 6.1.1 browser checklist (22 December 2026)

Run in headless Chrome (Playwright scripts, no frontend test dependency added, D1) against the real frontend:
live mode on Vite :5173 proxying to Django :8000 with the scratch database `crucible_browser` (sites DZ-ORN Oran and
DZ-ALG Alger), and mock mode on Vite :5174. PASS = executed and passed; FAIL = executed and failed; NOT TESTED = not
executed. The Stage 6.1 results in [stage6.1-browser-checklist.md](stage6.1-browser-checklist.md) are unchanged.

Test data added for this run: lots LOT-24-1201, 1202, 1203 (Oran) with inspections INS-2026-0007 (ACCEPT
proposal), 0008 (REJECT proposal), 0009 (ACCEPT proposal); two routine defects on Alger (DEF-2026-0008, 0009).
AU-2090 was assigned to both sites for the multi-site checks and put back on Alger only afterwards.

## Corrections

| Check | Result |
|---|---|
| QM on INS-0007 (Accept): choose against the proposal, type a reason; client-side move to INS-0008 (Reject): opposite recommendation shown, no reason field, no dialog, Sign enabled on B's own proposal | PASS (5 checks) |
| On INS-0008 choose against, type a reason, open the PIN dialog, go back to INS-0007 (visited before): A's recommendation, dialog closed, no old reason, a fresh reason is required | PASS (5 checks) |
| No page errors during the override navigation | PASS |
| Direct `/inspections/sync`: refused for AU-0050, AD-0007, AO-0311; opens for QI-0417, PS-0233, QM-0102 | PASS (6) |
| Status chip is a link only with `inspection.execute`, a plain status otherwise; Sync Center nav entry only for those roles | PASS (12) |
| Dashboard Export shortcut: shown for QM, PS, AU; hidden for QI (no export), AD and AO (no inbox) | PASS (6) |
| No page errors on the dashboard for the six roles | PASS (6) |
| Auditor inbox: `/defects/catalogue` answers 200, no report button, no page errors | PASS (3) |
| Site filter, en and ar, for AD-0007 (2 sites), AU-2090 (2 sites) and QM-0102 (1 site): first option "All assigned sites" / "كل المواقع المسندة", selected by default; every assigned site listed; RTL in ar | PASS (20) |
| Selecting each site (AD-0007, AU-2090): site id in the URL, metrics requested with `site=`, kept after reload, recent inspections only from that site | PASS (16) |
| Exports (API) by QM-0102 (Oran, 7 rows), AU-2090 (both, 9 = 7 + 2), AD-0007 (both, 9), QM-2001 (Alger, 2): one EXPORT event per site, shared `export_id`, keys `export_id, filters, rows` only | PASS (checked in the database) |
| Audit log (Django admin): QM-0102 and AU-0050 see only the Oran parts, QM-2001 only the Alger parts, AU-2090 (both sites) both parts, AD-0007 every part | PASS (20) |
| No console errors on the Django admin audit pages | FAIL, not caused by this stage: Chrome reports "Permissions policy violation: unload" from Django admin's own scripts, and `/favicon.ico` answers 404 on :8000 (the admin templates have no favicon link) |
| Mock mode: AO and AD dashboard open, inbox refused; AU inbox opens with Export; Sync Center only for QI; no page errors | PASS (17) |

## Regression (Stage 6.1 scripts re-run)

| Check | Result |
|---|---|
| Six roles: landing, sidebar, dashboard links, inbox Export, phone bottom bar (`stage61.js`) | PASS (29). AU-0050 logs one 403: see "Found" below |
| Auditor read-only review and localization (`stage61b.js`) | PASS (52) |
| Site A/B isolation, admin audit scope, CAPA card (`stage61c.js`) | PASS (12) after AU-2090 was back on Alger only; the first run, made while AU-2090 had both sites, failed "AU-2090 audit log shows no Oran events" as expected from that test data |
| QM override in ar on INS-0009 (`qm_override.js`) | PASS (14) |
| QM override signed in en on INS-0007: PIN title, wrong PIN, completion, hold | PASS (16). The script's hold-reason check looks for the French text; checked by hand in en: "Rejected against the proposal: Bavures sur toutes les pièces" is shown |
| `qm_override.js` on INS-0008 (Reject proposal) | Not counted: the script assumes the second tile is the other decision, which holds only for an Accept proposal |
| F9 CAPA card in mock mode, fr, en, ar and the empty state (`capa_mock.js`) | PASS (4 states, no errors) |

## Not tested

| Check | Result |
|---|---|
| Mock-mode review: Fill button hidden for the auditor, mock sign route refusing an inspector's override | NOT TESTED (covered by tsc and code review only) |
| Mock-mode defect page with `canInitiateNcr: false` | NOT TESTED |
| Shared-device offline queue (decision 28) | NOT TESTED, deferred by decision |
| Tablet and phone widths for the new site filter | NOT TESTED |

## Found during this run (not changed)

- The inspection schedule calls `/inspections/start-context`, which needs `inspection.execute`; the auditor gets
  one 403 and empty line and shift filters. Same pattern as the catalogue. Not changed: start-context also lists
  open work orders, so opening it to `inspection.view` needs a decision.
