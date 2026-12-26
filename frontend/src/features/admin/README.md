# admin: master data (F2)

`MasterDataPage` lists, adds, edits, deactivates and activates the records of one F2 list. It is built from the table in
`resources.ts`: product families, products, lines, stations, shifts and defect categories.

`CsvImportPage` imports products, work orders or lots. The server first checks the file without saving (`?dryRun=true`),
and the import opens only when every row is ready.

The pages are not routed yet. They expect `/admin/master-data`, `/admin/master-data/import` and
`/admin/master-data/:resource`, and they check the `masterdata.manage` right themselves.

To add a list whose extra fields are text, time or checkbox: add its name to `MasterResource` in `types.ts` and one entry
in `resources.ts`. Sites, suppliers, units, defect codes and part zones stay in the Django admin for now.

## Waiting for the F2 backend

The contract (docs/Crucible_Agent_Context.md §4) leaves these open:

- **Parents** (a product's family, a line's site, a station's line, a shift's site): the field name on write, the form in
  the response, and whether the parent can change after creation. `RELATION_API` in `relations.ts` holds one entry per
  list, `null` until the API defines it. Until then lines, stations and shifts cannot be added, and no parent is shown.
- **Response fields**: the names in `types.ts` are the model's fields in the API's camelCase. Compare them with the first
  live response.
- **CSV**: the column names, the separator, how rows are numbered, the error codes, and whether a file with bad rows is
  imported in part. The page explains the file format only as far as the contract does (UTF-8, 2 MB).
