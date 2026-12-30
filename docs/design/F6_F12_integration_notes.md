# F6 and F12: what the screens need next from the backend

Status on 30 December 2026. The NCR screens and the NCR list on the lot and defect pages use the real API of `backend/apps/ncr` (in `main` since PR 13). They work without the changes below. The owners of each backend area decide on them.

## Before merging the frontend branch

`backend/tests/contract/test_auth_contract.py` checks that the frontend names the same rights as its own list. The frontend now names `ncr.view`, `ncr.open`, `ncr.contain`, `ncr.disposition` and `masterdata.manage`, so `test_frontend_action_names_exist_in_the_backend_matrix` fails until the list is extended. The backend matrix itself is already right. Change for the backend lead:

```python
UI_ACTIONS |= {"ncr.view", "ncr.open", "ncr.contain", "ncr.disposition", "masterdata.manage"}
# EXPECTED, to add:
#   ADMINISTRATOR          masterdata.manage
#   QUALITY_INSPECTOR      ncr.view, ncr.open, ncr.contain
#   PRODUCTION_SUPERVISOR  ncr.view, ncr.open, ncr.contain
#   AUDITOR                ncr.view
```

Checked in a throwaway copy that merges this branch with `feat/S1-DO-masterdata-api` (which contains `main`): with the change, all tests of `tests/contract` pass; without it, only this one fails.

Order: `main` with the NCR API, then `feat/S1-DO-masterdata-api`, then this branch. Without the master-data branch, the master-data pages say that they are not in this release.

The test change must land together with this branch. The test compares the two lists for equality, so it fails with the branch alone and also with the change alone.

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

`GET /lots/search?by=lot|workOrder|serial|supplierLot&q=…&page=…`, right `lot.view`, limited to the user's sites, answers the usual page of `{code, status, product, workOrder, supplierLot, quantity, createdAt}`. An unknown value answers an empty page, not 404.

The search by work order works since 30 December 2026 with `GET /lots?workOrder=`. It needs the complete code and answers at most the lots of the user's sites. Serial number and supplier lot need the endpoint above, so the page says that they are not available.

The data exist: `Lot.work_order`, `Lot.supplier` and `Lot.supplier_lot`, and the serial number of an inspected unit. The texts are ready in `traceability` of the locale files. The CAPA part of the lot page waits for F7.
