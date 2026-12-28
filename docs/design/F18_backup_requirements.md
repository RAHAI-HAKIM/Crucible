# F18 Backup and restore settings: the screen and what it needs

Status on 28 December 2026. **Crucible makes no backup and cannot restore one.** This page describes a settings screen that is written and waiting. It is not a backup system, and no backup or restore was run to test it.

The requirements are F18 and NF3 in the [specification](../specification/Crucible_Specification_v1.2.md). The words are in the [terminology page](F11_F12_F18_terminology.md). The backend, the scripts and the scheduler belong to the F18 owner. **Every endpoint, field, code and right below is a proposal awaiting backend and DevOps implementation.**

## What exists today

Checked in the source code.

| Need | State |
|---|---|
| Backup script, scheduled job, restore script, restore test | Do not exist. `infra/README.md` lists planned files that are not there |
| Backup or restore endpoint | None in `backend/config/urls.py` |
| `BackupRun` table | Planned in `docs/architecture/data-model.md`, no model or migration |
| Settings API | None. Settings are changed in the Django administration by holders of `users.manage` |
| Data retention setting (default 5 years) | Not in `settings_registry.py`, and nothing removes or anonymises old data |
| Right for backups | No such name in `accounts/permissions.py`. Until one exists, the screen names none |

With the current server, the screen only shows "Backups are not managed in Crucible yet".

## The screen

`BackupSettingsPage` in `frontend/src/features/backup`. The proposed address is `/admin/backup`.

| Part | Shows | Changes |
|---|---|---|
| Backup status | State, last completed backup and its restore test, next backup, storage location, warning when the storage is or may be on the same machine | Nothing |
| Schedule | On or off, nightly, start time, server time zone | Start time, on or off. Confirmed before saving; turning off also needs a tick |
| Backup history | Status, start, duration, size, restore test, error code, missing end. Filter by status, pages | Nothing |
| Restore | Restore points and the result of the last restore, both from the server | Asks the server to restore, after a tick and typing the backup reference |
| Data retention | Period in years | Period, within the server's limits. Confirmed before saving, with a warning when it gets shorter |

What the screen refuses to say:

- An unknown code, a "completed" run without an end, or an answer that could not be refreshed is shown as **unknown**.
- "Completed" is not "restored in a test". The second needs a dated test result from the server.
- A restore that was accepted is shown as in progress. It is completed only when the server says so and gives an end. After a lost connection or a server error, the result is unknown and restoring is blocked until the page is loaded again.
- No default period or limit is written in the code. The 5 years of the specification must come from the server.
- A location that looks like it holds a password, a key or a token is hidden. This is a last safeguard: the value would already have left the server.

A backup has no end time to choose: the specification asks for one nightly start. The retention of the backup files themselves is not defined in the specification and is not on the screen.

## Proposed endpoints

Under `/api/v1`, in camelCase. "Version" means `expectedVersion` in the body and `If-Match`, with 409 `version_conflict` when the setting has changed. A 404 on the first call means that the server has no backup API.

| Call | Request | Answer |
|---|---|---|
| `GET /backups/settings` | none | The object below. 403 for a user who may not read it |
| `GET /backups/runs` | `status` (optional), `page` | Page of runs, newest first |
| `PATCH /backups/schedule`, version | `enabled`, `startTime` | any 2xx once the scheduler really uses it |
| `PATCH /backups/data-retention`, version | `years` | any 2xx |
| `POST /backups/restores`, `Idempotency-Key` | `backupRef`, `confirmation` (the reference as typed) | 202 with the restore. Any 4xx means that nothing started |

`GET /backups/settings` (a part the server does not have is `null`):

| Field | Content |
|---|---|
| `health` | `ok`, `late`, `failed` or `not_configured`. `ok` only when the last planned backup is completed |
| `lastCompleted` | A run, or `null` |
| `nextRunAt` | Date and time; `null` when none is planned; absent when unknown |
| `location` | `label` (a name for people, never an address with a user, password, key or token) and `separateHost` (true, false or `null` when unknown) |
| `schedule` | `version`, `updatedAt`, `enabled`, `frequency` (`nightly`), `startTime` (HH:MM), `timeZone` |
| `restore` | `points` (`ref`, `dataAt`, `restoreTest`) and `latest`; `null` when there is no safe restore |
| `retention` | `version`, `updatedAt`, `years` (or `null`), `minYears`, `maxYears` |
| `allowedActions` | `canEditSchedule`, `canDisableSchedule`, `canRestore`, `canEditRetention`, for this user |

- **Run:** `ref`, `status` (`scheduled`, `running`, `completed`, `failed`), `startedAt`, `finishedAt`, `sizeBytes`, `location`, `errorCode`, `restoreTest`.
- **Restore test:** `status` (`passed`, `failed`) and `at`; `null` when never tested.
- **Restore:** `id`, `backupRef`, `status` (`running`, `completed`, `failed`), `startedAt`, `finishedAt`, `startedBy`.
- `errorCode` is a short stable code. The full error stays in the server log, because it can hold connection details.

## Safety needed before a restore can be offered

The screen confirms, but only the server can protect the data. Until all of this exists, `restore` stays `null`.

1. The right is checked on the server for every request, and the server compares `confirmation` with the chosen backup.
2. Only one restore at a time. A repeated `Idempotency-Key` never starts a second one.
3. Users cannot write while a restore runs.
4. The present data is saved first, so a wrong restore can be undone.
5. The database and the uploaded files are restored together (NF3).
6. The state of the restore and its audit event are kept **outside** the restored database. Otherwise the restore erases its own record, and the screen can never show the result.
7. Users may have to sign in again afterwards, since sessions are in the database.

## What the F18 owner must complete

1. The encrypted backup of database and files to storage separate from the host, every night, and its secrets in the environment or a vault.
2. A restore tried on staging, with its date and result recorded. Compare it with the targets of NF3 (24 hours of data, 4 hours to recover).
3. The run table, the endpoints and the rights above, or a different contract.
4. The retention setting with its limits, and the job that applies it.

Decisions that belong to others:

| Question | Who |
|---|---|
| Is a restore from the browser wanted at all, or only the documented procedure on the server? The specification asks for the procedure, not for a button | F18 owner, product owner |
| Must a restore also ask for a PIN or a second person? | F18 owner, product owner |
| May an administrator turn the nightly backup off? | F18 owner, product owner |
| Lowest and highest retention period | Product owner, counsel |
| How does retention work with a history where nothing is deleted? | Product owner, counsel (open in the data model) |

## To connect the screen

The route files belong to the frontend lead and were not changed. `/admin/*` still shows the "later release" page.

1. Compare the real contract with `types.ts`, `services/backupService.ts` (the only file with addresses) and `services/backupErrors.ts`.
2. In `frontend/src/app/router.tsx`, load `BackupSettingsPage` like the other pages and add this line **before** `admin/*`:

   ```tsx
   { path: 'admin/backup', element: el(<BackupSettingsPage />) },
   ```
3. Add the menu entry in `frontend/src/app/navigation.ts` with the right chosen by the backend owner.
4. Test again against the real server, in particular a refused, a failed and an interrupted restore.

## Tests

All of these tests are frontend only. They prove what the screen says and sends, not that a backup or a restore works.

| Test | Covers | Answers from |
|---|---|---|
| `npm run test:backup` in `frontend` (27) | Rules, form checks, requests, first display of each state, three languages | Fixtures in `frontend/tests/backup` |
| Browser, 47 checks | Confirmation, cancellation, double click, conflict, refused and failed requests, offline, lost connection, restore states | A temporary stand-in kept outside the repository. Only the "no backup API" case used the real server |
| Browser, 24 checks at each of 375, 820 and 1280 px | Overflow, long storage path, dialogs, direction, in French, English and Arabic | The same stand-in |

The start time uses the browser's own time field, which follows the language of the browser and not the one of Crucible. No native Arabic reader has checked the texts.
