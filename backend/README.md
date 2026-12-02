# Backend — Django modular monolith

> Status: **F4 backend** (sprint 1). Run guide: root README, "Running F4".

| Path | Role |
|------|------|
| `apps/core` | UUID base model, references (`INS-2026-0001`), settings, error format |
| `apps/accounts` | User (work ID login, Argon2id, hashed PIN), roles, sites, permission matrix |
| `apps/masterdata` | Sites, lines, stations, shifts, products, units, severities, work orders, lots, lot events |
| `apps/plans` | Plans, versions, characteristics (seeded; no editing screens yet) |
| `apps/inspections` | F4 services (rules), presenters (JSON for the frontend), views, sampling, seed |
| `apps/audit` | Append-only audit events |

- API: `/api/v1/...`, the paths the frontend already calls (see `apps/inspections/urls.py`).
- Rules live in `apps/inspections/services.py`; the server evaluates every result and computes the proposal.
- ISO 2859-1 values: `apps/inspections/data/iso2859_1.json`, only cells three published copies agree on;
  QA must still verify them against the standard (RS-009). Other cells are refused, never guessed.
- Inspection tasks are derived from lots with an approved plan; there is no task table yet.

**Lead:** Backend lead · **Stack:** Python 3.12, Django, Django REST Framework,
PostgreSQL 16, NumPy/SciPy, WeasyPrint.

## Planned structure (Not Decided yet)

```text
backend/
├── pyproject.toml          dependencies + ruff, mypy, pytest configuration
├── manage.py
├── .env.example            every environment variable, with safe example values
├── config/                 Django project (settings split by environment)
│   ├── settings/
│   │   ├── base.py
│   │   ├── dev.py
│   │   ├── test.py
│   │   └── prod.py
│   ├── urls.py
│   └── wsgi.py
├── apps/                   one Django app per domain module (spec §7.1)
│   ├── core/               shared base models (timestamps, site scoping, soft-deactivation)
│   ├── accounts/           F1  users, six roles, site access, PIN, Argon2id
│   ├── masterdata/         F2  sites, lines, products, lots, suppliers, shifts, defect catalogue
│   ├── plans/              F3  versioned inspection plans + approval
│   ├── inspections/        F4  execution, ISO 2859-1 sampling, accept/reject
│   ├── defects/            F5  defect records + photos
│   ├── ncr/                F6  NCR, containment, disposition, lot hold/release
│   ├── capa/               F7  CAPA, 5 Whys, Ishikawa, effectiveness check
│   ├── notifications/      F8  e-mail + in-app, escalation
│   ├── analytics/          F9, F10  indicators, Pareto, control charts, Cp/Cpk
│   ├── reports/            F11 PDF (Arabic/French) and Excel/CSV exports
│   ├── audit/              F13 append-only audit log
│   ├── suppliers/          F16 (Could)
│   └── gauges/             F17 (Could)
├── locale/                 ar/, fr/ translation catalogues
└── tests/
    └── reference/          ISO 2859-1 tables, SPC worked examples (SRS VER-02)
```

## Rules

- A module talks to another module through its service functions, not by reaching into its models' internals.
- Every endpoint declares its permission (role **and** site).
- Calculations (sampling, indicators, SPC) are pure functions in `services/` with unit tests against reference values.
- Periodic jobs (escalations, backups) are Django management commands run by the host scheduler.
