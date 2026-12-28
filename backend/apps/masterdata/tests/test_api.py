"""F2 master-data API (DO-3): create, list, edit, deactivate and activate; no delete; site scope; rights;
versions; the audit trail."""

import pytest

from apps.audit.models import AuditEvent
from tests.factories import LineFactory, severity

BASE = "/api/v1/masterdata"

pytestmark = pytest.mark.django_db


@pytest.fixture
def qm_api(api_as, qm):
    return api_as(qm)


def post(api, path, body):
    return api.post(f"{BASE}/{path}", body, format="json")


def patch(api, path, body):
    return api.patch(f"{BASE}/{path}", body, format="json")


def created(api, path, body):
    res = post(api, path, body)
    assert res.status_code == 201, res.json()
    return res.json()


class TestCreateAndList:
    def test_family_and_product(self, qm_api):
        fam = created(qm_api, "product-families", {"code": "FAM-1", "nameFr": "Famille 1", "nameAr": "عائلة 1"})
        assert (fam["code"], fam["active"], fam["version"], fam["name"]) == ("FAM-1", True, 1, "Famille 1")
        prod = created(qm_api, "products", {"code": "P-1", "nameFr": "Pièce", "familyId": fam["id"]})
        assert prod["familyId"] == fam["id"]
        listing = qm_api.get(f"{BASE}/products").json()
        assert listing["count"] == 1 and listing["results"][0]["code"] == "P-1"
        event = AuditEvent.objects.get(action="MASTERDATA_CREATED", entity_ref="P-1")
        assert event.new_values["family"] == fam["id"] and event.site is None

    def test_label_follows_the_language_with_french_fallback(self, api_as, qm):
        created(api_as(qm), "suppliers", {"code": "SUP-9", "nameFr": "Fournisseur", "nameAr": "مورد"})
        client = api_as(qm)
        client.credentials(HTTP_ACCEPT_LANGUAGE="ar")
        assert client.get(f"{BASE}/suppliers").json()["results"][0]["name"] == "مورد"
        client.credentials(HTTP_ACCEPT_LANGUAGE="en")
        assert client.get(f"{BASE}/suppliers").json()["results"][0]["name"] == "Fournisseur"

    def test_line_station_and_shift_of_the_users_site(self, qm_api, site):
        line = created(qm_api, "lines", {"code": "L9", "nameFr": "Ligne 9", "siteId": str(site.id)})
        station = created(qm_api, "stations", {"code": "ST-1", "nameFr": "Poste 1", "lineId": line["id"]})
        night = {"code": "N", "nameFr": "Nuit", "siteId": str(site.id), "startsAt": "22:00", "endsAt": "06:00"}
        shift = created(qm_api, "shifts", night)
        assert station["lineId"] == line["id"] and shift["startsAt"] == "22:00:00"
        assert AuditEvent.objects.get(action="MASTERDATA_CREATED", entity_ref="ST-1").site_id == site.id

    def test_defect_code_takes_the_severity_code(self, qm_api):
        severity("MAJOR")
        cat = created(qm_api, "defect-categories", {"code": "DIM", "nameFr": "Dimension"})
        body = {"code": "D-01", "nameFr": "Cote", "categoryId": cat["id"], "defaultSeverity": "MAJOR"}
        assert created(qm_api, "defect-codes", body)["defaultSeverity"] == "MAJOR"
        res = post(qm_api, "defect-codes", {**body, "code": "D-02", "defaultSeverity": "HUGE"})
        assert res.status_code == 400 and res.json()["errors"]["defaultSeverity"] == ["does_not_exist"]

    def test_validation_codes(self, qm_api, site):
        res = post(qm_api, "products", {"code": ""})
        assert res.status_code == 400
        assert set(res.json()["errors"]) == {"code", "nameFr"}
        created(qm_api, "products", {"code": "P-1", "nameFr": "Pièce"})
        assert post(qm_api, "products", {"code": "P-1", "nameFr": "Encore"}).json()["errors"] == {"code": ["unique"]}
        created(qm_api, "lines", {"code": "L9", "nameFr": "Ligne", "siteId": str(site.id)})
        dup = post(qm_api, "lines", {"code": "L9", "nameFr": "Ligne", "siteId": str(site.id)})
        assert dup.status_code == 400 and dup.json()["errors"] == {"code": ["unique"]}
        empty = {"code": "Z", "nameFr": "Vide", "siteId": str(site.id), "startsAt": "06:00", "endsAt": "06:00"}
        assert post(qm_api, "shifts", empty).status_code == 400

    def test_search_and_unknown_resource(self, qm_api):
        created(qm_api, "units", {"code": "MM", "nameFr": "millimètre", "symbol": "mm"})
        created(qm_api, "units", {"code": "KG", "nameFr": "kilogramme", "symbol": "kg"})
        assert [u["code"] for u in qm_api.get(f"{BASE}/units", {"q": "kilo"}).json()["results"]] == ["KG"]
        assert qm_api.get(f"{BASE}/widgets").status_code == 404


class TestSiteScope:
    def test_other_sites_lines_are_invisible_and_untouchable(self, qm_api, other_site):
        foreign = LineFactory(site=other_site, code="LX")
        assert qm_api.get(f"{BASE}/lines", {"active": "all"}).json()["count"] == 0
        assert patch(qm_api, f"lines/{foreign.id}", {"nameFr": "x", "expectedVersion": 1}).status_code == 404
        assert post(qm_api, f"lines/{foreign.id}/deactivate", {"expectedVersion": 1}).status_code == 404

    def test_cannot_create_in_another_site(self, qm_api, other_site):
        res = post(qm_api, "lines", {"code": "L1", "nameFr": "Ligne", "siteId": str(other_site.id)})
        assert res.status_code == 400 and res.json()["errors"] == {"siteId": ["does_not_exist"]}
        foreign = LineFactory(site=other_site)
        res = post(qm_api, "stations", {"code": "S1", "nameFr": "Poste", "lineId": str(foreign.id)})
        assert res.status_code == 400 and res.json()["errors"] == {"lineId": ["does_not_exist"]}


class TestRights:
    @pytest.mark.parametrize("method", ["get", "post"])
    def test_inspector_is_refused(self, api_as, inspector, method):
        res = getattr(api_as(inspector), method)(f"{BASE}/products", {}, format="json")
        assert res.status_code == 403 and res.json()["code"] == "permission_denied"

    def test_anonymous_is_401(self, api):
        assert api.get(f"{BASE}/products").status_code == 401

    def test_administrator_may_manage(self, api_as, administrator):
        assert post(api_as(administrator), "suppliers", {"code": "S", "nameFr": "F"}).status_code == 201

    def test_there_is_no_delete(self, qm_api):
        prod = created(qm_api, "products", {"code": "P-1", "nameFr": "Pièce"})
        assert qm_api.delete(f"{BASE}/products/{prod['id']}").status_code == 405


class TestEdit:
    def test_versions_and_audit(self, qm_api):
        prod = created(qm_api, "products", {"code": "P-1", "nameFr": "Pièce"})
        path = f"products/{prod['id']}"
        assert patch(qm_api, path, {"nameFr": "Pièce B"}).status_code == 428
        stale = patch(qm_api, path, {"nameFr": "Pièce B", "expectedVersion": 7})
        assert stale.status_code == 409 and stale.json()["currentVersion"] == 1
        ok = patch(qm_api, path, {"nameFr": "Pièce B", "expectedVersion": 1})
        assert ok.status_code == 200 and ok.json()["version"] == 2 and ok.json()["nameFr"] == "Pièce B"
        event = AuditEvent.objects.get(action="MASTERDATA_UPDATED", entity_ref="P-1")
        assert event.old_values == {"name_fr": "Pièce"} and event.new_values == {"name_fr": "Pièce B"}

    def test_code_and_parent_are_set_at_creation_only(self, qm_api, site, users):
        line = created(qm_api, "lines", {"code": "L9", "nameFr": "Ligne", "siteId": str(site.id)})
        res = patch(qm_api, f"lines/{line['id']}", {"code": "L10", "expectedVersion": 1})
        assert res.status_code == 400 and res.json()["errors"] == {"code": ["read_only"]}
        same = patch(qm_api, f"lines/{line['id']}", {"code": "L9", "nameFr": "Ligne 9", "expectedVersion": 1})
        assert same.status_code == 200 and same.json()["version"] == 2

    def test_unchanged_values_write_nothing(self, qm_api):
        prod = created(qm_api, "products", {"code": "P-1", "nameFr": "Pièce"})
        res = patch(qm_api, f"products/{prod['id']}", {"nameFr": "Pièce", "expectedVersion": 1})
        assert res.status_code == 200 and res.json()["version"] == 1
        assert not AuditEvent.objects.filter(action="MASTERDATA_UPDATED").exists()

    def test_inactive_reference_is_refused(self, qm_api):
        fam = created(qm_api, "product-families", {"code": "F", "nameFr": "Famille"})
        assert post(qm_api, f"product-families/{fam['id']}/deactivate", {"expectedVersion": 1}).status_code == 200
        res = post(qm_api, "products", {"code": "P-1", "nameFr": "Pièce", "familyId": fam["id"]})
        assert res.status_code == 400 and res.json()["errors"] == {"familyId": ["inactive"]}


class TestActivation:
    def test_deactivate_filter_and_reactivate(self, qm_api, site):
        line = created(qm_api, "lines", {"code": "L9", "nameFr": "Ligne", "siteId": str(site.id)})
        off = post(qm_api, f"lines/{line['id']}/deactivate", {"expectedVersion": 1})
        assert off.status_code == 200 and off.json()["active"] is False
        again = post(qm_api, f"lines/{line['id']}/deactivate", {"expectedVersion": 2})
        assert again.status_code == 409 and again.json()["code"] == "already_inactive"
        assert qm_api.get(f"{BASE}/lines").json()["count"] == 0
        assert qm_api.get(f"{BASE}/lines", {"active": "false"}).json()["count"] == 1
        assert qm_api.get(f"{BASE}/lines", {"active": "all"}).json()["count"] == 1
        assert qm_api.get(f"{BASE}/lines", {"active": "maybe"}).json()["errors"] == {"active": ["invalid_choice"]}
        on = post(qm_api, f"lines/{line['id']}/activate", {"expectedVersion": 2})
        assert on.status_code == 200 and on.json()["active"] is True
        actions = list(AuditEvent.objects.filter(entity_ref="L9").order_by("id").values_list("action", flat=True))
        assert actions == ["MASTERDATA_CREATED", "MASTERDATA_DEACTIVATED", "MASTERDATA_ACTIVATED"]

    def test_line_of_a_deactivated_site_stays_inactive(self, qm_api, site):
        line = created(qm_api, "lines", {"code": "L9", "nameFr": "Ligne", "siteId": str(site.id)})
        assert post(qm_api, f"lines/{line['id']}/deactivate", {"expectedVersion": 1}).status_code == 200
        assert post(qm_api, f"sites/{site.id}/deactivate", {"expectedVersion": site.version}).status_code == 200
        res = post(qm_api, f"lines/{line['id']}/activate", {"expectedVersion": 2})
        assert res.status_code == 400 and res.json()["errors"] == {"siteId": ["inactive"]}
