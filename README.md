# Crucible

**Quality control and defect tracking on the production line.**

Crucible is a configurable, industry-agnostic web application that lets manufacturers
record production-line inspections, log defects with evidence, manage non-conformance
reports (NCR) and follow corrective and preventive actions (CAPA) through to verified
effectiveness — all traceable by lot, in **Arabic (RTL) and French**.

> ENSIA — third-year software development project · Group 2, Team 4 · 2026–2027

---

## Contents

- [What Crucible does](#what-crucible-does)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Known limitations](#known-limitations)
- [How we work](#how-we-work)
- [Documentation](#documentation)
- [License](#license)

## What Crucible does

```mermaid
flowchart LR
    P[Approved inspection plan] --> I[Inspection:<br/>sample and measure]
    I -- all checks pass --> A[Lot accepted,<br/>record kept]
    I -- fail --> D[Defect logged:<br/>type, severity, photo]
    D --> N[NCR opened, lot on hold,<br/>disposition decided]
    N --> R[Root cause:<br/>5 Whys with 6M tags, 8D]
    R --> C[CAPA actions:<br/>owner and due date]
    C --> E{Effective?}
    E -- yes --> X[Closed and signed]
    E -- no --> C
```

The Week-14 demonstration commits to **Must** features F1–F7, F9, F11–F14 and F18.
**Should:** F8 notifications, F10 SPC, F17 gauge calibration, F19 read-only API and F20
first-article report. **Could:** F16 supplier quality and F21 measuring-machine import.
F15 offline mode is explicitly after the project; do not build it for the Week-14 demo.

F7 uses a free-text 5 Whys list with optional 6M tags, not a drawn Ishikawa diagram.
F11's monthly quality-summary PDF is also after the project; the period audit report is in
scope. See the [SRS index](docs/srs/SRS.md) for stable IDs, and check requirement meaning
against the adopted [specification](docs/specification/Crucible_Specification_v1.2.md)
and [agent context](docs/Crucible_Agent_Context.md).

**Design principle:** the software knows nothing about any industry. Products, characteristics,
tolerances, defect catalogues, severities, sampling rules and terminology are *configuration
data*, never code.

## Tech stack

| Layer | Choice |
|-------|--------|
| Web client | React + TypeScript (Vite), RTL through CSS logical properties |
| Backend | Python 3.12, Django + Django REST Framework |
| Database | PostgreSQL 16 (required; SQLite is not supported by this backend) |
| Calculations | Sampling, indicators and SPC belong in backend services |
| Charts / PDFs | ECharts for the F9 dashboard; WeasyPrint is planned |
| Deployment and tests | pytest suite and Playwright scripts in `backend/`; Docker Compose for the local database only; CI and deployment are not configured |

## Repository layout

```text
G2-Team4/
├── backend/          Django modular monolith (one Django app per domain module)
├── frontend/         React + TypeScript client (management UI + shop-floor UI)
├── e2e/              Playwright test placeholder (not configured)
├── infra/            Deployment placeholder (not configured)
├── handover/         Delivery notes of this branch: sources, test results, open points
├── docs/
│   ├── specification/ Adopted product specification and business plan
│   ├── srs/          Stable requirement-ID index, derived from the specification
│   ├── process/      Scrum agreement, Trello guide, templates and sprint records
│   ├── research/     Practitioner interview guide and anonymised research
│   └── architecture/ Technical data model
├── .github/          PR template and CODEOWNERS (CI workflows not configured)
├── CONTRIBUTING.md   Branches, commits, pull requests, reviews
└── README.md
```

This branch contains F4 (inspections), F5 (defects) and F9 (dashboard). It replaces the F4 baseline
of `main` in `backend/` and `frontend/`; see [handover/](handover/README.md) for what changed and what
was tested. The end-to-end scripts for this version are in `backend/e2e/`. Each top-level
folder has a **lead** (see [CODEOWNERS](.github/CODEOWNERS)) who reviews
changes to it, but everyone writes code everywhere. The mapping follows §14 of the
specification:

| Folder | Lead role |
|--------|-----------|
| `backend/` | Backend lead |
| `frontend/` | Frontend and PWA lead |
| `e2e/`, test plans | QA, security and compliance |
| `infra/`, `.github/workflows/` | Data, analytics and DevOps |
| `docs/` | UX, documentation and business plan · Product owner for `docs/srs/` |

## Getting started

### Prerequisites

- Git ≥ 2.40, with `core.autocrlf` left at its default; the repo's `.gitattributes` handles line endings
- Python 3.12
- Node.js 20.19 or newer, with npm
- PostgreSQL 16: Docker Desktop (the compose file is in `backend/`), or a local PostgreSQL 16
- An editor that honours [`.editorconfig`](.editorconfig)

```bash
git clone https://github.com/RAHAI-HAKIM/Crucible.git
cd Crucible
git switch review/complete-crucible
```

### 1. Backend: once

Use a **new, empty database**. The SQLite demo database of the older F4 baseline cannot be reused.
Run these in `backend/`. On Windows (PowerShell):

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements/dev.txt
Copy-Item .env.example .env
docker compose up -d
python manage.py migrate
python manage.py seed_demo --password "demo-password-2026" --pin 1234
python manage.py configure_task_schedule --due-delay-minutes 120
```

On Linux or macOS the first, second and fourth lines are:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
cp .env.example .env
```

Wait a few seconds after `docker compose up -d` so that the database is ready before `migrate`.
Without Docker, skip `docker compose up -d`, create an empty database and a user yourself, and put their
names, password and port in `.env`. Never commit `.env`.

### 2. Frontend: once

In `frontend/`:

```bash
npm ci
```

### 3. Every time: two terminals

| Where | Command |
|-------|---------|
| `backend/`, virtual environment active | `python manage.py runserver 127.0.0.1:8000` |
| `frontend/` | `npm run dev:live` → **http://localhost:5173** |

If the frontend cannot reach the backend on Windows, set
`$env:VITE_API_PROXY_TARGET = "http://127.0.0.1:8000"` in the frontend terminal before starting it.
`npm run dev` without `:live` runs the screens on fake in-browser data.

### 4. Sign in

Open http://localhost:5173; the login page appears. Seeded users: `QI-0417` inspector, `QM-0102` quality
manager, `PS-0233` supervisor, `AU-0050` auditor, `AD-0007` administrator. The password and PIN are the
ones given to `seed_demo` above. The administration is at http://127.0.0.1:8000/admin/ (`AD-0007`).

**These demo passwords are for local use only. Never use them, or the default database password of
`.env.example`, on a server that others can reach.**

### 5. Tests

The backend tests need PostgreSQL and a database user that may create databases; they use their own
`test_` database. In `backend/`, with the virtual environment active:

```powershell
$env:CRUCIBLE_FRONTEND_DIR = "../frontend"
$env:CRUCIBLE_REQUIRE_FRONTEND = "1"
pytest
python manage.py check_sampling_table
```

On Linux or macOS: `CRUCIBLE_FRONTEND_DIR=../frontend CRUCIBLE_REQUIRE_FRONTEND=1 pytest`. The two variables
make the contract tests compare the backend with the real frontend types; without them those comparisons
are skipped. In `frontend/`: `npm run typecheck` and `npm run build`.

More detail: [backend/README.md](backend/README.md) and [frontend/README.md](frontend/README.md). They were
written when the two parts lived in separate folders, so their remark that the frontend is not under Git no
longer applies here.

## Known limitations

- **Not ready for production.** The sampling table (`interim-mil-std-105e-v1`) is a complete but interim
  transcription that nobody has verified against the standard. It is marked `verified=false`, and production
  mode refuses to start an inspection that uses it. Do not use it for real acceptance decisions.
- **F6 (NCR) and F7 (CAPA) are not delivered.** Their screens are placeholders and their dashboard figures
  say "no data".
- **Offline mode (F15) is not part of this version.** Its code is present but switched off in live builds.
- F4 and F5 still need a session on a physical tablet and a native review of the Arabic wording.
- Open business decisions and smaller known issues are listed in [handover/](handover/README.md).

## How we work

We follow **Scrum** with six one-week sprints mapped onto the 14-week milestone plan.
Sprint 0 covers Weeks 1–4; Sprints 1–5 each cover two weeks.

- Backlog and sprint board: **Trello** (single source of truth for work items)
- Code, reviews and CI: **GitHub** (`main` is always demo-able; work happens on short-lived branches)
- Rules for branches, commits and pull requests: [CONTRIBUTING.md](CONTRIBUTING.md)
- Roles, ceremonies, Definition of Ready / Done: [docs/process/scrum.md](docs/process/scrum.md)

## Documentation

| Document | Purpose |
|----------|---------|
| [Specification v1.2](docs/specification/Crucible_Specification_v1.2.md) | Product scope, priorities, and business baseline |
| [Agent context](docs/Crucible_Agent_Context.md) | Agreed working context and current repository snapshot |
| [SRS index](docs/srs/SRS.md) | Stable requirement IDs used in cards and code; not an independent source |
| [Scrum working agreement](docs/process/scrum.md) | Roles, sprint calendar, ceremonies, DoR / DoD |
| [Handover notes](handover/README.md) | What this delivery branch contains, how it was tested, open points |
| [Backlog guide](docs/process/product-backlog.md) | Trello is the live source for cards and status |
| [Data model](docs/architecture/data-model.md) | Version 1, decided; backend lead review open (RS-021) |
| [Working rules](AGENTS.md) | What every member and coding tool must follow |
| [Trello setup](docs/process/trello-setup.md) | How the board is organised |
| [Interview guide](docs/research/interview-guide.md) | Practitioner interviews (objective O5, risk R3) |

## Team

The six specialist lead roles and accountabilities are defined in the canonical
specification (§14); Scrum responsibilities are in the
[working agreement](docs/process/scrum.md). The team roster is maintained only in the
canonical specification.

## License

Copyright © 2026 the Crucible team (ENSIA G2-Team4). All rights reserved.
No license is granted until the team and the supervisor decide otherwise.
