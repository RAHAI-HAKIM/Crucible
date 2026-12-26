# Handover: complete Crucible for review

Branch `review/complete-crucible`, prepared on 26 December 2026 for the team leader's review. It contains
F4 (inspections), F5 (defects) and F9 (dashboard), backend and frontend together. `main` is not changed.
How to run it: [README](../README.md#getting-started).

## What the branch contains

It starts from `main` at `044c5f9` and adds three commits: the backend, the frontend, and this documentation.

| Folder | Source | Git tree ID |
|---|---|---|
| `backend/` | the author's local backend repository, commit `fc3184dd28c07d0477b36b09295dc20d364148c8`, without `reports/` | `bf0776e6a1a1a398c6ddbe64db5ddc4015b7451c` |
| `frontend/` | the author's local frontend repository, commit `8e31ef6ccc07cd0cd06933eb7d470c1d9664a4a1` | `465ea1dfff436fb99d3ed6bf92979a9d8463f7e5` |

Only the final files are here; the earlier commits stay in the author's two local repositories. To check that the
folders are the tested versions, compare `git rev-parse HEAD:backend HEAD:frontend` with the tree IDs above.

**The development reports were left out on purpose.** The source backend also has a `reports/` folder: 311 files of
test logs, screenshots and stage reports. The application and its tests do not use it. It is the only difference from
the source commit. Eight pages of `backend/docs/` still mention files in `reports/`; those files are not on this branch:
`decisions.md`, `evidence-index.md`, `f4-browser-checklist.md`, `f5-browser-checklist.md`, `f9-browser-checklist.md`,
`frontend-integration.md`, `stage6.1-browser-checklist.md` and `status.md`.

Outside those two folders, only the root `README.md` was updated and `handover/` was added. The other team files
are unchanged, so `docs/Crucible_Agent_Context.md` still describes the older F4 backend and needs an update if this
branch is accepted.

### Files of `main` that are not on this branch

The backend is a separate rebuild, so these older files have no counterpart under the same path. They stay on `main`:

- `backend/apps/accounts/auth.py`
- `backend/apps/accounts/migrations/0002_initial.py`
- `backend/apps/audit/migrations/0002_initial.py`
- `backend/apps/inspections/data/iso2859_1.json`
- `backend/apps/inspections/management/commands/seed_demo.py`
- `backend/apps/inspections/migrations/0002_initial.py`
- `backend/apps/inspections/tests.py`
- `backend/config/settings.py`
- `backend/requirements.txt`
- `frontend/src/design-system/styles/crucible-theme.css`

The migrations are different too: this version needs a new PostgreSQL database.

Two of these files need a decision from the team leader:

- **`crucible-theme.css`** applies what its header calls the agreed design system: IBM Plex Sans, marking blue, flat
  surfaces and one light theme. This branch replaces it with a different look.
- **`iso2859_1.json`** is the team's partial sampling table: only values on which three published sources agree. Its
  values (AQL 2.5 plans, code letters for levels I and II) match the interim table of this branch. That does not verify
  the interim table, which holds many more values.

## Tests

All runs below: Windows 11, Python 3.12, PostgreSQL 16, Node 26, on separate test databases, 26 December 2026.

**On this branch** (the `backend/` and `frontend/` trees above):

| Check | Result |
|---|---|
| Full backend suite, contract tests against `../frontend` required | 632 of 632 passed |
| Django check, missing migrations, unapplied migrations | no problem found |
| Frontend type check and production build | passed |
| Browser check: first visit, sign-in, session end, start form, lot page, 14 pages in French, English and Arabic | 29 of 29 passed (second run, see below) |

The first browser run on this copy was interrupted: the computer went to sleep during it, and the check stopped after
5 checks (3 passed, 2 failed) while the browser still reported being offline. A single new run, without sleep, passed
29 of 29.

**Before combining, on the two source commits in separate folders:**

| Check | Result |
|---|---|
| F4 browser checks | 36 of 36 |
| F5 browser checks | 57 of 57 |
| F5 acceptance script | 129 of 129 |
| F9 browser checks | 35 of 35 |

Older evidence belongs to earlier versions and stays with the author; `backend/docs/evidence-index.md` lists it.

**Not tested:** a first installation from nothing on a new computer (`pip install`, `npm ci`, Docker), Linux or macOS
for this version, a physical tablet, and sign-out or session end with several browser tabs open. There is no CI.

## Limitations

- **Sampling table.** `interim-mil-std-105e-v1` is an interim transcription of MIL-STD-105E, `verified=false`.
  Production mode refuses it. The team's rule is to keep only confirmed cells and refuse the others; this table
  is complete but unconfirmed, so the team must decide which approach to keep. To verify it: an official, legible
  copy of the adopted standard and edition, a cell-by-cell comparison, and a named person who signs and dates it.
- **F6 (NCR) and F7 (CAPA)** are not delivered. Screens and figures that depend on them say so.
- **F15 (offline)** code is present and switched off in live builds. The team planned F15 for after the demonstration.
- F4 and F5 are not formally accepted: a tablet session and a native review of the Arabic wording remain.
- "En cours de fabrication" is slightly clipped in the stage selector of the start form.
- The "Chaîne de traçabilité" card of a lot can be empty.
- Some notes titled "Question d'intégration" and the pages of future modules still use technical wording.
- While the browser is offline, opening a page without a loaded session can show "403 Non disponible pour votre rôle"
  under the offline banner. Seen once, in the interrupted run; not investigated.
- Five scripts in `backend/e2e/` write their output to `backend/reports/` unless `E2E_OUT` is set.
- Demo passwords and the default database password are for local use only.

## Open decisions

- **Inspections:** taking over another inspector's task; signing with incomplete or not-measured units; identifying
  units; ISO 2859-1 edition and switching rules.
- **Defects and lots:** who triages and by when; defect life cycle; removing evidence; the recurrence rule;
  NCR statuses; conditions for releasing a held lot.
- **General:** PIN rules; offline conflicts; export format; formulas, targets and thresholds of the indicators.

## Resolved at merge review (26 December 2026)

- **Customer references removed:** all customer-specific references scrubbed from code and docs; `.gitignore` updated
  to block customer data, personal data, raw interviews, CSV exports, and local `reports/` folders.
- **Re-inspection enabled (decision 55):** after a `REJECTED` inspection's lot is released by a quality manager (or is
  otherwise no longer `HELD`, `CLOSED`, or `IN_PRODUCTION`, with no `IN_PROGRESS` inspection), a new inspection can be
  started at the same stage with `attempt = max + 1`. `ACCEPTED` stages still return `ALREADY_INSPECTED`, and `HELD`
  lots still block starting, editing, and signing until released.
- **Accepted as delivered:** new frontend design (`crucible.css`, replacing `crucible-theme.css`), role-based plan
  approval with recorded self-review reason (decision 49), interim sampling table for dev/demo only (`prod` refuses
  it, decision 4), and QM-only proposal override (decision 18).
- **Minor fixes:** replaced the hardcoded sample part caption in `frontend/src/i18n/locales/{en,fr,ar}.ts`, converted
  `.dock` and `.meas-in` CSS rules to logical properties (leaving the rotated checkmark geometry physical), and added
  an archive note to `backend/docs/evidence-index.md`.

## What everyone should do after pulling `main`

Migrations were replaced on this branch, so **every teammate must create a fresh PostgreSQL 16 database** (SQLite is
no longer supported).

1. **Pull `main`** and create a fresh database (Docker Compose in `backend/`):
   ```powershell
   git checkout main
   git pull origin main
   cd backend
   docker compose down -v
   docker compose up -d
   ```
   *(Linux/macOS: same commands. Without Docker: drop and recreate your local PostgreSQL 16 database and user.)*

2. **Install backend dependencies, copy `.env`, migrate, and seed** (inside your Python 3.12 virtualenv):
   ```powershell
   pip install -r requirements/dev.txt
   Copy-Item .env.example .env   # Linux/macOS: cp .env.example .env
   python manage.py migrate
   python manage.py seed_demo --password "<choose-a-local-password>" --pin 1234
   python manage.py check_sampling_table
   ```
   *(Never commit `.env`, customer data, real personal data, or `backend/reports/`.)*

3. **Install frontend dependencies:**
   ```powershell
   cd ../frontend
   npm ci
   ```

4. **Run the verification checks before starting new sprint cards:**
   ```powershell
   # In backend/ (virtualenv active)
   $env:CRUCIBLE_FRONTEND_DIR = "../frontend"
   $env:CRUCIBLE_REQUIRE_FRONTEND = "1"
   pytest
   ruff check .

   # In frontend/
   npm run typecheck
   npm run build
   ```
   *(Linux/macOS backend: `CRUCIBLE_FRONTEND_DIR=../frontend CRUCIBLE_REQUIRE_FRONTEND=1 pytest && ruff check .`)*

5. **Run locally (two terminals):**
   - `backend/`: `python manage.py runserver 127.0.0.1:8000`
   - `frontend/`: `npm run dev:live` (http://localhost:5173)

## For the reviewer

- This delivery supersedes the single-card / 400-line workflow exception by PO approval (26 December 2026). All
  subsequent sprint cards follow `CONTRIBUTING.md` and role ownership in `.github/CODEOWNERS`.
- Suggested review order: this page, then run the application, then `backend/docs/decisions.md` (especially
  decisions 47–55) and `backend/docs/status.md`.
- `git diff --stat main review/complete-crucible` lists every changed file.
