# Status

Last updated: 25 December 2026 (documentation consolidation after the F9 acceptance, the F4/F5 browser
verification and the two approved F4 fixes). Nothing here is production-ready. Provisional interpretations are
listed separately in [decisions.md](decisions.md) ("Interpretations, not confirmed requirements").

## Acceptance status (25 December 2026)

Three levels are kept apart: (1) development complete, (2) browser verification passed (automated headless Chrome
against the real frontend in live mode; desktop with a mouse and a 1024 × 768 touch-emulated tablet width), and
(3) formal acceptance by the project owner. A headless run is not a physical-device test.

| Feature | 1. Development | 2. Browser verification | 3. Formal acceptance |
|---|---|---|---|
| F9 Quality dashboard | Complete for the agreed scope | Passed | **Accepted** on 25 Dec 2026 for the currently agreed scope (record: `reports/f9-final-acceptance/ACCEPTANCE.md`) |
| F4 Inspection management | Complete for the agreed scope | Passed on frontend `2853488a…` (25 Dec) | **Pending**: physical-tablet session and native Arabic review |
| F5 Defect management | Complete for the agreed scope | Passed on frontend `2853488a…` (F5 source unchanged since `85ad2fea…`) | **Pending**: physical-device checks (camera, tablet) and native Arabic review |

**Frontend baselines** (the frontend folder is not under Git; trees are identified by the SHA-256 of the sorted
`sha256sum` list of every file under `src/`):

| Tree | Meaning | Snapshot (project folder) |
|---|---|---|
| `85ad2fea536572007f77896f45f5fbff81c61238c52973d62b5c1efb71f4d0f0` | F9 accepted baseline | `reports/f9-final-acceptance/frontend-source-f9-final-20261225.tar.gz` |
| `2853488a2514f9d8190f017d607807d02f01774aa1ab8ec973ce0ec412b9219a` | Current F4/F5 candidate: `85ad2fea` plus fixes A and B (two F4 pages) | `reports/f4-sampling-pkey-fix/frontend-source-f4-sampling-pkey-20261225.tar.gz` (sha256 `b28385ff…`) |

Every F9 file is identical in both trees: the only difference between `85ad2fea` and `2853488a` is two F4 page files.

**Evidence:** the written records are in `reports/` of this repository: `reports/f9-final-acceptance/`
(acceptance, review, corrections), `reports/f4-f5-acceptance-gap/REVIEW.md` (gap audit),
`reports/f4-f5-local-verify/REPORT.md` (F4/F5 browser verification), `reports/f4-sampling-pkey-fix/` (fixes A and B:
report, diff, approval), `reports/f4-f5-refresh-2853488a/REPORT.md` (final browser refresh), and the approval records
of the frontend changes. The physical-tablet checklist is `reports/f4-tablet-acceptance/F4-real-tablet-checklist.md`.
Screenshots, logs, scripts, source snapshots and backups stay in the project folder. Exact locations and checksums:
[evidence-index.md](evidence-index.md).

## Done and tested

- Project skeleton, settings per mode (dev, demo, test, prod), `.env.example`, Docker Compose file.
- Core: error envelope, request ID, 401 for missing sessions, pagination envelope, Idempotency-Key replay
  and mismatch, If-Match / expectedVersion, yearly references under a row lock, Setting table with a
  registry of defaults and sources, after-commit event hook with failure isolation.
- Accounts: custom user (work ID, Argon2id), several roles per user, site assignment, server-rendered login
  page in fr/ar/en with safe `next`, lockout (5 failures / 15 min), `/auth/me`, `/auth/csrf`, `/auth/logout`,
  signing PIN service (422 / 423, 3 failures / 15 min), permission matrix checked against spec §5.2, Django
  admin rights derived from the matrix.
- Audit: append-only trail (model guard and PostgreSQL trigger), request ID on every event.
- Master data, lots (origin rules, state machine, hold, release by QM with reason and version), plans
  (sampling and characteristic constraints, versioning, approval rules), all editable in the Django admin
  with site scoping and audit.
- `seed_demo` with two configurations (machining, electronics assembly): configuration and starting lots only,
  no inspections, defects or KPI history.
- OpenAPI schema at `/api/schema/`.
- Frontend: the approved `/accounts` proxy line in `vite.config.ts`; login and `/auth/me` verified through it.

### Phase 3 (F4)

- Sampling service (`inspections/sampling.py`): pure `plan_for()`, Table I code letters, Table II-A single
  sampling with arrows, 100 % when the sample reaches the lot size, FIXED and HUNDRED_PERCENT rules, a
  snapshot (table id, edition, verified flag, SHA-256 checksum) stored on each inspection, explanation in
  fr/ar/en, `check_sampling_table` command. Interim table refused when `CRUCIBLE_MODE` is not dev, test or
  demo; no setting can lift it (decision 4).
- Inspection tasks: every-lot generator on lot events and plan approval, idempotent `trigger_key`,
  `generate_inspection_tasks` command, nothing created while the due delay is empty, OVERDUE computed,
  CANCELLED never listed, schedule filters, ordering and counts.
- Inspections: eligibility, start (from a task or not, idempotent, pinned to the approved plan version),
  units and serials, result entry with server evaluation and decimals check, corrections with history and a
  reason, NOT_MEASURED with a reason, Option B recommendation, PIN signing outside the business transaction,
  task completion, lot ACCEPTED or HELD (hold reason rendered in fr/ar/en), inspection audit feed.
- Lot endpoints: `/lots?workOrder=`, `/lots/{code}`, `/lots/{code}/eligibility`, `/lots/held`,
  `/lots/{code}/release`.
- Frontend: the approved "Measure now" button in `InspectionExecutionPage.tsx`.
- Tests: 320 in total (121 new), coverage 91 %. Contract tests check every F4 response against the
  frontend's TypeScript interfaces.

### Phase 4 (F5)

- Attachments: `POST /attachments` (multipart `file`), type checked from the content with Pillow (JPEG, PNG,
  WebP), size limit from `uploads.max_photo_bytes`, files outside the web root with mode 0640, SHA-256 kept.
  Download only through `GET /attachments/{id}/download` with a permission check, `Content-Disposition:
  attachment`, `nosniff` and a sandbox CSP. Unlinked uploads are purged after `uploads.orphan_purge_hours`
  (`purge_orphan_attachments`, audited).
- Defects: report from routine operation or from a FAIL result of an inspection (one defect per result, the
  result keeps its version), validation with stable codes, Idempotency-Key, at most 5 photos, detection time
  not in the future (2 minutes of clock skew).
- Critical defect holds its lot in the same transaction (spec F6), also when triage raises a defect to
  critical. The lot page shows the hold reason, the defect in the chain and the related defects.
- Triage by the QM only: category, severity, process area, recurrence, note; reclassification audited with
  before and after; rejection from NEW with a reason. Optimistic locking with If-Match or `expectedVersion`.
- Recurrence: the spec F9 rule (same code at the same station, at least `defects.recurrence_threshold`
  times in `defects.recurrence_window_days`) flags POSSIBLE; the QM may set NONE or CONFIRMED.
- Inbox with presets, filters, search, period, ordering and the four summary counters; export of the same
  rows to CSV, audited as EXPORT, with formula-injection protection. Site scoping on every read.
- Tests: 399 in total (79 new), coverage 91 %. Contract tests check every F5 response against
  `src/features/defects/types.ts`.

### Phase 5 (F9)

- `apps/analytics`, read-only, no tables: filter options, seven KPIs with the previous period, delta,
  sample base and INSUFFICIENT_DATA / NO_DATA, Pareto by defect category (decision 13), defect trend by day,
  week and month, attention items, recent inspections, activity, drill-downs for every KPI, and the spec F9
  recurring-defect list at `/metrics/recurring-defects` (decision 17: no dashboard panel).
- Defect rate and FPY (decision 5, revised 24 Dec: no FAIL ever recorded; `formulaConfirmed: false`) from signed inspections dated by
  signature; defect counts from defect records by detection time, rejected ones excluded.
- Open NCRs, CAPA on time, overdue actions and the CAPA panel answer NO_DATA with null values (F6, F7 not
  built), never zero.
- Every endpoint needs `dashboard.view` and is scoped to the user's sites; an action owner gets NO_DATA
  everywhere (own actions arrive with F7).
- Administrator export (spec §5.2) allowed, chosen on 20 December 2026.
- Tests: 430 in total (31 new), coverage 92 %. Contract tests check every F9 response against
  `src/features/dashboard/types.ts`.

### Phase 5 audit corrections (21 December 2026)

- Evidence download: a linked photo may be downloaded with `defect.view` **or** `defect.export` on the
  defect's site (spec §5.2 "Export reports and evidence"), so the administrator can download evidence of
  assigned sites, not of other sites, and still has no defect inbox or detail page. Regression tests added.
- Contract checker (`tests/contract/ts_interfaces.py`): now checks primitive value types (`string`, `number`
  but not a boolean, `boolean`), string-literal unions and type aliases, nullability (`null` only where the type
  has `| null`; optional fields may be absent but not null), record keys, generics and unions of objects.
  Its own tests are in `tests/contract/test_ts_checker.py`. All F4, F5 and F9 responses pass these stricter
  checks except the one known CAPA deviation, which is asserted field by field.
- Tests after the corrections: 439 passed, coverage 92 % (exact commands in the Phase 5 audit report).
- Tests after the browser run (21 December 2026): 444 passed, coverage 92 %; contract tests 33 passed.

### Phase 6, Stage 6.1 corrections (21 December 2026)

- Audit log (Django admin) scoped by site: QM and auditor see only events of their sites; site-less events only
  for `users.manage` holders; administrators deployment-wide; superuser unrestricted (decisions 20, 21).
- User admin: administrators stay deployment-wide; every role or site assignment change writes
  `USER_ACCESS_CHANGED` with before and after (decision 21).
- Frontend rights come from `/auth/me` `allowedActions` (decision 24); the frontend role table is only the
  mock-mode fallback. Contract test for all six roles and multi-role users (`tests/contract/test_auth_contract.py`).
- Auditor: review page read-only (decision 22); explicit backend test that the auditor cannot sign, override,
  record results or set a serial.
- Navigation: phone bottom bar, dashboard export, held-lot, attention, Pareto, trend and recent-inspection
  links, and the inbox Export button follow the user's rights; inaccessible references stay as plain text.
- Site isolation: writes on another site's inspection or defect (sign, override, results, serial, triage,
  reject, evidence) answer like a missing record and change nothing (`tests/test_cross_site_writes.py`).
- Localization: site names instead of UUIDs (dashboard, schedule), whole trend labels, localized sampling
  label, lot-history status names, drill-down statuses, hour unit; login favicon.
- Tests: 476 passed, coverage 93 %; contract tests 43 passed. Browser results in
  [stage6.1-browser-checklist.md](stage6.1-browser-checklist.md).
- Admin export stays API-only (decision 23): the user-facing export entry is an **open F11 integration item**;
  the export requirement is not complete.

### Phase 6, Stage 6.1.1 corrections (22 December 2026)

Branch `fix/stage6.1.1-integration` from `53055a7`. Stage 6.1 results above are kept as they were.

- Review page: keyed by inspection, so moving to another inspection resets the chosen decision, the override
  reason, the PIN dialog and mutation errors (browser-tested both ways and on return).
- Sync Center: route and navigation need `inspection.execute`; the status chip is a plain status, not a link,
  without it; the mock-mode Fill button needs `canExecute`.
- Dashboard Export shortcut needs `defect.export` as well as the inbox.
- Frontend fallback and mock matrices equal the backend matrix (Action Owner rows, mock `defect.export`,
  `inspection.override`, `canOverride`, override rule in the mock sign route, NCR unavailable); a contract test
  fails on any drift.
- Catalogue for `defect.view` or `defect.report` (decision 26); export audited per site with `export_id`
  (decision 25); dashboard "All assigned sites" plus every site (decision 27).
- Stale permission test renamed and corrected; contract tests report RAN or SKIPPED and fail on a missing
  frontend with `CRUCIBLE_REQUIRE_FRONTEND=1` (README).
- Tests: 493 passed, coverage 94 %; contract tests 45 passed, 0 skipped against the real frontend. Browser
  results in [stage6.1.1-browser-checklist.md](stage6.1.1-browser-checklist.md).
- Deferred (decision 28): the per-user offline queue. Shared-device identity and audit-trail risk stays open.

### Phase 6, Stage 6.2 follow-up (22 December 2026)

Branch `fix/stage6.2-follow-up` from `048c815`; `fix/stage6.1.1-integration` untouched.

- **C, export audit:** the per-site `EXPORT` events of one export are written atomically (decision 25 note).
- **A, offline queue (decisions 30, 31):** owner-bound queue with a server-signed owner token, checked by the
  backend before any write or idempotency record; idempotency keys are global across users; refusals audited
  as site-less `QUEUE_OWNER_MISMATCH`; other users see only a waiting count; legacy items kept as
  owner-unknown; minimal Sign out. Idempotency retention documented (kept indefinitely, no purge job).
  Browser scenarios S1–S9 in `e2e/offline-queue.js`, including a request in flight at sign-out.
- **B, auditor schedule filters (decision 32):** `GET /inspections/schedule-filters`; start-context unchanged.
- **D, dashboard heading (decision 33):** site name or "All assigned sites", checked in en, fr and ar.
- **E, F5 browser run:** `e2e/f5-browser.js`, 56 of 57 checks pass; results in
  [f5-browser-checklist.md](f5-browser-checklist.md). The failing check is the raw codes in the defect history
  (known limitation below).
- **F, sampling table:** unchanged. No verification claim was made, the production restriction (decision 4)
  stays, and real production sampling decisions stay blocked.

### Phase 6, Stage 6.2.1 lifecycle review (22 December 2026)

Branch `fix/stage6.2.1-lifecycle` from `cd1e59e`; the Stage 6.1.1 and 6.2 branches are untouched.

- Stale session data: the queue owner is now cleared by any 401 and set again only from fresh `/auth/me` data.
- Sign out waits up to 5 s for a replay in flight; a failed logout says the user is still signed in.
- `session_ended` 401 for an API request cut by a logout from another tab (decision 30 notes).
- e2e `lifecycle.js` L1–L6; backend `TestSignOutDuringReplay`.

### Phase 6, Stage 6.2.2 verification and Stage 6.2.3 cross-tab protection (22 December 2026)

- Stage 6.2.2 (`fix/stage6.2.2-final-verification`): V1, V2, V4 passed; V3 found that another user's sign-in
  in another tab left A's draft and identity in open tabs (`reports/stage6.2.2-verification.md`).
- Stage 6.2.3 (`fix/stage6.2.3-cross-tab-session`): decision 34. Browser verification V1–V3h 63/63.
- F5 acceptance audit (`audit/f5-browser-acceptance`), verdict of 22 Dec 2026: NOT ACCEPTED (history raw codes,
  tablet touch targets, five-action interpretation); these points were resolved later (C1–C3, decisions 35–37;
  current status in "Acceptance status" above). Corrections C1–C3 and the first-report shift default (decision 35) on
  `fix/f5-corrections-c1-c3`: `f5-corrections.js` all pass (C1 17/17, C2 128/128, C3 29/29), `f5-browser.js`
  57/57, `f5-acceptance.js` 129/129 (`reports/f5-corrections-report.md`). A phone overflow that predated the
  corrections was fixed with approval.

### F9 final acceptance corrections (25 December 2026)

- Review: `reports/f9-final-acceptance/REVIEW.md` (read-only audit of F9 against spec v1.2, the blueprint and the
  decisions). Decisions 40 to 45 record the owner's answers.
- Frontend display corrections, no backend code change:
  - NCR, CAPA and overdue-action tiles, the CAPA panel and the NCR/CAPA drill-downs name the module
    ("Available with NCR management (F6)", "Available with CAPA (F7)") instead of suggesting a filter.
  - No API paths in user-facing content (decision 43).
  - KPI definition popovers are opaque.
  - The FPY limitation is stated once (backend basis; the frontend copy only when no basis is sent, as in mock mode).
  - "Re 2", "AQL 1.0" and "≥ Re" stay together in hold reasons on the dashboard and drill-downs.
  - The trend rate axis uses the locale decimal separator.
  - The held-lot tile says "Current status · all shifts" (decision 45).
- Targeted verification on the review database copy: line, product and shift filters (653 checks), trend buckets
  (24) and the yesterday / this-month windows (55), API against independent SQL, 732 of 732 pass.
  Browser: 180 of 180 checks of the corrections (ar, en, fr at 390 and 1366 px), mock popover 3 of 3, display
  regression 88 of 90 (the two accepted Pareto truncations).

### NF5 and F5 follow-up (23–24 December 2026)

- F5 acceptance reconciliation (23 Dec, documentation only; branch `docs/f5-acceptance-reconciliation`, kept in
  the backup but not merged): introduced the three status levels used above. Its open items have since been
  settled: the six-action first report is an accepted exception (decision 37), printing is not an F5 check
  (decision 39), and the upload progress display was verified on a throttled network (25 Dec). Camera capture and
  the physical-device pass remain.
- NF5 stage 1 and its correction, stage 2a (report contract by site, shift audit) and its review corrections,
  stage 2b-1 to 2b-5, and the offline submission fixes for defect reports and inspection results: reports in
  `reports/` of this repository (`nf5-stage1-*`, `nf5-stage2b-*`, `offline-*`; the stage 2a reports are in the
  project folder). Final verification on `8dcbe6e`
  (24 Dec): full pytest 571 passed, contract tests 46, and the browser suites listed in `reports/nf5-stage2b-final/nf5-stage2b-acceptance-report.md`.
- F9 first-pass yield definition revised (decision 5, `fb9b9ee`); decisions 37–39 recorded (`6c759bb`, `34dccca`).

### F4/F5 display corrections, verification and fixes (24–25 December 2026, frontend only)

- Decision 38 implemented with approval (24 Dec 23:00 UTC): F4 unit buttons and stepper tabs at least 44 × 44 px on
  touch screens and windows up to 1280 px; the selectable unit map uses fewer, larger columns (approved trade-off).
  Record: `reports/f4-touch-targets/APPROVAL.md` (144/144 checks); implementation note under decision 38.
  Physical-tablet verification pending.
- F5 Arabic display fixes D1–D3 (approved 25 Dec, `reports/f5-arabic-fix/APPROVAL.md`) and F4 Arabic shift-range
  order (approved 25 Dec, `reports/f4-shift-range/APPROVAL.md`).
- F4/F5 browser verification on `85ad2fea` (25 Dec, scratch database, `reports/f4-f5-local-verify/REPORT.md`):
  F5 suites refreshed (nf5-stage2b 70/70, f5-browser 57/57, f5-acceptance 129/129, offline-submit 15/15, touch
  targets 396/396 and 61/61, f5-corrections 170/170, nf5-stage1 86/88 with two outdated Arabic text expectations);
  F5 upload progress on a throttled network 24/24 (ar, fr; 1024 and 1366); UC1 and UC2 end to end in ar and fr at
  1024 × 768 (touch) and 1366 × 900; the ten F4 checklist lines not executed on 21 Dec. Two defects found: a 38 px
  sideways overflow of the F4 sampling page in French at 1024 px (the request ID), and the P/F shortcuts not
  working after Enter (focus lost).
- **Decision 46 (25 Dec 2026):** the three 390 px phone-width items (F4-16 sampling-page overflow, F5 D4 and D5)
  are not fixed now; they are accepted limitations for the current F4/F5 scope, provided the specified tablet and
  desktop layouts pass. They are not acceptance blockers.
- **Fixes A and B (approved 25 Dec 2026; approval record `reports/f4-sampling-pkey-fix/APPROVAL.md`, report
  `reports/f4-sampling-pkey-fix/REPORT.md`):**
  - A, `SamplingPage.tsx`: the request ID may wrap inside its cell (`overflowWrap: 'anywhere'`); full ID,
    selection and copy unchanged. 6/6 in ar and fr at 1024, 1366 and 390 (before: 38 px overflow in fr 1024).
  - B, `InspectionExecutionPage.tsx`: after moving to another unit or characteristic, focus returns to the
    execution panel only when it would otherwise be lost; inputs, dialogs and focused controls are left alone.
    18/18 in ar and fr, mouse and touch (before: 2/8).
  - TypeScript and production build pass. Frontend tree `85ad2fea…` → `2853488a…`.
- **Final browser refresh on `2853488a` (25 Dec, `reports/f4-f5-refresh-2853488a/REPORT.md`):** UC1 reject and
  accept 8/8 runs (24/24 and 16/16 each), UC2 4/4 runs (25/25 each) in ar and fr at 1024 and 1366; request ID
  24/24; keyboard and interaction 36/36; Enter on an attribute unchanged from before. No failures.

## Replacement candidate (25 December 2026, branch `feat/replacement-candidate`)

Combines this backend with the justified parts of the team backend (`RAHAI-HAKIM/crucible` at `044c5f9`), following the team leader's answers. Decisions 47 to 53 in `decisions.md` give the reasons.

| Change | Level reached |
|---|---|
| Multi-stage lot: a lot with further approved stages goes back to AWAITING (decision 48) | code, tests, browser verified (fr 1024, ar 1366, ar 1024) |
| One task per tracking operation; an inspection takes over the open task; `crucible.W001` check and `configure_task_schedule` command (decision 47) | code, tests, fresh-install check run |
| Role-based plan approval, append-only `PlanReview` history, return to draft with a comment (decision 49) | code, tests, migration with backfill run forward, back and forward on a copy DB; admin only, no browser screen |
| Characteristic code unique per plan version (decision 50) | code, tests, 0 duplicates on 5 local DBs |
| `must_change_password` with forced change page, `anonymised_at` with `anonymise_user` (decision 51) | code, tests, browser verified (password page fr and ar) |
| Offline queue off in the live build; truthful offline texts; sync centre kept for items already queued (decision 52) | frontend code, typecheck and build, browser verified |
| NOT_MEASURED still blocks signing (decision 53) | unchanged |

Results: 599 backend tests passed with the frontend contract comparisons running; ruff clean; frontend typecheck and live build pass; browser runs UC1/UC2 131/131 and new-behaviour checks 18/18 and 17/17. Frontend tree after the change: `aa7c3db9…`, previous `2853488a…` backed up. Evidence: `/mnt/project-files/crucible/reports/replacement-candidate-20261225/`.

Not done: tablet and native Arabic acceptance for F4/F5, team review of decisions 47 to 53, `check --deploy` with production secrets. The interim sampling table remains blocked in production.

## Remaining work

- **F4/F5 formal acceptance** needs two things that a browser run cannot give:
  - a **physical-tablet session** (Android, 8 inches or more, Chrome; checklist `reports/f4-tablet-acceptance/F4-real-tablet-checklist.md`): F4 cases 1–9 on the device (touch targets, the
    on-screen decimal keypad, PASS/FAIL taps, unit-grid scrolling, PIN pad, landscape and portrait); Enter then P
    and F with a hardware keyboard (fix B); F5 camera capture with a real photo and upload over the site Wi-Fi;
    one full UC2 report on the device in ar and fr; the French sampling page (fix A). Optional: a phone smoke test
    to confirm that the accepted 390 px limitations block no action.
  - a **native Arabic review** of the F4 and F5 wording (provisional), the shift ranges with direction isolates,
    and codes and numbers inside Arabic text (NF7). F9 Arabic wording is also provisional (see Known limitations).
- **Phase 6 integration**: permissions, navigation, site isolation, localization, UC1 and UC2 browser runs, and
  offline replays are done. Still to do: the final package and the delivery (the frontend is not under Git; no
  remote is configured for this repository).
- **Test expectations, not changed:** `e2e/nf5-stage1.js` T3 and T16 in Arabic compare text written before the
  approved direction isolates of the shift ranges; the behaviour is correct. `e2e/f5-corrections.js` C3 uses a
  fixed 10:30 detection time and fails if run before 10:32 local time.
- **F11 export entry for the administrator** (decision 23): API only today, no screen.
- ~~Defect catalogue for the auditor~~: fixed in Stage 6.1.1 (decision 26).
- ~~Auditor schedule filters~~: fixed in Stage 6.2 (decision 32).
- ~~Shared-device offline queue~~: owner-bound in Stage 6.2 (decision 30). Still open: a recovery process for
  legacy owner-unknown items, and the residual `localStorage` risk (decision 30 details).
- **Browser checklists:** [F4](f4-browser-checklist.md) and [F9](f9-browser-checklist.md) were run on
  21 December 2026. The F4 lines not executed then were all executed on 25 December (see the update at the top of
  the F4 checklist). [F5](f5-browser-checklist.md): 57 of 57 on 22 December and again on 25 December; the upload
  progress display was verified on a throttled network on 25 December. Not tested (hardware): camera capture and
  a physical device. Printing is not an F5 check (decision 39).
- **Frontend changes:** none awaiting approval. The override reason (decision 18) and the CAPA union
  (decision 19) were approved and applied on 21 December 2026. The browser run found three faults in them,
  fixed in the same files (see frontend-integration.md); the frontend build passes after the fixes.
- **Team decisions still provisional:** PIN initial setup (12), configurable
  defaults (14), and the interpretations in decisions.md.
- **Not built, by decision:** NCR, CAPA, containment, disposition (F6, F7), notifications (F8), re-inspection,
  the recurring-defects dashboard panel (decision 17), F10 to F21.

## Known limitations

- Detail messages written by Crucible are in English; DRF's built-in messages follow Accept-Language. Error
  codes are stable and the frontend translates them.
- Docker Compose: the file is validated (`docker compose config`), but the image could not be pulled in the
  build environment (registry rate limit). The test suite ran on a local PostgreSQL 16.15 instead.
- The session inactivity period is an environment value (`SESSION_IDLE_SECONDS`), not an admin setting.
- Not built, by decision: NCR, CAPA, containment, disposition, notifications (F8), re-inspection.
- The interim sampling table is not checked cell by cell against a legible copy of MIL-STD-105E or
  ISO 2859-1 (see decisions.md). It only covers AQL 0.010 to 10, and two cells are left empty.
- The OpenAPI schema lists the F4 paths but not their body shapes (the views build the frontend's shapes
  directly). The shapes are fixed by docs/api.md and by the contract tests against the TypeScript interfaces.
- Switching rules (tightened and reduced inspection) are not implemented: severity is always NORMAL and
  `switchingHistory` is empty.
- The task priority is always NORMAL (no rule in the spec), and a task has no assignee until an inspection
  starts from it (no assignment screen in the frontend).
- F5: NCR, CAPA, containment and disposition are not built (`canInitiateNcr` is always false, there is no
  `/defects/{ref}/ncr` route, so it answers 404). `canCorrect` is always false: the spec has no defect
  correction flow.
- F5: a defect reported without a lot has no product, but the frontend type requires `product`; the API sends
  `{id: "", name: ""}` there.
- F5: rejecting a defect does not recompute recurrence flags already set on other defects.
- F5: photos are served by Django. Behind a production proxy, X-Accel-Redirect (or similar) should take over.
- F5: fixed by C1 (decision 35): the defect history is translated in en, fr and ar. `ATTACHMENT_PURGED` and
  `EXPORT` still have no label, but they are not shown in a defect's history.
- F4: the execution controls under 44 px on tablets (decision 38) were enlarged to 44 × 44 with approval on
  24 Dec 2026 (frontend only); the selectable unit map is taller as a result (approved trade-off).
- F4/F5 at 390 px (phone width, not an NF8 target): F4-16 (sampling-page overflow, stepper and breadcrumb), F5 D4
  and F5 D5 are accepted limitations for the current scope (decision 46). Fix A removed the request-ID overflow in
  the layouts tested (including 390 × 844 in ar and fr on the sampling page); the phone-width behaviour of F4-16 as
  a whole has not been fully verified. F4-16 stays an accepted limitation pending the optional phone smoke test.
- F4/F5: Arabic wording is provisional until a native speaker reviews it.
- The frontend folder is not under Git: its states are kept as hashed snapshots in the project folder (see
  "Acceptance status").
- **Interim sampling table not verified**: it must not be used for real production decisions; production mode
  refuses it.
- F9: `capa-status` returns NO_DATA with four null counts until F7; the frontend type (decision 19) now
  allows exactly that, and the contract test checks it.
- F5: evidence downloads are permission-checked and site-scoped but not written to the audit log (list exports
  are). Whether a photo download counts as an "export" under F11 is open for the team.
- F5: the administrator has no frontend path to evidence or the export (no defect pages); both are API-only
  until F11 report pages exist.
- F4: only the QM can decide against the proposal (decision 18, narrower than the spec's wording "the
  inspector"). In mock mode the review page never offers the choice, because the mock sends no `canOverride`.
- F9: lots have no shift, so the shift filter does not narrow held lots or the held-lot KPI. Accepted as a
  current-status count (decision 45); the tile says so.
- F9: line, product and shift filter options span every assigned site, also with one site selected (decision 44).
- F9: the recurring-defect list is API-only (decisions 17, 40); ppm and DPMO are deferred until their definitions
  and denominators are agreed (decision 41).
- F9: at 390 px a single long English or French Pareto category word is shortened with "…"; the full name is in
  the table view, the bar tooltip and the filtered defect list (accepted mobile limitation, 25 Dec 2026).
- F9: Arabic wording is provisional until a native speaker reviews it (FPY term, number and gender agreement,
  abbreviations, date punctuation, decimal preference).
- F9: the trend ranges (30 days, 12 weeks, 12 months) do not follow the dashboard period.
- F9: no historical KPI data is stored or seeded. A fresh database shows NO_DATA until inspections are signed.
- Lot history rows of other status changes show the code `STATUS_CHANGED`, and serial assignments show
  `SERIAL_ASSIGNED` in the inspection audit, because the frontend has no label for them (it shows the code).
