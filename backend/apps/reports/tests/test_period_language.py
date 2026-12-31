import pytest

from apps.ncr.services import open_ncr
from tests.factories import make_lot

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(("lang", "start"), [("fr", "Type,Référence"), ("ar", "النوع,المرجع")])
def test_period_export_headings_follow_the_language(site, qm, api_as, lang, start):
    lot = make_lot(site, code="LOT-LANG-1")
    ncr = open_ncr(actor=qm, data={"lot_code": lot.code, "title": "T", "description": "D", "affected_quantity": 1})
    day = ncr.created_at.date().isoformat()
    res = api_as(qm).get(f"/api/v1/reports/period/export?from={day}&to={day}&lang={lang}")
    assert res.status_code == 200
    assert res.content.decode("utf-8-sig").startswith(start)
