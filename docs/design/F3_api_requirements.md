# F3 inspection plans: what the screens need from the backend

Status on 28 December 2026. **The backend has no REST endpoint for plans.** `backend/config/urls.py` includes none, and `apps/plans` has no `urls.py`, `views.py` or `serializers.py`. No branch of the repository has them either. Until they exist, `/inspection-plans` shows the "later release" page and plans are managed in the Django administration.

Paths, bodies and response shapes below are the **proposal** the frontend is written against. The feature owner decides. If the contract differs, only three files change: `services/planService.ts`, `services/planErrors.ts` and `types.ts` in `frontend/src/features/inspection-plans`.

## What exists today

| Need | Backend | Missing |
|---|---|---|
| Plan, version, characteristic, review | Models with their rules | Serializers and views |
| Start a version, or copy one | `create_version` | Endpoint |
| Submit | `submit_version` | Endpoint, version check |
| Approve; reason required for one's own version | `approve_version` | Endpoint, version check |
| Return with a comment | `reject_version` | Endpoint, version check |
| Add a characteristic | `add_characteristic`, which needs `position` and `stable_key` from its caller | Endpoint that sets both |
| Create a plan | Django administration only | Service and endpoint |
| Edit rules; edit, remove or reorder characteristics | Django administration only; `assert_editable` exists | Services and endpoints |
| Read plans | None | List and detail endpoints limited to the user's sites |
| Lists to choose from | Models, and `AQL_VALUES` in `plans/models.py` | Endpoint |
| Rights | `plan.edit` and `plan.approve` are already sent in `allowedActions` of `GET /auth/me` | Who may read plans |

## Endpoints

All under `/api/v1`, in camelCase. Decimals are strings. "Version check" means `expectedVersion` in the body and `If-Match`, with 409 `version_conflict` when the record has changed.

| Call | Request | Answer | Right |
|---|---|---|---|
| `GET /plans` | `q`, `product`, `stage`, `status` (of the newest version), `page` | `results` of plan summaries, `count`, `page`, `pageSize` | to decide |
| `GET /plans/options` | none | `products`, `units`, `severities`, `defectCodes`, `inspectionLevels`, `aqlValues` | to decide |
| `GET /plans/{id}` | none | plan with `versions` | to decide |
| `POST /plans` | `siteId`, `productId`, `stage`, `code`, `nameFr`, `nameAr`, `nameEn`; `Idempotency-Key` | at least `id` | `plan.edit` |
| `POST /plans/{id}/versions` | the rules, or `copyFromId`; `Idempotency-Key` | not read | `plan.edit` |
| `PATCH /plan-versions/{id}` | the rules; version check | not read | `plan.edit` |
| `POST /plan-versions/{id}/submit` | version check | not read | `plan.edit` |
| `POST /plan-versions/{id}/approve` | `reason`; version check | not read | `plan.approve` |
| `POST /plan-versions/{id}/return` | `comment`; version check | not read | `plan.approve` |
| `POST /plan-versions/{id}/characteristics` | the characteristic; `Idempotency-Key` | not read | `plan.edit` |
| `PATCH /plan-characteristics/{id}` | the characteristic; version check | not read | `plan.edit` |
| `POST /plan-characteristics/{id}/remove` | version check | not read | `plan.edit` |
| `POST /plan-versions/{id}/characteristics/reorder` | `ids`, the complete list in order; version check | not read | `plan.edit` |

"Not read" means that the screen loads the plan again after the call.

## Fields

| Object | Fields |
|---|---|
| Plan | `id`, `version`, `updatedAt`, `code`, `nameFr`, `nameAr`, `nameEn`, `site {id, name}`, `product {id, code, name}`, `stage`, `active` |
| Added in the list | `approvedVersion` (number or `null`), `latestVersion {number, status}` or `null` |
| Rules (request) | `samplingRule`, `inspectionLevel`, `aql`, `fixedSampleSize`, `fixedAcceptanceNumber`, `frequency`, `frequencyValue` |
| Version | the rules, `id`, `version`, `updatedAt`, `number`, `status`, `author {id, name}`, `createdAt`, `submittedAt`, `approvedBy`, `approvedAt`, `characteristics`, `reviews` |
| Characteristic (answer) | `id`, `version`, `code`, `position`, `kind`, `nameFr`, `nameAr`, `nameEn`, `unit {id, code, name, symbol}`, `lsl`, `usl`, `nominal`, `decimals`, `criterion`, `severity {id, code}`, `photoOnFail`, `failureInstruction`, `defaultDefectCode {id, code, name}` |
| Characteristic (request) | the same values without `id`, `version` and `position`, with `unitId`, `severityId` and `defaultDefectCodeId` |
| Review | `id`, `reviewer {id, name}`, `outcome`, `comment`, `selfReview`, `reviewedAt` |

`author.id` must be the same value as `id` in `GET /auth/me`. It decides whether the reason of a self-approval is asked.

## Errors

| Answer | Today |
|---|---|
| 409 `invalid_plan_status`, 409 `plan_version_locked` | Raised by the services |
| 400 with the codes of the models by field (`required`, `lsl_usl`, `max_value`, `not_allowed`, `invalid_choice`) | Raised by the models |
| 409 `version_conflict` | Exists for other records; the plan services do not check a version |
| 409 `active_plan_exists` with `planId` and `planCode` | Missing: the model answers with a general code |

## Connecting the screens

1. The feature owner agrees the contract and delivers the endpoints with their tests.
2. Adapt the three files above.
3. The frontend lead replaces the `inspection-plans/*` line of `app/router.tsx` with the three pages, and removes `future: true` in `app/navigation.ts`.
4. Add `plan.edit` and `plan.approve` to the shared `Action` type together with `UI_ACTIONS` in `backend/tests/contract/test_auth_contract.py`: that test requires both lists to be equal.
5. Run the workflow against the real API. The test about the "later release" page stops by itself once `apps/plans/urls.py` exists.

## Tests

`npm run test:plans`, from `frontend/`. It uses Node's own test runner and the Vite configuration, so no package was added.

| File in `frontend/tests/inspection-plans` | Checks |
|---|---|
| `service.test.ts` | Requests sent, version check, idempotency key, error codes. `fetch` is replaced: no server is involved. |
| `schemas.test.ts` | Form rules, and values cleared when a rule or type changes |
| `screens.test.tsx` | First display of the three pages for each status and right, in three languages. No clicks. |
| `backend.test.ts` | Status, rule, frequency, stage and type codes equal those of the backend models; no mock in the feature |

`fixtures.ts` holds test data only. **These tests do not prove an integration with a real plan API**, because there is none.
