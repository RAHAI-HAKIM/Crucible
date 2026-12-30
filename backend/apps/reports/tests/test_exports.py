import csv
import io

import pytest
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.reports.exports import HEADERS, csv_response, period_bounds, safe_cell, xlsx_response


def test_safe_cell_prevents_spreadsheet_formulas():
    assert safe_cell("=1+1") == "'=1+1"
    assert safe_cell("normal text") == "normal text"
    assert safe_cell(None) == ""


def test_period_bounds_are_inclusive_by_date_and_exclusive_at_next_midnight():
    start, end = period_bounds({"from": "2026-12-01", "to": "2026-12-31"})
    assert timezone.localtime(start).date().isoformat() == "2026-12-01"
    assert timezone.localtime(end).date().isoformat() == "2027-01-01"


@pytest.mark.parametrize(
    "params",
    [
        {"from": "not-a-date", "to": "2026-12-31"},
        {"from": "2026-12-31", "to": "2026-12-01"},
        {"from": "2024-01-01", "to": "2026-01-02"},
    ],
)
def test_invalid_period_is_rejected(params):
    with pytest.raises(ValidationError):
        period_bounds(params)


def test_csv_contains_headers_and_escaped_values():
    response = csv_response([["nonconformity", "=2+2"]], "report.csv")
    assert response["Content-Disposition"] == 'attachment; filename="report.csv"'
    content = response.content.decode("utf-8-sig")
    parsed = list(csv.reader(io.StringIO(content)))
    assert parsed[0] == HEADERS
    assert parsed[1][1] == "'=2+2"


def test_xlsx_is_downloadable_workbook():
    response = xlsx_response([["NCR", "NCR-1"]], "report.xlsx")
    assert response["Content-Disposition"] == 'attachment; filename="report.xlsx"'
    assert response.content[:2] == b"PK"
