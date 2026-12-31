# reports: reports and exports (F11)

`ReportsPage` (`/reports`, right `defect.export`) offers the period report (Excel or CSV), the lot inspection report (PDF) and the
CSV of the defects. `LotReportButton` puts the PDF on the lot and inspection pages.

- `services/reportService.ts`: the two report addresses. The server is on `feat/S1-F11-reports-export`; without it the
  answer is 404 and `ReportError` says that this server does not make the report.
- `schemas/reportSchemas.ts`: order of the dates and the limit of 366 days.
- Files come from the server through `apiClient.download`. Nothing is built in the browser: a report made here would escape
  the audit log and the access rules.

Mock mode has no reports. Tests: `npm run test:reports`. What is missing: `docs/design/F11_reports_requirements.md`.
