# Crucible: unified context for coding agents

**Version 1.1, 7 December 2026.** Aligned to the team-adopted product specification v1.2 at `docs/specification/Crucible_Specification_v1.2.md`. The repository snapshot described below was taken on 6 December 2026.
**Owner:** the product owner (PO). **Status:** team-agreed working context; the specification's cover still labels it a draft for team review.

---

## 0. How to use this file

1. Read this file once per session, then work on **one card**. `AGENTS.md` and `CONTRIBUTING.md` define workflow and engineering rules.
2. The v1.2 specification is authoritative for product scope, priorities, and business requirements. This context records team-agreed implementation guidance and repository state. The [SRS index](srs/SRS.md) supplies stable IDs only; the data model is a derived technical reference. If product requirements or these sources conflict, **stop and ask the PO**.
3. Card IDs (`US-`, `EN-`, `RS-`, `BUG-`) are assigned by the PO on Trello. The keys `P2-01`, `P3-04` and so on below are **proposal keys only**: use them in conversation, never in a branch name, commit or pull request.
4. If a value, table, constant or rule is not written in the repository or here, **do not infer it**. Say what is missing and wait.
5. Never add customer names, personal data or secrets to code, seed data, tests, commits or new documents. The adopted specification is preserved verbatim; do not copy its team roster elsewhere. Refer to roles and generic sectors in other repository content.

## 1. The product in one page

Crucible is a configurable, industry-agnostic web application, in Arabic (right-to-left) and French, for quality control and defect tracking on a production line. The chain it supports is: **approved inspection plan → inspection with sampling → defect → NCR with lot hold and disposition → CAPA (8D) → verified effectiveness**, all traceable by lot and work order, all audited.

- **Configurable:** products, characteristics, limits, defect codes, severities, sampling rules, frequencies and terms are data. No industry word, field or workflow is in code (BR-01).
- **First market (decided):** two kinds of plant: precision-machined parts and electronics or accessories assembly. They need different things (machining: first-piece approval, measured characteristics, gauges, measuring-machine results; electronics: attribute sampling, cosmetic defect catalogues) and run on the same code. Objective O7 is to show both by configuration only.
- **The system proposes, a person confirms.** Acceptance, disposition, release and closure are always signed by an authorised user (BR-05).
- **One deployment per customer** (one database, files and configuration per customer). A customer can have several sites, so every record is scoped by site (BR-12).
- **Version 1 is demonstrated at Week 14** for use cases UC1 (inspect a lot at the line), UC2 (handle a critical defect) and UC3 (prepare for an ISO 9001 surveillance audit), on the two configurations.
- **Not your concern:** pricing, tiers, finance and go-to-market are in the specification (§§9 to 12) and are not inputs to code.

### Not in version 1 (do not build, do not scaffold)

Computer-vision defect classification; direct instrument or PLC links; ERP connectors; native mobile app; supplier self-service portal; document control, internal audit planning and management review; Gauge R&R and PPAP packages; FMEA and control plans; customer-complaint module; biometric login or attendance (excluded by design, legal risk); drawn Ishikawa diagrams (version 1 has a 5 Whys list with 6M tags).

## 2. Features, priorities and narrow definitions of done

Only **Must** features are committed for the Week-14 demonstration. **Should** features are built in the order given in §8 (Sprint 4) once every Must feature meets its definition of done. **Could** features start only after that. Each definition below is deliberately narrow: it is what is shown in the demonstration.

| # | Feature | Priority | Requirement IDs | Definition of done (narrow) |
|---|---------|----------|---------|------------------------------|
| F1 | Authentication and roles | Must | AUTH-01..12 | Work ID and password (Argon2id), lockout after repeated failures, six roles enforced per API call and per site, several roles per user allowed (permissions are the union). A PIN, separate from the password, signs inspection decisions; fast user switch by badge number on a shared tablet. Password reset by the administrator only. No biometrics. |
| F2 | Master data | Must | MD-01..07 | Create, edit, deactivate: sites, lines, stations, shifts, products and families, lots, work orders, suppliers, units, defect catalogue (code, category, default severity). Never delete (BR-06). CSV import of products, work orders and lots with a row-level error report (MD-03). |
| F3 | Inspection plan builder | Must | PLAN-01..08 | Plan per product and stage (incoming, in-process, final). Characteristics are attribute (pass/fail) or variable (LSL, USL, unit), with photo-on-fail and a failure instruction. One sampling rule per plan: ISO 2859-1 AQL, fixed size or 100%. One frequency: every lot, every N units, every N hours, once per shift, or first piece of each work order. Versioned; approved by a second authorised user before use (BR-02) or, in a plant with only one, by the administrator with a recorded reason (TBD-17); an inspection stays pinned to its version (BR-03). |
| F4 | Inspection execution | Must | INSP-01..10 | Select line, station, lot. Sample size follows the plan's rule; for ISO 2859-1 it is the table row for lot size, level and AQL, and the **table edition is stored on the inspection**. Results entered per unit, nothing pre-selected, out-of-limit values flagged at once. The system proposes accept or reject; the inspector signs with the PIN and may decide otherwise with a recorded reason. A rejected lot goes on hold (BR-08). |
| F5 | Defect logging | Must | DEF-01..05 | From a failed check or standalone: defect code, quantity, severity, location on the part, lot, station, shift, up to five photos. Reference `DEF-YYYY-NNNN` generated by the server. A critical defect puts the lot on hold and notifies (BR-09). Logging takes five taps or fewer (NF5). |
| F6 | NCR and disposition | Must | NCR-01..07 | NCR (RNC in French) with containment actions, affected quantity and disposition: rework, scrap, use-as-is concession, return to supplier, regrade. Only a quality manager releases a held lot, with a reason (BR-10). |
| F7 | CAPA (one form) | Must | CAPA-01..09 | One CAPA form opened from one or more NCRs, with 8D headings: team, problem, containment, root cause, corrective and preventive actions, verification, closure. Root cause is a free-text 5 Whys list with optional 6M tags. Actions have owner, due date, evidence upload. 8D PDF. Closed only by a quality manager after the verification period, with before/after defect counts shown side by side (CAL-12) and PIN re-authentication (BR-11). |
| F8 | Notifications and escalation | Should | NOT-01..04 | E-mail and in-app notices for assignments, due dates, held lots, overdue items; escalation after a configurable delay. |
| F9 | Quality dashboard | Must | DASH-01..05 | Four tiles (open NCRs, held lots, overdue actions, first-pass yield) and a Pareto of defect types, filtered by site, line, product, shift and period. A recurring-defects list: same defect code at the same station at least three times in 30 days (thresholds configurable). Trend charts only if time permits. |
| F10 | Statistical analysis | Should | SPC-01..05 | X̄-R and p control charts with Western Electric rules 1 to 4, shown only after at least 20 subgroups. Cp, Cpk, Ppk with the formula shown, a stability check first, and warnings when fewer than 25 subgroups, when out of control, or for a one-sided characteristic. np and c charts and histogram come later. |
| F11 | Reports and exports | Must | RPT-01..07 | In Arabic or French: lot inspection report (PDF), NCR/8D report (PDF), period report of nonconformities and corrective actions with closure status for audits (Excel and CSV; PDF if time permits). Excel and CSV export of any list. Every export is written to the audit log. The monthly quality summary PDF is **after the project**, as specified in v1.2. |
| F12 | Lot traceability | Must | TRC-01..03 | Search by lot, work order (OF), serial number or supplier lot. One view lists inspections, defects, NCR, CAPA and release decisions for it. |
| F13 | Audit trail and record integrity | Must | AUD-01..06 | Append-only log (who, what, when, old and new value) with a read-only viewer filtered by user, record and period; exportable; no one can modify or delete events. Closed records cannot be edited (BR-07). |
| F14 | Languages and layout | Must | I18N-01..05 | Arabic RTL, French, English strings for development. Switch per user; dates, numbers and PDFs follow the language. A one-page NCR sample (embedded font, mixed Arabic and Latin digits, a table) is rendered with the final PDF engine in Sprint 2, before F11 starts; Arabic terms are reviewed by a quality professional. |
| F15 | Offline mode | Should | OFF-01..05 | **After the Week-14 demonstration.** Do not build in this project. `frontend/src/lib/offline` already exists (sync queue, network store); leave it untouched. |
| F16 | Supplier quality | Could | SUP-01..03 | Incoming score per supplier, corrective-action request PDF, supplier list with trends. |
| F17 | Gauge and calibration register | Should | GAU-01..02 | Gauges with calibration due dates and the characteristics they measure. Selecting a gauge past its due date raises a warning; the gauge used is stored with the result; calibration certificates attached as files. |
| F18 | Administration and backup | Must | ADM-01..05 | User and settings screens; scheduled nightly dump of database and files to storage separate from the host; a restore tested once on staging; retention configurable per customer (default 5 years). |
| F19 | Data export and read-only API | Should | PO to assign | Read-only REST API with token authentication and CSV export for inspections, results, defects, NCR and CAPA; OpenAPI documented; tokens per customer; every call audited. |
| F20 | First-article report (FAI-lite) | Should | PO to assign | For a first-piece inspection, a PDF listing each characteristic with limits, measured values and result, signed by the inspector. No ballooned drawing, no customer-specific format. |
| F21 | Measuring-machine import | Could | PO to assign | Import of a measurement CSV, mapped to the characteristics of a plan. File format not known yet: do not start. |

Non-functional targets that bind every card: NF1 (95% of list and form requests under 2 s with 30 concurrent users, a result saved within 1 s), NF3 (backup and recovery), NF4 (OWASP ASVS level 2), NF5 (a new inspector can complete a first inspection after 30 minutes of explanation; logging a defect takes five taps or clicks or fewer; touch targets at least 44 px), NF6 (WCAG 2.1 AA contrast and keyboard operation; colour never the only severity signal), NF7 (complete Arabic and French with no mixed-direction defects on any UC1 or UC2 screen), NF8 (current and previous Chrome, Edge, Firefox; Android tablets of 8 inches and up), NF9 (resource use of one customer stack measured on staging in Sprint 4).

## 3. Roles and ownership

Six lead roles keep the folder ownership of `.github/CODEOWNERS` (backend, frontend, e2e, infra and workflows, docs). Each committed feature has one **owner**, one **second builder** and one **reviewer who is never the author**. Days are estimates of the remaining work on that feature, in person-days.

| # | Feature | Owner | Second builder | Reviewer | Days |
|---|---------|-------|----------------|----------|------|
| F1 | Authentication and roles | Backend lead | Frontend lead | Data and DevOps lead | 2 |
| F2 | Master data | Data and DevOps lead | UX and documentation lead | Backend lead | 4 |
| F3 | Inspection plan builder | Project lead (PO) | UX and documentation lead | Backend lead | 6 |
| F4 | Inspection execution | Project lead (PO) | Frontend lead | Backend lead | 3 |
| F5 | Defect logging | Backend lead | Frontend lead | Data and DevOps lead | 5 |
| F6 | NCR and disposition | Backend lead | Frontend lead | Data and DevOps lead | 5 |
| F7 | CAPA | Backend lead | UX and documentation lead | Project lead (PO) | 7 |
| F9 | Quality dashboard | Data and DevOps lead | QA lead | Frontend lead | 4 |
| F11 | Reports and exports | Data and DevOps lead | QA lead | Backend lead | 6 |
| F12 | Lot traceability | Project lead (PO) | Frontend lead | Backend lead | 3 |
| F13 | Audit trail and viewer | Backend lead | QA lead | Frontend lead | 3 |
| F14 | Languages and layout | UX and documentation lead | Frontend lead | QA lead | 4 |
| F18 | Administration and backup | Data and DevOps lead | none | Backend lead | 2 |
| | **Must total** | | | | **54** |

Should and Could owners (assigned when the Should items start): F8 backend lead, F10 data lead, F17 project lead, F19 and F20 data lead, F16 and F21 not assigned.

Which lead builds what, beyond ownership: the **UX and documentation lead builds screens** (F2, F3, F7), not only documents; the **QA lead builds the read-only screens** (F9, F11, F13) and keeps test plans, the usability tests and the ANPDP file; the **data and DevOps lead owns CI, Docker, staging, backup, the report and PDF engine**; the **frontend lead owns the shop-floor screens, the traceability view, RTL and the performance budget**; the **project lead** owns scope, the data model (changes by decision record), plan rules, sampling and traceability, and keeps the card order.

**Capacity warning (do not hide it in reports):** about 57 person-days are available from 6 December at 2.5 productive days per person per week, against 54 for the Must features. There is no margin and the weekly hours of each member are not yet known (Q3). A lost week removes a Must feature from the demonstration. CI, Docker and staging work is not counted in the 54 days.

## 4. What exists in the repository today (updated 26 December 2026)

Do not assume more than this. Verify before relying on anything.

**Backend (`backend/`):** Python 3.12, Django 5.2, DRF, PostgreSQL 16 (required; SQLite is not supported). `requirements/base.txt` and `requirements/dev.txt` include `psycopg[binary]`, `argon2-cffi`, `django-filter`, `drf-spectacular`, `djangorestframework-camel-case`, `Pillow`, `pytest`, `pytest-django`, `pytest-cov`, `factory-boy`, `ruff`; `pyproject.toml` configures pytest, coverage, and ruff. `backend/docker-compose.yml` provides local PostgreSQL 16. Apps present: `core`, `accounts` (work ID, Argon2id, PIN, lockout, forced password change, anonymisation, role+site permission matrix), `masterdata`, `lots` (`WorkOrder`, `Lot`, `LotEvent`, hold/release/mark-ready services), `plans` (plans, versions, `PlanReview` history, characteristics with `char_version_code_uniq`), `inspections` (F4 services, tasks, results, `ResultCorrection`, sampling, re-inspection after rejection & QM release via `attempt > 1`), `attachments`, `defects` (F5 services, views, export with audit), `analytics` (F9 dashboard metrics & Pareto), `audit` (append-only events with PostgreSQL trigger). **Not present:** `ncr`, `capa`, `notifications`, `reports`, `suppliers`, `gauges`; NumPy, SciPy and WeasyPrint are not installed.
**Sampling:** `apps/inspections/sampling.py` loads `apps/inspections/sampling_tables/interim-mil-std-105e-v1.json` (checksum-verified, marked `verified=false`, interim MIL-STD-105E). `CRUCIBLE_MODE=prod` refuses it; dev, test and demo modes allow it (PO-confirmed 26 Dec 2026, decision 4). The values are **not verified against the ISO 2859-1 standard**.
**Frontend (`frontend/`):** Vite, React, TypeScript, TanStack Query, react-hook-form with zod, ECharts, self-hosted fonts (`inter`, `manrope`, `noto-kufi-arabic`, `ibm-plex-mono`, `ibm-plex-sans-arabic`). Uses the adopted `crucible.css` design system (light/dark themes; `crucible-theme.css` was retired by PO decision on 26 Dec 2026). Live F4, F5, and F9 screens wired to the backend via `npm run dev:live` (F15 offline queue code is present but disabled in live builds). `npm run dev` still serves `mocks/` for disconnected demos.
**Process files:** `AGENTS.md`, `CONTRIBUTING.md`, `.github/pull_request_template.md`, `.github/CODEOWNERS`, `handover/README.md`, the v1.2 specification, SRS index, data model, brand logo, interview guide and process files. `e2e/` and `infra/` hold only a README (backend Playwright scripts live in `backend/e2e/`).
**Not present:** CI workflows (`.github/workflows/`), full-stack Docker Compose / staging deployment, an API contract file (`docs/architecture/api-contract.md` — backend contract doc is `backend/docs/api.md`), ADRs.

Consequence: for every card, `AGENTS.md` says to stop and ask when the API contract or design is missing. The practical rule: if a card needs an endpoint that does not exist, **propose the contract in the card first** (path, method, payload, errors, role and site rules) and get it approved by the backend lead and the person building the other side.

## 5. Stack and hard rules (digest of `AGENTS.md`)

- **Stack, no substitutes:** Python 3.12, Django + DRF, PostgreSQL 16; React + TypeScript strict. WeasyPrint for PDFs, NumPy/SciPy for statistics (planned, not yet added). Docker Compose, one deployment per customer.
- **Business rules and calculations live in backend services with tests.** The browser is never trusted: the server evaluates every result and computes every proposal.
- **Role and site checked on every endpoint**, with a test for forbidden access (BR-12, BR-13).
- **Every change to a record writes an audit event from the service layer.** Nothing is deleted (BR-06, BR-07). Closed records are immutable; a correction is a new event.
- **No user-visible text in code:** French, Arabic and English resource files; Arabic optional on data (`name_fr` required, `name_ar` optional, French fallback). **CSS logical properties only** (`margin-inline-start`, never `margin-left`).
- **Only the agreed design tokens and components** (`frontend/src/design-system`). No industry terms in code. No pre-filled or pre-selected inspection answer.
- **No secrets, real people, customer names, foreign services.** Do not copy code from `mvp-v1`.
- **Standards:** never infer or invent an AQL, a sample-size code or an SPC constant (§7).
- **Before a pull request:** run lint, tests and build; report failures as they are; never weaken a test to pass; say what was **not** verified; under 400 changed lines where possible; the author writes the "In my own words" section.
- **Never push to `main`; never let a tool merge, push or approve.** Branch `<type>/<ID>-<kebab>`, commit `type(scope): summary` with `Refs: <ID>`, one card per branch, squash-merge, WIP limit two cards per person.
- **Definition of Done** (scrum.md §7): acceptance criteria met and accepted by the PO; merged by reviewed PR with CI green; unit and API tests, domain coverage at least 70%; role and site tests; text in AR, FR, EN and checked in RTL and LTR; nothing industry-specific; audit events; runs on staging; user guidance updated where needed.

## 6. Domain essentials

**Records and keys.** UUID v4 primary keys (a tablet must be able to create records offline later), except `AuditEvent` (bigint, keeps order) and `Setting` / `ReferenceCounter` (natural keys). `created_at` and `updated_at` in UTC on every business table. Measured values and limits `decimal(14,6)`; quantities positive integers. References `DEF-`, `NCR-`, `CAPA-`, `INS-` + year + sequence, issued by the server from `ReferenceCounter` under a row lock (BR-14). `version` columns give If-Match concurrency on saves and releases.

**Site scope.** `Line`, `Shift`, `WorkOrder`, `Lot`, `InspectionPlan`, `Capa`, `AuditEvent` carry the site; everything else reaches a site through its parent (DAT-01). Product families, products, suppliers, units, severities, defect categories and codes, terms and settings are shared by all sites of a deployment.

**Plan versions.** `PlanVersion` carries `sampling_rule` (`iso2859_1`, `fixed`, `full`), level, AQL, fixed size and `frequency_type`. A `Characteristic` has a `stable_key` that **stays the same when copied to a new plan version**; without it control charts restart at every version (F10). An `Inspection` copies its stage, line, lot size, level, AQL, code letter, sample size, Ac, Re and `table_version`, so the record stays true if configuration changes. `attempt` is 1 for a first inspection of a lot at a stage and grows on re-inspection; first-pass yield needs it.

**Business rules (digest; verify details against specification §§5–7).**
BR-01 no sector-specific field, workflow or label in code. BR-02 a plan is approved by an authorised user other than its author. BR-03 editing an approved plan creates a new version; inspections stay pinned. BR-04 sample size and acceptance follow ISO 2859-1 from lot size, level and AQL. BR-05 the system proposes, a person confirms. BR-06 master data deactivated, never deleted. BR-07 closed records cannot be edited or deleted. BR-08 a rejected lot goes on hold. BR-09 a critical defect puts the lot on hold and notifies the supervisor and quality manager. BR-10 only a quality manager releases a held lot, with a reason. BR-11 a CAPA is closed only by a quality manager, after the verification period and the before/after comparison, with PIN re-authentication. BR-12 a user sees only the records of their sites unless an administrator grants access. BR-13 an action owner sees and updates only their own actions. BR-14 references are system-generated and unique per deployment.

**Life cycles** (derived from the specification; confirm implementation details with the data model).
Plan version: Draft → PendingApproval (author submits) → Approved (second user) or back to Draft (comment required) → Superseded or Retired.
Lot: AwaitingInspection → UnderInspection → Accepted (last planned stage) or back to AwaitingInspection (another stage remains) or OnHold (reject signed); a critical defect puts any non-released lot on hold; OnHold → Released (QM, reason) or Dispositioned (scrap, return, regrade, rework) → Released after rework or regrade.
NCR: Open → Contained → Dispositioned → Closed.
CAPA: Open → RootCauseAnalysis → ActionsInProgress → Verification → Closed (effective, period elapsed, PIN) or back to ActionsInProgress (not effective).

**Calculations** (stable CAL IDs in the SRS index; all in backend services and verified against reference values, VER-02): CAL-01 sampling; CAL-02 defect rate; CAL-03 ppm; CAL-04 DPMO; CAL-05 first-pass yield (unit level when per-unit results exist, otherwise lot level, stated on screen: TBD-10); CAL-06 NCR closure time (working days, median); CAL-07 CAPA on-time rate; CAL-08 recurring defects (same code, same line or station, in a period); CAL-09 control charts; CAL-10 Western Electric rules 1 to 4; CAL-11 Cp, Cpk (within-subgroup spread R̄ ÷ d₂), Ppk (overall spread) with a stability gate; CAL-12 CAPA before/after comparison over equal-length windows, shown side by side, the judgement belongs to the quality manager.

## 7. Standards and data you must not invent

- **ISO 2859-1.** The third edition dates from January 2026 and its text has not been seen by the team. The values in `iso2859_1.json` come from reproductions of an earlier edition. Store the edition on every inspection (`table_version`); label the data file "to verify"; extend it **only** from a source recorded in the file, cell by cell; keep refusing cells that are missing. Tests read the file and check hand-computed examples that QA has verified (R7). Never write a sampling table inside code.
- **SPC constants** (A₂, D₃, D₄, d₂ and the like, ISO 7870-2): load them from a data file with its source recorded, as for the sampling table; QA verifies each value; never type them from memory.
- **ISO 9001 clause mapping:** the 2015 numbers are used for now; they will be re-mapped to the 2026 edition when the team has the text (TBD-15). Keep clause references in configuration or documents, not in logic.
- **Law 18-07 (as amended by Law 25-11)** and ANPDP: do not store biometric data; keep personal data to work ID, name, badge number, optional e-mail and phone; keep the audit log (AUD-04); a processing register is the QA lead's file, not code. A five-day breach notice is planned until counsel confirms.

## 8. Plan and task backlog (proposal)

Calendar from `docs/process/scrum.md`: Sprint 2 5 to 11 December, Sprint 3 12 to 18 December, Sprint 4 19 to 25 December, Sprint 5 26 December to 1 January; reserve 2 to 8 January. **The date of the final presentation is not confirmed** (Q2). Each task is one card at most 8 points (Definition of Ready); split anything bigger. Acceptance is the minimum; the card adds its own.

Role abbreviations: PO project lead, BE backend lead, FE frontend lead, UX UX and documentation lead, QA QA lead, DO data and DevOps lead.

### Sprint 2: UC1 end to end (F5, F6), master data, Arabic PDF sample

| Key | Task | Who | Depends on | Acceptance (minimum) |
|-----|------|-----|------------|----------------------|
| P2-01 | Verify or build CI, Docker Compose and staging (§4: none exist). | DO | none | A failing test or lint error turns a PR red. `docker compose up` starts PostgreSQL 16, backend and frontend from the README alone. A merge to `main` is visible on staging over HTTPS by a documented procedure. `requirements.txt` gets the PostgreSQL driver. |
| P2-02 | F5 backend: defect catalogue (category, code), `Defect`, `Attachment`; service `create_defect` from a failed `Result` or standalone; `DEF-YYYY-NNNN`; up to five photos; critical severity puts the lot on hold with a `LotEvent` (BR-09); audit. | BE | data-model "later" tables agreed (RS-021) | Role and site tests incl. forbidden; reference unique under concurrency; hold created; an event in `AuditEvent` with old and new values. |
| P2-03 | F5 screens: log a defect from a failed check in five taps or fewer; standalone defect form. | FE with UX | P2-02 contract | Tap count measured and noted in the PR; AR and FR strings; RTL checked; touch targets at least 44 px; severity not by colour alone. |
| P2-04 | F6 backend: `Ncr`, `NcrDefect`, `ContainmentAction`; life cycle; the five dispositions; release by a quality manager with a reason (BR-10); lot status transitions as in §6; audit. | BE | P2-02 | A non-QM cannot release (403 test); closed NCR cannot be edited; transitions tested; references `NCR-YYYY-NNNN`. |
| P2-05 | F6 screens: NCR list and detail, containment, disposition, hold banner. | FE | P2-04 contract | Uses the existing `HoldBanner`; AR and FR; RTL; error and empty states. |
| P2-06 | F2 backend: master-data services and endpoints with deactivate; CSV import with row-level error report (MD-03). | DO | existing `masterdata` models | Import report lists row, field and reason; no delete endpoints exist; site scope tested. |
| P2-07 | F2 screens: lists, edit, deactivate, CSV import page with the error report. | UX with DO | P2-06 contract | AR and FR; bilingual names with French fallback. |
| P2-08 | F14 sample: a one-page NCR in Arabic and French rendered by the final PDF engine (WeasyPrint, embedded Arabic font, mixed Arabic and Latin digits, a table). | DO with UX | none | Opens correctly in two PDF readers; a quality professional reviews the Arabic terms; the engine choice is recorded (Q7). **Blocks F11.** |
| P2-09 | F4 completion: frequency rules in eligibility (every lot, N units, N hours, once per shift, first piece per work order); decision against the proposal with a recorded reason; re-inspection `attempt`. | PO with FE | existing F4 services | Unit tests per frequency type; an overridden decision stores its reason; Q8 answered before coding. |
| P2-10 | R7: ISO 2859-1 reference tests and the QA verification of the data file; table edition stored on every inspection. | QA with PO | none | Hand-computed examples agree with the file; unverified cells still refused; the file states its source and "to verify" status. |
| P2-11 | F1 completion: lockout, several roles per user, administrator password reset, fast user switch by badge. | BE with FE | existing `accounts` | Lockout and reset tested; permissions are the union of roles; the PIN never logged. |

### Sprint 3: CAPA, plan builder, traceability, audit viewer, dashboard. Gate: UC1 and UC2 run on staging

| Key | Task | Who | Depends on | Acceptance (minimum) |
|-----|------|-----|------------|----------------------|
| P3-01 | F7 backend: `Capa`, `CapaNcr`, `CapaWhy`, `CapaCause` (6M tags), `CapaAction`, `CapaVerification`; life cycle; `CAPA-YYYY-NNNN`. | BE | P2-04 | Opens from one or more NCRs; transitions tested; no Ishikawa drawing model. |
| P3-02 | F7 actions: owner, due date, evidence upload, owner-only visibility (BR-13). | BE | P3-01 | An owner sees only their actions (test); upload limits as in TBD-07. |
| P3-03 | F7 closure: before/after comparison (CAL-12) over equal windows, verification period (default 30 days, TBD-09), PIN re-authentication, "not effective" returns to actions. | BE | P3-01, P2-02 | Closure refused before the period elapses; closure by a non-QM refused; numbers shown side by side and the judgement stored. |
| P3-04 | F7 screens: one form with the 8D headings, 5 Whys list, 6M tags, actions, verification. | UX with FE | P3-01 contract | AR and FR; RTL; a quality manager can complete one CAPA on seed data. |
| P3-05 | F3 backend: plan version workflow (draft, pending, approved), second-user approval, administrator approval with a recorded reason where a site has one authorised user (TBD-17), version pinning. | PO | existing `plans` | A reviewer cannot be the author except under TBD-17 with a reason; rejection requires a comment; started inspections keep their version. |
| P3-06 | F3 builder: edit characteristics (attribute, variable, `stable_key` copied to new versions), sampling rule, frequency; builder screens. | PO with UX | P3-05 | Editing an approved plan creates a draft version; builds the two demonstration configurations without code changes. |
| P3-07 | F12 traceability: search by lot, work order, serial number, supplier lot; one view with inspections, defects, NCR, CAPA and release decisions. | PO with FE | P2-02, P2-04, P3-01 | Every record links to its lot view and back; site scope tested; serial list per lot optional (TBD-16). |
| P3-08 | F13 audit viewer and export: filters by user, record and period; viewable by administrators, quality managers and auditors only (AUD-05); export for auditors. | BE with QA | existing `audit` | No update or delete route for events; role test; export is itself audited. |
| P3-09 | F9 dashboard: four tiles, Pareto, recurring-defects list, filters by site, line, product, shift and period. | DO with QA | P2-02, P2-04, P3-03 | Queries tested against seed data; first-pass yield definition shown on screen; thresholds configurable. |
| P3-10 | End-to-end tests of UC1 and UC2 in `e2e/`, run on staging. | QA | P2-01..P2-05 | Both scenarios pass on staging; failing steps are reported, not skipped. **This is the MVP gate.** |

### Sprint 4: reports, languages, backup, hardening, then Should items

| Key | Task | Who | Depends on | Acceptance (minimum) |
|-----|------|-----|------------|----------------------|
| P4-01 | F11: lot inspection report PDF; NCR/8D PDF (also used by F7); period report of nonconformities and corrective actions with closure status (Excel, CSV); Excel and CSV export of any list; each export audited. | DO with QA | P2-08, P3-03 | Arabic and French render correctly; the monthly quality summary is **not** built; exports appear in the audit log. |
| P4-02 | F14 complete: all strings in AR, FR, EN; RTL defects fixed on every UC1 and UC2 screen; terminology review. | UX with FE | all screens | No mixed-direction defect on UC1 and UC2 screens (NF7); terms signed by the reviewer. |
| P4-03 | F18: nightly dump of database and files to separate storage; restore tested once on staging; retention setting; user and settings screens. | DO | P2-01 | A restore from a real dump succeeds on staging and is written up; retention default 5 years. |
| P4-04 | Usability test with five users; security review against OWASP ASVS level 2; low-end device test; measure resource use of one customer stack (NF9). | QA with DO | UC1 and UC2 on staging | Results recorded in `docs/` (anonymised, no real names); the measured cost replaces the assumed hosting cost in the plan. |
| P4-05 | Should items, in this order, only when every Must item meets its definition: F19, F8, F17, F20, F10. | owners in §3 | Musts done | Each starts as its own card with acceptance written at refinement. F15 is not among them. |

### Sprint 5: fixes, demonstration data, documentation, final presentation

| Key | Task | Who | Acceptance (minimum) |
|-----|------|-----|----------------------|
| P5-01 | Fix list from the Sprint 4 tests; remove mocks that shadow real endpoints. | all | A written list of what was fixed and what was not. |
| P5-02 | Demonstration data for the two configurations (O7): one set for machined parts (variable characteristics with limits, first piece, gauges if F17 is done) and one for electronics assembly (attribute sampling, cosmetic defect catalogue). Synthetic data only, imported through F2 and F3 screens, no code change between the two. | PO with UX | Both load idempotently from a script and from the interface; no real plant, person or part number. |
| P5-03 | User guide, installer, website, demo video, final presentation of UC1 to UC3 reported against objectives and metrics. | UX, DO, PO | Presentation rehearsed on staging with demonstration data. |

## 9. Starter prompts for coding tools

Paste after "Read `AGENTS.md`, `Crucible_Agent_Context.md` and the relevant sections of the specification, then work only on card <ID>."

1. **Backend feature:** "Read the card, relevant product requirements and the data model. Say in five lines what will change (models, services, endpoints, audit events, permission checks) and stop for approval. Then write the migration, the service functions (business rules only there), thin DRF views, and tests: success, validation errors, forbidden by role, forbidden by site, audit event written, and a concurrency test if a reference or `version` is involved. Do not touch other apps; call them through their service functions. List what you did not verify."
2. **Endpoint contract first:** "The card needs an endpoint that is not in the repository. Propose the contract only: path under `/api/v1/`, method, request and response JSON, error codes in the existing error format, role and site rules, idempotency or If-Match if relevant. Write it as a block I can paste in the card. Do not write code until it is approved."
3. **Frontend screen:** "Use only components from `frontend/src/design-system` and `frontend/src/components`. All text through the i18n files in French, Arabic and English; CSS logical properties only; touch targets at least 44 px; severity never shown by colour alone; no pre-selected answers. Cover loading, empty, error and forbidden states. Check the screen in RTL and LTR and say how. Do not rely on `src/mocks` for anything the card needs from the server."
4. **Review (for the reviewer, not the author):** "Review this diff against the card, the specification, agent context and `AGENTS.md`. Check in this order: business rule in a service and not in a view or the browser; role and site checks with a forbidden test; audit event; no deletion; no hard-coded text or industry term; logical CSS properties; no invented standard value; tests that would fail if the rule were removed. List findings by severity. Do not approve or merge."

## 10. Decisions already taken (do not reopen without the PO)

| # | Decision |
|---|----------|
| D1 | First market: precision-machined parts and electronics or accessories assembly, one codebase, configuration only (O7). |
| D2 | Must features committed for the Week-14 demonstration: F1 to F7, F9, F11 to F14, F18. Each has a narrow definition of done (§2). |
| D3 | Should: F8, F10, F15 (after the project), F17, F19, F20. Could: F16, F21. Order of building Should items: F19, F8, F17, F20, F10. |
| D4 | F7 is one CAPA form with the 8D headings; root cause is a free-text 5 Whys list with 6M tags; no drawn Ishikawa; the closure rule (BR-11) stays. |
| D5 | F10 charts show only after 20 subgroups; Cp, Cpk and Ppk show the formula and a stability check first, and warn below 25 subgroups, when out of control, or for a one-sided characteristic (no normal distribution assumed). |
| D6 | The monthly quality summary PDF and custom layouts come after the project; the period report for audits (Excel, CSV) is in version 1. |
| D7 | Offline mode (F15) is built after the demonstration; its prototype is left untouched. |
| D8 | Document control is out of version 1; a controlled-documents register is reconsidered only if two interviewed plants name it a purchase condition. |
| D9 | ISO 2859-1 values are never invented; the edition is stored on every inspection; unverified cells are refused. |
| D10 | One deployment per customer; hosting cost per customer is measured in Sprint 4 (NF9) and replaces the assumption. |
| D11 | The Scrum Master stays the frontend lead (the Scrum agreement); duty rotates weekly if the frontend load exceeds the plan. |
| D12 | The reviewer is never the author. The QA lead does not sign off the QA lead's own screens: the frontend lead checks the definition of done for F9, F11, F13. |
| D13 | Complete delivery baseline (26 Dec 2026): F4, F5, and F9 replace the earlier F4-only baseline. Re-inspection after rejection and QM release is enabled (`attempt > 1`). New frontend design (`crucible.css`), role-based plan approval with recorded self-review reason (decision 49), interim sampling table for dev/demo only (blocked in `prod`, decision 4), and QM-only proposal override (decision 18) are accepted. |

## 11. Questions that need an answer (stop and ask the PO)

| # | Question | Needed by | Default to use meanwhile |
|---|----------|-----------|--------------------------|
| Q1 | Confirm or change proposed defaults for sampling rules, frequencies, uploads, CAPA verification, administrator reset, optional serials and one-manager plan approval. | Sprint 2 planning | Use only the specification and this context; unresolved standards or business values need a PO decision. |
| Q2 | Date of the final presentation and whether the week of 2 January is available. | now | Sprint 5 ends 1 January; 2 to 8 January reserved. |
| Q3 | Weekly hours available per member, and the Scrum Master's real frontend load. | Sprint 2 planning | 2.5 productive days per person per week. |
| Q4 | Access to the ISO 2859-1:2026 text and to SPC constant tables from a licensed source. | Sprint 2 | Existing partial table; no new cells. |
| Q5 | Is CI, Docker and staging already planned in a card, and who has the hosting credentials? | now | Task P2-01 is proposed. |
| Q6 | Where do the ANPDP enquiry and the processing register stand (R1)? | Sprint 2 | No personal data beyond §7. |
| Q7 | PDF engine (WeasyPrint proposed), Arabic font, and digit convention (Arabic-Indic or Western) per document. | P2-08 | Western digits, Arabic text, one embedded font, to be reviewed. |
| Q8 | Meaning of "every N hours" and "once per shift" when no inspection ran in the previous window (does a missed window block the lot?). | P2-09 | Eligibility shows the plan is due; nothing blocks. |
| Q9 | Names of the two demonstration configurations' defect catalogues and severities, and who reviews them. | Sprint 5 | Generic synthetic catalogues. |
## 12. Repository alignment

- The v1.2 specification is the product and business baseline; this file is the team-agreed implementation context.
- `docs/srs/SRS.md` is a stable-ID index, not a competing requirements document.
- `docs/architecture/data-model.md` records technical design and must remain consistent with both sources.
- Trello is the live source for cards, owners, priorities and status. The process documents describe how the team works; they do not carry a duplicate backlog or override product decisions.
- The F4, F5, and F9 delivery (including the new frontend design in `crucible.css`) is the repository baseline as of 26 December 2026. See `handover/README.md` and `backend/docs/decisions.md` (decisions 47–55).

## 13. Reporting back

After each card: the pull request link, what was verified (commands run and results), what was not verified, and any question that blocks the next card. Never report a check that was not run. If a task needs a decision that is not in §10, stop and ask; do not guess.
