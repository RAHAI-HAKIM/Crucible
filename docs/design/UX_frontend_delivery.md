# Frontend delivery: what works, how it was tested, what is left

Status on 31 December 2026, branch `feat/S1-UX-masterdata-ui`. It covers the work of the UX / documentation role and of the frontend role over the four sprints. Nothing here changes who owns a feature in the [specification](../specification/Crucible_Specification_v1.2.md) (§14).

Words used below:

- **Real server**: checked in a browser against Django and PostgreSQL.
- **Temporary answers**: the screen was tried with invented answers, kept outside the repository. This proves the screen, not an integration.
- **Fixtures**: automatic tests with test data, without a server.

## 1. Features

| Feature | Screens | Server it needs | State |
|---|---|---|---|
| F1 Sign-in, sign-out | Backend pages, account menu | `main` | Works |
| F1 Change of user on a shared tablet | "Switch user": sign-out, then sign-in, back to the same page | `main` | Works with work ID and password |
| F1 Badge number and PIN | Window written, switched off | None | Waits for a decision and an endpoint: [proposal](F1_badge_switch_proposal.md) |
| F2 Master data | Eleven lists, CSV import with preview | `feat/S1-DO-masterdata-api` | Works with that branch. Work orders and lots only by CSV |
| F3 Inspection plans | List, creation, version editor, approval | None | Written, switched off: [missing API](F3_api_requirements.md) |
| F4 Inspections, F5 Defects | Built before this work; kept and checked again | `main` | Works |
| F6 NCR | List, opening, containment, decision, closure; NCRs on lot and defect pages | `main` | Works. [Changes asked](F6_F12_integration_notes.md): names of people, history |
| F7 CAPA | List, opening, 8D record, my actions, CAPAs on lot and NCR pages | None | Written, switched off: [missing API](F7_api_requirements.md) |
| F9 Dashboard | Kept; names and focus corrected | `main` | Works. The number of open NCRs is not calculated by the server |
| F11 Reports | Period report, lot inspection report, CSV of defects | `feat/S1-F11-reports-export`; the CSV is in `main` | Works with that branch: [details](F11_reports_requirements.md) |
| F12 Lot traceability | Lot page, search by lot and work order | `main` | Works |
| F12 Search by serial number, supplier lot | Written, switched off | None | [Missing endpoint](F6_F12_integration_notes.md#proposed-lot-search-f12) |
| F14 Languages | French, Arabic (right to left), English | None | Works. The choice stays in the browser: no endpoint saves it to the account. No native reader has approved the Arabic |
| F18 Backup and restore | Settings screen, switched off | None | [No backup system](F18_backup_requirements.md) |
| User guides | [French](../user-guide/fr.md), [Arabic](../user-guide/ar.md) | | Up to date for what works |

`frontend/src/lib/readiness.ts` holds one value for each part that is switched off: `plans`, `capa`, `backup`, `lotSearch`, `badgeSwitch`. When the API exists and the contract has been compared, change the value to `true`: routes, menu entries and links follow.

## 2. API in use

| Area | Addresses under `/api/v1` | Contract |
|---|---|---|
| Session | `/auth/me`, `/auth/logout` | In `main` |
| F4, F5, F9 | `/inspections…`, `/inspection-tasks`, `/lots…`, `/defects…`, `/attachments`, `/metrics…` | In `main`, compared by contract tests |
| F6 | `/ncr`, `/ncr/{ref}`, `…/containment`, `…/disposition`, `…/close` | In `main` |
| F2 | `/masterdata/{list}…`, `/masterdata/import/{kind}` | On `feat/S1-DO-masterdata-api` |
| F11 | `/reports/period/export`, `/reports/lots/{code}/inspection.pdf` | On `feat/S1-F11-reports-export` |
| F1, F3, F7, F12, F18 | `/auth/switch`, `/plans…`, `/capa…`, `/capa-actions…`, `/lots/search`, `/backups…` | **Proposed by the frontend.** No server has them |

With a server that lacks F2 or F11, the pages say that the function is not in this release.

## 3. Rights

The server decides (`backend/apps/accounts/permissions.py`). The screens only hide what the server would refuse.

| Right | Administrator | Quality manager | Inspector | Production supervisor | Action owner | Auditor |
|---|---|---|---|---|---|---|
| `dashboard.view` | Yes | Yes | Yes | Yes | Yes | Yes |
| `inspection.view`, `lot.view`, `defect.view`, `ncr.view` | | Yes | Yes | Yes | | Yes |
| `inspection.execute`, `defect.report`, `ncr.open`, `ncr.contain` | | Yes | Yes | Yes | | |
| `inspection.sign` | | Yes | Yes | | | |
| `inspection.override`, `defect.triage`, `ncr.disposition`, `lot.release` | | Yes | | | | |
| `defect.export` (CSV and reports) | Yes | Yes | | Yes | | Yes |
| `masterdata.manage` | Yes | Yes | | | | |

`plan.edit` and `plan.approve` exist for the administrator and the quality manager, but no plan API uses them. There is no right yet for CAPA or for backups.

This branch changes one backend file, the contract test `test_auth_contract.py`: it now expects the NCR and master-data rights that the matrix already gave. No right was added or widened.

## 4. Decisions still open

Each has a safe choice in place and one place to change it.

| Decision | Who decides | Today | Where to change it |
|---|---|---|---|
| May a lot be released while one of its NCRs is open? | Product owner | Yes, as decision 10 says. The window names the open NCRs | `RELEASE_PRECONDITIONS` in `backend/apps/lots/policies.py`; the window is in `LotHoldPage.tsx` |
| Badge number with PIN, or with password? | Product owner, security | Normal sign-in | `badgeSwitch` in `readiness.ts`; `features/auth/services/switchUser.ts` |
| Do reports need a right of their own? | Product owner | `defect.export` | `app/router.tsx`, `app/navigation.ts`, `LotReport.tsx`, and the server |
| May the quality manager manage sites? | Product owner | Yes, with `masterdata.manage` | Backend matrix; the screens follow |
| Is the language saved to the account? | Backend lead | No, in the browser | `i18n/I18nProvider.tsx`, once an endpoint writes `User.language` |
| Rules of CAPA closure and effectiveness | Product owner, backend owner of F7 | Listed in the [F7 document](F7_api_requirements.md) | `features/capa/rules.ts` |
| Backup frequency, retention, who may restore | Product owner, DevOps | Listed in the [F18 document](F18_backup_requirements.md) | `features/backup/rules.ts` |
| Product name and logo | Product owner | Unchanged | [T16](T16_brand_validation.md) |
| Arabic wording | A native reader | Checked for consistency only | `i18n/locales/ar.ts`; [list of questions](F14_languages_and_rtl.md#for-a-native-arabic-reader) |

## 5. Tests

**Branch alone** (31 December 2026):

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | No error |
| Frontend tests, fixtures | `npm test` | 126 pass, 0 fail, 2 skipped (they compare with the F2 and F11 servers, absent from this branch) |
| Contract and account tests of the backend, PostgreSQL | `pytest tests/contract apps/accounts` | All pass |
| Live build | `npm run build:live` | Passes; contains no mock server |

**Combined copy** of `main`, the F2 branch, the F11 branch and this branch. It was made for the tests only, is not published, and nothing was merged into another branch.

| Check | Result |
|---|---|
| Frontend tests, fixtures | 128 pass, 0 fail, 0 skipped |
| All backend tests, PostgreSQL | 693 pass; contract tests again after the last change |
| Migrations | No change missing |

**In a browser, real server** (the combined copy):

| Subject | Checks |
|---|---|
| Rights of the six roles, on screen and by direct request | 109 pass |
| NCR from opening to closure, errors, conflict, lot release | 53 pass |
| Master data and CSV import | 76 pass |
| Reports, disabled searches, change of user | 20 pass. The answers 404 and 500 were simulated |
| Dashboard, export filters and lot pages | 28 pass |
| Layout at 375, 820 and 1280 px, in three languages | 516 pass |
| Live build served as in production | 12 pass |
| Accessibility, 18 pages, light and dark, axe-core | No fault left |

**In a browser, temporary answers** (not an integration):

| Subject | Checks |
|---|---|
| F3 plans | 35 pass |
| F7 CAPA; CAPA links, lot search and badge window | 55 and 22 pass |
| F18 backup settings | 47 pass |

Not done: a session on a physical tablet, a test with a screen reader, a reading by a native Arabic speaker, and any test of CAPA, plans, backup, lot search or badge switch against a real server, because none exists.

Two known style errors (ruff E501) are in `backend/apps/inspections/tests/test_replacement_candidate.py`, lines 136 and 168. They come from `main` and belong to its owner. They change nothing in the behaviour.

## 6. Run it

You need Python 3.12, PostgreSQL 16 and Node 20.19 or later.

**Backend**, from `backend/` (more in its [README](../../backend/README.md)):

```bash
python3.12 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements/dev.txt
cp .env.example .env             # stays on your computer, never commit it
docker compose up -d
python manage.py migrate
python manage.py seed_demo --password 'your-demo-password' --pin 1234
python manage.py runserver
```

**Frontend**, from `frontend/`, in a second terminal:

```bash
npm ci
npm run dev:live                 # http://localhost:5173, with the backend above
```

`npm run dev` starts the demonstration mode instead. It needs no server, and everything it shows is invented and marked as mock data. It has no reports, no master data and no NCR screens with data.

**Tests**:

```bash
cd frontend && npm test
cd backend && pytest tests/contract
```

**Build for a real server**:

```bash
cd frontend && npm run build:live
```

Use `build:live`, not `build`: `npm run build` produces the demonstration. The files are in `dist/`. The web server must serve them on the same address as `/api/` and `/accounts/` of the backend, and answer `index.html` for the other addresses. The Nginx configuration belongs to the DevOps role and is not written yet.

## 7. Backup and restore

Crucible has no backup function yet (F18). Until then, whoever runs the server can make a copy by hand. The two database commands were tried on a test database on 31 December 2026: the restored copy had the same number of rows in all 43 tables. The copy of the photos was not tested.

```bash
pg_dump -h localhost -U crucible -Fc -f crucible.dump crucible
# the folder MEDIA_ROOT (backend/media by default) holds the photos: copy it at the same time
```

Restore into a **new, empty** database, never over the one in use:

```bash
createdb -h localhost -U crucible crucible_restored
pg_restore -h localhost -U crucible --no-owner --exit-on-error -d crucible_restored crucible.dump
```

Then start a server with `POSTGRES_DB=crucible_restored` and check it before you use it. The file holds personal data and is not encrypted: keep it in a protected place and never commit it.
