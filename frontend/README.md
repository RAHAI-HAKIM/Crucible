# Crucible — frontend (F4 · F5 · F9)

React + TypeScript frontend for **Crucible**, implementing only:

- **F4 Inspection execution** — schedule, start/eligibility, sampling, per-unit execution, results matrix, review and recommendation, PIN signature, lot hold and release, offline queue.
- **F5 Defect logging** — inbox with presets, search, filters, sort, pagination and preview; report from an inspection result or routine operation; photo evidence; receipt; defect record with triage, rejection, NCR initiation, related records and history.
- **F9 Quality dashboard** — defect-rate masthead, KPI index with definitions and drilldowns, Pareto, trend (day/week/month), attention list, CAPA status, recent inspections, activity, all scoped by site/line/product/shift/period.

Art direction A, *Industrial Brutalism*: the number is the headline (Archivo Expanded Black), black / ivory / concrete, hard 2px rules instead of cards, B&W machine imagery, rust as the brand accent, signal red reserved for HOLD and critical. Light and dark themes. French (default, LTR), Arabic (RTL) and English.

> **No file tree was supplied** with the brief (the placeholder was empty), so the structure below is a proposal. It is feature-first: each feature owns its pages, components, hooks, services, schemas and types, and exports its pages from a barrel for lazy routes.

## Design source and colours (Dec 2026 rebuild)

Every screen was rebuilt from `crucible-prototype.html`, which is the single source of truth. The prototype's global stylesheet is generated into `src/design-system/styles/crucible.css`. Page markup uses the prototype class names: `.samp`, `.exec.shop`, `.holdhero`, `.dform`, `.confirm`, `.tb`, `.chain` and so on. Routes, API hooks, auth, zod schemas and forms are unchanged.

**Orange has been removed entirely.** Every other colour in the palette is the prototype's.

| Role | Fill / border | Text (AA) |
|---|---|---|
| Warning / attention / abnormal | `#8BCBFF` | `#1B5C8E` on light; `#8BCBFF` on dark |
| Critical / extreme | `#8B1725` | `#8B1725` on light; `#F0868E` on dark |
| Brand accent (formerly orange) | ice-steel blue `#2D639E` (light) / `#8DBBEE` (dark) | same, pending client confirmation |

`#8BCBFF` is only about 1.8:1 on white and `#8B1725` is only about 2.2:1 on the dark surface. Text and icons therefore use the darker or lighter step of the same hue so they meet WCAG AA, while fills, borders, bars and badges use the exact client hex values.

Responsive behaviour uses container queries on the app frame. The shop-floor layouts (execution, sampling, defect split view) collapse at 1180, 980 and 760 px. Mobile uses the bottom navigation.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173 — mock backend (default)
npm run typecheck    # tsc -b, strict, no `any`
npm run build        # typecheck + production build to dist/
npm run preview      # serve dist/
npm run dev:live     # live mode: proxies /api to VITE_API_PROXY_TARGET (Django REST Framework)
npm run build:preview # one self-contained HTML (mock mode, hash routing) in dist-preview/crucible-preview.html
```

Node ≥ 20.19. Environment (`.env.example`, `.env.live`):

| Variable | Meaning |
|---|---|
| `VITE_API_MODE` | `mock` (default) or `live` |
| `VITE_API_BASE_URL` | API prefix, default `/api/v1` |
| `VITE_API_PROXY_TARGET` | dev-proxy target in live mode, default `http://localhost:8000` |

### Mock mode

Mock mode runs an **in-browser mock backend** (`src/mocks`). Everything it returns is labelled *Mock data* in the UI, and mock-only controls are fenced off:

- **Mock scenarios** panel (bottom corner): switch role, go offline, add latency, make the next write fail (server error / 409 conflict / expired session / forbidden), make reads fail, switch dashboard data to *insufficient* or *empty*, make photo uploads fail, reset data.
- Mock signature PIN: **2468** (3 wrong attempts lock the signature).
- “Fill remaining units” on the execution screen calls a mock-only endpoint (`/__mock/...`) so the review and signature flow can be tried quickly.

The mock implements sampling and evaluation only so the screens have something to show; that logic lives in `src/mocks` and is **never** imported by feature code. In live mode the mock bundle is not loaded.

## Project tree

```
.env.example
.env.live
.gitignore
index.html
package.json
public/
  favicon.svg
src/
  app/
    App.tsx
    layout/
      AppShell.module.css
      AppShell.tsx
      HoldStrip.tsx
      ScenarioPanel.module.css
      ScenarioPanel.tsx
      SessionExpiredDialog.tsx
    navigation.ts
    providers/
      AppProviders.tsx
      queryClient.ts
    router.tsx
    routes/
      Guard.tsx
      NotFoundPage.tsx
  assets/
    images/
      drive-shaft-macro.jpg
  components/
    ApiErrorState.tsx
    AuditTimeline.tsx
    ConnectivityChip.tsx
    FutureFeature.tsx
    HoldBanner.tsx
    IntegrationQuestion.tsx
    MockMarkers.tsx
    PageSkeleton.tsx
    RecordId.tsx
    StatusTags.tsx
    ToleranceScale.tsx
    components.module.css
    index.ts
  design-system/
    button/
      Button.module.css
      Button.tsx
    data/
      Data.module.css
      Data.tsx
    feedback/
      Feedback.module.css
      Feedback.tsx
      Toast.tsx
    filters/
      Filters.module.css
      Filters.tsx
    form/
      Form.module.css
      Form.tsx
    index.ts
    layout/
      Layout.module.css
      Layout.tsx
    overlay/
      Overlay.module.css
      Overlay.tsx
    styles/
      global.css
    table/
      DataTable.tsx
      Table.module.css
    tag/
      Tag.module.css
      Tag.tsx
    tokens/
      tokens.css
  features/
    admin/
      README.md
    analysis/
      README.md
    auth/
      AuthProvider.tsx
      index.ts
      services/
        authService.ts
      types.ts
    capa/
      README.md
    dashboard/
      components/
        Charts.tsx
        EChart.tsx
        Kpi.tsx
        dashboard.module.css
      hooks/
        useDashboard.ts
      index.ts
      pages/
        DashboardPage.tsx
        KpiDrilldownPage.tsx
      services/
        metricsService.ts
      types.ts
    defects/
      components/
        PhotoUploader.tsx
        ZoneMap.tsx
        defects.module.css
      hooks/
        useDefectQueries.ts
        usePhotoUploads.ts
      index.ts
      pages/
        DefectDetailPage.tsx
        DefectInboxPage.tsx
        DefectReportPage.tsx
        DefectSubmittedPage.tsx
      schemas/
        defectSchemas.ts
      services/
        defectService.ts
        offlineDefects.ts
      types.ts
    inspection-plans/
      README.md
    inspections/
      components/
        InspectionChrome.tsx
        MeasurementKeypad.tsx
        PinSignatureDialog.tsx
        ResultDialogs.tsx
        SamplingFigures.tsx
        UnitGrid.tsx
        inspections.module.css
      hooks/
        useInspectionQueries.ts
      index.ts
      pages/
        CreateInspectionPage.tsx
        InspectionCompletePage.tsx
        InspectionDetailPage.tsx
        InspectionExecutionPage.tsx
        InspectionReviewPage.tsx
        InspectionSchedulePage.tsx
        ResultsMatrixPage.tsx
        SamplingPage.tsx
        SyncCenterPage.tsx
      schemas/
        startInspection.ts
      services/
        inspectionService.ts
        offlineResults.ts
        queryKeys.ts
      types.ts
    lots/
      index.ts
      pages/
        LotHoldPage.tsx
        LotLookupPage.tsx
      services/
        lotService.ts
      types.ts
    ncr/
      README.md
    notifications/
      README.md
    reports/
      README.md
  i18n/
    I18nProvider.tsx
    index.ts
    locales/
      ar.ts
      en.ts
      fr.ts
    messages.ts
    types.ts
  lib/
    api/
      apiClient.ts
      config.ts
      errors.ts
      index.ts
      sessionStore.ts
    format/
      format.ts
      index.ts
    offline/
      hooks.ts
      index.ts
      networkStore.ts
      syncQueue.ts
    permissions/
      index.ts
      permissions.ts
    theme/
      ThemeProvider.tsx
      index.ts
    utils/
      cx.ts
      id.ts
      storage.ts
  main.tsx
  mocks/
    data/
      db.ts
      master.ts
      plans.ts
      util.ts
    handlers/
      auth.ts
      dashboard.ts
      defects.ts
      index.ts
      inspections.ts
      lots.ts
      serialize.ts
    permissions.ts
    router.ts
    scenario.ts
    transport.ts
  types/
    api.ts
    domain.ts
tsconfig.app.json
tsconfig.json
tsconfig.node.json
vite.config.ts
```

### Layers

| Folder | Role |
|---|---|
| `src/app` | Providers (Query → Theme → I18n → Toast → Auth), router with lazy feature pages and permission guards, app shell (rail, top bar, sub-nav, HOLD strip, offline banner, mobile bottom nav, session-expired dialog, mock scenario panel). |
| `src/design-system` | Domain-agnostic primitives: tokens (`tokens/tokens.css`), global styles, Button, Tag, Form controls, DataTable + Pagination, Filters, Modal / ConfirmDialog / Drawer / Popover, feedback (Skeleton, StateBlock, Callout, Toast), layout (PageHeader, Section, Panel, KeyValue, FactStrip, Stepper, Tabs), data (MetricCell, Delta, Timeline, AttachmentTile). |
| `src/components` | Crucible-aware shared components: status tags, RecordId, ToleranceScale, HoldBanner, AuditTimeline, ApiErrorState / PermissionDenied, ConnectivityChip, MockDataPill / ServerTag, IntegrationQuestion, FutureFeature. |
| `src/features/*` | `inspections` (F4), `lots` (F4.5 hold/release), `defects` (F5), `dashboard` (F9), `auth` (session + permissions). Placeholders with a README for `inspection-plans` (F3), `ncr` (F6), `capa` (F7), `analysis` (F10), `reports` (F11), `notifications` (F12), `admin` (F13); their routes render a “later release” page. |
| `src/lib` | API client (fetch, CSRF, Accept-Language, Idempotency-Key, If-Match, upload progress, typed `ApiError`), offline (network store, persistent sync queue, hooks), formatting (Intl per locale, Latin digits for Arabic), theme, permissions matrix, utils. |
| `src/i18n` | Typed i18n: `MessageKey` is derived from the English dictionary, `fr` and `ar` are type-checked against its shape, so a missing key fails `tsc`. Sets `<html lang dir>`. |
| `src/mocks` | Mock transport, router, in-memory data, handlers, scenario store. |

## Pages

| Route | Page | Feature |
|---|---|---|
| `/dashboard` | Quality dashboard | F9 |
| `/dashboard/kpi/:kpi` | KPI drilldown (records behind a number) | F9 |
| `/inspections` | Inspection schedule | F4.0 |
| `/inspections/new` | Start inspection (task prefill, lot eligibility, plan) | F4.1 |
| `/inspections/:id/sampling` | Sampling plan + unit identification | F4.2 |
| `/inspections/:id/execute` | Per-unit execution (variable keypad, attribute pass/fail, tolerance scale, not-measured, correction, log defect) | F4.3 |
| `/inspections/:id/results` | Results matrix | F4.3 |
| `/inspections/:id/review` | Review, server recommendation, PIN signature | F4.4 |
| `/inspections/:id/complete` | Outcome | F4.4 |
| `/inspections/:id` | Inspection record (overview, history, sync) | F4 |
| `/inspections/sync` | Sync queue (offline results and defect reports) | F4 / F5 |
| `/lots`, `/lots/:code` | Held lots, lot hold record and QM release | F4.5 |
| `/defects` | Defect inbox | F5.0 |
| `/defects/new` | Report a defect (`?inspection=&unit=&characteristic=` for inspection prefill) | F5.1 |
| `/defects/submitted/:key` | Receipt (server reference, or queued state) | F5.2 |
| `/defects/:ref` | Defect record | F5.3 |

Every page has loading, empty, error (with retry and request ID), permission-denied, offline and validation states. Buttons that would need a later module are disabled and say *not connected in this release*.

## Backend contract (proposed)

Base `/api/v1`. JSON. Session cookie + `X-CSRFToken`; `Accept-Language: fr|ar|en` for master-data labels. Writes that may be retried send `Idempotency-Key`; writes on versioned records send `If-Match: <version>` and `expectedVersion` and expect **409** on mismatch. Errors: `400/422 {errors: {field: [code]}}`, `401` session expired, `403 {detail}`, `404`, `409`, `423` (signature locked, with attempts info), `5xx`; an `X-Request-ID` header is shown on error screens. Types for every payload are in `src/features/*/types.ts`.

**Auth**
- `GET /auth/me` → user, role, site, permissions.

**F4 Inspections**
- `GET /inspection-tasks?status&line&priority&shift&mine&q&ordering&page` → paginated tasks + counts per status.
- `GET /inspection-tasks/:id`
- `GET /inspections/start-context` → lines, stations, shifts, work orders.
- `GET /lots?workOrder=` → lots for a work order.
- `GET /lots/:code/eligibility?stage=` → `{eligible, reason, plan, existingInspectionId}`.
- `POST /inspections` (Idempotency-Key) → inspection **with sampling calculated by the server** (standard, edition, level, AQL, code letter, n, Ac, Re, explanation text).
- `GET /inspections/:id`, `GET /inspections/:id/results`
- `PUT /inspections/:id/results` (Idempotency-Key) `{unit, characteristicId, value | attribute | notMeasured{reason,note}, correction{reason}?}` → server-evaluated result (pass/fail is decided by the server).
- `POST /inspections/:id/units/:unit/serial` → 409 on duplicate serial.
- `GET /inspections/:id/recommendation` → `{status: NOT_AVAILABLE|ACCEPT|REJECT, nonconformingUnits, acceptanceNumber, rejectionNumber, incompleteUnits}`.
- `POST /inspections/:id/sign` `{decision, pin}` → signature record; on reject the server places the lot on hold. `401/423` with `attemptsRemaining`.
- `GET /inspections/:id/audit`

**F4.5 Lots**
- `GET /lots/held`, `GET /lots/:code` (hold record, containment checklist, chain, history, related defects, NCR).
- `POST /lots/:code/release` `{reason, expectedVersion}` (QM only).

**F5 Defects**
- `GET /defects?preset&q&severity&status&source&category&line&shift&period&lot&ordering&page` → paginated + `summary {awaitingTriage, criticalOpen, onHeldLots, possibleRecurrence}`.
- `GET /defects/export?...` → CSV (`{filename, content}` in mock; a file response in live is fine — adjust `defectService.exportCsv`).
- `GET /defects/catalogue` → codes, categories, lines, shifts, stations, part zones and **policy flags** `{futureDetectionAllowed, maxPhotos, maxPhotoMb, criticalAutoHold}`.
- `GET /defects/inspection-context?inspection&unit&characteristic` → prefill + proposed code.
- `POST /attachments` (multipart, upload progress) → `{id}`.
- `POST /defects` (Idempotency-Key) → `{reference, status, createdAt, lotHeld}`.
- `GET /defects/:ref` → detail incl. `allowedActions {canTriage, canReject, canInitiateNcr, canCorrect, canAddEvidence}` (record-level permissions are computed by the backend).
- `POST /defects/:ref/triage` `{categoryId, severity, processAreaId, recurrence, note, expectedVersion}`
- `POST /defects/:ref/reject` `{reason, expectedVersion}`
- `POST /defects/:ref/ncr` `{affectedQuantity, containment, expectedVersion}`
- `POST /defects/:ref/attachments` `{attachmentIds}`

**F9 Metrics** (all accept `site, line, product, shift, period`)
- `GET /metrics/filter-options`
- `GET /metrics/kpis` → per KPI `{value, previous, delta, unit, improvement, status OK|INSUFFICIENT_DATA|NO_DATA, sampleBase, breakdown, definition{endpoint, formulaConfirmed, basis}}`.
- `GET /metrics/defect-pareto` → categories with count, share, cumulative, `referenceLine`.
- `GET /metrics/defect-trend?granularity=day|week|month` → buckets with defects, previous-period defects, defect rate.
- `GET /metrics/attention`, `/metrics/capa-status`, `/metrics/recent-inspections`, `/metrics/activity`
- `GET /metrics/kpis/:kpi/records` → drilldown records.

The client performs **no business calculation**: sample sizes, Ac/Re, pass/fail, accept/reject recommendation, lot hold, defect rate, FPY and CAPA percentages all come from the server. The client only formats them.

## Open business decisions

Shown in the UI as *Open decision* callouts where they apply.

1. ISO 2859-1 edition, inspection level defaults, and whether switching rules (normal / tightened / reduced) apply.
2. Whether a quality manager may override the system recommendation, and the justification required.
3. Signing with incomplete units; how *not measured* counts toward the decision.
4. Offline signing (currently not allowed: signature needs the server).
5. Offline conflict policy for results (server wins / last write / manual merge).
6. Taking over another inspector’s task; preventing duplicate inspections of a lot.
7. Unit identification: serial scan mandatory or sequential numbering allowed.
8. PIN length, attempt limit, lock-out and unlock process.
9. Lot release preconditions (containment complete, NCR disposition).
10. Amendment of a signed inspection.
11. Defect lifecycle beyond New / Classified / Rejected; triage time target; scope of “awaiting triage”.
12. Recurrence rule (same code, line, period?) used to flag possible recurrence.
13. Whether evidence can be removed after submission, and by whom.
14. Role matrix (`src/lib/permissions/permissions.ts` is an assumption mirrored by the mock; the backend is authoritative).
15. Category suggested by the reporter vs set only at triage.
16. NCR statuses and workflow (F6).
17. KPI formulas, targets and alert thresholds (blueprint §15). The dashboard draws no thresholds.

## Known limitations / not connected

- **Offline queue uses `localStorage`**, not IndexedDB. Photos taken offline are kept only in memory and are not attached to queued reports (the UI says so). Move to IndexedDB for production.
- No service worker: the app shell itself is not cached for a cold start offline.
- No login page; a session-expired dialog is shown on 401 (mock mode can restore the session). Wire to the real auth flow.
- Lot dossier export, NCR detail, CAPA, plans, reports, notifications and admin are placeholders or disabled buttons marked *not connected*.
- Top-bar search jumps by reference prefix (LOT-, DEF-, INS-) and otherwise searches the defect inbox; there is no cross-record search endpoint yet.
- Results-matrix export format is undecided, so no export button.
- The ECharts chunk is ~540 kB minified (loaded only with the dashboard).
- No automated test suite is included yet; verification was by type-check, production build and scripted browser runs (light/dark, FR/AR/EN, desktop/tablet/mobile, report-a-critical-defect flow).
