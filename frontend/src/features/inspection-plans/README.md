# inspection-plans: inspection plans (F3)

| Page | Expected route | Content |
|---|---|---|
| `PlanListPage` | `/inspection-plans` | search, filters by product, stage and status, pagination |
| `PlanCreatePage` | `/inspection-plans/new` | site (when the user has several), product, stage, code, names |
| `PlanDetailPage` | `/inspection-plans/:id` (`?version=n`) | versions, sampling and frequency, characteristics, review, history |

Screens and fields are described in `docs/design/F3_plan_screens.md`.

**The F3 API does not exist**, so `plans` is `false` in `src/lib/readiness.ts` and the address shows the "later release" page. The pages were
only run against a temporary API outside the repository. Tests with fixtures are in `frontend/tests/inspection-plans`
(`npm run test:plans`).

## Rights

`usePlanRights` reads `plan.edit` and `plan.approve` from the `allowedActions` of the session. The create page refuses a user
without `plan.edit`; the other pages hide the actions. Who may read plans is left to the server (403).

## How unsaved text is protected

- `useRecordForm` sends the version the typing started from, so the server can refuse to overwrite another change. After
  a `version_conflict`, `ConflictNotice` compares both values and the user keeps theirs or takes the saved ones.
- If the version is submitted or the characteristic removed meanwhile, the text stays on screen to be copied.
- Submit, approve and return use the version as it was when the dialog opened. If it changed, confirming again is refused
  until the user has closed the dialog and read the current version.
- `useUnsavedGuard` asks before leaving the page or changing version.

## Waiting for the F3 backend

Everything assumed about the API is in three files: `services/planService.ts` (paths and bodies), `types.ts` (responses)
and `services/planErrors.ts` (error codes).

| Call | Assumed | Backend today |
|---|---|---|
| list | `GET /plans?q&product&stage&status&page`; `status` is the newest version's | models only |
| choices | `GET /plans/options`: active products, units, defect codes, severities, levels, AQL values | models only |
| plan | `GET /plans/{id}` with every version, its characteristics and reviews | models only |
| create | `POST /plans` returns at least `id`; the plan has no version yet | no service |
| new version | `POST /plans/{id}/versions` with the rules, or `{copyFromId}` | `create_version` |
| rules | `PATCH /plan-versions/{id}` | no service |
| submit, approve, return | `POST /plan-versions/{id}/submit`, `/approve` `{reason}`, `/return` `{comment}` | `submit_version`, `approve_version`, `reject_version` |
| add a characteristic | `POST /plan-versions/{id}/characteristics`; the server sets `position` and `stable_key` | `add_characteristic` (the caller gives both) |
| edit, remove | `PATCH /plan-characteristics/{id}`, `POST /plan-characteristics/{id}/remove` | no service |
| reorder | `POST /plan-versions/{id}/characteristics/reorder` `{ids}`, the complete list | no service |

To confirm with the feature owner, beyond the paths:

- Related records are written as `siteId`, `productId`, `unitId`, `severityId`, `defaultDefectCodeId`, `copyFromId` and read
  as objects. Decimals are strings.
- Every change carries `expectedVersion` and `If-Match`. The services do not check a version today. Submit, approve and
  return must, or someone could approve content they have not seen.
- Creation carries `Idempotency-Key`.
- A second active plan for a site, product and stage needs its own code. The model answers `invalid`, like any other rule.
  Assumed: 409 `active_plan_exists` with `planId` and `planCode`.
- `create_version` allows several drafts of one plan. The page opens the existing draft or submitted version instead.
- `author.id` is the session user's `id`. It decides whether a self-approval reason is asked.

The exact requests, fields, rights and connection steps are in `docs/design/F3_api_requirements.md`.

## Known limits

- The name, product, stage and active flag of a plan cannot be changed after creation.
- There is no comparison between two versions.
- The criterion and the failure instruction have one language, as in the model.
- A return clears the submission date in the backend, so the history shows only the latest submission of a version.
