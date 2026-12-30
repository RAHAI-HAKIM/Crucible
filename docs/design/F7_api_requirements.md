# F7 CAPA: what the screens need from the backend

Status on 28 December 2026; NCR part updated on 30 December. **Everything in this document about endpoints, bodies, codes and rules is a proposal, awaiting the backend implementation.** The backend owner of F7 decides. The backend has no CAPA model, migration, service, endpoint or permission. The NCR API is in `main` since PR 13. Until F7 exists, `/capa/*` and `/my-actions` show the "later release" page and no CAPA operation works.

The four screens are written and tested against fixtures and a temporary stand-in outside the repository. If the contract differs, start with `services/capaService.ts` (paths and bodies), `types.ts` (responses) and `services/capaErrors.ts` (codes) in `frontend/src/features/capa`. A different business rule may also change `rules.ts` or `schemas/capaSchemas.ts`.

## What exists today

| Need | Backend today | Missing |
|---|---|---|
| CAPA, whys, causes, actions, checks | Planned tables in `docs/architecture/data-model.md` | Models, migrations, services, endpoints |
| Linked NCRs and containment | `GET /ncr` and `GET /ncr/{reference}` | The names of people, and the code of each defect. The screens expect `ref`, `site` and `{id, name}` for people, while the NCR API sends `reference`, `siteId` and plain ids: either F7 answers in the proposed shape, or `capaService.ts` converts it |
| Rights | No `capa.*` name in `accounts/permissions.py` | Names and matrix |
| Evidence upload | `POST /attachments` works, but needs `defect.report`; a file can only be linked to a defect | Upload right for action owners, link to an action, download right, exclusion of linked files from the orphan purge |
| Signature | PIN service: `pin_invalid`, `pin_locked`, `pin_not_set` | Use of it when closing |
| Dashboard | `GET /metrics/capa-status` answers `NO_DATA` | Real figures and their meaning |

## Proposed endpoints

All under `/api/v1`, in camelCase, limited to the user's sites. "Version" means `expectedVersion` in the body and `If-Match`, with 409 `version_conflict` when the record has changed. "Key" means `Idempotency-Key`.

| Call | Request | Answer |
|---|---|---|
| `GET /capa` | `q`, `status`, `owner` (user id), `overdue=true`, `ncr` (reference), `page` | Page of summaries and `allowedActions.canOpen` |
| `GET /capa/eligible-ncrs` | `q` | Page of NCRs that can be chosen; 403 for a user who cannot open a CAPA |
| `GET /capa/people` | `site` (optional) | `results` of `id` and `name` |
| `POST /capa`, key | `ncrRefs`, `problem`, `memberIds` | `ref` |
| `GET /capa/{ref}` | none | The whole record, below |
| `PATCH /capa/{ref}`, version | `problem`, `memberIds` | any 2xx |
| `PATCH /capa/{ref}/analysis`, version | `whys` (ordered texts), `causes` (`category`, `description`), `rootCause` | any 2xx |
| `POST /capa/{ref}/actions`, key | `type`, `description`, `ownerId`, `dueDate` | any 2xx |
| `PATCH /capa-actions/{id}`, version of the action | the same four fields | any 2xx |
| `POST /capa-actions/{id}/evidence`, version of the action | `attachmentIds` | any 2xx |
| `POST /capa-actions/{id}/complete`, version of the action | none | any 2xx |
| `GET /capa-actions/mine` | `state` (`open` or `completed`), `page` | Page of the signed-in user's actions with `capaRef`, and `evidencePolicy` |
| `POST /capa/{ref}/verifications`, version | `effective`, `comment` | any 2xx |
| `POST /capa/{ref}/close`, version | `pin` | any 2xx |

After every write the screens read the record again, so a write does not need to return it. A list that answers 404 is shown as "CAPA is not available yet".

### The record

| Field | Content |
|---|---|
| `ref`, `version`, `updatedAt`, `status`, `site`, `openedBy`, `openedAt`, `closedBy`, `closedAt` | `closedAt` alone makes the page read-only |
| `problem`, `team`, `whys`, `causes`, `rootCause` | Belong to the CAPA |
| `ncrs` | `ref`, `title`, `description`, `status`, `site`, `lotCode`, `defects`, `containmentActions`. Shown read-only as information of the NCR |
| `actions` | `id`, `version`, `type`, `description`, `owner`, `dueDate` (date only), `overdue`, `completedAt`, `evidence`, `allowedActions` (`canEdit`, `canComplete`, `canAddEvidence`) |
| `evidencePolicy` | `maxPhotos`, `maxPhotoMb`. `null` hides the upload: the screen has no limit of its own |
| `verification` | `days`, `startedAt`, `availableFrom`, `comparison`, `rounds` |
| `verification.comparison` | One row for each defect code and line: `defectCode`, `line`, `before`, `after`, `enoughData`. Each period has `from`, `to`, `defects`, `inspected`, `rate` in percent. An unknown figure is `null`, never 0 |
| `closureBlockers` | Codes among `rootCause`, `actions`, `period`, `effective`. `period` stays in the list until the check can be recorded, and hides the check form until then. Any other code is shown as "the server does not allow closure yet" |
| `allowedActions` | `canEdit`, `canAddAction`, `canVerify`, `canClose`: the user's rights, whether or not a condition is still missing |
| `history` | Audit events for the existing timeline |

### Proposed codes

| Code | Values or use |
|---|---|
| CAPA status | `IN_ANALYSIS`, `ACTIONS_IN_PROGRESS`, `IN_VERIFICATION`, `CLOSED`. Used for the label and the filter only. An unknown value is shown as received |
| Action type, 6M category | `corrective`, `preventive`; `machine`, `method`, `material`, `manpower`, `measurement`, `environment` |
| Refusal of a write on a closed CAPA | `capa_closed` |

## What the screens decide for now

These choices are cautious defaults, not approved rules.

| Choice | Where | Why |
|---|---|---|
| Only the owner of an action can mark it completed, and only if the server allows it. A manager can still edit the action | `rules.ts` | The agent context says "owner-only actions", while § 5.2 lets managers "update an assigned action". The stricter reading is used until this is decided |
| No result can be recorded while a figure is missing for any code and line | `rules.ts` | A missing figure must not look like a success |
| "Not effective" needs a comment | `capaSchemas.ts` | Proposal 8 of the design |
| All NCRs of a CAPA are on one site | `capaSchemas.ts` | A `Capa` has one site in the data model |
| Nothing is required to save the analysis. Five whys are offered, not forced | `capaSchemas.ts` | The server decides what closure needs |
| The date picker starts today, but an earlier date typed by hand is sent and left to the server | `ActionDialog.tsx` | No rule is written |

## Open decisions

| # | To decide | Evidence found | Proposal |
|---|---|---|---|
| 1 | Permission names | None. The frontend names none and reads `allowedActions` of each answer | `capa.view`, `capa.manage`, `capa.action.update`, `capa.close` |
| 2 | Status codes and transitions | The data model has a status, no values | The codes above; the server moves the status |
| 3 | Eligible NCRs | Only "one or more NCRs"; whether an NCR can be in two CAPAs is not written | Same site and not closed; two CAPAs only if the product owner accepts it |
| 4 | Is NCR closure a condition of the CAPA, or the reverse? | The confirmed F6 contract has no link | No link |
| 5 | Who can be an owner or a team member | § 5.2 has an "action owner" role | Active users of the site, id and name only |
| 6 | Changing the owner | Not written | Part of editing an action, audited |
| 7 | Verification period: length, who sets it, start, baseline | `verification_days`, `verification_started_at`; no value. The screen only shows it, so nobody can set it yet | Site setting; starts when the last action is completed; the earlier period has the same length |
| 8 | After "not effective" | Figure 1 returns to the actions | Save the round and require a new action |
| 9 | Evidence: number and type of files, required or not, removal | "Evidence upload" only | Images only; no removal; required or not is open |
| 10 | Read access of inspectors, administrators and action owners | § 5.2 gives owners "Own" | Follow § 5.2 and write it in the contract. If an owner cannot read the CAPA, the link on "My actions" leads to "not available for your role" |
| 11 | Undoing a completed action | Not written. The screens offer nothing | None |
| 12 | Changing the linked NCRs after opening | Not written. The screens offer nothing | None |
| 13 | Concurrency | Used by the rest of the API | Version on every write. A change to an action should also change the version of its CAPA |
| 14 | Audit event names | None. The timeline shows an unknown name as received | One each for opened, problem changed, analysis saved, action added, changed, completed, evidence added, check recorded, closed. Labels in three languages are then needed |
| 15 | `overdue` and `completedOnTime` of the dashboard; `CAL-12` | `CAL-12` is named in the roadmap and the ID index, but its formula is not in the repository | Product owner to give the formula |

## Work left

For the backend owner:

1. Read the NCRs from `apps/ncr`, and add the names of people ([F6 notes](F6_F12_integration_notes.md)).
2. Decide the table above, then add models, migrations, permissions, services with audit, and endpoints.
3. Extend attachments: upload right for action owners, link to an action, download check.
4. Use the PIN service at closure and the version check on every write.

Then, to connect the screens:

1. Compare the contract with the three files named at the top.
2. In `frontend/src/app/router.tsx`, replace the `capa/*` and `my-actions` entries with the pages `CapaListPage` (`capa`), `CapaOpenPage` (`capa/new`), `CapaDetailPage` (`capa/:ref`) and `MyActionsPage` (`my-actions`). Remove `future: true` from `/capa` in `navigation.ts`. Both files belong to the frontend lead.
3. Add the audit labels, and the link from the NCR page to `/capa/new?ncr=NCR-…`.
4. Repeat the browser checks against the real API, with one user of each role.

## Tests

`npm run test:capa` runs 31 tests with fixtures: forms and their rules, requests sent by the service layer, first render of the four screens in the three languages, rights, closed records, missing figures. `backend.test.ts` only reads the backend source. It fails if the routes are connected while there is no CAPA application.

A browser walk through every operation and a layout check at 375, 820 and 1280 px in French, English and Arabic were done on 28 December 2026 with a temporary stand-in for the CAPA API. It is not in the repository. Sign-in and photo upload used the real backend. **All of this proves the frontend only. Nothing has been tested against a CAPA backend, because there is none.**
