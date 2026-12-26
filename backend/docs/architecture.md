# Architecture

The full Phase 1 proposal (with the 17 decisions and all clarifications) is the Claude Doc
"Crucible backend rebuild: Phase 1 architecture proposal". This file summarises what the code follows.

## Shape

A modular Django monolith. Each app owns its tables and endpoints. Inside an app:

- `models.py`: tables and database constraints only
- `services.py`: writes and business rules; one transaction each, which also writes the audit event
- `selectors.py`: reads, always filtered by the user's sites
- `policies.py`: rules the team may change (hold triggers, release preconditions, state transitions)
- `serializers.py`, `views.py`, `urls.py`: thin HTTP layer (camelCase on the wire)
- `admin.py`: the master-data and plan editor in this version

Apps call each other only through services and selectors.

## Cross-cutting rules

| Concern | Where | Rule |
|---|---|---|
| Error envelope | `core/errors.py` | `{code, detail, errors?, ...extra}`; `errors` maps a field to a list of codes |
| Request ID | `core/middleware.py` | `X-Request-ID` on every response, in every log line and audit event |
| 401 vs 403 | `core/authentication.py` | 401 only when nobody is signed in (the frontend opens its sign-in dialog) |
| PIN errors | `accounts/pin.py` | 422 `pin_invalid` (+ `attemptsRemaining`), 423 `pin_locked`; never 401 |
| Concurrency | `core/concurrency.py` | `If-Match: "<version>"` or `expectedVersion`; mismatch 409 `version_conflict` |
| Idempotency | `core/idempotency.py` | `Idempotency-Key` replays the first 2xx response; other body 409 |
| References | `core/references.py` | `PREFIX-YYYY-NNNN`, per prefix and Algiers year, under a row lock |
| Site scoping | `core/scoping.py` | every selector filters on the user's sites; other sites answer 404 |
| Permissions | `accounts/permissions.py` | one matrix from spec §5.2; rights are the union of a user's roles |
| Audit | `audit/` | append-only in the model and by a PostgreSQL trigger |
| Settings | `core/settings_registry.py` | every configurable value, its default and its source |

## Events (after commit)

`core/events.py` uses Django's `transaction.on_commit()`. Subscribers run only after a commit, never on
rollback. Limitations: callbacks are in process memory only, run inside the same request after the commit,
are not retried and leave no delivery record. A failing subscriber is caught and logged with the request
ID; it cannot undo the committed change and does not stop other subscribers. Anything that must not be lost
needs its own recovery path (inspection tasks: the idempotent `generate_inspection_tasks` command, Phase 3).
Reliable notifications (F8) will need a transactional outbox; it is not built.

## Current requirements vs future-proofing

Future-proofing measures are dormant structure only; none adds NCR, CAPA, containment, disposition,
notification or re-inspection functionality.

| Measure | Type |
|---|---|
| Lot as hub, LotEvent history with trigger and source | Current requirement (F4, F6 hold) |
| `release_lot()` with an empty `RELEASE_PRECONDITIONS` list | Rule is current (spec F6); the list is future-proofing |
| Hold triggers in `lots/policies.py` | Current requirement |
| Audit trail with request ID, old and new values | Current requirement |
| ReferenceCounter by prefix and year | Current requirement |
| Permission matrix by named action | Current requirement |
| Policy modules reading values from Setting | Future-proofing for layout; values are current |
| After-commit event hook | Future-proofing; one subscriber from Phase 3 (task generation) |
| Inspection `attempt` field (Phase 3) | Future-proofing; v1 allows attempt 1 only |
