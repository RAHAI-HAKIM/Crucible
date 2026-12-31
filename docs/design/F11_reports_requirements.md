# F11 reports: what works and what is missing

Status on 31 December 2026. The rules come from the [specification](../specification/Crucible_Specification_v1.2.md) (F11, F13, F14). The server part belongs to the owners of F11 and is on their branch `feat/S1-F11-reports-export`, not in `main` yet.

## What works

| Function | Screen | Request | Server |
|---|---|---|---|
| CSV of the defects with six filters | `/reports`, defect inbox | `GET /defects/export` | `main` |
| Period report, Excel or CSV, in three languages: defects found and NCRs opened between two dates, closure status, containment | `/reports` | `GET /reports/period/export?from&to&file_format=xlsx\|csv&lang` | Reports branch |
| Lot inspection report, PDF, in three languages: plan, sample, results, corrections, decision, signature, defects | `/reports`, lot page, inspection page, inspection result page | `GET /reports/lots/{code}/inspection.pdf?lang` | Reports branch |

All three need the right `defect.export` (quality manager, production supervisor, auditor, administrator) and are written to the audit log by the server. A period has 366 days at most. The browser never builds a file: it saves the one the server sends. If the server does not have the report, the page says so and no file is created.

Checked in the browser against a real server that contains both branches: dates refused, period too long, Excel, Arabic CSV, PDF in French and Arabic from each page, unknown lot, inspector refused (403).

## What is missing

| Report | Needs |
|---|---|
| NCR report, PDF | An endpoint in the reports module. A trial version stands in a folder of the reports branch that no address uses |
| 8D report, PDF; corrective actions in the period report | F7 |
| Excel and CSV of the other lists | One export per list |
| Period report for one product family (UC3 of the specification) | A `family` filter on the endpoint, then one more field in `PeriodReport.tsx` |

## Remarks for the owners of the reports branch

1. It changes the same lines of `backend/config/urls.py` as `feat/S1-DO-masterdata-api`: keep both.
2. It empties `frontend/README.md`: keep the version of this branch.
3. It contains files that look like leftovers: `backup-before-f11-complete/`, `backend/conftest_backup.py`, `backend/weasyprint-test.pdf`. `backend/conftest.py` has no line end (ruff W292).
4. Severities appear as codes (`CRITICAL`) in the translated period report.
5. Arabic PDF: the terms differ from the interface (أمر التصنيع for أمر العمل, محجوز for موقوفة), a full stop stands on the wrong side of a French sentence, and the last page is nearly empty.
6. Whether these reports need a right of their own, instead of `defect.export`, is a decision for the product owner.
