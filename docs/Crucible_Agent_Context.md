# Crucible — Agent Context & Sprint Plan

**Updated:** 26 December 2026 · **Spec:** [`Crucible_Specification_v1.2.md`](specification/Crucible_Specification_v1.2.md) · **Workflow rules:** [`AGENTS.md`](../AGENTS.md) · **Local setup:** [`handover/README.md`](../handover/README.md)

## 1. Product & Current Baseline

Crucible is a configurable, industry-agnostic quality-control web app in **Arabic (RTL), French, and English**. Chain: **plan → inspection → defect → NCR (lot hold & disposition) → CAPA (8D) → verified closure**, all site-scoped and audited.

- **Stack:** Python 3.12, Django 5.2 + DRF, **PostgreSQL 16** (no SQLite); React + strict TypeScript (Vite, `crucible.css` light/dark theme).
- **Done on `main`:** `core`, `accounts` (Argon2id, PIN, lockout, forced password change, anonymisation, role+site matrix), `masterdata` (models/admin only), `lots` (`WorkOrder`, `Lot`, `LotEvent`, hold/release/mark-ready), `plans` (models/services/`PlanReview`/admin only), `inspections` (**F4** + re-inspection after rejection & release), `attachments`, `defects` (**F5**), `analytics` (**F9** dashboard & Pareto; NCR/CAPA KPIs return `NO_DATA`), `audit` (PostgreSQL append-only trigger). Frontend has live F4, F5, F9 screens.
- **Accepted decisions (do not reopen):** role-based plan approval with recorded self-review reason (dec. 49); interim MIL-STD-105E sampling table for dev/demo only, refused in `prod` (dec. 4); QM-only proposal override (dec. 18); re-inspection enabled after rejection & QM release via `attempt > 1` (dec. 55); new `crucible.css` design accepted; F15 offline code stays switched off.
- **Out of scope for the 4 sprints:** F8, F10, F15, F16, F17, F19, F20, F21, CV/PLC/ERP/mobile/biometrics/drawn Ishikawa.

## 2. Non-Negotiable Domain Rules

- **No deletion:** deactivate (`active=False`) instead of deleting (BR-06). Closed records are immutable (BR-07).
- **Audit & scope:** every write calls `record_audit` in the same transaction; every query uses `scope_to_sites`; every endpoint checks `HasAction(...)`.
- **No silent holds/releases:** rejected inspection or critical defect holds the lot; only a Quality Manager releases a held lot with a reason (BR-08, BR-09, BR-10).
- **Permission parity:** `backend/apps/accounts/permissions.py` and `frontend/src/lib/permissions/permissions.ts` must match (`test_auth_contract.py` fails on drift).
- **Standards:** never invent ISO 2859-1 or SPC constants. Keep all UI text in `fr.ts`, `ar.ts`, `en.ts`; CSS logical properties only; touch targets ≥ 44 px; severity never by colour alone.
- **Never commit:** `.env`, secrets, customer/personal data, raw interviews, CSV exports, or `backend/reports/`.

## 3. Four-Sprint Roadmap (2–3 days each, Musts only)

| Sprint | Goal | Deliverables |
|---|---|---|
| **Sprint 1** | Unblock UC1/UC2 + CI | **F6** NCR (BE+FE) · **F2** Master data API, CSV import & UI (DO+UX) · **CI** GitHub Actions (DO) · **F11 spike** 1-page WeasyPrint AR/FR PDF (DO) · **QA** F4/F5 tablet check & F6 security review |
| **Sprint 2** | Closure & config | **F7** CAPA (8D, 5 Whys, 6M, owner-only actions, CAL-12, PIN closure) · **F3** Plan builder API + UI · **F13** Audit viewer API + UI |
| **Sprint 3** | UC1–UC3 end to end | **F11** PDF/Excel/CSV reports (audited) · **F12** Lot traceability view · **F9** wire live F6/F7 KPIs · **F18** backup script, tested restore & settings UI |
| **Sprint 4** | Demo lock | **F14** AR/FR/RTL sweep · **F1** remaining minor gaps · **O7** dual-config demo data · **E2E** UC1–UC3 on staging · bug fixes only |

---

## 4. Sprint 1 — Execute in Order

### Kickoff prompt (paste to your agent; replace `<ROLE>` and `<TASK>`)

```text
You are <ROLE> on Crucible. Read AGENTS.md and docs/Crucible_Agent_Context.md only.
Do <TASK> from §4 in the exact commit order listed. Edit only your owned files.
Run your checks before pushing. Stop and ask before changing a contract, editing
another owner's file, or adding an unapproved dependency. Never push to main.
Stage files by name (never `git add .`). Report: what works, commands run, what was not verified.
```

### Merge order

`PO` (contracts ready) → **`DO-1` (CI)** → **`BE-1` (F6 API)** → **`DO-3` (F2 API)** → **`FE-1` (F6 UI)** → **`UX-1` (F2 UI + i18n)**. `DO-2` (PDF spike) and `QA-1` run in parallel.

### Frozen contracts (camelCase JSON, UUID v4, UTC, `expectedVersion`/`If-Match`, `apps/core/errors.py`)

**Status: Confirmed by PO (26 December 2026) — Sprint 1 is green-lit.** All agents may code against these contracts immediately.

**F6 NCR** (`backend/apps/ncr/`, `/api/v1/`):
- **Models:** `Ncr` (`reference` via `next_reference("NCR")`, `site`, `lot`, `inspection?`, `status`: `OPEN|CONTAINED|DISPOSITIONED|CLOSED`, `title`, `description`, `affected_quantity > 0`, `opened_by`, `disposition?`: `REWORK|SCRAP|USE_AS_IS|RETURN_TO_SUPPLIER|REGRADE`, `justification`, `decided_by?`, `decided_at?`, `disposition_done_at?`, `closed_by?`, `closed_at?`), `NcrDefect` (unique `ncr, defect`), `ContainmentAction` (`ncr`, `description`, `done_by`, `done_at`).
- **Permissions:** `ncr.view` (`QM, IN, SU, AU`), `ncr.open` (`QM, IN, SU` — remove from `NOT_YET_AVAILABLE`), `ncr.contain` (`QM, IN, SU`), `ncr.disposition` (`QM`, also covers close).
- **Endpoints:**
  - `GET /ncr` (`status`, `lotCode`, `disposition`, `q`) · `POST /ncr` (`Idempotency-Key`; `{ lotCode, inspectionId?, defectRefs?, title, description, affectedQuantity }`)
  - `GET /ncr/{ref}` (includes `defects`, `containmentActions`, lot hold status, `allowedActions`)
  - `POST /ncr/{ref}/containment` (`{ description, expectedVersion }` → `CONTAINED`)
  - `POST /ncr/{ref}/disposition` (`{ disposition, justification, expectedVersion }` → `DISPOSITIONED`)
  - `POST /ncr/{ref}/close` (`{ expectedVersion }` → `CLOSED`, immutable)
- **Lot release:** reuse `POST /api/v1/lots/{code}/release` (`lot.release`, QM only). Closing an NCR never auto-releases a held lot.
- **Audit:** `NCR_OPENED`, `NCR_CONTAINMENT_ADDED`, `NCR_DISPOSITION_DECIDED`, `NCR_CLOSED`.

**F2 Master Data** (`backend/apps/masterdata/`, `/api/v1/masterdata/`):
- **Resources:** `sites`, `lines`, `stations`, `shifts`, `product-families`, `products`, `suppliers`, `units`, `defect-categories`, `defect-codes`, `part-zones`.
- **Endpoints** (`masterdata.manage` = `A, QM`; site-scoped for `lines`, `stations`, `shifts`; **no `DELETE`**):
  - `GET /masterdata/<resource>` (`active=true|false|all`, `q`) · `POST /masterdata/<resource>` · `PATCH /masterdata/<resource>/{id}` (`expectedVersion`)
  - `POST /masterdata/<resource>/{id}/deactivate` and `/activate` (`expectedVersion`)
  - `POST /masterdata/import/{products|work-orders|lots}` (multipart UTF-8 CSV ≤ 2 MB, `?dryRun=true`) → `{ importedCount, failedCount, dryRun, errors: [{ row, field, code, message }] }`
- **Audit:** `MASTERDATA_CREATED`, `MASTERDATA_UPDATED`, `MASTERDATA_DEACTIVATED`, `MASTERDATA_ACTIVATED`, `MASTERDATA_IMPORTED`.

### Tasks by role

**PO — Review & merge gate**
- Owns: `docs/Crucible_Agent_Context.md`, `docs/architecture/data-model.md`, PR merges.
- Steps:
  1. Confirm §4 contracts above (no code changes until confirmed).
  2. Merge PRs strictly in the merge order above once checks are green.
  3. Update `docs/architecture/data-model.md` only if a contract field changes.

**DO-1 — CI workflow** *(merge 1st)* · branch `ci/S1-DO-github-actions`
- Owns: `.github/workflows/ci.yml`
- Commits:
  1. `ci: add backend pytest, ruff, migration, and sampling checks` (Python 3.12 + PostgreSQL 16 service; run `makemigrations --check --dry-run`, `check_sampling_table`, `ruff check .`, and `CRUCIBLE_FRONTEND_DIR=../frontend CRUCIBLE_REQUIRE_FRONTEND=1 pytest`).
  2. `ci: add frontend typecheck and build job` (Node 20.19+; `npm ci`, `npm run typecheck`, `npm run build`).
- Done when: PR runs both jobs and fails cleanly on a broken check.

**DO-2 — WeasyPrint AR/FR PDF spike** *(parallel)* · branch `chore/S1-DO-pdf-spike`
- Owns: `backend/apps/reports/` (spike command only), `infra/pdf-spike/`
- Commits:
  1. `build(deps): add WeasyPrint spike command for AR/FR sample NCR` (self-hosted Arabic font, RTL table, mixed digits, no CDN).
  2. `docs(reports): record PDF engine and font findings` (system deps, rendering result in two readers).
- Done when: 1-page sample opens cleanly in two PDF readers (unblocks Sprint 3 F11).

**DO-3 — F2 Master data API & CSV import** *(merge 3rd)* · branch `feat/S1-DO-masterdata-api`
- Owns: `backend/apps/masterdata/` (`services.py`, `serializers.py`, `views.py`, `urls.py`, `csv_import.py`, `tests/`), 1 `include` line in `backend/config/urls.py`.
- Commits:
  1. `feat(masterdata): add services with audit and deactivate`
  2. `feat(masterdata): expose DRF endpoints without delete`
  3. `feat(masterdata): add CSV import with dry-run and row errors`
  4. `test(masterdata): cover CRUD, site scope, 403, version conflict, and CSV import`
- Done when: no `DELETE` route exists; `pytest` + `ruff check .` green; matches §4 contract.

**BE-1 — F6 NCR backend** *(merge 2nd)* · branch `feat/S1-BE-ncr-backend`
- Owns: `backend/apps/ncr/`, `backend/apps/accounts/permissions.py`, `backend/config/settings/base.py`, 1 `include` line in `backend/config/urls.py`.
- Commits:
  1. `feat(ncr): add Ncr, NcrDefect, and ContainmentAction models`
  2. `feat(accounts): enable NCR permission actions` (coordinate parity with `FE-1` for `test_auth_contract.py`)
  3. `feat(ncr): implement lifecycle services and audit events`
  4. `feat(ncr): expose NCR REST endpoints`
  5. `test(ncr): test lifecycle, concurrency, audit, 403, cross-site 404, and immutability`
- Done when: `pytest` (incl. `test_auth_contract.py`), `ruff check .`, `makemigrations --check` green.

**FE-1 — F6 NCR UI** *(merge 4th)* · branch `feat/S1-FE-ncr-ui`
- Owns: `frontend/src/features/ncr/`, `frontend/src/lib/permissions/permissions.ts`, `frontend/src/app/{router.tsx,navigation.ts}`.
- Commits:
  1. `feat(ncr): add types, service, and query hooks` (live API only)
  2. `feat(ncr): build NCR list and open-NCR form`
  3. `feat(ncr): build NCR detail with containment, disposition, close, and lot release link` (reuse `HoldBanner`)
  4. `feat(app): wire NCR routes, nav item, and permissions` (sync `permissions.ts` with `BE-1` + `masterdata.manage` for `UX-1`)
- Done when: `typecheck && build` green; full UC2 flow works live in FR and AR (RTL); non-QM sees no QM controls.

**UX-1 — F2 Master data UI & shared i18n** *(merge 5th)* · branch `feat/S1-UX-masterdata-ui`
- Owns: `frontend/src/features/admin/`, `frontend/src/i18n/locales/{fr,ar,en}.ts`.
- Commits:
  1. `feat(i18n): add FR, AR, and EN keys for F2 and F6` (coordinate `ncr.*` keys with `FE-1`; full key parity)
  2. `feat(admin): add master data list, create, edit, and deactivate screens` (no delete buttons; `name_ar` falls back to French)
  3. `feat(admin): add CSV import page with dry-run and row error report`
- Done when: `typecheck && build` green; RTL/LTR checked; zero hardcoded UI strings. *(Ask `FE-1` for the 2-line router/nav link inside `/admin`.)*

**QA-1 — Verification & test checklist** *(parallel)* · branch `test/S1-QA-sprint1-verification`
- Owns: `e2e/`, `docs/research/` (anonymised notes only).
- Commits:
  1. `docs(qa): record F4/F5 tablet and RTL check`
  2. `test(e2e): add UC2 NCR smoke and forbidden-access checklist`
  3. `docs(qa): list Arabic terms needing native review`
- Done when: blockers logged with repro steps; verified vs. not-verified stated clearly.

### Sprint 1 merge gate

- [ ] `DO-1` CI green on `main`
- [ ] Live smoke test: open NCR → contain → disposition → close → QM release held lot; create/deactivate master data + dry-run CSV import with 1 bad row
- [ ] `DO-2` PDF sample opens cleanly in two readers
- [ ] `git status` clean of `.env`, customer data, and `backend/reports/`
