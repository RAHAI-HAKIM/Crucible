# reports: reports and exports (F11)

`ReportsPage` (`/reports`, right `defect.export`) offers the only export that the server has, the CSV of the defects
(`GET /defects/export`, recorded in the audit log), and lists the PDF reports as "later".

The report endpoints do not exist. What they need is in `docs/design/F11_reports_requirements.md`. The texts `reports.*` that no screen
uses yet (type, dates, language, format, generate) are prepared for the form of those reports.
