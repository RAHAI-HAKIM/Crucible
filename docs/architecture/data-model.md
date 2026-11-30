# Data model — working draft (EN-008)

> **Not agreed.** Starting point for the product owner to decide on, then for the backend lead to review.
> No model or migration is written before it is agreed. Source: SRS §4, §5, §8.

Scope: everything F4 needs, with the links F5–F7 will attach to. NCR and CAPA tables are shown
only where they touch F4; they are detailed later.

## 1. Diagram

```mermaid
erDiagram
    SITE ||--o{ LINE : has
    LINE ||--o{ STATION : has
    SITE ||--o{ SHIFT : has
    USER }o--o{ SITE : "assigned to"
    USER }o--o{ ROLE : holds
    PRODUCT_FAMILY ||--o{ PRODUCT : groups
    PRODUCT ||--o{ WORK_ORDER : "made by"
    LINE ||--o{ WORK_ORDER : runs
    PRODUCT ||--o{ LOT : "instance of"
    WORK_ORDER |o--o{ LOT : produces
    SUPPLIER |o--o{ LOT : supplies
    PRODUCT ||--o{ INSPECTION_PLAN : "checked by"
    INSPECTION_PLAN ||--o{ PLAN_VERSION : versions
    PLAN_VERSION ||--|{ CHARACTERISTIC : contains
    LOT ||--o{ INSPECTION : undergoes
    PLAN_VERSION ||--o{ INSPECTION : "pinned to"
    STATION ||--o{ INSPECTION : at
    SHIFT ||--o{ INSPECTION : during
    USER ||--o{ INSPECTION : performs
    INSPECTION ||--o{ INSPECTION_UNIT : samples
    INSPECTION_UNIT ||--o{ RESULT : records
    CHARACTERISTIC ||--o{ RESULT : measures
    RESULT |o--o{ DEFECT : "may raise"
    LOT ||--o{ DEFECT : concerns
    DEFECT_CODE ||--o{ DEFECT : classifies
    SEVERITY ||--o{ DEFECT : grades
    SEVERITY ||--o{ DEFECT_CODE : "default of"
    DEFECT ||--o{ DEFECT_PHOTO : shows
    LOT ||--o{ LOT_EVENT : "hold and release"
    USER ||--o{ LOT_EVENT : by
    USER ||--o{ AUDIT_EVENT : by
    DEFECT }o--o{ NCR : "gathered in (later)"
```

## 2. Key fields

| Table | Fields that matter |
|-------|--------------------|
| `User` | work e-mail, work ID, badge number, password hash (Argon2id), PIN hash, language, active |
| `Lot` | site, code, product, size, work order or supplier + supplier lot, quality status |
| `PlanVersion` | number, status, stage (on the plan), author, approver, approved at, inspection level, AQL |
| `Characteristic` | kind (attribute / variable), name fr + ar, LSL, USL, target, unit, photo on fail, failure instruction, order |
| `Inspection` | lot, plan version, station, shift, inspector, status, **copied** n / Ac / Re / code letter, proposed decision, final decision, signed at |
| `InspectionUnit` | inspection, unit number (unique per inspection), status |
| `Result` | unit, characteristic (unique together), passed, value (decimal) |
| `Defect` | reference, lot, result (optional), code, severity, quantity, location, station, shift |
| `LotEvent` | lot, type (hold / release), reason, user, time, source record |
| `AuditEvent` | user, time, entity, entity ID, action, old values, new values (JSONB) |

## 3. Rules the database should enforce

| Rule | How |
|------|-----|
| An approver is never the author (BR-02) | Check constraint on `PlanVersion` |
| One approved version per plan at a time (BR-03) | Partial unique index |
| A characteristic of a variable kind has at least one limit (PLAN-02) | Check constraint |
| One result per unit and characteristic | Unique constraint |
| Lot code unique per site; references unique | Unique constraints |
| Nothing is deleted (BR-06) | `active` flag, protected foreign keys |
| Audit log is append-only (AUD-06) | No update/delete API; database permissions |
| Every business record reaches one site (DAT-01) | `site` on the record, or through its lot |

## 4. Open decisions

| # | Question | Proposal | Why |
|---|----------|----------|-----|
| D1 | Store every result, or only failures? | Every result | Evidence, SPC and recomputing the decision need them |
| D2 | Measurements in JSONB or a column? | Decimal column in `Result` | Easier to check and chart; spec allows JSONB but does not require it |
| D3 | Copy n / Ac / Re into the inspection? | Yes | The record must stay true if a table is corrected later |
| D4 | Several roles per user? (TBD-03) | Yes | Small plants combine roles |
| D5 | Plan per product, or also per family? (PLAN-01) | Product only in v1 | Simpler lookup; families can come later |
| D6 | AQL per plan or per severity? | Per plan now | Plants often use one AQL per severity: **ask the factories** |
| D7 | How do severities count toward rejection? | Any failing characteristic makes the unit defective | Same question as D6 |
| D8 | Bilingual names: two columns or a translation table? | `name_fr`, `name_ar` columns | Two languages are fixed for v1 |
| D9 | `site` on every table? | On top-level records only | Children inherit it; fewer inconsistencies |
| D10 | Serial numbers? (TBD-16) | Optional table linked to the lot, later | Not needed for F4 |
| D11 | Primary keys | BigInt IDs + unique business codes | UUIDs would help F15 offline sync: decide before the first migration |
| D12 | Re-inspecting a held lot | A new inspection linked to the same lot | Keeps the first record intact |

D6, D7 and D11 are the costly ones to change later.
