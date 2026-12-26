# API conventions (v1)

Base path `/api/v1/`. JSON in camelCase. The OpenAPI 3 schema is generated at `/api/schema/`.

## Authentication

- Django session cookie (HttpOnly, SameSite=Lax, Secure in production) and the `csrftoken` cookie, returned as
  `X-CSRFToken` on every write.
- Sign in at `/accounts/login/` (server-rendered page: work ID, password, `next`). `next` must be a local path.
- `POST /api/v1/auth/logout` → 204 (401 when the session had already ended). `GET /api/v1/auth/csrf` → 204 and sets the cookie.
- Sessions expire after `SESSION_IDLE_SECONDS` of inactivity (default 8 h, decision 14).
- Lockout after 5 failed logins for 15 minutes (settings `auth.login_max_failures`, `auth.login_lock_minutes`).

## GET /api/v1/auth/me

Frontend type `SessionUser` (`src/features/auth/types.ts`) plus two additive fields:

```json
{
  "id": "uuid", "name": "Samir Benali", "workId": "QI-0417", "role": "QUALITY_INSPECTOR", "initials": "SB",
  "site": {"id": "uuid", "name": "Usine d’Oran · DZ-ORN"},
  "siteScope": [{"id": "uuid", "name": "Usine d’Oran · DZ-ORN"}],
  "roles": ["QUALITY_INSPECTOR"],
  "allowedActions": ["dashboard.view", "defect.report", "defect.view", "inspection.execute", "inspection.sign",
                     "inspection.view", "lot.view"],
  "queueOwnerToken": "signed token"
}
```

`queueOwnerToken` (Stage 6.2, decision 30) is a server-signed token naming this user. The frontend stores it
with each offline write and sends it back as `X-Crucible-Queue-Owner` when the write is replayed.

`role` is the first of the user's roles in the order QM, inspector, supervisor, auditor, administrator,
action owner; permissions are always checked against all roles. The frontend takes its rights from
`allowedActions` (decision 24), so this list decides what each role sees. Labels follow `Accept-Language` (fr, ar, en).
A user with no site or no role gets 400 `no_site_assigned` / `no_role_assigned`.

## Errors

```json
{"code": "validation_error", "detail": "Some fields are not valid.", "errors": {"quantity": ["min_value"]}}
```

| Status | Codes |
|---|---|
| 400 | `validation_error` (with `errors`), `no_site_assigned`, `no_role_assigned`, `invalid_version` |
| 401 | `not_authenticated` (session missing or expired), `session_ended` (the session was ended by a logout while this request was processed; its write may have committed, so resend with the same `Idempotency-Key` after signing in) |
| 403 | `permission_denied`, `csrf_failed` |
| 404 | `not_found` (also for records in a site the user cannot see) |
| 409 | `version_conflict` (+ `currentVersion`), `idempotency_mismatch`, `queue_owner_mismatch`, `queue_owner_invalid`, `not_held`, `invalid_lot_transition`, ... |
| 422 | `pin_invalid` (+ `attemptsRemaining`, `locked: false`), `pin_not_set` |
| 423 | `pin_locked` (+ `attemptsRemaining: 0`, `locked: true`, `lockedUntil`) |
| 428 | `version_required` |
| 500 | `server_error` (+ `requestId`) |

Every response carries `X-Request-ID` (the client's value if it sent a safe one).

## Lists

`{count, page, pageSize, results}` plus `counts` or `summary` where a page reads them. `?page=`, `?pageSize=`
(default 10, max 100).

## Writes

- Concurrency: `If-Match: "<version>"` (also `W/"<v>"`) or `expectedVersion` in the body. Mismatch → 409
  `version_conflict` with `currentVersion`; missing → 428 `version_required`.
- Idempotency: `Idempotency-Key: <client key>` on POST/PUT. Same key and body → the first response again
  (header `Idempotent-Replayed: true`); same key, other body → 409 `idempotency_mismatch`. Failed requests
  are not stored, so they can be retried with the same key. Records are kept indefinitely (no purge job, so a
  late retry can never create a second effect). Requests with the same key are serialized.
- Queue owner (decision 30): an `Idempotency-Key` already committed by another user → 409
  `queue_owner_mismatch`. `X-Crucible-Queue-Owner` (optional; sent by the offline queue): a token of another
  user → 409 `queue_owner_mismatch`, a token that does not verify → 409 `queue_owner_invalid`. These checks run
  before any write or idempotency record, and each refusal writes a site-less `QUEUE_OWNER_MISMATCH` audit
  event.

## F4 endpoints (Phase 3)

Shapes follow `src/features/inspections/types.ts` and `src/features/lots/types.ts` exactly
(`tests/contract/test_f4_contract.py`). Ids on the wire: inspection and task ids are their references
(`INS-2026-0001`, `TSK-2026-0001`); `product.id` is the product code; `plan.id` and `planId` are the plan
code; line, shift, site and characteristic ids are UUIDs; a work order id is its code.

| Method and path | Right | Notes |
|---|---|---|
| GET `/inspection-tasks` | inspection.view | filters `status` (incl. OVERDUE), `line`, `priority`, `shift`, `mine`, `q`; `all` = no filter; `ordering` dueAt, priority, status, lot (prefix `-`); `counts` per status |
| GET `/inspection-tasks/{id}` | inspection.view | CANCELLED tasks answer 404 |
| GET `/inspections/start-context` | inspection.execute | lines, shifts, stages, open work orders, station codes per line id |
| GET `/inspections/schedule-filters` | inspection.view | Stage 6.2: `{lines, shifts}` only (the active lines and shifts of the user's sites, same options as start-context), for the schedule filters (decision 32) |
| GET `/lots?workOrder=` | lot.view | plain array of LotOption |
| GET `/lots/{code}/eligibility?stage=` | lot.view | reasons LOT_HELD, LOT_CLOSED, LOT_NOT_COMPLETE, IN_PROGRESS, ALREADY_INSPECTED (for `ACCEPTED` stages; `REJECTED` stages are re-inspectable once the lot is no longer held, decision 55), NO_APPROVED_PLAN |
| POST `/inspections` | inspection.execute | Idempotency-Key supported; 201 `{id}`; 409 `duplicate_inspection` (+`inspectionId`), `lot_held`, `lot_closed`, `lot_not_complete`, `no_approved_plan`, `plan_version_changed` (+`planId`, `currentVersion`), `task_mismatch`, `sampling_table_unverified`, `sampling_*` |
| GET `/inspections/{id}` | inspection.view | `allowedActions.canExecute/canSign` false once signed or while the lot is held |
| GET `/inspections/{id}/results` | inspection.view | an empty entry has `version: 0` |
| PUT `/inspections/{id}/results` | inspection.execute | `expectedVersion` = the entry's version (428 if missing); 409 `already_recorded` without `correctionReason`, `inspection_signed`, `lot_held`, `version_conflict`; 400 `errors.value: ["max_decimals:N"]` |
| POST `/inspections/{id}/units/{n}/serial` | inspection.execute | 409 `duplicate_serial` (+`unit`) |
| GET `/inspections/{id}/recommendation` | inspection.view | NOT_AVAILABLE while any unit has a missing or NOT_MEASURED result |
| POST `/inspections/{id}/sign` | inspection.sign | `expectedVersion` = the inspection's version; 409 `incomplete`, `inspection_signed`; a decision that differs from the proposal needs the `inspection.override` right (QM only, decision 18; else 403 `override_not_allowed`, before the PIN check) and `overrideReason` (else 400 `errors.overrideReason: ["required"]`), `lot_held`; 422 `pin_invalid`; 423 `pin_locked`. No Idempotency-Key (the PIN check commits on its own). |
| GET `/inspections/{id}/audit` | inspection.view | newest first |
| GET `/lots/held` | lot.view | |
| GET `/lots/{code}` | lot.view | containment empty and ncrRef null in v1; relatedDefects from F5 |
| POST `/lots/{code}/release` | lot.release | reason required; If-Match or expectedVersion |

Additive keys (the frontend ignores them): `sampling.tableId`, `sampling.tableVerified`,
`sampling.tableChecksum`, and `plan.samplingRule` in the eligibility answer. Additive request field:
`overrideReason` on sign (now in the frontend's `SignPayload`). `allowedActions.canOverride` on an inspection (optional in the frontend type; true only for a QM who can sign).

## F5 endpoints (Phase 4)

Shapes follow `src/features/defects/types.ts` exactly (`tests/contract/test_f5_contract.py`). A defect id on
the wire is its reference (`DEF-2026-0001`); category, line, shift, zone and attachment ids are UUIDs.

| Method and path | Right | Notes |
|---|---|---|
| POST `/attachments` | defect.report | multipart `file`; 201 `{id}`; 400 `errors.file`: `required`, `size`, `type` (content checked, not the name) |
| GET `/attachments/{id}/download` | uploader (unlinked); defect.view or defect.export on the defect's site (linked) | `Content-Disposition: attachment`, `nosniff`, sandbox CSP; 404 when not allowed |
| GET `/defects` | defect.view | `preset` all, mine (awaiting triage), critical, held, inspection, routine, recurrence; filters `severity`, `status`, `source`, `category`, `line`, `shift`, `period` (24h, 7d, 30d), `lot`, `q`; `ordering` detectedAt, ref, severity, status, lot, quantity (prefix `-`); `summary` counters |
| POST `/defects` | defect.report | Idempotency-Key supported; 201 `{reference, status, createdAt, lotHeld}`; 400 codes `required`, `invalid_choice`, `not_found`, `future`, `max5`, `not_failed`, `already_logged`, `mismatch`. NF5 Stage 2a: the line must be on an active site of the user (`lineId: invalid_choice`); optional `shiftOrigin` `DEFAULT` \| `MANUAL`, any other supplied value (`null` included) 400 `shiftOrigin: invalid_choice`, accepted but not recorded on inspection-linked reports; an inspection-linked report must carry the inspection's line, station and shift, else `lineId`/`station`/`shiftId: mismatch`; `DEFECT_REPORTED.new_values.shift` (below) |
| GET `/defects/export` | defect.export (administrator included, spec §5.2) | same filters; `{filename, content}` with a UTF-8 BOM; audited as one EXPORT event per site in the user's scope, `new_values` `{export_id, filters, rows}` with that site's rows only, `entity_id` = `export_id` (decision 25) |
| GET `/defects/catalogue` | defect.view or defect.report (decision 26) | codes, categories, `sites` (the user's **active** assigned sites, `{id, name}`), lines `{id, name, siteId}` and shifts `{id, name, siteId, startsAt, endsAt}` of those sites only (`startsAt`/`endsAt` `HH:MM`, display only; `endsAt` < `startsAt` crosses midnight), stations per line id, part zones, policy (NF5 Stage 2a) |
| GET `/defects/shift-at` | defect.report | decision 35, NF5 Stage 2a: exactly one of `line` (UUID, an active line of the user's active sites) or `site` (UUID, an active site of the user); otherwise 404 (an unknown, foreign or inactive one), 400 `site: conflict` (both) or 400 `site: required` (neither); `at` ISO date-time, else 400 `at: invalid` → `{siteId, shiftId, candidates}`: `candidates` = the active shifts of that site containing the time (the F4 shift-at-time rule), earliest start first; `shiftId` only when there is exactly one. `candidates` is not the manual list (all active shifts of the site, from the catalogue). Defined for the F5 report form; F4 reuse not reviewed |
| GET `/defects/inspection-context?inspection=&unit=&characteristic=` | defect.report | `proposedCode` from the characteristic's default defect code |
| GET `/defects/{ref}` | defect.view | `allowedActions` per record; `canInitiateNcr` and `canCorrect` always false |
| POST `/defects/{ref}/triage` | defect.triage | If-Match or `expectedVersion`; 409 `version_conflict`, `defect_rejected` |
| POST `/defects/{ref}/reject` | defect.triage | reason required; only from NEW (409 `invalid_defect_status`) |
| POST `/defects/{ref}/attachments` | defect.report | `{attachmentIds}`; at most 5 photos per defect (400 `errors.attachments: ["max5"]`) |

**NF5 Stage 2a (decision 36, approved 24 Dec 2026).** `DEFECT_REPORTED.new_values.shift`, written once when the defect is
created (an idempotent replay writes nothing): `{id, code, reported_origin, derived_origin, covering_at_receipt}`.
`id`, `code`, `derived_origin` and `covering_at_receipt` are server-derived; `reported_origin` is the client's
`shiftOrigin`, verbatim (`null` when absent and always on inspection-linked reports). `derived_origin` is
`INSPECTION` when the server verified the report comes from a failed result of that inspection with its line,
station and shift. `covering_at_receipt` lists the site's active shifts containing `detectedAt` under the schedule
stored when the request was processed (not the schedule at detection), earliest start first, each as a snapshot
`{id, code, starts_at, ends_at}` (site-local `HH:MM:SS`; an end before the start crosses midnight). It is read with
the defect's `detected_at`, which is written once at creation and not changed by any endpoint. Effective origin, for
readers: `derived_origin` if not null, else `reported_origin`.

Contract check (NF5 Stage 2b, checkpoint 2b-1). The Stage 2a fields are in the frontend types
(`src/features/defects/types.ts`: `DefectCatalogue.sites`, `CatalogueLine.siteId`,
`CatalogueShift.siteId/startsAt/endsAt`, `ShiftAtTime.siteId/candidates`, optional `CreateDefectPayload.shiftOrigin`
of type `ShiftOrigin`). The temporary
Stage 2a exceptions in `tests/contract/test_f5_contract.py` were removed: catalogue, shift-at and payload are checked
strictly against those types, plus value rules a type cannot express (UUIDs, `HH:MM`, sites that exist, `shiftId`
only with exactly one candidate, `ShiftOrigin` equal to the values `report_defect` accepts).

There is no `/defects/{ref}/ncr` route (NCR is deferred).

## F9 endpoints (Phase 5)

Shapes follow `src/features/dashboard/types.ts` (`tests/contract/test_f9_contract.py`). Every endpoint needs
`dashboard.view` and is scoped to the user's sites. Filters: `site`, `line`, `shift` (UUIDs), `product`
(product code), `period` (today, yesterday, 7d, 30d, month; default 7d); `all` or empty = no filter;
400 `errors.<filter>` `invalid` / `invalid_choice` otherwise.

| Method and path | Notes |
|---|---|
| GET `/metrics/filter-options` | the user's sites, their lines, shifts and products; `defaultSite` |
| GET `/metrics/kpis` | seven KPIs in the frontend's order; `formulaConfirmed` false for all |
| GET `/metrics/kpis/{kpi}/records` | drill-down; 404 for an unknown KPI |
| GET `/metrics/defect-pareto` | by category, counting defect records; `referenceLine` from `analytics.pareto_reference_line` |
| GET `/metrics/defect-trend?granularity=` | day (30 points), week (12), month (12) |
| GET `/metrics/attention` | held lots and open critical defects |
| GET `/metrics/capa-status` | always NO_DATA with null counts until F7 |
| GET `/metrics/recent-inspections` | newest 8 by start time |
| GET `/metrics/activity` | newest 12 events of the user's sites; `site` narrows them (the other filters do not apply) |
| GET `/metrics/recurring-defects` | not called by the frontend (decision 17). `{status, threshold, windowDays, from, to, items: [{code, title, station, line, site, count, firstAt, lastAt, defects}]}` |
