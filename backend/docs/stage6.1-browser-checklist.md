# Stage 6.1 browser checklist: permissions, navigation, site isolation, localization

**Run on 21 December 2026.**

**Environment**
- Headless Chrome 158, driven by Playwright scripts.
- Real frontend in live mode (Vite on :5173), with the Stage 6.1 frontend files.
- This backend: Django on :8000, database `crucible_browser`.
- Seed data: two sites, Oran (DZ-ORN) and Alger (DZ-ALG), with one demo user per role on each site.
- The administrator AD-0007 is assigned to both sites.
- Desktop width 1366 px; phone width 390 px for the bottom bar.
- Mock mode (Vite on :5174) was used only for the populated CAPA panel.
- Scripts and screenshots: `reports/browser-2026-12-21/` (`stage61*.js`, `s61-*.png`).

Every line below was executed. Lines that were not executed are listed at the end.

## Roles (fr, desktop and phone)

| Check | AD-0007 | QM-0102 | QI-0417 | PS-0233 | AO-0311 | AU-0050 |
|---|---|---|---|---|---|---|
| Lands on the dashboard, no refusal | PASS | PASS | PASS | PASS | PASS (was 403 before) | PASS |
| Every visible dashboard link to inspections/lots/defects opens | PASS (none shown) | PASS (6) | PASS (6) | PASS (6) | PASS (none shown) | PASS (5) |
| Dashboard Export link | hidden | shown | shown | shown | hidden | shown |
| Clickable recent-inspection rows | 0 | 6 | 6 | 6 | 0 | 6 |
| Phone bottom bar | Dashboard only: PASS | all four: PASS | all four: PASS | all four: PASS | Dashboard only: PASS | Dashboard, Inspections, Defects: PASS |
| Defect inbox Export button | – | shown: PASS | hidden: PASS | shown: PASS | `/defects` refused by the guard: PASS | shown: PASS |
| Sidebar | Dashboard and future placeholders | full | full | full | Dashboard and future placeholders | no Start or Report entries |

## Auditor review page (fr, en, ar)

All lines PASS in all three languages:

- `/inspections/INS-2026-0006/review` opens.
- No enabled Sign button, no decision tiles, no reason field.
- No link into execution or defect logging. This covers the Continue, Log defect and Open buttons, the stepper and the breadcrumb.
- The same holds on INS-2026-0005, which has a failed unit.
- No execution link on the sampling page, the results page or the detail page.
- `/execute` is still refused.
- In Arabic the page reads right to left.

**Regression check:** QM-0102 and PS-0233 still see the entry links on the INS-2026-0005 review. PASS.

## Site A vs site B

| Check | Result |
|---|---|
| QM-2001 (Alger) dashboard shows no Oran lot, defect or inspection | PASS |
| QM-2001 opens `/inspections/INS-2026-0006`, `/lots/LOT-24-1188`, `/defects/DEF-2026-0007` | PASS: API 404, same as a missing record; page shows "Introuvable" |
| Django admin audit log, QM-0102 and AU-0050 (Oran) | PASS: 1,153 events, all Oran |
| Django admin audit log, QM-2001 and AU-2090 (Alger) | PASS: 11 events, all Alger, no site-less events |
| Django admin audit log, AD-0007 | PASS: 1,284 events = 1,153 Oran + 11 Alger + 120 site-less. Only the first page of 100 rows was looked at. |

## Localization (fr, en, ar)

| Check | fr | en | ar |
|---|---|---|---|
| Dashboard site chip shows the site name (L1) | PASS "Usine d’Oran · DZ-ORN" | PASS "Oran Plant · DZ-ORN" | PASS "مصنع وهران · DZ-ORN" |
| Schedule shows no site UUID (L2) | PASS | PASS | PASS |
| Trend labels whole (L3); day / month | PASS "21 nov." / "déc. 25" | PASS "21 Nov" / "Dec 25" | PASS "21 نوفمبر" / "ديسمبر 25" |
| Sampling label (L4) | PASS "table non vérifiée" | PASS "table not verified" | PASS "جدول غير مُتحقَّق منه" |
| Lot history (L5) | PASS "Statut du lot modifié · En production → En attente de contrôle" | PASS | PASS |
| Drill-down status (L5) | PASS "En attente" | PASS | PASS |
| Held-lot age unit (L7) | PASS "0 h" | PASS "0 hrs" | PASS "0 س" |
| Right to left | – | – | PASS |
| No 404 for the favicon after login (L8) | PASS for all six roles | | |

## F4 and F9 regression

| Check | Result |
|---|---|
| QM override form, en and ar: two tiles, captions, Sign disabled with no reason and with spaces only, reason cleared when switching back, recommendation card unchanged | PASS (13 and 14 checks) |
| QM override signed in fr on INS-2026-0006: PIN title, wrong PIN shows the remaining attempts, PIN 1234 completes, lot hold reason "Rejeté contre la proposition : …" | PASS (17 checks) |
| F9 CAPA live: empty state (NO_DATA), no zeros; NCR, CAPA and overdue tiles show "no data" | PASS |
| F9 CAPA populated (mock mode): 81 %, 18 / 5 / 6 / 23 in fr, en and ar | PASS |

## Not executed

- The inspector signing the proposal and the supervisor review were not re-run in this stage. No signable inspection was left for the inspector. Their `allowedActions` are covered by backend tests. Last browser run: 21 December, F4 checklist.
- Tablet width (1024 px).
- Superuser in the browser. It is covered by backend tests only.
- The F5 checklist. It stays outstanding.
- Changing the user admin's role or site assignment through the browser. It is covered by a backend test (`USER_ACCESS_CHANGED`).

## Issues seen, not changed

- The defect inbox calls `/defects/catalogue`, which needs `defect.report`. The auditor therefore gets 403 for it (three console errors) and an empty category filter. This was seen in this run and is outside the approved corrections.
- On the phone, the bottom bar for the administrator and the action owner holds only Dashboard and Menu, by design.
