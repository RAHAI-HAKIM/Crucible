# Reports and exports (F11)

The first implemented endpoint is `GET /api/v1/reports/period/export`.

Required query parameters:

- `from`: inclusive start date in `YYYY-MM-DD` format.
- `to`: inclusive end date in `YYYY-MM-DD` format (maximum period: 366 days).
- `file_format`: `csv` (default) or `xlsx`.

The export includes defects and NCRs created/detected during the requested period. NCR rows include the current disposition, closure status, and recorded containment actions. Results are restricted to the authenticated user's assigned sites. Each export is audited with an export identifier, filters, format, and per-site row count.

CSV cells are protected against spreadsheet formula injection. CSV is UTF-8 with a BOM. Excel workbooks have a frozen header row and filters.

## Lot inspection PDF

`GET /api/v1/reports/lots/<lot code>/inspection.pdf?lang=fr|ar|en` (default: the user's language). It covers the signed inspections of the lot, within the user's sites, and each download is audited. It needs WeasyPrint and the Pango system libraries. Fonts are IBM Plex (SIL OFL, see `static/reports/fonts/OFL.txt`).

## Remaining F11 work

- NCR/8D PDF is not yet implemented. The Arabic wording of the lot report needs review.
- CAPA/8D content depends on F7, which is not implemented in this repository snapshot. The NCR report can only include currently stored NCR and containment data until F7 exists.
- Exporting every other list (beyond the existing defect CSV export and this period report) remains to be wired to each list's exact filters.
- The reports frontend route is still a placeholder and needs its F11 page.

The period export takes `lang=fr|ar|en` (default: the user's language) for headings and fixed values.
