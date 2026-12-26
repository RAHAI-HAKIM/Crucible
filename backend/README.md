# Crucible backend

Django 5.2 LTS + Django REST Framework + PostgreSQL 16 backend for Crucible, the ENSIA quality-control and
defect-tracking application. It is built from scratch from **Specification v1.2** and the **latest F4/F5/F9
frontend**; nothing from the old repository backend is reused.

Current state (25 December 2026): F4 inspection management, F5 defect management and F9 dashboard and analytics
are built and verified in a browser against the real frontend. **F9 is formally accepted** for the currently agreed
scope (25 Dec 2026). **F4 and F5 are not yet formally accepted:** their browser verification has passed, and a
physical-tablet session and a native Arabic review remain. Nothing here is production-ready. The interim sampling
table is **not verified** and must not be used for real production decisions. The frontend is not under Git; the
F9 acceptance baseline is frontend tree `85ad2fea…` and the current F4/F5 candidate is `2853488a…`. See
[docs/status.md](docs/status.md) for the acceptance status, the evidence, what is provisional, what is deferred and
the known limitations; [docs/evidence-index.md](docs/evidence-index.md) lists where every record is.

## Requirements

- Python 3.12
- PostgreSQL 16 (Docker Compose file included, or a local install)
- Node 20+ only if you also run the frontend

## Set up

```bash
python3.12 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements/dev.txt
cp .env.example .env                 # adjust if your database differs

docker compose up -d                 # PostgreSQL 16 on localhost:5432 (decision 9)
python manage.py migrate
python manage.py seed_demo --password 'choose-a-demo-password' --pin 1234
python manage.py runserver           # http://localhost:8000
```

Without Docker, create the database yourself (`createdb crucible`, user and password as in `.env`).

- Sign in: <http://localhost:8000/accounts/login/> with a demo work ID, for example `QM-0102` (quality manager),
  `QI-0417` (inspector), `PS-0233` (supervisor), `AD-0007` (administrator), `AU-0050` (auditor).
  All demo users get the password you passed to `seed_demo`.
- Admin (master data, plans, users, settings): <http://localhost:8000/admin/> as `AD-0007` or `QM-0102`.
- API schema: <http://localhost:8000/api/schema/>; Swagger UI at <http://localhost:8000/api/docs/> (dev only).

For a first bootstrap account without demo data: `python manage.py createsuperuser` (asks for a work ID).

User life cycle (decision 51): a password set by an administrator in the admin is temporary; the user chooses a
new one at `/accounts/password/` at the next sign-in. To remove the personal data of a departed user
(irreversible): `python manage.py anonymise_user <work_id> --yes`.

Offline (decision 52): not part of the current release. Live frontend builds do not queue writes made without a
connection; `VITE_OFFLINE_QUEUE=on` re-enables the retained queue for experiments only.

## Run the frontend against it

See [docs/frontend-integration.md](docs/frontend-integration.md). In short, in the frontend folder:

```bash
VITE_API_MODE=live npm run dev       # http://localhost:5173, /api and /accounts forwarded to :8000
```

## Verify F4

```bash
python manage.py check_sampling_table          # table metadata, checksum, structure, and whether this mode may use it
# automatic tasks stay off until the plant sets the due delay (decisions 6, 47); check crucible.W001 warns until then.
# Sets the delay (audited) and creates the missing tasks of lots already waiting, e.g. 120 minutes:
python manage.py configure_task_schedule --due-delay-minutes 120
python manage.py generate_inspection_tasks     # idempotent; run again any time
pytest apps/inspections tests/contract         # F4 lifecycle, sampling, tasks and contract tests
```

Then, with the frontend in live mode, sign in as the demo inspector (`QI-0417`), open **Inspections**, start
the task of `LOT-24-1188`, record results (mark one "not measured", then use the "Measure now" button in that notice
to measure it), review and sign with the PIN given to `seed_demo`. A rejected inspection holds its lot; sign in
as `QM-0102` to release it from the lot page. In `prod` mode, starting an ISO 2859-1 inspection answers 409
`sampling_table_unverified`: the interim table is for dev, test and demo only. It is **not verified**: it
has not been checked cell by cell against an authoritative copy of the standard, and must not be used for real
production decisions. Browser results and open lines are in [docs/f4-browser-checklist.md](docs/f4-browser-checklist.md).

## Verify F5

```bash
pytest apps/defects apps/attachments tests/contract   # F5 lifecycle, photos and contract tests
python manage.py purge_orphan_attachments              # run hourly from cron in a real deployment
```

With the frontend in live mode, sign in as `QI-0417`, open **Defects**, report a defect with a photo, then a
critical one on `LOT-24-1183` (the lot goes to HELD). Sign in as `QM-0102` to triage, reject and export. The
administrator (`AD-0007`) may export the defect list and download linked photos of their sites through the
API (spec §5.2), but has no defect pages. The
browser checks still to be done are in [docs/f5-browser-checklist.md](docs/f5-browser-checklist.md).

## Verify F9

```bash
pytest apps/analytics tests/contract/test_f9_contract.py   # formulas on hand-built data, scoping, contracts
pytest tests/contract                                      # all frontend contract tests (keys, value types, nulls)
```

The contract tests check field names, value types, literal values and nullability against exact copies
(line endings aside) of the frontend's TypeScript types. No deviation is currently known.

With the frontend in live mode, sign in as `QM-0102` and open **Dashboard**. The KPIs need signed
inspections: below 30 inspected units in the period the rate tiles say "insufficient data", and NCR and CAPA
tiles say "no data" (F6 and F7 are not built). Browser results and open lines are in
[docs/f9-browser-checklist.md](docs/f9-browser-checklist.md).

## Tests and checks

The tests need PostgreSQL (the audit trail's append-only trigger and the constraints are PostgreSQL features).

```bash
pytest                               # whole suite
pytest --cov --cov-report=term       # with coverage
python manage.py makemigrations --check --dry-run
ruff check . && ruff format --check .
```

### Frontend contract comparisons

`tests/contract` compares the backend's copies of the frontend types, the permission tables and the role
names with the real frontend checkout. Two variables control where it is and what a missing checkout does:

| Variable | Default | Effect |
|---|---|---|
| `CRUCIBLE_FRONTEND_DIR` | `/mnt/project-files/crucible/frontend` | Path of the frontend folder (the one holding `src/`). |
| `CRUCIBLE_REQUIRE_FRONTEND` | unset | `1` makes a missing frontend **fail** the comparison tests instead of skipping them. |

Without the frontend the comparison tests are skipped and the rest of the contract tests still run. The end of
the pytest output always says which happened, e.g.
`frontend contract comparisons: SKIPPED (7 tests); CRUCIBLE_FRONTEND_DIR=/nope; CRUCIBLE_REQUIRE_FRONTEND=0`.
For a release check, run with the frontend present and `CRUCIBLE_REQUIRE_FRONTEND=1`:

```bash
CRUCIBLE_FRONTEND_DIR=../frontend CRUCIBLE_REQUIRE_FRONTEND=1 pytest tests/contract
```

## Settings modules

| Module | Use |
|---|---|
| `config.settings.dev` | Local development (DEBUG, Vite origin trusted for CSRF) |
| `config.settings.demo` | Demonstrations with seed data, no DEBUG |
| `config.settings.test` | Tests (used automatically by pytest) |
| `config.settings.prod` | Production: refuses to start without secrets; secure cookies, HSTS, HTTPS |

Business values such as lockout thresholds live in the **Setting** table (admin → Core → Settings) and are
listed with their source in `apps/core/settings_registry.py`. The inspection task due delay has **no default**:
automatic tasks stay off until the team sets it (decisions 6 and 14).

## Troubleshooting

- `/api/v1/auth/me` returns 401: you are not signed in; open `/accounts/login/` first.
- `no_site_assigned` / `no_role_assigned`: give the user a site and a role in the admin.
- Login says the account is locked: wait 15 minutes, or use the admin action "Unlock login and PIN".
- `CSRF Failed` from the frontend: the frontend origin must be in `CSRF_TRUSTED_ORIGINS` (`.env`).

## Layout

```
config/            settings per mode, urls
apps/core          errors, request ID, pagination, idempotency, concurrency, references, settings, events
apps/accounts      users, roles, sites, login page, lockout, PIN, permission matrix
apps/audit         append-only audit trail
apps/masterdata    sites, lines, stations, shifts, products, suppliers, units, severities, defect catalogue
apps/lots          work orders, lots, lot history, hold and release
apps/plans         inspection plans, versions, characteristics, approval
apps/inspections   F4: sampling service and tables, tasks, inspections, results, corrections, signing
apps/attachments   F5: photo upload, permission-checked download, orphan purge
apps/defects       F5: defect reporting, triage, rejection, recurrence flag, inbox, export
apps/analytics     F9: dashboard metrics, drill-downs, recurring-defect list (read-only, no tables)
seed/              demo configurations (machining, electronics assembly)
tests/             factories, project-level, support and frontend contract tests
docs/              API conventions, decisions, status, frontend integration, browser checklists
```
