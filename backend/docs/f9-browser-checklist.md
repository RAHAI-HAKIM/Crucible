# F9 browser checklist: dashboard and KPI drill-down

**Run on 21 December 2026** in headless Chrome 158 against the real frontend in live mode and this backend
(same setup as the F4 run). The CAPA populated state cannot come from this backend until F7 exists, so it was
checked with the frontend's own mock mode (Vite on :5174, mock backend). Each line is marked **PASS**,
**PASS with note**, **FAIL** or **NOT EXECUTED**. Issues found are listed at the end.

**F9 was formally accepted on 25 December 2026** for the currently agreed scope, after the final acceptance review
and corrections (decisions 40–45; `reports/f9-final-acceptance/ACCEPTANCE.md`, frontend tree
`85ad2fea…`). The marks below are the 21 December run.

**Setup.** As in the F4 checklist, then sign one accepted and one rejected inspection and report a few
defects (one critical) so the panels have data. Set `analytics.insufficient_data_min_units` low (for example
1) in the admin to see real rate values, and back to 30 to see the "insufficient data" state.

- [x] **PASS**: defect rate 1,92 % (5/260), FPY 98,1 %, inspections today 5 (4 done, 1 in progress, 1 planned), held lots 1; NCR, CAPA and overdue show "—" with "Aucune donnée sur ce périmètre". `/dashboard` as QM-0102: the seven KPI cells show values for defect rate, first-pass yield,
      inspections today and held lots; open NCRs, CAPA on time and overdue actions show "no data", not 0.
- [ ] **PASS with note**: line, product, shift and period each change the page, are written to the URL and survive a reload; Reset clears them. The site filter has a single option (one site seeded) and was not switched; its label is the site UUID (issue 1). Each filter (site, line, product, shift, period) changes the numbers and stays in the URL after reload.
- [x] **PASS**: bars 3/2/1/1 and the table (42,9 / 71,4 / 85,7 / 100 %) equal `/metrics/defect-pareto`. Pareto bars and cumulative line match `/metrics/defect-pareto`; the table toggle shows the same rows.
- [ ] **PASS with note**: day, week and month tabs switch and request `granularity=week|month`; French and Arabic day labels are cut to five characters ("21 no", issue 2). Trend switches between day, week and month.
- [x] **PASS**: LOT-24-1190 with "Défaut critique DEF-2026-0007", and DEF-2026-0007; both links open their pages. Attention lists the held lot with its reason and the critical defect; each opens its page.
- [x] **PASS** (live NO_DATA: empty state, no zeros). Populated state in mock mode: 81 %, open 18, due soon 5, overdue 6, completed 23 in fr, en and ar, no page error. The CAPA panel shows its empty state (counts are null with NO_DATA, decision 19), never zeros.
- [x] **PASS**: recent inspections open `/inspections/INS-2026-0005`; activity shows holds, releases, acceptances and defects (no plan approval in this data). Recent inspections open the inspection page; activity shows holds, acceptances, defects and plans.
- [x] **PASS**: all six drill-downs open; inspections today 5 rows = KPI 5; defect rate and FPY list the 4 signed inspections; NCR/CAPA/overdue show the empty state; the "formula to be confirmed" notice is on every one. Each KPI cell opens `/dashboard/kpi/<id>`; the row count matches the KPI for count KPIs; the
      "formula to be confirmed" notice is shown.
- [x] **PASS**: AD-0007 opens the dashboard; drill-down rows (5) have no links, while for QM-0102 they are links. As the administrator the dashboard opens, and drill-down references are not links.
- [x] **PASS** (minimum raised to 1000 with 260 units in scope, then set back to 30): defect rate and FPY show "— Données insuffisantes". With the minimum at 30 the rate cells say "insufficient data".
- [x] **PASS**: `dir=rtl`, Arabic KPI and activity texts; English also checked (`dir=ltr`). User-typed reasons stay in the language they were typed in. Arabic: right-to-left layout and the Arabic activity texts.

## Issues found in the browser run (21 December 2026)

Reported, not changed (pre-existing frontend behaviour, outside the approved files):

1. **Fixed in Stage 6.1 (L1).** The site filter chip showed the site UUID: `DashboardPage.tsx` uses `user?.site.id` as the label. Backend
   site ids are UUIDs.
2. **Fixed in Stage 6.1 (L3)** with whole localized day/month and month/year labels. Trend day labels were cut with `.slice(0, 5)` on the formatted date, which gives "21 no" / "01 dé" in
   French and similar in Arabic.
3. **Fixed in Stage 6.1 (L7).** In Arabic the held-lot age kept the Latin unit "0 h" (now "0 س").
4. **Fixed in Stage 6.1 (L5).** The drill-down status column showed raw codes (`REJECTED`, `PENDING`) in every language.
5. **Fixed in Stage 6.1 (decision 24):** the frontend now takes its rights from `/auth/me` `allowedActions`. The frontend permission table differed from the backend for the action owner: `dashboard.view` (backend
   yes, frontend no) and `defect.view` (frontend yes, backend no). Not exercised in this run; noted for the
   Phase 6 permission sweep. No business rule was changed.
