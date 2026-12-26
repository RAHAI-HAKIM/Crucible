# admin: master data (F2)

`MasterDataPage` lists, adds, edits, deactivates and activates the records of one F2 list. It is built from the table in
`resources.ts`. Its lists are product families and defect
categories.

The page is not routed yet. It expects `/admin/master-data` and `/admin/master-data/:resource`, and it checks the
`masterdata.manage` right itself.

To add a list whose extra fields are text, time or checkbox: add its name to `MasterResource` in `types.ts` and one entry
in `resources.ts`. A field that points to another list (a product's family, a line's site, a station's line) needs a new
field kind first: the F2 contract does not name these fields yet.

Sites, suppliers, units, defect codes and part zones stay in the Django admin for now.
