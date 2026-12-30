import pytest

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.inspections.tests.helpers import PIN, build_world, fill, start
from tests.factories import make_user

pytestmark = pytest.mark.django_db


def url(code, lang="fr"):
    return f"/api/v1/reports/lots/{code}/inspection.pdf?lang={lang}"


@pytest.fixture
def signed(site, users, api_as):
    world = build_world(site, users)
    client = api_as(users[Role.QUALITY_INSPECTOR])
    ref = start(client, world)
    detail = client.get(f"/api/v1/inspections/{ref}").json()
    fill(client, ref, world, units=detail["sampling"]["sampleSize"])
    version = client.get(f"/api/v1/inspections/{ref}").json()["version"]
    res = client.post(
        f"/api/v1/inspections/{ref}/sign",
        {"decision": "ACCEPTED", "pin": PIN, "expectedVersion": version},
        format="json",
    )
    assert res.status_code == 200, res.json()
    return world


@pytest.mark.parametrize("lang", ["fr", "ar", "en"])
def test_download_is_a_pdf_and_is_audited(signed, users, api_as, lang):
    pytest.importorskip("weasyprint", exc_type=(ImportError, OSError))
    res = api_as(users[Role.QUALITY_MANAGER]).get(url(signed.lot.code, lang))
    assert res.status_code == 200
    assert res.content.startswith(b"%PDF")
    event = AuditEvent.objects.get(entity_type="reports.lot_inspection")
    assert (event.entity_ref, event.new_values["lang"]) == (signed.lot.code, lang)


def test_inspector_cannot_export(signed, users, api_as):
    assert api_as(users[Role.QUALITY_INSPECTOR]).get(url(signed.lot.code)).status_code == 403


def test_other_site_gets_404_and_no_audit(signed, other_site, api_as):
    outsider = make_user("QM-900", Role.QUALITY_MANAGER, sites=[other_site])
    assert api_as(outsider).get(url(signed.lot.code)).status_code == 404
    assert not AuditEvent.objects.filter(entity_type="reports.lot_inspection").exists()


def test_unknown_language_is_refused(signed, users, api_as):
    assert api_as(users[Role.QUALITY_MANAGER]).get(url(signed.lot.code, "de")).status_code == 400
