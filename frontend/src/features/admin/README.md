# admin: master data (F2)

`MasterDataPage` lists, adds, edits, deactivates and activates the records of one F2 list. It is built from the table in
`resources.ts`, which has the eleven lists of the F2 contract: product families, products, sites, suppliers, lines, stations,
shifts, units, defect categories, defect codes and part zones.

`CsvImportPage` imports products, work orders or lots. The server first checks the file without saving (`?dryRun=true`),
and the import opens only when every row is ready.

Routes: `/admin/master-data`, `/admin/master-data/:resource` and `/admin/master-data/import`, for the `masterdata.manage` right
(administrator and quality manager). In mock mode they show `FutureFeature`: the mock server has no master-data endpoint.

**The F2 API is on `feat/S1-DO-masterdata-api`, not in `main` yet.** On a server without it, the pages answer "not available in
this release". Merge that branch before, or together with, this one. The screens were checked against it on 30 December 2026.

To add a list: add its name to `MasterResource` in `types.ts` and one entry in `resources.ts`. Extra fields can be text, time,
number, severity, checkbox or another list.

Work orders and lots have no list or edit endpoint: they are only imported by CSV. To see the lots of a work order, use `/lots`.

## Rules of the API

- `code` and the site or line of a record are set at creation only: the edit form shows them locked. A product's family can change.
- A record under an inactive parent cannot be activated.
- A new site has no user: an administrator gives access to it in the Django admin.
- CSV: a header line with the column names (`COLUMNS` in `CsvImportPage.tsx`), commas or semicolons, all rows or none. The server's row
  messages are in English, so the screen translates the `code` (`admin.import.codes`) and shows the message only for an unknown code.

Tests: `npm run test:admin`.
