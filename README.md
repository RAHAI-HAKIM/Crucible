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
| Database | PostgreSQL 16 target; SQLite is used by the current local F4 setup |
| Calculations | Sampling, indicators and SPC belong in backend services |
| Charts / PDFs | ECharts and WeasyPrint are planned for their respective features |
| Deployment and tests | Docker Compose, CI and Playwright E2E are planned, not configured yet |

## Repository layout

```text
G2-Team4/
├── backend/          Django modular monolith (one Django app per domain module)
├── frontend/         React + TypeScript client (management UI + shop-floor UI)
├── e2e/              Playwright test placeholder (not configured)
├── infra/            Deployment placeholder (not configured)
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

The current `main` branch contains the F4 frontend and backend baseline. The separate
frontend redesign has not been merged and is not included in this baseline. Each top-level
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

### Running F4 (sprint 1)

Two programs, two terminals. Python 3.12+ and Node 20.19+.

| When | Where | Command |
|------|-------|---------|
| Once | `backend/` | `python -m venv .venv`, activate it, `pip install -r requirements.txt` |
| Once, and to start over | `backend/` | delete `db.sqlite3`, then `python manage.py migrate` and `python manage.py seed_demo` |
| Every time | `backend/` | `python manage.py runserver localhost:8000` |
| Every time | `frontend/` | `npm install` once, then `npm run dev:live` → **http://localhost:5173** |
| Sign in | browser | http://localhost:8000/api-auth/login/ with a seeded test user (below), then open the frontend |
| Before pushing | both | `python manage.py test apps` · `npm run build` |

Seeded test users (development data only, from `seed_demo`): `QI-0001` inspector, `QM-0001`
quality manager, `AU-0001` auditor. Password `crucible-demo` (or `DEMO_PASSWORD`), PIN `2468`.
`npm run dev` without `:live` runs the screens on fake in-browser data.
No PostgreSQL installed? SQLite is used by default; set `DB_ENGINE=postgres` to switch.

### Prerequisites

Prerequisites for every developer:

- Git ≥ 2.40, with `core.autocrlf` left at its default — the repo's `.gitattributes` handles line endings
- Python 3.12 (the version used in CI and Docker)
- Node.js 22 LTS or newer, npm
- Docker Desktop (for PostgreSQL and the full stack); a local PostgreSQL 16 works as a fallback
- An editor that honours [`.editorconfig`](.editorconfig)

```bash
git clone https://github.com/RAHAI-HAKIM/G2-Team4.git
```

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
