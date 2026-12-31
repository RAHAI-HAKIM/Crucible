# capa: corrective and preventive actions (F7)

| Page | Expected route | Content |
|---|---|---|
| `CapaListPage` | `/capa` | search, filters, progress, next due date |
| `CapaOpenPage` | `/capa/new` (`?ncr=NCR-…`) | NCRs, containment (read-only), problem, team |
| `CapaDetailPage` | `/capa/:ref` | the 8D headings, actions, effectiveness check, closure by PIN, history |
| `MyActionsPage` | `/my-actions` | actions of the signed-in user |

**The F7 API does not exist**, so `capa` is `false` in `src/lib/readiness.ts` and the address shows the "later release" page. The proposed contract,
the open decisions and the connection steps are in `docs/design/F7_api_requirements.md`; the screens in
`docs/design/F7_CAPA_screens.md`. Tests with fixtures are in `frontend/tests/capa` (`npm run test:capa`).

## Where things are

- `services/capaService.ts`, `types.ts`, `services/capaErrors.ts`: everything assumed about the API, marked PROPOSED.
- `rules.ts`: what a screen offers. Rights come from `allowedActions` of each answer, never from a role. A closed CAPA is
  read-only and only the owner completes an action, whatever the answer lists.
- `schemas/capaSchemas.ts`: form checks. Messages are codes of `capa.errors`.

Reused: `AuditTimeline`, `PhotoUploader` and `usePhotoUploads` (defects), `PinSignatureDialog` (inspections), and from
`inspection-plans` the unsaved-text guard, `useRecordForm` and `ConflictNotice`.

## Kept apart on purpose

- NCR facts and containment are shown as information of the NCR and are never edited here.
- "Completed" is the state of an action. "Effective" is the result of a check. "Closed" is the signed end of the CAPA.
- A missing figure is shown as "—" with "not enough data", and no result can then be recorded.
