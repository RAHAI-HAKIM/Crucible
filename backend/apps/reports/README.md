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

## Other endpoints

- `GET /api/v1/reports/ncr/<reference>/report.pdf?lang=fr|ar|en`
- `GET /api/v1/reports/lists/<ncrs|inspections|lots>/export?file_format=csv|xlsx&lang=...`
- The period export also accepts `lang` for its headings.

## Remaining F11 work

- CAPA and 8D content waits for F7.
- List exports take all rows in the user's sites (NCRs also accept the NCR list filters). Other on-screen filters are not applied yet.
- The Arabic wording needs review.
