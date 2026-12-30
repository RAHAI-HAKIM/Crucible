# ncr: nonconformance reports (F6)

| Page | Route | Right | Content |
|---|---|---|---|
| `NcrListPage` | `/ncr` (`?q=`) | `ncr.view` | search, status and disposition filters |
| `NcrOpenPage` | `/ncr/new` (`?lot=`, `?defect=`) | `ncr.open` | lot, its existing NCRs, optional defects, problem, quantity |
| `NcrDetailPage` | `/ncr/:ref` | `ncr.view` | facts, containment, disposition, closure |

`components/LotNcrs.tsx` lists the NCRs of a lot on the lot page (F12) and on the defect page (F5).

The API is `backend/apps/ncr` (in `main` since PR 13). In mock mode the routes show `FutureFeature`: the mock server has no NCR endpoint.

## Rules

- The buttons follow `allowedActions` of each answer. The rights from `/auth/me` only hide links and routes.
- Closing an NCR never releases its lot. The release stays on the lot page, for a quality manager.
- The disposition cannot be changed after it is saved: the dialog says so before saving.
- After a refusal or a lost connection the form keeps the text. The idempotency key is renewed only after a validation refusal,
  so sending again after a lost answer cannot open a second NCR.

## Limits of the current API, with their effect on the screens

| Limit | Effect |
|---|---|
| `openedBy`, `decidedBy`, `closedBy` and `doneBy` are ids without a name | the name is shown only for the signed-in user, otherwise the date alone |
| `inspectionId` is the internal id, while the inspections API uses the reference | an NCR cannot be linked to its inspection |
| the lot and defect answers still send `ncrRef: null` | both pages list the NCRs of the lot; the defect page cannot say which NCR covers the defect |
| no history in the detail | none is shown |
| nothing sets `dispositionDoneAt` | the screen does not claim that the disposition was carried out |
| the dashboard still sends no value for open NCRs | the tile says "not calculated in this release" |

Requested changes: `docs/design/F6_F12_integration_notes.md`. Tests: `npm run test:ncr`.
