# Data model v1 (EN-008)

**Status:** technical design derived from the adopted specification and agent context; backend lead review open (RS-021). **26 December 2026 note:** F4, F5 (`Defect`, `Attachment`), and F9 are now implemented on PostgreSQL 16 (see `handover/README.md` and `backend/docs/decisions.md` decisions 47–55 for the exact accepted deltas: role-based plan self-approval with recorded reason, interim sampling table refused in `prod`, QM-only override, and re-inspection after rejection + QM release).
**Sources:** [Specification v1.2](../specification/Crucible_Specification_v1.2.md) and [agent context](../Crucible_Agent_Context.md). The SRS is an ID index, not a requirements source. Any model change needs an approved card and an update here.

- **Now** = built in sprint 1 for F4. **Later** = designed here, migrated with its feature.
- Later tables only *add* tables or nullable columns; no table built now should need rework for them.

## 1. Conventions

| Topic | Rule |
|-------|------|
| Keys | UUID v4 primary keys. Offline mode is post-project (F15); UUIDs alone do not enable offline work. Exceptions: `AuditEvent` (bigint, keeps order), `Setting` and `ReferenceCounter` (natural keys) |
| Time | `created_at`, `updated_at` in UTC on every business table |
| Bilingual data | `name_fr` required, `name_ar` optional; the screen falls back to French |
| Deactivation | `active` on master data; foreign keys protect against deletion (BR-06) |
| Site | On `Line`, `Shift`, `WorkOrder`, `Lot`, `InspectionPlan`, `Capa`, `AuditEvent`. Everything else reaches a site through its parent (DAT-01) |
| Shared by all sites of a deployment | Product families, products, suppliers, units, severities, defect categories and codes, terms, settings |
| Numbers | Measured values and limits: `decimal(14,6)`. Quantities: positive integers |
| References | `DEF-`, `NCR-`, `CAPA-` + year + sequence, given by the server from `ReferenceCounter` under a row lock (BR-14) |
| Standards | ISO 2859-1 tables are a versioned data file, not database rows (EN-013) |

## 2. Diagrams

### 2.1 Configuration and inspection (now)

```mermaid
erDiagram
    SITE ||--o{ LINE : has
    LINE ||--o{ STATION : has
    SITE ||--o{ SHIFT : has
    USER ||--o{ USER_SITE : has
    SITE ||--o{ USER_SITE : has
    USER ||--o{ USER_ROLE : has
    PRODUCT_FAMILY |o--o{ PRODUCT : groups
    SITE ||--o{ WORK_ORDER : has
    PRODUCT ||--o{ WORK_ORDER : "is made by"
    LINE ||--o{ WORK_ORDER : runs
    SITE ||--o{ LOT : has
    PRODUCT ||--o{ LOT : "is made in"
    WORK_ORDER |o--o{ LOT : produces
    SUPPLIER |o--o{ LOT : supplies
    SITE ||--o{ INSPECTION_PLAN : has
    PRODUCT ||--o{ INSPECTION_PLAN : "checked by"
    INSPECTION_PLAN ||--o{ PLAN_VERSION : has
    PLAN_VERSION ||--|{ CHARACTERISTIC : contains
    PLAN_VERSION ||--o{ PLAN_REVIEW : "decided in"
    UNIT |o--o{ CHARACTERISTIC : measures
    SEVERITY ||--o{ CHARACTERISTIC : grades
    LOT ||--o{ INSPECTION : undergoes
    PLAN_VERSION ||--o{ INSPECTION : "pinned to"
    STATION ||--o{ INSPECTION : at
    SHIFT ||--o{ INSPECTION : during
    USER ||--o{ INSPECTION : performs
    INSPECTION ||--o{ INSPECTION_UNIT : samples
    INSPECTION_UNIT ||--o{ RESULT : has
    CHARACTERISTIC ||--o{ RESULT : answers
    LOT ||--o{ LOT_EVENT : "held or released"
    INSPECTION |o--o{ LOT_EVENT : causes
    USER |o--o{ AUDIT_EVENT : does
```

### 2.2 Defect to verified correction (later)

```mermaid
erDiagram
    LOT ||--o{ DEFECT : concerns
    RESULT |o--o{ DEFECT : raises
    DEFECT_CATEGORY ||--o{ DEFECT_CODE : groups
    DEFECT_CODE ||--o{ DEFECT : classifies
    SEVERITY ||--o{ DEFECT : grades
    LOT ||--o{ NCR : concerns
    INSPECTION |o--o{ NCR : "rejection opens"
    NCR ||--o{ NCR_DEFECT : gathers
    DEFECT ||--o{ NCR_DEFECT : "gathered in"
    NCR ||--o{ CONTAINMENT_ACTION : has
    NCR |o--o{ LOT_EVENT : explains
    CAPA ||--|{ CAPA_NCR : treats
    NCR ||--o{ CAPA_NCR : "treated by"
    CAPA ||--o{ CAPA_WHY : "5 whys"
    CAPA ||--o{ CAPA_CAUSE : "6M causes"
    CAPA ||--o{ CAPA_ACTION : requires
    USER ||--o{ CAPA_ACTION : owns
    CAPA ||--o{ CAPA_VERIFICATION : "checked in rounds"
    DEFECT |o--o{ ATTACHMENT : shows
    RESULT |o--o{ ATTACHMENT : shows
    CAPA_ACTION |o--o{ ATTACHMENT : proves
    SUPPLIER ||--o{ SUPPLIER_REQUEST : receives
    LOT ||--o{ LOT_SERIAL : contains
    GAUGE |o--o{ RESULT : "measured with"
```

## 3. Tables built now

`?` = may be empty. Conventions of §1 are not repeated.

| Table | Columns |
|-------|---------|
| `User` | work_id (unique), email? (unique), badge_number? (unique), full_name, phone?, password, pin_hash?, language (fr, ar, en), active, must_change_password, failed_attempts, locked_until?, anonymised_at? |
| `UserRole` | user, role (admin, quality_manager, inspector, supervisor, action_owner, auditor). Permissions are the union |
| `UserSite` | user, site |
| `Site` | code (unique), names, active |
| `Line` | site, code, names, active |
| `Station` | line, code, names, active |
| `Shift` | site, code, names, starts_at, ends_at (may pass midnight), active |
| `ProductFamily` | code (unique), names, active |
| `Product` | family?, code (unique), names, active |
| `Supplier` | code (unique), name, active |
| `Unit` | code (unique), names, symbol_fr, symbol_ar? |
| `Severity` | code (unique), names, rank, is_critical, active |
| `WorkOrder` | site, code, product, line, active |
| `Lot` | site, code, product, size, work_order?, supplier?, supplier_lot?, status |
| `LotEvent` | lot, type (hold, release), reason, user?, occurred_at, inspection? *(later: defect?, ncr?)* |
| `InspectionPlan` | site, product, stage (incoming, in_process, final), names, active |
| `PlanVersion` | plan, number, status (draft, pending, approved, superseded, retired), author, submitted_at?, approver?, approved_at?, sampling_rule (iso2859_1, fixed, full), inspection_level?, aql?, fixed_size?, frequency_type, frequency_value? |
| `PlanReview` | plan_version, reviewer, outcome (approved, rejected), comment, reviewed_at |
| `Characteristic` | plan_version, **stable_key**, position, kind (attribute, variable), names, instruction_fr?, instruction_ar?, severity, unit?, lsl?, usl?, target?, decimals, photo_on_fail, failure_instruction_fr?, failure_instruction_ar?, subgroup_size? |
| `Inspection` | lot, plan_version, stage, line, station, shift, inspector (current), attempt, status (in_progress, signed), started_at, **lot_size, inspection_level, aql, code_letter, sample_size, ac, re, table_version** (copied), defective_units?, proposed_decision?, decision?, override_reason?, signed_by?, signed_at?, client_created_at? |
| `InspectionUnit` | inspection, number, serial?, completed_at? |
| `Result` | inspection_unit, characteristic, value?, status (pass, fail, not measured), attribute?, not_measured_reason?, recorded_by, recorded_at, client_created_at? *(later: gauge?)* |
| `AuditEvent` | id (bigint), occurred_at, actor?, actor_label, site?, action, entity, entity_id, old_values?, new_values?, reason? |
| `Setting` | key, value (JSON): lockout, session time, retention, PIN length… |

Notes:

- `stable_key` stays the same when a characteristic is copied to a new plan version. Without it, control charts would restart at every version (F10).
- `actor` may be empty (failed login, scheduled command); `actor_label` keeps who it was.
- `attempt` is 1 for a first inspection of a lot at a stage and grows on re-inspection; first-pass yield needs it.
- `Inspection.stage`, `line` and the sampling values are copied so the record stays true if configuration changes.

### 3.1 Added while building F4

Small additions found while building the F4 backend, all in the spirit of §1:

| Table | Addition | Why |
|-------|----------|-----|
| `Inspection` | `reference` (`INS-YYYY-NNNN`, from `ReferenceCounter`), `version` | Readable ID on screens; If-Match concurrency |
| `Lot`, `Result` | `version` | If-Match concurrency on saves and release |
| `Result` | `status` (pass, fail, not measured) and `not_measured_reason` instead of `passed` | The screens record "could not measure" with a reason |
| `Result` | `attribute` (the answer given) | Keeps the inspector's answer apart from the server's evaluation |
| `Characteristic` | `code` (`C-01`), unique per version | Short label on screens and in the audit log |
| `WorkOrder` | `quantity`, `opened_at` | Shown when choosing a lot |
| `LotEvent` | types `INSPECTION_STARTED`, `ACCEPTED` besides hold and release | Lot history |
| `User` | `pin_failed_attempts` | Signature PIN locks after 3 wrong tries |
| `ReferenceCounter`, `Setting` | built now | Needed by references |

`InspectionTask` is now built for every-lot tracking operations (one open task per `(lot, stage)`, decision 47).

## 4. Tables added later

| Feature | Table | Columns |
|---------|-------|---------|
| F2 | `Term` | key (unique), label_fr, label_ar?: configurable terminology |
| F4 resume | `InspectionHandover` | inspection, from_user, to_user, granted_by, reason, granted_at |
| F5 | `DefectCategory` | code (unique), names, active |
| F5 | `DefectCode` | code (unique), category, names, description_fr?, description_ar?, default_severity, active |
| F5, F6, F7 | `ReferenceCounter` | type, year, last_number |
| F5 | `Defect` | reference, lot, result?, defect_code, severity, quantity, location, station, shift, comment?, reported_by, detected_at |
| F4 photo, F5, F7 | `Attachment` | result? **or** defect? **or** capa_action?, file_path, original_name, content_type, size, checksum, position?, uploaded_by |
| F6 | `Ncr` | reference (`NCR-YYYY-NNNN`), site, lot, inspection?, status (`OPEN`, `CONTAINED`, `DISPOSITIONED`, `CLOSED`), title, description, affected_quantity (> 0), opened_by, disposition? (`REWORK`, `SCRAP`, `USE_AS_IS`, `RETURN_TO_SUPPLIER`, `REGRADE`), justification?, decided_by?, decided_at?, disposition_done_at?, closed_by?, closed_at?, version |
| F6 | `NcrDefect` | ncr, defect (unique together) |
| F6 | `ContainmentAction` | ncr, description, done_by, done_at |
| F7 | `Capa` | reference, site, status, problem, root_cause?, opened_by, verification_days, verification_started_at?, closed_by?, closed_at? |
| F7 | `CapaNcr`, `CapaMember` | capa + ncr; capa + user (8D team) |
| F7 | `CapaWhy` | capa, position, answer |
| F7 | `CapaCause` | capa, category (6M), description |
| F7 | `CapaAction` | capa, type (corrective, preventive), description, owner, due_date, status, completed_at? |
| F7 | `CapaVerification` | capa, round, window dates before and after, rates before and after, effective, judged_by, judged_at, comment |
| F8 | `Notification` | user, type, entity, entity_id, created_at, read_at?, escalation_level |
| F8 | `EmailDelivery` | notification, status, attempts, sent_at?, error? |
| F8 | `User.manager?` | escalation target (TBD-08) |
| F12 | `LotSerial` | lot, serial |
| F15 | `SyncConflict` | user, entity, entity_id, payload (JSON), reason, resolved_by?, resolved_at? |
| F16 | `SupplierRequest` | reference, supplier, ncr, issued_by, issued_at, due_date?, status |
| F17 | `Gauge`, `Result.gauge?` | code (unique), site, names, calibration_due, active |
| F18 | `BackupRun` | started_at, finished_at?, status, location, size?, error? |

## 5. Rules

### 5.1 Enforced by the database

| # | Rule |
|---|------|
| C1 | Unique: (site, code) for line, shift, work order, lot; (line, code) for station; (user, role); (user, site) |
| C2 | One plan per (site, product, stage) among active plans; (plan, number) unique |
| C3 | One approved version per plan (partial unique index) |
| C4 | Approver is not the author; an approved version has an approver and a date (BR-02) |
| C5 | ISO rule needs level and AQL; fixed rule needs a size |
| C6 | Variable: unit and at least one limit, LSL < USL. Attribute: no unit, limit or target |
| C7 | (plan_version, stable_key) and (plan_version, position) unique |
| C8 | Lot has either a work order, or a supplier with its lot number; size > 0 |
| C9 | One inspection in progress per (lot, stage) |
| C10 | Signed inspection has proposal, decision, signer and date; a decision different from the proposal has a reason |
| C11 | 0 ≤ Ac < Re and sample_size ≥ 1; (lot, stage, attempt) unique |
| C12 | (inspection, number) unique; (inspection_unit, characteristic) unique |
| C13 | Release event has a user and a reason (BR-10) |
| C14 | `AuditEvent`: the application's database account may insert and read, never update or delete (AUD-06) |
| C15 | *Later:* quantity > 0; an attachment has exactly one parent; at most 5 photos per defect (position 1 to 5, unique); references unique; a handover goes to a different user and has a reason |

### 5.2 Enforced by services, with tests

| # | Rule |
|---|------|
| S1 | A plan version and its characteristics cannot change once submitted; a rejection returns it to draft with a comment |
| S2 | Lot product = work-order product = plan product; plan, lot, line, station and shift belong to one site |
| S3 | A result's characteristic belongs to the inspection's plan version; unit number ≤ sample size |
| S4 | The server evaluates variable results against limits; attribute answers are recorded separately; missing is not a pass |
| S5 | A unit is defective if any result failed. The proposal is made only when every unit is complete (INSP-05) |
| S6 | The signer is free to accept or reject whatever the proposal. Going against it needs a reason, is marked on the record and is audited. The PIN is checked on the server |
| S7 | Nothing in a signed inspection changes; corrections before signing are audited (BR-07) |
| S8 | Reject signed: lot on hold + `LotEvent`, in one transaction (BR-08) |
| S9 | A re-inspection may be accepted on a held lot but **never releases it**; only a quality manager does (BR-10) |
| S10 | Accepting one stage does not block inspection at another. The lot becomes accepted only after its last planned stage (incoming, then in-process, then final); before that it returns to awaiting inspection |
| S11 | Every write creates its audit event in the same transaction (AUD-01) |
| S12 | Queries are filtered by the user's sites and roles |
| S13 | When F15 is implemented, receiving the same UUID twice with the same content changes nothing; different content is a conflict (OFF-04) |
| S14 | An unfinished inspection is resumed by its current inspector. A quality manager of the site may hand it to another user allowed to inspect there. Results keep who recorded them; past handovers never change |

## 6. Does it support every feature?

| Feature | How the model supports it | Gap found in the draft, now fixed |
|---------|---------------------------|-----------------------------------|
| F1 Login, roles | `User`, `UserRole`, `UserSite` | Lockout, forced password change |
| F2 Master data | §3 master tables, `active` | Units, defect categories, terms |
| F3 Plans | `InspectionPlan`, `PlanVersion`, `Characteristic` | Stage, other sampling rules, frequency, rejection comment |
| F4 Inspection | `Inspection`, `InspectionUnit`, `Result` | Copied lot size and table version, several stages, re-inspection, handover, decision against the proposal |
| F5 Defects | `Defect` with or without a result | Reporter, safe reference counter, photos |
| F6 NCR | `Ncr`, `ContainmentAction`, `LotEvent` | NCR from a rejected lot without defects |
| F7 CAPA | `Capa*` tables | Several verification rounds, 8D team, action type |
| F8 Notifications | `Notification`, `EmailDelivery` | Escalation target |
| F9 Dashboard | Queries on inspections, defects, NCR, CAPA | Line on the inspection, attempt for first-pass yield |
| F10 SPC | `Result` by `stable_key` in time order | Stable key, subgroup size |
| F11 Reports | Queries; export is an audit action | — |
| F12 Traceability | Everything reaches `Lot` | Serial numbers (required by TRC-01) |
| F13 Audit | `AuditEvent` | Site for scoping, system actor, reason for a correction |
| F14 Languages | fr / ar columns, `User.language` | Unit symbols, instructions |
| F15 Offline | Client UUIDs, client time | `SyncConflict` |
| F16 Suppliers | `Lot.supplier`; score is computed | Supplier request |
| F17 Gauges | `Gauge`, `Result.gauge` | — |
| F18 Admin | `Setting`, `BackupRun`, `anonymised_at` | Settings, backup log, anonymisation |

## 7. Decisions

| # | Decision |
|---|----------|
| D1, D2 | Every result is stored; measured value in a decimal column |
| D3 | Sampling values copied into the inspection |
| D4 | Several roles per user |
| D5 | A plan is for one product, at one stage |
| D6 | AQL per plan version (ask the factories) |
| D7 | Any failed check makes the unit defective (ask the factories) |
| D8 | `name_fr`, `name_ar` columns |
| D9 | Site on main records only |
| D10 | Serial numbers later, with F12 |
| D11 | UUID keys |
| D12 | Re-inspecting a held lot is a new inspection |
| D13 | Products and catalogues are shared by sites; plans belong to one site |
| D14 | Station is stored because INSP-06 requires it; the shift is found by the server from the start time |
| D15 | An unfinished inspection can be continued by someone else when a quality manager grants it; there is no cancelling |
| D16 | The proposal is advice: the signer may decide otherwise, with a reason (S6) |

D13 to D16, S9, S10 and S14 are derived model decisions. Revisit them only through an approved card and keep them consistent with the adopted specification.

## 8. Open model decisions

Resolve an item before starting a card that depends on it. Do not infer the business answer.

| Question | Who decides | If the answer changes |
|----------|-------------|-----------------------|
| AQL and rejection per severity? | Factories | New table `PlanSamplingRule` (version, severity, level, AQL) and per-severity Ac / Re on the inspection: additive, but the decision service changes |
| Should accepting a lot the sampling rejects need a quality manager? It avoids the hold that only they can release (BR-08, BR-10) | Product owner, factories | Nullable `override_approved_by` on the inspection |
| What about an inspection started on the wrong lot? | Product owner | A cancelled status with a reason |
| Are lots split, merged or re-coded after rework? | Factories | Parent link on `Lot` |
| Several dispositions for one lot? | Factories | Today: one per NCR, several NCRs per lot |
| Must reading personal data be logged too? (AUD-04) | Counsel | Same audit table, new action |
| How does retention purge fit an append-only log? | Product owner, counsel | Separate maintenance account and command; users are anonymised, never removed |
