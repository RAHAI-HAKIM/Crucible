import pytest

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.defects.tests.helpers import catalogue, report
from apps.inspections.tests.helpers import build_world
from apps.ncr.services import open_ncr
from tests.factories import make_lot, make_user

pytestmark = pytest.mark.django_db


@pytest.fixture
def ncr(site, qm):
    lot = make_lot(site, code="LOT-NCR-1")
    return open_ncr(
        actor=qm, data={"lot_code": lot.code, "title": "=Bad size", "description": "Test", "affected_quantity": 3}
    )


@pytest.mark.parametrize("lang", ["fr", "ar"])
def test_ncr_pdf_is_audited(ncr, qm, api_as, lang):
    pytest.importorskip("weasyprint", exc_type=(ImportError, OSError))
    res = api_as(qm).get(f"/api/v1/reports/ncr/{ncr.reference}/report.pdf?lang={lang}")
    assert res.status_code == 200
    assert res.content.startswith(b"%PDF")
    assert AuditEvent.objects.filter(entity_type="reports.ncr", entity_ref=ncr.reference).exists()


@pytest.mark.parametrize("name", ["ncrs", "inspections", "lots"])
@pytest.mark.parametrize("file_format", ["csv", "xlsx"])
def test_list_export(ncr, qm, api_as, name, file_format):
    res = api_as(qm).get(f"/api/v1/reports/lists/{name}/export?file_format={file_format}&lang=ar")
    assert res.status_code == 200
    assert AuditEvent.objects.filter(entity_type=f"reports.{name}", action="EXPORT").exists()


def test_formula_cells_are_neutralised(ncr, qm, api_as):
    res = api_as(qm).get("/api/v1/reports/lists/ncrs/export?lang=fr")
    assert "'=Bad size" in res.content.decode("utf-8-sig")


def test_other_site_sees_nothing(ncr, other_site, api_as):
    client = api_as(make_user("QM-901", Role.QUALITY_MANAGER, sites=[other_site]))
    assert client.get(f"/api/v1/reports/ncr/{ncr.reference}/report.pdf").status_code == 404
    assert ncr.reference not in client.get("/api/v1/reports/lists/ncrs/export").content.decode("utf-8-sig")


def test_inspector_cannot_export(ncr, inspector, api_as):
    client = api_as(inspector)
    assert client.get(f"/api/v1/reports/ncr/{ncr.reference}/report.pdf").status_code == 403
    assert client.get("/api/v1/reports/lists/lots/export").status_code == 403


@pytest.mark.parametrize("file_format", ["csv", "xlsx"])
@pytest.mark.parametrize("lang", ["fr", "ar"])
def test_defect_list_export(qm, api_as, lang, file_format):
    res = api_as(qm).get(f"/api/v1/reports/lists/defects/export?file_format={file_format}&lang={lang}")
    assert res.status_code == 200


def test_defect_list_export_has_the_rows(site, users, api_as):
    world = build_world(site, users)
    created = report(api_as(world.inspector), world, catalogue())
    assert created.status_code == 201
    res = api_as(users[Role.QUALITY_MANAGER]).get("/api/v1/reports/lists/defects/export?lang=fr")
    text = res.content.decode("utf-8-sig")
    assert created.json()["reference"] in text
    assert "Nouveau" in text


def test_period_export_has_translated_headings(ncr, qm, api_as):
    day = ncr.created_at.date().isoformat()
    res = api_as(qm).get(f"/api/v1/reports/period/export?from={day}&to={day}&lang=fr")
    assert res.status_code == 200
    assert res.content.decode("utf-8-sig").startswith("Type,Référence")
