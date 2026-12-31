# F6 and F12: what the screens need next from the backend

Status on 31 December 2026. The NCR screens and the NCR list on the lot and defect pages use the real API of `backend/apps/ncr` (in `main` since PR 13). They work without the changes below. The owners of each backend area decide on them.

## The rights in the contract test

`backend/tests/contract/test_auth_contract.py` checks that the frontend names the same rights as its own list. The frontend names `ncr.view`, `ncr.open`, `ncr.contain`, `ncr.disposition` and `masterdata.manage`. The backend matrix (`backend/apps/accounts/permissions.py`) already gave them, so only the list of the test was extended, in this branch. No permission of the server was changed. The backend lead should review this one file.

Order of the merges: `feat/S1-DO-masterdata-api` and `feat/S1-F11-reports-export`, then this branch, or this branch first. A server without one of them answers 404, and the pages say that the function is not in this release.

### Where each right comes from

| Right | Roles | Specification §5.2 | Agent context §4 | Backend matrix and API |
|---|---|---|---|---|
| `masterdata.manage` | Administrator, quality manager | Yes: "Configure master data and defect catalogue" | Yes | Yes |
| `ncr.open` | Quality manager, inspector, supervisor | Yes: "Open an NCR" | Yes | Yes |
| `ncr.disposition` | Quality manager | Yes for the decision. Closing the NCR is not named | Yes, "also covers close" | Yes |
| `ncr.contain` | Quality manager, inspector, supervisor | Not named | Yes | Yes |
| `ncr.view` | Quality manager, inspector, supervisor, auditor | Auditor: §5.1 "Browse records". The others: only implied by the right to open | Yes | Yes |

One point for the product owner: §5.2 gives "Manage users, roles and sites" to the administrator only, while the agreed F2 contract puts `sites` under `masterdata.manage`, so the quality manager can add and deactivate a site too. The screens follow the contract and the API.

The administrator and the action owner have no NCR right in any source. `backend/docs/decisions.md` still says in decisions 7 and 29 that NCR is out of scope; the backend owner should mark both as superseded.

## Requested changes

| # | Area | Today | Needed | Effect on the screens until then |
|---|---|---|---|---|
| 1 | NCR | `openedBy`, `decidedBy`, `closedBy` and `containmentActions[].doneBy` are ids | Also the name, as in the defect answers | A name is shown only for the signed-in user; otherwise the date alone |
| 2 | NCR | `inspectionId` takes and returns the internal id; the inspections API only gives the reference | Accept and return the inspection reference | No link between an NCR and its inspection |
| 3 | NCR | No history in the answer | The audit events, as on the lot | No history on the NCR page |
| 4 | NCR | Nothing sets `dispositionDoneAt` | A step for "disposition carried out", or removal of the field | The screen makes no claim about it; closing relies on the quality manager |
| 5 | Lots | `ncrRef` is always `null`, `containment` always empty, and the chain has no NCR | The NCRs of the lot, or removal of these fields | The page asks `GET /ncr?lotCode=` itself |
| 6 | Defects | `ncrRef` and `ncr` are always `null`, `canInitiateNcr` always false | The NCRs that cover the defect | The defect page lists the NCRs of the lot and cannot say which one covers the defect |
| 7 | Dashboard | `open_ncrs` always answers `NO_DATA`, with the text "Available with NCR management (F6)" | The real figure and a new text | The tile says "not calculated in this release" |
| 8 | Lots (F12, Must) | `GET /lots` only lists the lots of one work order. There is no search by serial number or supplier lot | See below | A lot opens by its exact code, or from the lots of its work order |

## Releasing a lot with an open NCR

Allowed today. Decision 10 (approved) says that a quality manager releases a held lot with a reason, and that v1 has no other precondition. The specification (F6) asks for the same two things. `backend/apps/lots/policies.py` keeps `RELEASE_PRECONDITIONS` empty for a later NCR rule.

Decision 10 was taken when NCR was out of scope (decision 7), so the product owner should confirm it now that NCR exists. Checked on the real API on 30 December 2026: a held lot with four open NCRs went to `RELEASED` and the NCRs stayed open. The risk is that a nonconforming lot goes back to production before anyone decides on its disposition. The release window now names the NCRs of the lot that are not closed, with their status. It is information only: the quality manager can still release, as decision 10 says.

## Proposed lot search (F12)

The specification asks for a search by lot, work order, serial number or supplier lot. Proposal, not an agreed contract:

`GET /lots/search?by=lot|workOrder|serial|supplierLot&q=…&page=…`, right `lot.view`, limited to the user's sites, answers the usual page of `{code, status, product, workOrder, supplierLot, quantity, producedAt}`. An unknown value answers an empty page, not 404.

The search by work order works since 30 December 2026 with `GET /lots?workOrder=`. It needs the complete code and answers at most the lots of the user's sites. Serial number and supplier lot need the endpoint above. Their choices are shown disabled, with "later".

The screen for both is ready: result list, pages, "no lot found" and a search kept in the address. It is in `frontend/src/features/lots` (`LotLookupPage.tsx`, `lotService.search`) and starts when `lotSearch` is `true` in `frontend/src/lib/readiness.ts`. It was tried with a temporary answer only.

The data exist: `Lot.supplier_lot`, and the serial number of an inspected unit. The CAPA list of the lot and NCR pages is written too and starts with `capa` in the same file ([F7](F7_api_requirements.md)).
