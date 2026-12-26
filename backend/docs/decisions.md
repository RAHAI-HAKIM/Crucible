# Decisions (approved 20 December 2026)

| # | Decision | Status | Where in the code |
|---|---|---|---|
| 1 | QM and inspector sign; supervisor records results but cannot sign | Approved | `accounts/permissions.py` `inspection.sign` |
| 2 | QM-only classification and rejection; NEW, CLASSIFIED, REJECTED | Approved | matrix `defect.triage`; statuses in Phase 4 |
| 3 | Option B: NOT_MEASURED blocks the proposal and the signature | Approved, done; confirmed as the default by decision 53 (open question) | `inspections/policies.py`; frontend `InspectionExecutionPage.tsx` |
| 4 | Interim MIL-STD-105E table for dev, tests and demos only; never for real production decisions; no bypass | Approved, enforced | `inspections/sampling.py` `table_permitted()` |
| 5 | FPY: a sampled unit counts as first pass when every result is PASS and no FAIL was ever recorded for it (revised 24 December 2026, see below). `formulaConfirmed` stays `false` | Definition approved by the project team; API flag unchanged | `analytics/metrics.py` `unit_rows()` |
| 6 | Automatic tasks for every-lot plans only; none until the due delay is set | Approved, done; refined by decision 47 | `inspections/tasks.py`; setting `inspections.task_due_delay_minutes` = null |
| 7 | No NCR now; F6 out of scope | Approved | `ncr.open` in the matrix, not advertised |
| 8 | One `/accounts` proxy line in vite.config.ts | Approved, done | frontend `vite.config.ts` line 18 |
| 9 | Docker Compose for PostgreSQL 16 | Approved | `docker-compose.yml` |
| 10 | QM releases a held lot with a reason; empty precondition list in v1 | Approved | `lots/services.py`, `lots/policies.py` |
| 11 | Two demo configurations | Approved | `seed/`, `seed_demo` |
| 12 | Administrator-set initial PINs | Provisional | admin user form, `seed_demo --pin` |
| 13 | Pareto by defect category, counting defect records | Approved | Phase 5 |
| 14 | Configurable defaults; no task due delay | Provisional | `core/settings_registry.py` |
| 15 | Re-inspection deferred; attempt 1 only | Superseded by 55 (26 Dec 2026) | `Inspection.attempt` |
| 16 | Limited future-proofing (14.2) without future functionality | Approved | `core/events.py`, `*/policies.py` |
| 17 | Recurring-defects endpoint now; dashboard panel deferred | Approved | Phase 5 |
| 18 | Only the QM may decide against the inspection proposal, with a mandatory reason; inspectors sign the proposal only; supervisors neither sign nor override (21 December 2026) | Approved | matrix `inspection.override`; `inspections/services.py` `_check_signable`; `allowedActions.canOverride`; frontend `InspectionReviewPage.tsx` |
| 19 | `CapaStatusResponse` is a union: NO_DATA with four null counts, otherwise four numbers (21 December 2026) | Approved | frontend `dashboard/types.ts`, `DashboardPage.tsx`, mock handler; `analytics/views.py` |
| 20 | Audit log site scope: an event with a site is visible to QM and auditor only for their assigned sites; an event without a site only to holders of `users.manage`; superuser unrestricted (21 December 2026) | Approved | `audit/admin.py` `AuditEventAdmin.get_queryset` |
| 21 | Administrators are deployment-wide: they manage users, roles and site assignments of every site and see the audit log of every site. No self-grant restriction; every role or site assignment change is audited as `USER_ACCESS_CHANGED` with before and after (21 December 2026) | Approved | `accounts/admin.py` `UserAdmin.save_related` |
| 22 | The auditor may open the inspection review page read-only; the frontend guards `/inspections/:id/review` with `inspection.view` and hides data-entry links without `canExecute`. Backend `inspection.sign` and `inspection.execute` unchanged (21 December 2026) | Approved | frontend `router.tsx`, `InspectionReviewPage.tsx` |
| 23 | Administrator export stays API-only in v1 (`GET /defects/export`); no export screen in this stage. The user-facing export entry is an open F11 integration item, so the export requirement is not complete (21 December 2026) | Approved | `defects/views.py` `DefectExportView` |
| 24 | The frontend takes its rights from `/auth/me` `allowedActions` (union of all roles); its own role table is only the mock-mode fallback (21 December 2026) | Approved | frontend `features/auth/AuthProvider.tsx`, `types.ts` |
| 25 | D6: the defect export writes one `EXPORT` audit event per site the export covered, all with the same `export_id` (also the event's `entity_id`). Each event carries only that site's row count, the filters and the export id; site-scoped visibility (decision 20) and deployment-wide administrators (21) unchanged (22 December 2026) | Approved; one detail provisional (below) | `defects/views.py` `_audit_export` |
| 26 | D4: `GET /defects/catalogue` (read-only master data) is open to `defect.view` **or** `defect.report`, so the auditor's inbox filters work. No report rights for the auditor; `/defects/inspection-context`, `POST /defects` and `POST /attachments` keep `defect.report` (22 December 2026) | Approved | `accounts/permissions.py` `HasAnyAction`; `defects/views.py` `CatalogueView` |
| 27 | D5: the dashboard site filter opens on "All assigned sites" and lists every assigned site (22 December 2026) | Approved | frontend `DashboardPage.tsx`, `ui.dash.allSites` |
| 28 | D2: the offline sync queue stayed per device in Stage 6.1.1 (open risk: replay under another user's session). **Superseded by decision 30 in Stage 6.2** (22 December 2026) | Superseded by 30 | frontend `lib/offline/syncQueue.ts` |
| 29 | D3: NCR initiation stays unavailable in mock mode too (decision 7): the mock sends `canInitiateNcr: false` and refuses `POST /defects/{ref}/ncr` (22 December 2026) | Approved | frontend `mocks/permissions.ts`, `mocks/handlers/defects.ts` |
| 30 | Q1, Q2, Q4, Q5: the offline queue is bound to its owner, and the backend checks the owner. Each queued write carries a server-signed owner token (`queueOwnerToken` from `/auth/me`, header `X-Crucible-Queue-Owner`); the backend refuses a token of another user (409 `queue_owner_mismatch`) or a forged one (409 `queue_owner_invalid`) before any domain write or idempotency record, and refuses any `Idempotency-Key` already committed by another user, even without the header. Each refusal writes a site-less `QUEUE_OWNER_MISMATCH` audit event (visible per decision 20). Items from the old v1 queue are owner-unknown: never sent, never discardable, kept. Other users see only a count (22 December 2026) | Approved; release scope superseded by decision 52 (25 Dec 2026) | `core/queue_owner.py`, `core/idempotency.py`; frontend `lib/offline/syncQueue.ts` |
| 31 | Q3: a minimal "Sign out" in the account menu calls `POST /auth/logout`; it stops synchronization first and keeps pending items. Not the F1 fast user switch (22 December 2026) | Approved | frontend `app/layout/AppShell.tsx` |
| 32 | Q8: `GET /inspections/schedule-filters` (lines and shifts only, `inspection.view`) feeds the schedule filters, so the auditor's filters work without `inspection.execute`. `start-context` is unchanged (22 December 2026) | Approved | `inspections/views.py` `ScheduleFiltersView` |
| 33 | Q7: the dashboard breadcrumb and heading show the filtered site's name, "All assigned sites" for a user with several sites, or the single site's name; never an id (22 December 2026) | Approved | frontend `DashboardPage.tsx` |
| 34 | Cross-tab user switch (Stage 6.2.3, Option A approved 22 December 2026): each tab publishes the user of its fresh `/auth/me` under `localStorage` `crucible.activeUser` (`''` after a sign-out the server confirmed, or a logout answered 401); a tab holding another user's state reloads on a different value. The session dialog re-checks `/auth/me` before restoring: same user keeps its input, another user reloads, 401 or no answer keeps the dialog. A signal only, not authentication; the backend stays authoritative | Approved | frontend `features/auth/AuthProvider.tsx`, `app/layout/SessionExpiredDialog.tsx`, `app/layout/AppShell.tsx` |

## Interpretations, not confirmed requirements

The rules below are readings of the spec made during the build. They are not confirmed business rules; each
stays here until the team confirms or changes it.

Phase 2 (for review):

- **Self-approval of a plan** (spec F3, "in a plant with only one, the administrator approves with a recorded
  reason"): the author may approve their own version only when no other user at that site has the approval
  right, and only with a reason. Otherwise a second authorised user must approve. **Superseded on 25 Dec 2026
  by decision 49** (role-based approval; the author may approve with a recorded reason).
- **Displayed role** for users with several roles: the first of QM, inspector, supervisor, auditor,
  administrator, action owner.
- **PIN format**: exactly 4 digits, because the frontend keypad sends 4 (an open integration question there).
- **Characteristic severity in the demo data** follows the default defect code's severity, or MAJOR.

Phase 3 (for review):

- **Interim sampling table** (also a fact, not only an interpretation): the table is **not verified**. It has
  **not been checked cell by cell against an authoritative copy** of MIL-STD-105E or ISO 2859-1, and must not
  be used for real production decisions. `sampling_tables/interim-mil-std-105e-v1.json` follows the published
  structure of MIL-STD-105E Table I and Table II-A (single sampling, normal); no legible copy could be read in
  the build environment. Only AQL 0.010 to 10 are included; two cells at the
  table edges (code letter A at AQL 10, R at AQL 0.015) are left empty and refused. Before any real use, a
  verified ISO 2859-1 table must be added as a new file with `verified: true` and its checksum in code.
- **Sample size at or above the lot size**: every unit is inspected and the table's Ac and Re are kept.
- **100 % rule**: Ac 0, Re 1 (any nonconforming unit rejects). **Fixed rule**: the plan must give an
  acceptance number; Re = Ac + 1.
- **Option B completeness**: a unit is complete only when every characteristic is PASS or FAIL. A unit with a
  FAIL and a missing result is still incomplete, so the recommendation waits for all results.
- **No result entry and no signing while the lot is held** (409 `lot_held`), for example after a critical
  defect.
- **One inspection per lot at a time**: while one stage is in progress, another stage is not eligible.
- **Task stages**: incoming plans apply to supplier lots, in-process and final plans to work-order lots.
- **Task shift**: the active shift that contains the due time; `{id: "", name: ""}` when none does.
- **Signers**: any QM or inspector of the site can sign, not only the inspection's own inspector.
- **Hold record**: "placed by" is the system on the signer's signature; "responsible" is the quality manager
  role (the role that releases), not a named person.

Phase 4 (for review):

- **Who triages**: only the quality manager (matrix `defect.triage`). Statuses used: NEW, CLASSIFIED,
  REJECTED. Reclassifying a CLASSIFIED defect is allowed; a REJECTED defect is read-only.
- **Critical at triage**: raising a defect to CRITICAL at triage also holds its lot, like a critical report.
  A lot that is already HELD or CLOSED keeps its state. `lotHeld` in the create answer is true only when this
  defect placed the hold.
- **"Possible recurrence" counter** counts defects marked POSSIBLE or CONFIRMED that are not rejected.
- **"Mine" preset** means "awaiting triage" (NEW), the QM's own queue.
- **Export rights** (changed 20 December 2026, chosen by you): export needs `defect.export` only, as spec §5.2
  says, so the administrator may export the defect list of their sites (audited) without the inbox or detail
  pages. The Phase 4 build also required `defect.view`, which denied the administrator a right the spec grants.
- **Clock skew**: a detection time up to 2 minutes in the future is accepted (device clocks drift).
- **Defect from an inspection**: only from a FAIL result, one defect per result, and the lot must be the
  inspection's lot. Linking writes `defectRef` on the result without changing its version.
- **Photo download rights** (corrected 21 December 2026 after your audit): the uploader while the photo is
  not linked; afterwards anyone with `defect.view` **or** `defect.export` on the defect's site. Spec §5.2
  "Export reports and evidence" gives the administrator evidence export, so the administrator may download
  linked photos of their assigned sites, but still has no inbox or detail access. Phase 4 required
  `defect.view` only, which wrongly refused the administrator. Downloads are not written to the audit log
  (exports of lists are); whether evidence downloads count as exports under F11 is open for the team.
- **Orphan uploads**: removed after 24 hours by default (`uploads.orphan_purge_hours`).

Phase 5 (for review):

- **Periods** (Africa/Algiers): today = midnight to now; yesterday = the previous calendar day; 7d and 30d =
  rolling; month = the 1st at midnight to now. The previous period is the window of equal length just before.
- **Units inspected** = units with results in signed inspections signed in the period. **Nonconforming** =
  a unit with any FAIL. **FPY** (decision 5, revised 24 Dec 2026): every result PASS and no FAIL ever recorded
  for the unit, including one later corrected. INSUFFICIENT_DATA below `analytics.insufficient_data_min_units` (30); the previous value and delta are
  null when the previous period is below it too.
- **Pareto category**: the QM's triage category when classified, otherwise the catalogue category of the
  defect code; rejected defects excluded; "other" categories last; no reference line unless set.
- **Inspections today**: started today; completed and in progress among them; planned = open tasks due today
  with no inspection yet.
- **Drill-downs**: count KPIs list the counted records (count equals the KPI); defect rate and FPY list the
  signed inspections in the base; NCR and CAPA KPIs list nothing. A row is linkable only when the user may
  open that page (an administrator sees the rows but no links).
- **Trend**: the last 30 days, 12 weeks (Monday start) or 12 months; `previousDefects` = the same bucket one
  series earlier; `defectRate` null for a bucket with no signed inspection.
- **Activity**: holds, releases (shown with the "disposition" kind, the closest one the frontend has),
  accepted inspections, reported defects, added evidence and approved plans, newest 12.
- **Attention**: held lots and critical defects that are not rejected, at most 50 each.
- **Action owner**: NO_DATA and empty lists until F7 gives them own actions.

Corrected after Phase 3 review (spec rule, not an interpretation): spec F4 lets the inspector "decide
otherwise with a recorded reason", and proposal item 12 approved an optional `overrideReason`. The first
Phase 3 build refused such a decision; it now accepts it when `overrideReason` is given (400
`errors.overrideReason: ["required"]` otherwise), stores the reason on the inspection and in the SIGNED audit
event, and shows it as the hold reason. The frontend keeps sending the proposed decision, so this path is
reachable only from the API for now.

Decision 18 (21 December 2026) narrows who may do this: **only the quality manager** (`inspection.override`).
Spec F4's wording names "the inspector"; the narrower rule is your decision, recorded here so the difference
from the spec text stays visible. Signing does not imply overriding: an inspector who sends the opposite
decision gets 403 `override_not_allowed`, checked before the PIN so no attempt is used; a QM without a reason
gets 400 `errors.overrideReason: ["required"]`. The SIGNED audit event keeps the final decision (`detail`),
the proposal, `overridden` and the reason, and the actor. The review page shows the choice only when the
server sends `allowedActions.canOverride: true`.

A sampling table counts as verified only when its file has `verified: true` **and** names who verified it and
when (`verifiedBy`, `verifiedAt`), and its checksum is listed in `sampling.py`.

**Decision 25, provisional detail (Stage 6.1.1).** D6 says "one event per exported site". The implementation
reads "exported site" as every site in the exporting user's scope, so a site whose rows were all filtered out
still gets its event with `rows: 0`: the export covered that site, and its QM and auditor can see that it was
queried. A user with no site at all gets one site-less event (`site` empty), which only `users.manage` holders
see (decision 20). If the team prefers events only for sites with at least one row, the change is one line in
`_audit_export`.

**Decision 25, Stage 6.2 (C).** The per-site `EXPORT` events of one export are now written in one database
transaction: either every event is stored or none is, and the export then fails with 500 instead of sending
an unaudited file. `export_id`, the per-site events, the counts and the zero-row events are unchanged.

**Decision 30, details and limits.**

- The token is `django.core.signing` over the user id, with its own salt. It names a user, not a session, and
  does not expire, so items stay sendable after the owner signs in again. It reveals only the owner's internal
  id. Changing it breaks the signature (`queue_owner_invalid`).
- Same-key requests are serialized with a PostgreSQL advisory lock inside the transaction, so a retried
  request has at most one committed effect even when two copies arrive together.
- Requests at sign-out (corrected in Stage 6.2.1; the Stage 6.2 text said every in-flight request is refused,
  which is not guaranteed). The session is checked once, when a request starts. A request that started before
  the logout is authenticated as its owner and may commit, once, as the owner. A request that starts after the
  logout gets 401 and writes nothing. Either way the resend of the same operation has no second effect, and no
  request runs under another user's identity. Sign out in the app waits up to 5 s for a replay already sent
  before it logs out. If a logout from another tab ends the session while the server is processing a request,
  the API answers 401 `session_ended` (Django's own answer would be a plain 400 after the write).
- Limit: a user who reads another user's pending values and types them in again submits them under their own
  name. That is ordinary manual entry, not a replay, and no technical check can tell them apart.
- Residual risk (Q5): the queue is in the browser's `localStorage`. Someone with technical access to the
  shared browser profile (developer tools, the profile files) can read other users' pending payloads. The
  application shows them only a count, but `localStorage` is not protected storage. Decision 30 prevents
  replay under another identity; it does not make the device storage confidential.
- Legacy items (Q2): items read from the old `crucible.syncQueue` key are copied as owner-unknown; the old key
  is left in place. They are never sent, retried or discarded by anyone, until a recovery process is defined.

**Idempotency retention (Stage 6.2 correction).** Idempotency records are kept indefinitely. There is no purge
job, on purpose: removing a record would let a late retry of the same key create a second effect.

**Decision 30, Stage 6.2.1 lifecycle corrections (22 December 2026).** No business rule or ownership rule changed.

- The queue owner is cleared by any 401. The `/auth/me` data that React Query keeps after a 401 no longer
  names the owner; only data loaded after the last 401 does. Before, an expired session left the old owner
  active, and the queue could send that owner's items under the next user's session, which only the server's
  owner check refused.
- No sync starts while a 401 is outstanding.
- Sign out stops the queue, waits up to 5 s for the request already sent, then calls the logout. If the wait
  runs out, the item stays on the device and is resent at its owner's next sign-in with the same key.
- A failed logout (offline, server error) leaves the user signed in: the app stays, says so, keeps every item and
  resumes the queue for the same user. A 401 from the logout (session already ended) goes to the login page.

**Decision 34, effect.** When a different user signs in, or the user signs out, in one tab of a browser, every
other open tab of the app reloads, and the previous user's unsaved form input there is discarded, so it is never
shown or submitted under the next user's session. Queued items stay on the device, bound to their owner
(decision 30). The same user signing in again elsewhere causes no reload, and closing the session dialog then
keeps the form input. A failed logout publishes nothing.

**Decision 35 (F5 corrections C1–C3, approved 22 Dec 2026).**

- *C1, history display.* The defect history shows translated event names, severities and recurrence values, and
  the master-data names of categories and process areas (localised by the server like everywhere else). The audit
  log is unchanged: stored codes and the `before`/`after` text stay as written. The detail response adds a
  `changes` list (field, before, after, labels) built from the stored values. New classification events also store
  `process_area_before` and `recurrence_before`; older events show only the new value for those two fields. New
  recurrence flags store `before = NOT_ASSESSED` (the rule only flags not-assessed defects).
- *C2, touch targets.* On touch screens, and in windows up to 1280 px wide, interactive controls on F5 screens and
  the shared header are at least 44 × 44 px. Boxed controls grow by a few pixels; breadcrumb links and sort
  headers get a larger hit area with no change to their look. Desktop with a mouse above 1280 px is unchanged. The
  floating "report defect" button gets space below the page content so it no longer covers the pager. The
  undersized F4 execution controls (unit buttons 21 px, stepper tabs 28 px) are a separate future issue.
- *C3, five actions.* The five-action target applies to reporting from a failed inspection and to routine
  reporting (user's interpretation). The report form remembers the line, station and shift of the user's last
  routine report, on this device, keyed by user id, with the user's current site. A remembered value is used only
  while the catalogue the server sends for the user still contains it, the station belongs to the line and the
  site is the same; otherwise the field starts empty. Another user never reads it; it survives sign-out for the
  same user. The server still validates every report. The review step is kept.
- *C3, first report (approved 22 Dec 2026).* When nothing is remembered, choosing the line defaults the shift to the
  one active at the detection time, from `GET /defects/shift-at` (the F4 shift-at-time rule, `shifts_at` in
  masterdata, now shared by F4 scheduling and F5). It is marked "Default", visible and editable before review. A
  default is set only when exactly one active shift of the line's site contains the time; otherwise the field
  stays empty and is required. Changing the detection time or the line recalculates a default, but never replaces a
  shift the reporter picked or one remembered from their last report. Offline, no default is set. Action counts:
  single applicable shift 5 (line, station, code, review, submit); no single shift 6 (the shift picked by hand);
  returning user 3; failed inspection result 4.
- *Clarification (NF5 Stage 1, approved 23 Dec 2026).* A shift remembered from the user's last report is only a
  hint ("Last used: …"): it is never selected automatically and never overrides the detection-time rule above. The
  selected shift stays visible and editable, and a shift the reporter picked by hand is never overwritten by a
  later lookup. This clarifies the rule above and does not change it.

**Decision 36 (approved 24 Dec 2026; NF5 Stage 2a contract).** Approved as reviewed at commit `ad8c891`. The reuse of
`GET /defects/shift-at` by F4 is not part of this approval and is not decided.

- *Sites.* The report catalogue (`GET /defects/catalogue`) lists `sites`: the user's assigned sites that are active.
  Its lines and shifts are those of these sites only, each with `siteId`; shifts also carry `startsAt` and `endsAt`
  (`HH:MM`, display only). The client never works out which shift covers a time.
- *Inactive sites.* A deactivated site's lines, stations and shifts are refused everywhere a report depends on them:
  the catalogue, both `shift-at` lookups (`line=` and `site=`) and `POST /defects`, even when the line itself is
  still active.
- *Shift lookup.* `GET /defects/shift-at` takes exactly one of `line` or `site` (both: 400 `site: conflict`;
  neither: 400 `site: required`); a site outside the user's active sites, like such a line, is 404. It answers
  `siteId`, `candidates` (the active shifts of that site covering the time, earliest start first) and `shiftId`
  (set only when there is exactly one candidate, decision 35). `candidates` is not the manual list: a manual choice
  is among every active shift of the line's site, also when `candidates` is empty. This endpoint is defined for the
  F5 report form (`defect.report`); its reuse by F4 is not decided.
- *Shift origin.* `POST /defects` accepts an optional `shiftOrigin` (`DEFAULT` or `MANUAL`, the client's own
  statement); any other supplied value, `null` included, is a field-level 400 `shiftOrigin: invalid_choice`. On an
  inspection-linked report a valid value is accepted and not recorded; the frontend does not send it there.
- *Inspection consistency.* An inspection-linked report must carry the inspection's line, station and shift (an
  inspection without a line: its station's line). A different value is refused with a field error `mismatch` on
  `lineId`, `station` or `shiftId`; nothing is substituted.
- *Audit.* `DEFECT_REPORTED` records `shift` once, in the creating transaction: `id` and `code` (server),
  `reported_origin` (client-reported, verbatim, `null` when absent and on inspection-linked reports),
  `derived_origin` (`INSPECTION` when the server verified the inspection relationship, else `null`) and
  `covering_at_receipt` (the site's active shifts containing the detection time under the schedule stored when the
  request was processed, not the schedule at detection; each entry `{id, code, starts_at, ends_at}`, times
  site-local `HH:MM:SS`). It is read with the defect's `detected_at`, written once with the defect. An idempotent
  replay writes nothing. Nothing is recorded about the request coming from the offline queue, and nothing about
  later schedule changes (those are in the master-data audit events).
- *Related decisions.* The offline queue's owner binding is decision 30, sign-out decision 31, the cross-tab
  session protection decision 34 (decision 2 is the classification decision); none of them changes.
- *Later stages, not part of this decision.* The frontend use of these fields (Stage 2b), the station-and-shift grid
  (Stage 3), the "needs correction" state for refused queued reports (Stage 4, approved in principle) and opening the
  app offline from a fresh session (unsupported for now; a separate future stage).

**Decision 5, revised (approved by the project team on 24 Dec 2026; F9 first-pass yield).** Replaces the strict
rule ("any correction disqualifies"), which counted every data-entry correction as a lost first pass.

- *Formula.* FPY = sampled units counted as first pass ÷ units inspected, over inspections signed in the period
  (status COMPLETED, dated by their signature). Unsigned, incomplete and cancelled inspections stay excluded.
- *First pass.* Every final result of the unit is PASS and no FAIL was ever recorded for it: a result corrected
  from FAIL (`ResultCorrection.previous_data.result = FAIL`) disqualifies the unit, even when it ends PASS.
- *Still first pass.* A PASS corrected to another PASS value; NOT_MEASURED later measured PASS (NOT_MEASURED is
  not a failure; a signed inspection never keeps a NOT_MEASURED result, decision 3).
- *Limitations.* This is an inspection indicator built from recorded results. Crucible does not record physical
  rework (disposition is F6, not built) and has no re-inspection (decision 15), so FPY does not measure rework:
  a FAIL corrected to PASS is treated as a lost first pass whether it was an entry error or a part reworked and
  measured again. A unit is a sample position, not a manufactured product: the same part may be sampled at
  several stages (incoming, in-process, final) and then counts once per stage. Stages are pooled.
- *Status.* The definition is approved by the project team; it is not a customer-confirmed requirement. The API's
  `definition.formulaConfirmed` stays `false` for FPY as for every KPI (it is one constant in `metrics.py`
  `_base()`), so the dashboard still shows "Formula to be confirmed". Marking FPY alone as confirmed is a
  separate step, not taken here.
- *Basis text.* `analytics/texts.py` `basis_fpy` (fr, en, ar) states the rule and these limitations.

**Decision 37 (approved 24 Dec 2026; F5, six-action first report).** When no unique applicable shift can be
determined for a routine report (no active shift or several active shifts cover the detection time, decision 35),
the six-action path (the shift picked by hand) is an accepted exception to the NF5 five-action target, not an
implementation defect. It is an intentional usability trade-off: a shift is never guessed. The five-action target
stays the normal target where exactly one applicable shift exists. A five-action workflow is not forced where it
would make the process less clear or less reliable. Decisions 35 and 36 are unchanged.

**Decision 38 (approved 24 Dec 2026; F4, tablet touch targets).** The touch-target rule of decision 35 (C2) stays
in force with its full scope: on touch screens, and in windows up to 1280 px wide, interactive controls on F5
screens and the shared header are at least 44 × 44 px. Decision 38 narrows nothing in it. In addition, the two
undersized F4 execution controls, the unit buttons (21 px) and the stepper tabs (28 px), are specifically required
to have a touch target of at least 44 × 44 CSS pixels, in the same conditions as C2 (touch screens, and windows up
to 1280 px wide), which include tablets (NF5). Their visual design and behaviour are preserved as far as possible,
and desktop mouse layouts are not changed unless necessary. This is an approved design requirement. It is not
implemented, and this decision does not authorize the implementation, which needs its own approval. For these two
controls it replaces "a separate future issue" in C2.

*Implementation status note (added 25 Dec 2026; the approved wording above is unchanged).* The two controls were
implemented with the owner's separate approval on 24 Dec 2026 (23:00 UTC): unit buttons and stepper tabs are at least
44 × 44 CSS px on touch screens and in windows up to 1280 px, and the selectable unit map uses fewer, larger columns
(approved trade-off). Browser verification on 24 Dec passed 144 of 144 checks (record: `reports/f4-touch-targets/APPROVAL.md`).
Verification on a physical tablet is still pending.

**Decision 39 (approved 24 Dec 2026; F5, printing).** Printing is removed from the F5 device-acceptance checks.
F5 covers defect reporting and defect management; printing is not an F5 requirement. Printing and PDF or report
output belong to F11 (not built). No printing or PDF function is implemented under F5. The F5 export (CSV,
decision 25) is not affected.

**Decisions 40 to 45 (approved by the project owner on 25 Dec 2026; F9 final acceptance review).** Recorded from
`reports/f9-final-acceptance/REVIEW.md`. None of them changes a KPI definition, a calculation, FPY, a permission,
an API contract or site filtering.

- **40, recurring-defect panel deferred (confirms decision 17).** The spec F9 recurring-defect list is served by
  `GET /metrics/recurring-defects` (rule and thresholds as in the spec, configurable). That endpoint is sufficient
  for the agreed F9 scope. The dashboard panel is not built now.
- **41, ppm and DPMO deferred.** Spec §6.5 and the blueprint list ppm and DPMO among the quality indicators. Both
  are deferred. Their definitions and denominators (for DPMO, what counts as an opportunity; blueprint TBD-11)
  must be agreed before implementation. No formula is assumed, and nothing is added to the API or the dashboard.
- **42, RTL charts mirror (F9 design rule).** In right-to-left languages every F9 chart is mirrored: time runs
  from right to left in the trend and rate charts and the hero sparkline, the largest Pareto bar is on the right,
  and value axes sit on the right. The current, consistent implementation is the rule (frontend `Figures.tsx`,
  `Charts.tsx`).
- **43, no internal API paths in user-facing content.** KPI definition popovers and the dashboard hero no longer
  show `/metrics/...` paths, as text or as tooltips. The API still sends `definition.endpoint` (contract
  unchanged); the frontend does not display it.
- **44, filter options span all assigned sites (consistent with decision 27).** The line, product and shift lists
  offer the options of every site assigned to the user, also while one site is selected. A line of another site
  gives an empty, honest result. Narrowing the options by site would need a contract change and is not planned.
- **45, held-lot count is a current-status count.** The held-lot KPI counts lots on hold now. Lots have no shift,
  and the count does not follow the period. This is accepted on condition that the scope is visible: the tile
  reads "Current status · all shifts" ("État actuel · toutes équipes"; Arabic provisional).

**Decision 46 (approved by the project owner on 25 Dec 2026; F4/F5, phone width 390 px).** The three 390 px
phone-width items found in the F4/F5 acceptance-gap review (`reports/f4-f5-acceptance-gap/REVIEW.md`) are not fixed
at this stage. They are recorded as accepted limitations for the current F4/F5 scope, provided the specified tablet
and desktop layouts pass. They are not acceptance blockers. The three items, and only these, are:
- **F4-16:** sideways overflow of the F4 sampling page at 390 px (stepper and breadcrumb);
- **F5 D4:** tolerance text wrapping at 390 px;
- **F5 D5:** cramped defect history at 390 px.

This decision does not state that phone-width issues are fixed, and it does not make phones an acceptance target
(NF8 names tablets and desktops). Phone width is checked only by the optional phone smoke test. Status of the
condition: the tablet (1024 × 768) and desktop (1366 × 900) layouts passed the F4/F5 browser refresh on frontend
`2853488a…` (`reports/f4-f5-refresh-2853488a/REPORT.md`). Physical-tablet verification is still pending.

## Replacement candidate (25 December 2026): team leader's answers and decisions 47 to 53

Source: the team leader's answers relayed by the project owner on 25 Dec 2026, and the two comparison reports
(`/mnt/project-files/crucible/reports/data-model-comparison-044c5f9-vs-f628939/`,
`/mnt/project-files/crucible/reports/f4-api-requirements-comparison-044c5f9-vs-62d8c70/`). Branch
`feat/replacement-candidate`. "Adopted from the team" means the team backend (`RAHAI-HAKIM/crucible` `main`
`044c5f9`) had the capability; its code was not copied.

| # | Decision | Status | Where in the code |
|---|---|---|---|
| 47 | One stored inspection task per tracking operation; fresh-install schedule is visible and configurable | Implemented (leader answer 2) | `inspections/tasks.py`, `inspections/services.py` `create_inspection`, `inspections/checks.py`, command `configure_task_schedule` |
| 48 | Multi-stage lot life cycle: ACCEPTED only after the last applicable stage | Implemented (team life cycle) | `inspections/services.py` `remaining_stages`, `sign_inspection` |
| 49 | Role-based plan approval, self-review allowed with a recorded reason; PlanReview history; return to draft with a comment | Implemented (leader answer 3; supersedes the Phase 2 self-approval interpretation) | `plans/models.py` `PlanReview`, `plans/services.py`, `plans/admin.py` |
| 50 | Characteristic code unique within a plan version; lot codes stay globally unique | Implemented / confirmed (leader answer 1) | `plans/models.py` `char_version_code_uniq`; `lots/models.py` (unchanged) |
| 51 | User life cycle: forced password change after an administrator sets a password; anonymisation of a departed user. Django Groups and an `is_staff` column not adopted | Implemented (leader answer 7 assessed) | `accounts/models.py`, `accounts/middleware.py`, `accounts/views.py` `PasswordChangeView`, `accounts/services.py`, command `anonymise_user` |
| 52 | No offline support in the current release: supersedes the release scope of decisions 28 to 31; code retained, queue off in live builds | Implemented (leader answer 6) | frontend `lib/api/config.ts` `OFFLINE_QUEUE_ENABLED`, `useInspectionQueries.ts`, `useDefectQueries.ts`, `app/navigation.ts` |
| 53 | NOT_MEASURED keeps blocking the proposal and signing (decision 3) until the leader decides | Unchanged; open question (leader answer 4) | `inspections/policies.py` |

QM-only override (leader answer 5) is decision 18, unchanged. Inspection signing (decisions 1 and 18) is a
separate right from plan approval; decision 49 does not change who signs or overrides an inspection.

- **47, tasks per tracking operation.** A *tracking operation* is one inspection obligation of one lot at one
  stage, raised by an approved plan's frequency trigger. Today only EVERY_LOT plans raise tasks (decision 6),
  so the operation is identified by `trigger_key = EVERY_LOT:<lot id>:<stage>` (unique column), and at most one
  task per lot and stage is open (`task_one_open_per_lot_stage`). Life cycle: PENDING → (ASSIGNED) → IN_PROGRESS
  when an inspection starts → COMPLETED when it is signed; CANCELLED is never listed; OVERDUE is computed for
  PENDING and ASSIGNED after `due_at`. New: an inspection started from the start page (no `taskId`) takes over
  the open task of the same lot and stage, so no orphaned second entry stays in the schedule; and no task is
  created afterwards for a lot and stage that already has an inspection. Fresh installation: the due delay still
  has no default (decisions 6 and 14; it is the plant's value), but the empty state is no longer silent: Django
  check `crucible.W001` warns on every `migrate`, `runserver` and `check`, and
  `python manage.py configure_task_schedule --due-delay-minutes <n>` sets it (audited) and creates the missing
  tasks. Interpretation recorded: "tracking operation" was read as lot × stage; if the leader meant a routing
  step or station, a new trigger type is needed.
- **48, multi-stage life cycle.** After an accepted signature, the lot goes back to AWAITING while another
  applicable stage (incoming for supplier lots; in-process and final for work-order lots) has an approved plan
  and no accepted inspection; it becomes ACCEPTED only after the last one, in any order. The inspection audit
  shows `STATUS_CHANGED` with the remaining stages instead of `LOT_ACCEPTED`. A rejection still holds the lot at
  any stage. Consequence for the dashboard and lot pages: a lot between stages reads "Awaiting inspection",
  never "Accepted". Data: lots accepted before this change keep their status (no data migration; the rule
  applies to new signatures).
- **49, role-based approval and review history.** Any user whose role holds `plan.approve` (administrator,
  quality manager; spec §5.2) on the plan's site may approve a submitted version, including its author. A
  self-approval still needs a recorded reason (spec F3 and §5.2 record the single-approver case; keeping the
  reason costs one field and keeps the audit honest). Every approval and every return to draft is a
  `PlanReview` row (reviewer, outcome APPROVED or REJECTED, comment, `self_review`, time), append-only, with a
  database rule that a return to draft and a self-review have a comment. Return to draft
  (`reject_version`, admin action "Return to draft") needs a comment and clears `override_reason`. Migration
  `plans/0003_backfill_plan_reviews` writes one APPROVED review for each version approved before. Superseded:
  the Phase 2 interpretation "the author may approve only when no other user at that site has the approval
  right". Spec deviation, made visible: spec §5.2 says "Approve inspection plans (not the author)"; the leader's
  answer allows the author when the role permits, with the reason recorded.
- **50, uniqueness rules.** Lot codes remain unique across all sites (already the rebuilt rule; the team
  backend's per-site rule is not adopted). Checked on the five local databases: no duplicate lot codes and no
  duplicate characteristic codes within a version. New constraint `char_version_code_uniq` (plan version, code),
  adopted from the team backend, so an audit line such as "Unit 01 · C-01" names one characteristic.
- **51, user life cycle; Groups.** Adopted from the team backend and the blueprint (F1, F18):
  `must_change_password` (set automatically when an administrator sets another user's password; the user is
  sent to `/accounts/password/` at the next sign-in; until then API calls answer 401 `password_change_required`,
  which the frontend shows as "session expired" and which leads back through the login page to the password
  page) and `anonymised_at` with `anonymise_user <work_id> --yes` (irreversible; clears name, e-mail, phone, badge,
  PIN, password, roles and sites, replaces the work ID with a neutral token, deactivates; the row stays so
  records keep their references; the append-only audit keeps the actor label written at the time, a known
  limit). Not adopted: an `is_staff` column (admin access is derived from the role matrix, so it cannot drift)
  and Django Groups. Groups would replace the six fixed roles of spec §5 with editable groups, but Django
  permissions are per model and per action (add, change, view, delete); they cannot express `inspection.sign`,
  `inspection.override` or site scope, so the matrix and the site checks would stay and Groups would add a
  second place to keep in sync. No time is saved. Revisit if roles become customer-configurable.
- **52, offline out of the release.** Supersedes the release scope of decisions 28 (already superseded) and
  30, and the offline parts of 31 (sign-out stops synchronisation first) and 34 and of the Stage 6.x work: they stay as recorded history and as retained,
  tested code, but offline capture is not a feature of the current release. Live builds no longer queue a write
  made without a connection: the save fails visibly (network error) and nothing is presented as kept. The sync
  centre leaves the menu but its route stays, so items already queued on a device before this change can still
  be retried or discarded. Mock mode keeps the queue for demonstrations (`VITE_OFFLINE_QUEUE=off` turns it off
  there too; `=on` turns it back on in live builds). Kept on the server because they protect online use as well:
  `Idempotency-Key` replay (a retried request after a timeout returns the first answer instead of a conflict) and
  the queue-owner check (it only refuses a token of another user). Not removed now: removing the queue touches
  F4 and F5 pages that passed browser verification, for no safety gain while it is off; removal can be decided
  with F15. Consequence: an inspector who loses the network must wait and re-enter the value.
- **53, NOT_MEASURED (open).** The leader is considering allowing it or making it configurable. Until a rule is
  decided, decision 3 stays: a NOT_MEASURED result keeps its unit incomplete and blocks the proposal and the
  signature. A safe configurable design, not implemented: a setting `inspections.not_measured_policy` with
  `BLOCK` as the default and one exception value under which only a quality manager may sign an inspection that
  still contains NOT_MEASURED results, with a mandatory reason stored on the inspection and in the SIGNED audit
  event, the unit counted as not conforming or excluded by a stated rule, and the report showing the unmeasured
  characteristics. The open points are which of those two counting rules applies and who may set the policy.

## Follow-up F4 corrections (approved by the project owner on 25 December 2026): decision 54

Source: field gap analysis for F4, F5 and F9. No migration, no NCR and no CAPA.

- **54, F4 corrections for real lots.**
  - *Ready for inspection.* The lot administration has the action "Mark ready for inspection": it moves a lot from
    IN_PRODUCTION to AWAITING only (`lots/services.py` `mark_ready_for_inspection`), with the lot event and audit.
    Before, only the demo seeder could do it, so lots created in the administration could not be inspected.
  - *Amends decision 48.* A signed stage counts as done whatever its outcome (`remaining_stages`). A lot rejected at
    one stage, released by a quality manager with a reason, and accepted at its last stage becomes ACCEPTED instead of
    staying AWAITING for a stage that has not been re-inspected. A rejection still holds the lot. The rule applies to
    new signatures; lots already stuck are not repaired.
  - *Lot codes.* A new or changed lot code cannot contain "/", because the code is one segment of the lot addresses.
    A lot that already has one stays editable, and work-order codes keep the slash.
  - *Display.* "Table not verified" is shown only for plans that use a sampling table; the screens show a dash for the
    AQL, level, code letter, edition and table that a fixed or 100 % plan does not have.

## Merge-readiness decisions (confirmed by the project owner on 26 December 2026): decision 55

- **55, re-inspection enabled after rejection and QM release (supersedes decision 15).**
  - Once a `REJECTED` inspection's lot is released by a quality manager (`RELEASED`), or otherwise no longer `HELD`,
    `CLOSED`, or `IN_PRODUCTION` (and has no `IN_PROGRESS` inspection), a new inspection can be started at that same
    stage.
  - `create_inspection()` assigns `attempt = max(existing attempt) + 1` under the lot row lock and records the attempt
    number in the `INSPECTION_CREATED` audit event when `attempt > 1`. Existing completed records stay untouched.
  - Already-`ACCEPTED` stages still return `ALREADY_INSPECTED`, and `HELD` lots still block starting, saving results,
    and signing until a quality manager releases the lot with a reason.
  - Confirmed at the same review: role-based plan approval with recorded self-review reason (decision 49), the interim
    MIL-STD-105E sampling table for dev/demo only with `prod` still refusing it (decision 4), QM-only proposal
    override (decision 18), and adoption of the new frontend design (`crucible.css`, replacing `crucible-theme.css`).
