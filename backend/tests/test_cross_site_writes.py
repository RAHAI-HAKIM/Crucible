"""Writes on another site's record answer exactly like a missing record (404, same body), and change nothing.

Spec §5.2 / §7.3 site isolation; blueprint "a record of another site returns 404, not 403". The reads are
tested in each app; this file covers the writes (Stage 6.1, S3). A stranger with every right of the role at
`other_site` is used, so only the site can explain the refusal.
"""

import pytest

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.defects.models import Defect
from apps.defects.tests.helpers import catalogue, report, upload
from apps.inspections.models import Inspection, Result
from apps.inspections.tests.helpers import PIN, build_world, fill, start
from tests.factories import make_user

pytestmark = pytest.mark.django_db


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def cat(db):
    return catalogue()


@pytest.fixture
def stranger(other_site):
    """QM of the other site: may sign, override, enter results, triage, reject and add evidence there."""
    from apps.accounts.pin import set_pin

    user = make_user("QM-9001", Role.QUALITY_MANAGER, sites=[other_site])
    set_pin(user, PIN, actor=None)
    return user


def same_as_missing(api, method, real_url, missing_url, body, fmt="json"):
    real = getattr(api, method)(real_url, body, format=fmt)
    missing = getattr(api, method)(missing_url, body, format=fmt)
    assert real.status_code == missing.status_code == 404, (real.status_code, missing.status_code)
    assert real.json() == missing.json()


class TestInspectionWrites:
    @pytest.fixture
    def ref(self, api_as, world):
        ins_api = api_as(world.inspector)
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        return ref

    def test_sign(self, api_as, ref, stranger):
        api = api_as(stranger)
        ins = Inspection.objects.get(reference=ref)
        body = {"decision": "ACCEPTED", "pin": PIN, "expectedVersion": ins.version}
        same_as_missing(api, "post", f"/api/v1/inspections/{ref}/sign", "/api/v1/inspections/INS-0000-9999/sign", body)
        override = {**body, "decision": "REJECTED", "overrideReason": "from another plant"}
        same_as_missing(
            api, "post", f"/api/v1/inspections/{ref}/sign", "/api/v1/inspections/INS-0000-9999/sign", override
        )
        ins.refresh_from_db()
        assert ins.status == "IN_PROGRESS" and ins.signed_by is None
        assert not AuditEvent.objects.filter(entity_id=str(ins.pk), action="SIGNED").exists()

    def test_results(self, api_as, ref, world, stranger):
        api = api_as(stranger)
        before = list(Result.objects.filter(unit__inspection__reference=ref).values_list("pk", "version"))
        body = {"unit": 1, "characteristicId": str(world.variable.pk), "expectedVersion": 1, "value": 99.0}
        same_as_missing(
            api, "put", f"/api/v1/inspections/{ref}/results", "/api/v1/inspections/INS-0000-9999/results", body
        )
        after = list(Result.objects.filter(unit__inspection__reference=ref).values_list("pk", "version"))
        assert before == after

    def test_serial(self, api_as, ref, stranger):
        api = api_as(stranger)
        same_as_missing(
            api,
            "post",
            f"/api/v1/inspections/{ref}/units/1/serial",
            "/api/v1/inspections/INS-0000-9999/units/1/serial",
            {"serial": "SN-FOREIGN"},
        )
        assert not Inspection.objects.get(reference=ref).units.filter(serial="SN-FOREIGN").exists()


class TestDefectWrites:
    @pytest.fixture
    def dref(self, api_as, world, cat):
        res = report(api_as(world.inspector), world, cat)
        assert res.status_code == 201, res.json()
        return res.json()["reference"]

    def test_triage(self, api_as, dref, world, cat, stranger):
        d = Defect.objects.get(reference=dref)
        body = {
            "categoryId": str(cat["dim"].pk),
            "severity": "CRITICAL",
            "processAreaId": str(world.line.pk),
            "recurrence": "NONE",
            "note": "from another plant",
            "expectedVersion": d.version,
        }
        same_as_missing(
            api_as(stranger), "post", f"/api/v1/defects/{dref}/triage", "/api/v1/defects/DEF-0000-9999/triage", body
        )
        d.refresh_from_db()
        assert d.status == "NEW" and d.version == Defect.objects.get(pk=d.pk).version

    def test_reject(self, api_as, dref, stranger):
        d = Defect.objects.get(reference=dref)
        body = {"reason": "from another plant", "expectedVersion": d.version}
        same_as_missing(
            api_as(stranger), "post", f"/api/v1/defects/{dref}/reject", "/api/v1/defects/DEF-0000-9999/reject", body
        )
        assert Defect.objects.get(pk=d.pk).status == "NEW"

    def test_evidence(self, api_as, dref, stranger):
        api = api_as(stranger)
        photo = upload(api)  # the stranger's own, unlinked upload
        same_as_missing(
            api,
            "post",
            f"/api/v1/defects/{dref}/attachments",
            "/api/v1/defects/DEF-0000-9999/attachments",
            {"attachmentIds": [photo]},
        )
        assert Defect.objects.get(reference=dref).attachments.count() == 0
