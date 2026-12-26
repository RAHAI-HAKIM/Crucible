# Running the frontend against this backend

1. Start the backend (README): `python manage.py runserver` on port 8000, with seed data loaded.
2. In the frontend folder: `npm ci`, then `VITE_API_MODE=live npm run dev` (port 5173).
3. Open <http://localhost:5173/>. In live mode the first `/api/v1/auth/me` answers 401 and, when no user is
   recorded on the device, the frontend opens `/accounts/login/?next=<page>`. When a session has ended, it shows its
   session-expired dialog, whose "Sign in" goes to the same page.

## The one frontend change (decision 8)

`vite.config.ts`, line 18, now also forwards `/accounts` to Django, so the dialog's sign-in link reaches the
login page instead of the React "page not found" screen:

```ts
? { '/api': { target: env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true }, '/accounts': { target: env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true } }
```

It only applies in live mode and only to the development server; mock mode and production builds are unchanged.
Verified on 20 December 2026: login page, login POST with CSRF, `/auth/me` and logout all work through port 5173.

## "Measure now" button (decision 3, option B)

`src/features/inspections/pages/InspectionExecutionPage.tsx`, inside the NOT_MEASURED notice:

```tsx
{/* Option B (decision 3): measure it now through the existing correction dialog */}
<Button size="sm" variant="secondary" onClick={() => setModal('correct')} disabled={!online}>{t('inspections.exec.measureNowBtn')}</Button>
```

and one new key, `inspections.exec.measureNowBtn`, in the three locale files: "Measure now" (en),
"Mesurer maintenant" (fr), "قياس الآن" (ar). The button opens the existing `CorrectionDialog` and sends the
existing save request with `correctionReason`; nothing else changed. For an attribute check, the dialog starts
on FAIL (its own rule when there is no previous attribute).

## Override reason and CAPA union (approved 21 December 2026, decisions 18 and 19)

Changed files (backups of the previous versions in `reports/frontend-backup-2026-12-21/`, full diff in
`reports/frontend-changes-2026-12-21.diff`):

- `src/features/inspections/types.ts`: `overrideReason?: string` in `SignPayload`; `canOverride?: boolean` in
  `Inspection.allowedActions` (optional so the mock, which does not send it, keeps compiling; absent = false).
- `src/features/inspections/pages/InspectionReviewPage.tsx`: when the server sends `canOverride: true` (QM),
  the decision area shows Accept and Reject tiles with the proposal preselected and captioned "System
  proposal"; choosing the other decision shows a required reason field, and Sign stays disabled until it has
  text; the reason is sent as `overrideReason`. For everyone else the page shows the single proposal tile as
  before. The PIN dialog is unchanged; it receives the chosen decision so its title matches what is signed.
  The open-question notice about overriding is removed.
- `src/i18n/locales/en.ts`, `fr.ts`, `ar.ts`: `inspections.review.overrideLabel`, `overrideHelp`,
  `proposedTag` added; the unused `overrideDecision` removed. The Arabic should be reviewed by a native speaker.
- `src/features/dashboard/types.ts`: `CapaStatusResponse` as a union (NO_DATA with null counts, otherwise
  numbers). `src/features/dashboard/pages/DashboardPage.tsx`: CAPA rows built only when the status is not
  NO_DATA. `src/mocks/handlers/dashboard.ts`: the NO_DATA branch sends nulls.

`npm run build` (`tsc -b && vite build`) passes.

Corrections after the browser run of 21 December 2026, in the same approved files (`InspectionReviewPage.tsx`
and the three locale files); `npm run build` passes again after them:

- The reason is cleared when the QM picks the proposal tile again, so no old reason stays in the form.
- The recommendation card always shows the system proposal (`recRej` from the recommendation), not the decision
  picked. This was a regression from the change above, seen in the browser and fixed.
- The tile against the proposal is captioned with the new key `inspections.review.againstTag` ("Against the
  proposal: reason required" / "Contre la proposition : motif obligatoire" / "خلافاً للاقتراح: السبب إلزامي")
  instead of the caption saying that signing confirms the system recommendation.

These three are frontend-only and have no backend test; they were checked by the browser scripts (results in
[f4-browser-checklist.md](f4-browser-checklist.md)).

## Verified in live mode (20 December 2026)

Through the Vite proxy on port 5173 with the seeded machining site: schedule list, start context, lot
options, eligibility, start from a task, result entry, NOT_MEASURED, signing refused while incomplete,
"Measure now" correction, wrong PIN (422), signing, lot accepted, task completed, a rejected inspection
holding its lot, the held-lot list, the lot page and release by the QM. Every response was checked against
the TypeScript interfaces. `tsc -b` passes with the button. The page was not looked at in a browser here.

F5, same setup (20 December 2026): catalogue, photo upload (and an HTML file sent as PNG refused),
routine report, idempotent replay and key reuse with another body (409 `idempotency_mismatch`), a critical
defect holding `LOT-24-1183` with the hold shown on the lot page, the inbox with summary and presets, the
detail page, photo download headers, triage by the QM, a stale triage (409), triage refused to the inspector
(403), rejection, added evidence, export (BOM, rows) and export refused to the inspector (403). Every
response was checked against `src/features/defects/types.ts`. No frontend file was changed for F5. The pages
were not looked at in a browser here; see [f5-browser-checklist.md](f5-browser-checklist.md).

F9, same setup (20 December 2026), as QM-0102, AU-0050 and QI-0417: filter options, the seven KPIs for
every period, Pareto, trend by day, week and month, attention, CAPA status (NO_DATA), recent inspections,
activity, five drill-downs and the recurring-defect list. Every response was checked against
`src/features/dashboard/types.ts`. No frontend file was changed for F9. The pages were not looked at in a
browser here; see [f9-browser-checklist.md](f9-browser-checklist.md).

## Stage 6.1 frontend changes (approved 21 December 2026)

Backups of the previous files in `reports/frontend-backup-stage6.1/`; diffs in `reports/`:
`frontend-stage6.1-authorization.diff` (rights and navigation; its DashboardPage part also contains L1 and L3),
`frontend-stage6.1-localization.diff` (L1–L3, L5, L7) and `frontend-changes-stage6.1.diff` (all).

- Rights (decision 24): `features/auth/types.ts` (`roles?`, `allowedActions?`), `features/auth/AuthProvider.tsx`
  (`can()` prefers `allowedActions`), `lib/permissions/permissions.ts` (`defect.export` added; table kept as
  the mock-mode fallback).
- Auditor review (decision 22): `app/router.tsx` (`/review` guarded by `inspection.view`),
  `InspectionReviewPage.tsx` (Continue, Log defect and Open need the rights), `components/InspectionChrome.tsx`
  (no stepper link to execution without `inspection.execute`), `SamplingPage.tsx` and the review breadcrumb
  (link to the detail page instead of execution). The stepper and breadcrumb links were found in the browser run.
- Navigation: `app/layout/AppShell.tsx` (bottom bar), `DashboardPage.tsx` (export, held lots, attention, Pareto,
  trend, recent inspections), `DefectInboxPage.tsx` (Export).
- Localization: `DashboardPage.tsx` (site name, trend labels), `InspectionSchedulePage.tsx` (site name),
  `lib/format/format.ts` (`dayMonth`, `monthYear`, `hours`), `components/Kpi.tsx` (hour unit),
  `KpiDrilldownPage.tsx` (status names), `i18n/locales/{en,fr,ar}.ts` (`audit.STATUS_CHANGED`).

## Browser run (21 December 2026)

F4 and F9 checklists run in headless Chrome against the real frontend in live mode. Results, lines not executed
and issues found are in [f4-browser-checklist.md](f4-browser-checklist.md) and
[f9-browser-checklist.md](f9-browser-checklist.md).

## Stage 6.1.1 frontend changes (approved 22 December 2026)

Backup of the Stage 6.1 files in `reports/frontend-backup-stage6.1.1/src`; full diff in
`reports/frontend-changes-stage6.1.1.diff`. No redesign and no new dependency (D1).

- `features/inspections/pages/InspectionReviewPage.tsx`: the page renders `<InspectionReview key={id} />`, so a
  new inspection remounts the review and resets decision, reason, PIN dialog and mutation state. The mock Fill
  button also needs `allowedActions.canExecute`.
- `app/router.tsx`, `app/navigation.ts`: `/inspections/sync` and its sub-item need `inspection.execute`
  (same roles as `defect.report`; the queue holds only inspection results and defect reports).
- `components/ConnectivityChip.tsx`: without `inspection.execute` the chip is a `span role="status"` with the
  same look, not a link.
- `features/dashboard/pages/DashboardPage.tsx`: Export shortcut needs `defect.view` and `defect.export`; site
  filter "All assigned sites" (`ui.dash.allSites` in en, fr, ar) followed by every assigned site (D5).
- `lib/permissions/permissions.ts` (fallback) and `mocks/permissions.ts`: same rows as the backend matrix
  (Action Owner gets `dashboard.view`, loses `defect.view`; mock gains `defect.export` and
  `inspection.override`; no NCR action, D3). Checked by `tests/contract/test_auth_contract.py`.
- Mock handlers: `serialize.ts` sends `canOverride`; `inspections.ts` sign route applies decision 18 (403
  `override_not_allowed`, 400 without a reason); `defects.ts` checks `defect.export` on export, `defect.view` or
  `defect.report` on the catalogue, and sends `canInitiateNcr: false`.

## Stage 6.2 frontend changes (approved 22 December 2026)

Backup of the Stage 6.1.1 files in `reports/frontend-backup-stage6.2/src`; full diff in
`reports/frontend-changes-stage6.2.diff`. No redesign and no new dependency.

- `lib/offline/syncQueue.ts`: each item has an `owner` (`userId` and the signed `queueOwnerToken`); storage
  key `crucible.syncQueue.v2`; old v1 items copied as owner-unknown and the v1 key left in place; new status
  `blocked_auth` (the session ended while sending); only the signed-in owner's items are sent, retried or
  discarded, and the owner is checked again before each item; a write cannot be queued without a known user.
- `lib/offline/hooks.ts`, `index.ts`: `useSyncQueue` returns the user's own items and `othersWaiting`, a count
  only.
- `lib/api/apiClient.ts`, `inspectionService.saveResult`, `defectService.create`, `offlineResults.ts`,
  `offlineDefects.ts`: the owner token is sent as `X-Crucible-Queue-Owner` on replay.
- `features/auth/AuthProvider.tsx`, `types.ts`: the queue follows the session user (`queueOwnerToken?`).
- `app/layout/AppShell.tsx`: "Sign out" in the account menu (decision 31).
- `features/inspections/pages/SyncCenterPage.tsx`: an info callout with the count of other sessions' items.
- `features/inspections/*`: `ScheduleFilters` type, `scheduleFilters` service, key and hook; the schedule page
  uses them (decision 32).
- `features/dashboard/pages/DashboardPage.tsx`: breadcrumb and heading use the site name or "All assigned
  sites" (decision 33).
- i18n en, fr, ar: `shell.signOut`, `sync.status.blocked_auth`, `sync.othersWaiting`. Mock handlers:
  `POST /auth/logout`, `/inspections/schedule-filters`.

## Stage 6.2.1 frontend changes (22 December 2026)

Backup of the Stage 6.2 files in `reports/frontend-backup-stage6.2.1/src`; diff in
`reports/frontend-changes-stage6.2.1.diff`. No redesign and no new dependency.

- `lib/api/sessionStore.ts`: records when the last 401 was seen (`lostAt`).
- `features/auth/AuthProvider.tsx`: the queue owner comes only from `/auth/me` data newer than the last 401.
- `lib/offline/syncQueue.ts`: no sync while a 401 is outstanding; `processAll` returns the running loop;
  new `stop(timeoutMs)` for sign-out.
- `app/layout/AppShell.tsx`: Sign out waits for the queue (button shows its busy state), then logs out; on
  failure other than 401 it stays, restores the queue owner and shows a toast.
- i18n en, fr, ar: `shell.signOutFailed.title` and `.body`.

## Stage 6.2.3 frontend changes (approved 22 December 2026, decision 34)

Backup in `reports/frontend-backup-stage6.2.3/src`; diff in `reports/frontend-changes-stage6.2.3.diff`.

- `features/auth/AuthProvider.tsx`: `ACTIVE_USER_KEY`, `publishActiveUser()`; publishes the fresh user; a
  `storage` listener reloads the tab when another tab publishes a different id or `''` (no reload when the tab
  holds no user yet or the same user).
- `features/auth/index.ts`: exports them.
- `app/layout/SessionExpiredDialog.tsx`: `restore()` fetches `/auth/me` with the dialog open (busy while
  checking); 401 or error keeps it open; same user closes and refreshes; another user reloads. Mock mode unchanged.
- `app/layout/AppShell.tsx`: publishes `''` after a logout answered 204 or 401, never after a failed one.

## Known frontend effects (no change made)

- ~~The defect inbox shows Export to every inbox user~~: fixed in Stage 6.1, the button needs `defect.export`.
- The dashboard has no recurring-defects panel; `/metrics/recurring-defects` exists (decision 17).
- The dashboard and drill-down pages still show the frontend's "mock data" pill and the "formula to be
  confirmed" notice; the second is correct while `formulaConfirmed` is false.
- The schedule is empty until an administrator sets `inspections.task_due_delay_minutes` (decision 6) and
  runs `generate_inspection_tasks` for lots that were already waiting.
- The lot page shows no containment or NCR (out of scope). Related defects are filled from Phase 4.
- The defect page shows the "Initiate NCR" action as unavailable (`canInitiateNcr` false); NCR is deferred.
  Mock mode does the same since Stage 6.1.1.
- The inspection schedule asks `/inspections/start-context` (needs `inspection.execute`); the auditor gets a
  403 there and empty line and shift filters. Found in Stage 6.1.1, not changed.
- The offline queue is per device, not per user (decision 28, open risk).
- The dashboard eyebrow and breadcrumb still name the user's primary site while "All assigned sites" is
  selected (unchanged; no redesign in this stage).
- `PinSignatureDialog` sends 4 digits (`PIN_LENGTH = 4`); the backend accepts exactly 4.
