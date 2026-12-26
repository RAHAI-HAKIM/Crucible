"""F5 through the API: reporting, the inspection link, critical hold, triage, rejection, evidence, recurrence,
the inbox, export, catalogue, permissions and site scoping."""

from datetime import time, timedelta

import pytest
from django.utils import timezone

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.core.models import Setting
from apps.defects.models import Defect
from apps.inspections.models import Result
from apps.inspections.tests.helpers import build_world, fill, put_result, start
from apps.lots.models import Lot
from apps.masterdata import models as md
from tests.factories import make_lot, make_user

from .helpers import catalogue, report, routine_payload, upload, upload_file


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def cat(db):
    return catalogue()


@pytest.fixture
def ins_api(api_as, world):
    return api_as(world.inspector)


def get(api, ref):
    res = api.get(f"/api/v1/defects/{ref}")
    assert res.status_code == 200, res.json()
    return res.json()


class TestReport:
    def test_routine_defect(self, ins_api, world, cat):
        att = upload(ins_api)
        res = report(ins_api, world, cat, attachmentIds=[att])
        assert res.status_code == 201, res.json()
        body = res.json()
        assert body["reference"].startswith("DEF-") and body["status"] == "NEW" and body["lotHeld"] is False
        d = get(ins_api, body["reference"])
        assert d["code"] == "SCR-01" and d["severity"] == "MAJOR" and d["quantity"] == 2 and d["triage"] == "AWAITING"
        assert d["lot"] == {"code": "LOT-24-1188", "held": False} and d["product"] == {
            "id": "DS-20",
            "name": "Arbre DS-20",
        }
        assert d["location"] == {"zoneId": str(cat["zone"].pk), "label": "Face supérieure"}
        assert d["reported"]["categorySuggested"] == {"id": str(cat["surf"].pk), "name": "Surface"}
        assert d["category"] is None and d["photoCount"] == 1 and d["evidence"][0]["id"] == att
        assert d["evidence"][0]["url"] == f"/api/v1/attachments/{att}/download"
        assert [h["action"] for h in d["history"]] == ["DEFECT_REPORTED"]
        assert d["allowedActions"] == {
            "canTriage": False,
            "canReject": False,
            "canInitiateNcr": False,
            "canCorrect": False,
            "canAddEvidence": True,
        }

    def test_without_lot(self, ins_api, world, cat):
        res = report(ins_api, world, cat, lotCode=None)
        d = get(ins_api, res.json()["reference"])
        assert d["lot"] is None and d["product"] == {"id": "", "name": ""}

    def test_idempotent(self, ins_api, world, cat):
        payload = routine_payload(world, cat)
        a = ins_api.post("/api/v1/defects", payload, format="json", HTTP_IDEMPOTENCY_KEY="d-1")
        b = ins_api.post("/api/v1/defects", payload, format="json", HTTP_IDEMPOTENCY_KEY="d-1")
        assert a.json() == b.json() and b["Idempotent-Replayed"] == "true" and Defect.objects.count() == 1

    @pytest.mark.parametrize(
        ("over", "errors"),
        [
            ({"code": ""}, {"code": ["required"]}),
            ({"code": "NOPE"}, {"code": ["invalid_choice"]}),
            ({"title": "  "}, {"title": ["required"]}),
            ({"title": "x" * 201}, {"title": ["tooLong"]}),
            ({"quantity": 0}, {"quantity": ["positive"]}),
            ({"quantity": 1.5}, {"quantity": ["integer"]}),
            ({"severity": "SEVERE"}, {"severity": ["invalid_choice"]}),
            ({"station": "ST-99"}, {"station": ["invalid_choice"]}),
            ({"lotCode": "LOT-X"}, {"lotCode": ["not_found"]}),
            ({"locationZoneId": "bad"}, {"locationZoneId": ["invalid_choice"]}),
            ({"attachmentIds": ["a", "b", "c", "d", "e", "f"]}, {"attachments": ["max5"]}),
        ],
    )
    def test_validation(self, ins_api, world, cat, over, errors):
        res = report(ins_api, world, cat, **over)
        assert res.status_code == 400 and res.json()["errors"] == errors

    def test_future_detection(self, ins_api, world, cat):
        res = report(ins_api, world, cat, detectedAt=(timezone.now() + timedelta(hours=1)).isoformat())
        assert res.status_code == 400 and res.json()["errors"] == {"detectedAt": ["future"]}
        Setting.objects.update_or_create(key="defects.allow_future_detected_at", defaults={"value": True})
        assert (
            report(ins_api, world, cat, detectedAt=(timezone.now() + timedelta(hours=1)).isoformat()).status_code == 201
        )

    def test_small_clock_skew_is_accepted(self, ins_api, world, cat):
        res = report(ins_api, world, cat, detectedAt=(timezone.now() + timedelta(seconds=30)).isoformat())
        assert res.status_code == 201


class TestFromInspection:
    def _failed(self, ins_api, world):
        ref = start(ins_api, world)
        put_result(ins_api, ref, 1, world.variable, value=10.2)  # FAIL
        put_result(ins_api, ref, 1, world.attribute, attribute="PASS")
        return ref

    def test_context_and_link(self, ins_api, world, cat):
        world.variable.default_defect_code = cat["oversize"]
        world.variable.save()
        ref = self._failed(ins_api, world)
        ctx = ins_api.get(
            "/api/v1/defects/inspection-context",
            {"inspection": ref, "unit": 1, "characteristic": str(world.variable.pk)},
        ).json()
        assert ctx["proposedCode"] == "DIM-01" and ctx["lotCode"] == "LOT-24-1188" and ctx["value"] == 10.2
        assert ctx["station"] == "ST-07" and ctx["characteristic"]["code"] == "C-01"
        payload = {
            "source": "INSPECTION",
            "inspectionId": ref,
            "unit": 1,
            "characteristicId": str(world.variable.pk),
            "lotCode": None,
            "code": "DIM-01",
            "severity": "MAJOR",
        }
        res = report(ins_api, world, cat, **payload)
        assert res.status_code == 201, res.json()
        dref = res.json()["reference"]
        assert Result.objects.get(characteristic=world.variable).defect_ref == dref
        d = get(ins_api, dref)
        assert d["inspectionRef"] == ref and d["source"] == "INSPECTION" and d["lot"]["code"] == "LOT-24-1188"
        assert d["inspectionContext"]["unit"] == 1 and d["inspectionContext"]["value"] == 10.2
        assert d["related"]["inspections"][0]["id"] == ref
        audit = ins_api.get(f"/api/v1/inspections/{ref}/audit").json()
        assert audit[0]["action"] == "DEFECT_LOGGED" and audit[0]["detail"] == dref
        body = ins_api.get(f"/api/v1/inspections/{ref}").json()
        assert body["progress"]["defectsLogged"] == 1
        rec = ins_api.get(f"/api/v1/inspections/{ref}/recommendation").json()
        assert rec["failedUnits"][0]["characteristics"][0]["defectRef"] == dref
        # the result version is untouched, so the inspector's next correction still works
        assert (
            put_result(
                ins_api, ref, 1, world.variable, version=1, value=10.0, correctionReason="re-measured"
            ).status_code
            == 200
        )
        # one result raises at most one defect
        again = report(ins_api, world, cat, **payload)
        assert again.status_code == 400

    def test_only_from_a_failed_check(self, ins_api, world, cat):
        ref = start(ins_api, world)
        put_result(ins_api, ref, 1, world.variable, value=10.0)  # PASS
        res = report(
            ins_api, world, cat, source="INSPECTION", inspectionId=ref, unit=1, characteristicId=str(world.variable.pk)
        )
        assert res.status_code == 400 and res.json()["errors"] == {"characteristicId": ["not_failed"]}

    def test_lot_must_match_the_inspection(self, site, ins_api, world, cat):
        ref = self._failed(ins_api, world)
        other = make_lot(site, code="LOT-OTHER", status="AWAITING", work_order=world.work_order)
        res = report(
            ins_api,
            world,
            cat,
            source="INSPECTION",
            inspectionId=ref,
            unit=1,
            characteristicId=str(world.variable.pk),
            lotCode=other.code,
        )
        assert res.status_code == 400 and res.json()["errors"] == {"lotCode": ["mismatch"]}


class TestCriticalHold:
    def test_critical_defect_holds_the_lot(self, ins_api, world, cat):
        res = report(ins_api, world, cat, code="CRK-01", severity="CRITICAL")
        assert res.json()["lotHeld"] is True
        dref = res.json()["reference"]
        lot = ins_api.get("/api/v1/lots/LOT-24-1188").json()
        assert (
            lot["status"] == "HELD" and lot["hold"]["trigger"] == "CRITICAL_DEFECT" and lot["hold"]["sourceRef"] == dref
        )
        assert lot["hold"]["reason"] == f"Défaut critique {dref}"
        assert lot["hold"]["placedBy"] == "Système · règle défaut critique"
        assert lot["relatedDefects"][0]["ref"] == dref and lot["chain"][-1]["kind"] == "DEFECT"
        d = get(ins_api, dref)
        assert d["lot"]["held"] is True and d["history"][0]["action"] == "LOT_HELD"

    def test_already_held_keeps_the_first_hold(self, ins_api, world, cat):
        first = report(ins_api, world, cat, code="CRK-01", severity="CRITICAL").json()["reference"]
        second = report(ins_api, world, cat, code="CRK-01", severity="CRITICAL").json()
        assert second["lotHeld"] is False
        assert ins_api.get("/api/v1/lots/LOT-24-1188").json()["hold"]["sourceRef"] == first

    def test_hold_blocks_a_running_inspection(self, ins_api, world, cat):
        ref = start(ins_api, world)
        report(ins_api, world, cat, code="CRK-01", severity="CRITICAL")
        res = put_result(ins_api, ref, 1, world.variable, value=10.0)
        assert res.status_code == 409 and res.json()["code"] == "lot_held"

    def test_major_defect_does_not_hold(self, ins_api, world, cat):
        report(ins_api, world, cat)
        assert Lot.objects.get(code="LOT-24-1188").status == "AWAITING"


class TestTriage:
    def _payload(self, d, world, cat, **over):
        body = {
            "categoryId": str(cat["dim"].pk),
            "severity": "MINOR",
            "processAreaId": str(world.line.pk),
            "recurrence": "NONE",
            "note": "Gauge check",
            "expectedVersion": d["version"],
        }
        body.update(over)
        return body

    def test_qm_classifies_and_reclassifies(self, ins_api, api_as, world, cat):
        dref = report(ins_api, world, cat).json()["reference"]
        qm = api_as(world.qm)
        d = get(qm, dref)
        assert d["allowedActions"]["canTriage"] is True and d["allowedActions"]["canReject"] is True
        res = qm.post(f"/api/v1/defects/{dref}/triage", self._payload(d, world, cat), format="json")
        assert res.status_code == 200, res.json()
        d = res.json()
        assert d["status"] == "CLASSIFIED" and d["triage"] == "DONE" and d["severity"] == "MINOR"
        assert d["category"]["name"] == "Dimension" and d["recurrence"] == "NONE"
        assert d["classification"]["by"] == world.qm.full_name and d["reported"]["severity"] == "MAJOR"
        assert d["history"][0]["action"] == "DEFECT_CLASSIFIED" and d["history"][0]["before"] == "MAJOR/—"
        assert d["allowedActions"]["canReject"] is False
        res = qm.post(
            f"/api/v1/defects/{dref}/triage",
            self._payload(d, world, cat, severity="MAJOR", categoryId=str(cat["surf"].pk)),
            format="json",
        )
        assert res.json()["history"][0]["before"] == "MINOR/DIM" and res.json()["history"][0]["after"] == "MAJOR/SURF"

    def test_raising_to_critical_holds_the_lot(self, ins_api, api_as, world, cat):
        dref = report(ins_api, world, cat).json()["reference"]
        qm = api_as(world.qm)
        d = get(qm, dref)
        qm.post(f"/api/v1/defects/{dref}/triage", self._payload(d, world, cat, severity="CRITICAL"), format="json")
        assert Lot.objects.get(code="LOT-24-1188").status == "HELD"

    def test_version_conflict(self, ins_api, api_as, world, cat):
        dref = report(ins_api, world, cat).json()["reference"]
        qm = api_as(world.qm)
        d = get(qm, dref)
        res = qm.post(f"/api/v1/defects/{dref}/triage", self._payload(d, world, cat, expectedVersion=99), format="json")
        assert res.status_code == 409 and res.json()["code"] == "version_conflict"

    def test_validation(self, ins_api, api_as, world, cat, other_site):
        from tests.factories import LineFactory

        dref = report(ins_api, world, cat).json()["reference"]
        qm = api_as(world.qm)
        d = get(qm, dref)
        foreign_line = LineFactory(site=other_site)
        res = qm.post(
            f"/api/v1/defects/{dref}/triage",
            self._payload(d, world, cat, categoryId="", processAreaId=str(foreign_line.pk), recurrence="MAYBE"),
            format="json",
        )
        assert res.status_code == 400
        assert res.json()["errors"] == {
            "categoryId": ["required"],
            "processAreaId": ["invalid_choice"],
            "recurrence": ["invalid_choice"],
        }

    @pytest.mark.parametrize("role", [Role.QUALITY_INSPECTOR, Role.PRODUCTION_SUPERVISOR, Role.AUDITOR])
    def test_only_the_quality_manager(self, ins_api, api_as, world, cat, role):
        dref = report(ins_api, world, cat).json()["reference"]
        api = api_as(world.users[role])
        d = get(api, dref)
        assert d["allowedActions"]["canTriage"] is False and d["allowedActions"]["canReject"] is False
        assert (
            api.post(f"/api/v1/defects/{dref}/triage", self._payload(d, world, cat), format="json").status_code == 403
        )
        assert (
            api.post(f"/api/v1/defects/{dref}/reject", {"reason": "x", "expectedVersion": 1}, format="json").status_code
            == 403
        )


class TestReject:
    def test_reject_with_reason(self, ins_api, api_as, world, cat):
        dref = report(ins_api, world, cat).json()["reference"]
        qm = api_as(world.qm)
        v = get(qm, dref)["version"]
        res = qm.post(f"/api/v1/defects/{dref}/reject", {"reason": "", "expectedVersion": v}, format="json")
        assert res.status_code == 400 and res.json()["errors"] == {"reason": ["required"]}
        res = qm.post(
            f"/api/v1/defects/{dref}/reject", {"reason": "Duplicate of DEF-1", "expectedVersion": v}, format="json"
        )
        d = res.json()
        assert (
            d["status"] == "REJECTED" and d["triage"] == "REJECTED" and d["rejection"]["reason"] == "Duplicate of DEF-1"
        )
        assert d["allowedActions"] == {
            "canTriage": False,
            "canReject": False,
            "canInitiateNcr": False,
            "canCorrect": False,
            "canAddEvidence": False,
        }
        # read-only afterwards
        res = qm.post(
            f"/api/v1/defects/{dref}/triage",
            {
                "categoryId": str(cat["dim"].pk),
                "severity": "MINOR",
                "processAreaId": str(world.line.pk),
                "note": "",
                "expectedVersion": d["version"],
            },
            format="json",
        )
        assert res.status_code == 409 and res.json()["code"] == "defect_rejected"
        res = ins_api.post(f"/api/v1/defects/{dref}/attachments", {"attachmentIds": [upload(ins_api)]}, format="json")
        assert res.status_code == 409

    def test_only_from_new(self, ins_api, api_as, world, cat):
        dref = report(ins_api, world, cat).json()["reference"]
        qm = api_as(world.qm)
        d = get(qm, dref)
        d = qm.post(
            f"/api/v1/defects/{dref}/triage",
            {
                "categoryId": str(cat["dim"].pk),
                "severity": "MINOR",
                "processAreaId": str(world.line.pk),
                "note": "",
                "expectedVersion": d["version"],
            },
            format="json",
        ).json()
        res = qm.post(f"/api/v1/defects/{dref}/reject", {"reason": "x", "expectedVersion": d["version"]}, format="json")
        assert res.status_code == 409 and res.json()["code"] == "invalid_defect_status"


class TestEvidence:
    def test_add_up_to_five(self, ins_api, world, cat):
        dref = report(ins_api, world, cat, attachmentIds=[upload(ins_api) for _ in range(3)]).json()["reference"]
        res = ins_api.post(
            f"/api/v1/defects/{dref}/attachments", {"attachmentIds": [upload(ins_api), upload(ins_api)]}, format="json"
        )
        assert res.status_code == 200 and res.json()["photoCount"] == 5
        assert res.json()["history"][0] == {**res.json()["history"][0], "action": "EVIDENCE_ADDED", "detail": "2"}
        res = ins_api.post(f"/api/v1/defects/{dref}/attachments", {"attachmentIds": [upload(ins_api)]}, format="json")
        assert res.status_code == 400 and res.json()["errors"] == {"attachments": ["max5"]}


class TestRecurrence:
    """Spec F9 rule: same code at the same station at least 3 times in 30 days (configurable)."""

    def _at(self, ins_api, world, cat, days_ago, **over):
        when = (timezone.now() - timedelta(days=days_ago)).isoformat()
        return report(ins_api, world, cat, detectedAt=when, **over).json()["reference"]

    def test_two_is_not_flagged_three_is(self, ins_api, world, cat):
        a = self._at(ins_api, world, cat, 10)
        b = self._at(ins_api, world, cat, 5)
        assert set(Defect.objects.values_list("recurrence", flat=True)) == {"NOT_ASSESSED"}
        c = self._at(ins_api, world, cat, 1)
        assert dict(Defect.objects.values_list("reference", "recurrence")) == {
            a: "POSSIBLE",
            b: "POSSIBLE",
            c: "POSSIBLE",
        }
        assert get(ins_api, c)["history"][0]["action"] == "RECURRENCE_FLAGGED"

    def test_outside_window_other_station_other_code_and_rejected_do_not_count(self, ins_api, api_as, world, cat):
        other_station = md.Station.objects.create(line=world.line, code="ST-08", name_fr="Poste 08")
        self._at(ins_api, world, cat, 40)  # outside 30 days
        self._at(ins_api, world, cat, 3, station=other_station.code)
        self._at(ins_api, world, cat, 3, code="DIM-01")
        rejected = self._at(ins_api, world, cat, 2)
        qm = api_as(world.qm)
        qm.post(
            f"/api/v1/defects/{rejected}/reject",
            {"reason": "dup", "expectedVersion": get(qm, rejected)["version"]},
            format="json",
        )
        self._at(ins_api, world, cat, 1)
        assert not Defect.objects.filter(recurrence="POSSIBLE").exists()

    def test_quality_manager_choice_is_kept(self, ins_api, api_as, world, cat):
        a = self._at(ins_api, world, cat, 10)
        qm = api_as(world.qm)
        d = get(qm, a)
        qm.post(
            f"/api/v1/defects/{a}/triage",
            {
                "categoryId": str(cat["surf"].pk),
                "severity": "MAJOR",
                "processAreaId": str(world.line.pk),
                "recurrence": "NONE",
                "note": "",
                "expectedVersion": d["version"],
            },
            format="json",
        )
        self._at(ins_api, world, cat, 5)
        self._at(ins_api, world, cat, 1)
        assert Defect.objects.get(reference=a).recurrence == "NONE"
        assert Defect.objects.filter(recurrence="POSSIBLE").count() == 2

    def test_threshold_is_a_setting(self, ins_api, world, cat):
        Setting.objects.update_or_create(key="defects.recurrence_threshold", defaults={"value": 2})
        self._at(ins_api, world, cat, 2)
        self._at(ins_api, world, cat, 1)
        assert Defect.objects.filter(recurrence="POSSIBLE").count() == 2


class TestInbox:
    @pytest.fixture
    def rows(self, ins_api, api_as, world, cat):
        refs = {
            "major": report(ins_api, world, cat).json()["reference"],
            "critical": report(ins_api, world, cat, code="CRK-01", severity="CRITICAL", quantity=5).json()["reference"],
            "minor": report(
                ins_api,
                world,
                cat,
                severity="MINOR",
                lotCode=None,
                detectedAt=(timezone.now() - timedelta(days=10)).isoformat(),
            ).json()["reference"],
        }
        qm = api_as(world.qm)
        qm.post(
            f"/api/v1/defects/{refs['minor']}/reject",
            {"reason": "dup", "expectedVersion": get(qm, refs["minor"])["version"]},
            format="json",
        )
        return refs

    def test_list_and_summary(self, ins_api, world, rows):
        body = ins_api.get("/api/v1/defects").json()
        assert body["count"] == 3 and body["pageSize"] == 10
        assert [r["ref"] for r in body["results"]][-1] == rows["minor"]  # newest first
        assert body["summary"] == {"awaitingTriage": 2, "criticalOpen": 1, "onHeldLots": 2, "possibleRecurrence": 0}

    def test_presets_and_filters(self, ins_api, world, cat, rows):
        def refs(**p):
            return [r["ref"] for r in ins_api.get("/api/v1/defects", p).json()["results"]]

        assert set(refs(preset="mine")) == {rows["major"], rows["critical"]}
        assert refs(preset="critical") == [rows["critical"]]
        assert set(refs(preset="held")) == {rows["major"], rows["critical"]}
        assert len(refs(preset="routine")) == 3 and refs(preset="inspection") == []
        assert refs(severity="MINOR") == [rows["minor"]]
        assert refs(status="REJECTED") == [rows["minor"]]
        assert len(refs(period="7d")) == 2 and len(refs(period="30d")) == 3
        assert len(refs(lot="LOT-24-1188")) == 2 and len(refs(product="DS-20")) == 2
        assert refs(q=rows["critical"]) == [rows["critical"]]
        assert len(refs(line=str(world.line.pk), shift=str(world.shift.pk), preset="all", severity="all")) == 3
        assert refs(ordering="-quantity")[0] == rows["critical"]
        assert refs(ordering="severity")[0] == rows["critical"]
        assert ins_api.get("/api/v1/defects", {"line": "L1"}).status_code == 400

    def test_scoped_to_sites(self, api_as, world, rows, other_site):
        stranger = make_user("QM-9999", Role.QUALITY_MANAGER, sites=[other_site])
        api = api_as(stranger)
        assert api.get("/api/v1/defects").json()["count"] == 0
        assert api.get(f"/api/v1/defects/{rows['major']}").status_code == 404

    @pytest.mark.parametrize("role", [Role.ADMINISTRATOR, Role.ACTION_OWNER])
    def test_roles_without_view(self, api_as, world, rows, role):
        assert api_as(world.users[role]).get("/api/v1/defects").status_code == 403


class TestExport:
    def test_export_is_filtered_and_audited(self, api_as, ins_api, world, cat):
        report(ins_api, world, cat, title='=HYPERLINK("http://x")')
        report(ins_api, world, cat, severity="MINOR")
        api = api_as(world.users[Role.PRODUCTION_SUPERVISOR])
        res = api.get("/api/v1/defects/export", {"severity": "MAJOR", "page": 2})
        assert res.status_code == 200
        body = res.json()
        assert body["filename"].startswith("defects-") and body["filename"].endswith(".csv")
        lines = body["content"].lstrip("\ufeff").strip().split("\n")
        assert lines[0].startswith("reference,code,title,severity") and len(lines) == 2
        assert "'=HYPERLINK" in lines[1]  # formula injection neutralised
        ev = AuditEvent.objects.get(action="EXPORT")
        assert ev.actor == world.users[Role.PRODUCTION_SUPERVISOR] and ev.new_values["rows"] == 1
        assert ev.new_values["filters"]["severity"] == "MAJOR"

    @pytest.mark.parametrize(
        ("role", "code"),
        [
            (Role.QUALITY_MANAGER, 200),
            (Role.AUDITOR, 200),
            (Role.PRODUCTION_SUPERVISOR, 200),
            (Role.QUALITY_INSPECTOR, 403),  # spec §5.2: no export right
            (Role.ADMINISTRATOR, 200),  # spec §5.2 "Export reports and evidence": Yes (chosen 20 Dec 2026)
            (Role.ACTION_OWNER, 403),
        ],
    )
    def test_export_rights(self, api_as, world, role, code):
        assert api_as(world.users[role]).get("/api/v1/defects/export").status_code == code


class TestCatalogue:
    def test_catalogue(self, ins_api, world, cat):
        world.variable.default_defect_code = cat["oversize"]
        world.variable.save()
        body = ins_api.get("/api/v1/defects/catalogue").json()
        codes = {c["code"]: c for c in body["codes"]}
        assert codes["DIM-01"]["characteristicIds"] == [str(world.variable.pk)]
        assert codes["CRK-01"]["defaultSeverity"] == "CRITICAL" and codes["SCR-01"]["characteristicIds"] == []
        assert [c["name"] for c in body["categories"]][-1] == "Autre"  # "other" last
        assert body["stations"] == {str(world.line.pk): ["ST-07"]}
        assert body["partZones"] == [{"id": str(cat["zone"].pk), "name": "Face supérieure"}]
        assert body["policy"] == {
            "futureDetectionAllowed": False,
            "maxPhotos": 5,
            "maxPhotoMb": 10,
            "criticalAutoHold": True,
        }

    def test_auditor_reads_the_catalogue_but_cannot_report(self, api_as, world, cat, other_site):
        """D4 (Stage 6.1.1): the inbox filters need the catalogue, so defect.view may read it. Reading it gives
        no report rights, and it stays site-scoped."""
        api = api_as(world.users[Role.AUDITOR])
        res = api.get("/api/v1/defects/catalogue")
        assert res.status_code == 200
        assert [ln["id"] for ln in res.json()["lines"]] == [str(world.line.pk)]
        assert report(api, world, cat).status_code == 403
        file = upload_file()
        assert api.post("/api/v1/attachments", {"file": file}, format="multipart").status_code == 403
        context = api.get("/api/v1/defects/inspection-context", {"inspectionId": "x"})
        assert context.status_code == 403  # the report context keeps defect.report
        stranger = make_user("AU-999", Role.AUDITOR, sites=[other_site])
        body = api_as(stranger).get("/api/v1/defects/catalogue").json()
        assert body["lines"] == [] and body["stations"] == {}

    @pytest.mark.parametrize(
        "role, code",
        [
            (Role.QUALITY_MANAGER, 200),
            (Role.QUALITY_INSPECTOR, 200),
            (Role.PRODUCTION_SUPERVISOR, 200),
            (Role.AUDITOR, 200),
            (Role.ADMINISTRATOR, 403),  # neither defect.view nor defect.report
            (Role.ACTION_OWNER, 403),
        ],
    )
    def test_catalogue_rights(self, api_as, world, cat, role, code):
        assert api_as(world.users[role]).get("/api/v1/defects/catalogue").status_code == code


def test_signed_inspection_still_accepts_a_defect(ins_api, world, cat):
    ref = start(ins_api, world)
    fill(ins_api, ref, world, units=2, fail_units=[2])
    v = ins_api.get(f"/api/v1/inspections/{ref}").json()["version"]
    ins_api.post(
        f"/api/v1/inspections/{ref}/sign", {"decision": "REJECTED", "pin": "2468", "expectedVersion": v}, format="json"
    )
    res = report(
        ins_api, world, cat, source="INSPECTION", inspectionId=ref, unit=2, characteristicId=str(world.variable.pk)
    )
    assert res.status_code == 201 and res.json()["lotHeld"] is False  # the lot is already held by the rejection


def test_administrator_exports_but_cannot_browse(api_as, ins_api, world, cat, other_site):
    """Spec §5.2 gives the administrator export but no defect pages; the export is site-scoped and audited."""
    report(ins_api, world, cat)
    admin = api_as(world.users[Role.ADMINISTRATOR])
    body = admin.get("/api/v1/defects/export").json()
    assert body["content"].count("\n") == 2  # header + the one defect of the admin's site
    assert admin.get("/api/v1/defects").status_code == 403
    assert AuditEvent.objects.filter(action="EXPORT", actor=world.users[Role.ADMINISTRATOR]).exists()
    stranger = make_user("AD-999", Role.ADMINISTRATOR, sites=[other_site])
    assert api_as(stranger).get("/api/v1/defects/export").json()["content"].count("\n") == 1


class TestHistoryChanges:
    """C1: history entries carry structured changes for the screen; the stored audit values are not changed."""

    def _triage(self, qm, d, world, cat, **over):
        body = {
            "categoryId": str(cat["dim"].pk),
            "severity": "MINOR",
            "processAreaId": str(world.line.pk),
            "recurrence": "NONE",
            "note": "Gauge check",
            "expectedVersion": d["version"],
        }
        body.update(over)
        return qm.post(f"/api/v1/defects/{d['ref']}/triage", body, format="json")

    def test_classification_changes_and_stored_values(self, ins_api, api_as, world, cat):
        dref = report(ins_api, world, cat).json()["reference"]
        qm = api_as(world.qm)
        d = self._triage(qm, get(qm, dref), world, cat).json()
        h = d["history"][0]
        assert h["before"] == "MAJOR/—" and h["after"] == "MINOR/DIM"  # unchanged wire text
        by = {c["field"]: c for c in h["changes"]}
        assert by["severity"] == {
            "field": "severity",
            "before": "MAJOR",
            "after": "MINOR",
            "beforeLabel": None,
            "afterLabel": None,
        }
        assert by["category"] == {
            "field": "category",
            "before": None,
            "after": "DIM",
            "beforeLabel": None,
            "afterLabel": "Dimension",
        }
        assert by["processArea"]["before"] == world.line.code and by["processArea"]["after"] == world.line.code
        assert by["processArea"]["afterLabel"] == world.line.name
        assert by["recurrence"] == {
            "field": "recurrence",
            "before": "NOT_ASSESSED",
            "after": "NONE",
            "beforeLabel": None,
            "afterLabel": None,
        }
        # reclassify: before values come from the first classification
        h = self._triage(
            qm, d, world, cat, severity="MAJOR", categoryId=str(cat["surf"].pk), recurrence="CONFIRMED"
        ).json()["history"][0]
        by = {c["field"]: c for c in h["changes"]}
        assert (by["category"]["before"], by["category"]["after"], by["category"]["beforeLabel"]) == (
            "DIM",
            "SURF",
            "Dimension",
        )
        assert (by["recurrence"]["before"], by["recurrence"]["after"]) == ("NONE", "CONFIRMED")
        stored = AuditEvent.objects.filter(action="DEFECT_CLASSIFIED").order_by("-occurred_at").first().new_values
        assert stored["before"] == "MINOR/DIM" and stored["after"] == "MAJOR/SURF"
        assert stored["process_area"] == world.line.code and stored["recurrence"] == "CONFIRMED"
        assert stored["process_area_before"] == world.line.code and stored["recurrence_before"] == "NONE"

    def test_event_written_before_c1_still_reads(self, ins_api, api_as, world, cat):
        """An event in the pre-C1 shape has no *_before keys: the change shows its new value only."""
        from apps.audit.services import record_audit

        dref = report(ins_api, world, cat).json()["reference"]
        defect = Defect.objects.get(reference=dref)
        record_audit(
            actor=world.qm,
            action="DEFECT_CLASSIFIED",
            entity=defect,
            entity_ref=dref,
            site=defect.site,
            new_values={
                "detail": "",
                "before": "MAJOR/—",
                "after": "MINOR/DIM",
                "process_area": world.line.code,
                "recurrence": "NONE",
            },
        )
        by = {c["field"]: c for c in get(api_as(world.qm), dref)["history"][0]["changes"]}
        assert by["processArea"]["before"] is None and by["processArea"]["after"] == world.line.code
        assert by["recurrence"]["before"] is None and by["recurrence"]["after"] == "NONE"
        assert by["category"]["afterLabel"] == "Dimension" and by["severity"]["before"] == "MAJOR"

    def test_recurrence_flag_and_other_events(self, ins_api, world, cat):
        for days in (10, 5, 1):
            ref = report(ins_api, world, cat, detectedAt=(timezone.now() - timedelta(days=days)).isoformat()).json()[
                "reference"
            ]
        history = get(ins_api, ref)["history"]
        flag = next(h for h in history if h["action"] == "RECURRENCE_FLAGGED")
        assert flag["changes"] == [
            {
                "field": "recurrence",
                "before": "NOT_ASSESSED",
                "after": "POSSIBLE",
                "beforeLabel": None,
                "afterLabel": None,
            }
        ]
        reported = next(h for h in history if h["action"] == "DEFECT_REPORTED")
        assert "changes" not in reported


class TestShiftAt:
    """Decision 35: the report form's default shift, from the F4 shift-at-time rule; one shift or none."""

    URL = "/api/v1/defects/shift-at"

    def _at(self, hh, mm=0):
        from datetime import datetime
        from zoneinfo import ZoneInfo

        return datetime(2026, 12, 22, hh, mm, tzinfo=ZoneInfo("Africa/Algiers")).isoformat()

    def test_unique_shift_none_and_several(self, ins_api, world):
        line, site = str(world.line.pk), str(world.site.pk)
        a = str(world.shift.pk)
        # world shift A runs 00:00–23:59; NF5 Stage 2a: the answer names its site and the covering shifts
        assert ins_api.get(self.URL, {"line": line, "at": self._at(10)}).json() == {
            "siteId": site,
            "shiftId": a,
            "candidates": [a],
        }
        assert ins_api.get(self.URL, {"line": line, "at": self._at(23, 59)}).json() == {
            "siteId": site,
            "shiftId": None,
            "candidates": [],
        }
        from tests.factories import ShiftFactory

        b = ShiftFactory(site=world.site, code="B", name_fr="Équipe B", starts_at=time(6), ends_at=time(14))
        # several: no default, both covering shifts, earliest start first
        assert ins_api.get(self.URL, {"line": line, "at": self._at(10)}).json() == {
            "siteId": site,
            "shiftId": None,
            "candidates": [a, str(b.pk)],
        }
        night = ShiftFactory(site=world.site, code="N", name_fr="Nuit", starts_at=time(22), ends_at=time(2))
        world.shift.active = False
        world.shift.save()
        # a shift crossing midnight
        assert ins_api.get(self.URL, {"line": line, "at": self._at(1)}).json() == {
            "siteId": site,
            "shiftId": str(night.pk),
            "candidates": [str(night.pk)],
        }

    def test_scope_validation_and_rights(self, ins_api, api_as, world, other_site):
        from tests.factories import LineFactory

        other_line = LineFactory(site=other_site, code="L9", name_fr="Ligne 9")
        assert ins_api.get(self.URL, {"line": str(other_line.pk), "at": self._at(10)}).status_code == 404
        assert ins_api.get(self.URL, {"line": "nope", "at": self._at(10)}).status_code == 404
        res = ins_api.get(self.URL, {"line": str(world.line.pk), "at": "yesterday"})
        assert res.status_code == 400 and "at" in res.json()["errors"]
        auditor = make_user("AU-7001", Role.AUDITOR, sites=[world.site])
        assert api_as(auditor).get(self.URL, {"line": str(world.line.pk), "at": self._at(10)}).status_code == 403

    def test_report_refuses_a_shift_of_another_site(self, ins_api, world, cat, other_site):
        from tests.factories import ShiftFactory

        foreign = ShiftFactory(site=other_site, code="A", name_fr="Équipe A", starts_at=time(0), ends_at=time(23, 59))
        res = report(ins_api, world, cat, shiftId=str(foreign.pk))
        assert res.status_code == 400 and "shiftId" in res.json()["errors"]


class TestStage2aContract:
    """NF5 Stage 2a: site-aware catalogue and shift-at, inactive sites refused everywhere, shiftOrigin validation,
    inspection consistency and the five-key `shift` audit record. The contract is decision 36, approved
    24 Dec 2026."""

    SHIFT_AT = "/api/v1/defects/shift-at"

    def _at(self, hh, mm=0):
        from datetime import datetime
        from zoneinfo import ZoneInfo

        return datetime(2026, 12, 22, hh, mm, tzinfo=ZoneInfo("Africa/Algiers")).isoformat()

    @pytest.fixture
    def two_sites(self, world, other_site):
        """The inspector is also assigned Alger, which has its own line, station and two shifts."""
        from apps.accounts.models import UserSite
        from tests.factories import LineFactory, ShiftFactory

        UserSite.objects.create(user=world.inspector, site=other_site)
        line = LineFactory(site=other_site, code="L9", name_fr="Ligne 9")
        md.Station.objects.create(line=line, code="ST-90", name_fr="Poste 90")
        morning = ShiftFactory(site=other_site, code="M", name_fr="Matin", starts_at=time(7), ends_at=time(15))
        night = ShiftFactory(site=other_site, code="N", name_fr="Nuit", starts_at=time(23), ends_at=time(7))
        return {"site": other_site, "line": line, "morning": morning, "night": night}

    def _audit(self, ref):
        return AuditEvent.objects.get(action="DEFECT_REPORTED", entity_ref=ref).new_values

    @staticmethod
    def _snap(shift):
        """One `covering_at_receipt` entry: the shift as scheduled when the request was processed."""
        return {
            "id": str(shift.pk),
            "code": shift.code,
            "starts_at": shift.starts_at.isoformat(),
            "ends_at": shift.ends_at.isoformat(),
        }

    # -- catalogue -----------------------------------------------------------------------------------------------
    def test_catalogue_names_the_site_of_every_line_and_shift(self, ins_api, world, cat, two_sites):
        body = ins_api.get("/api/v1/defects/catalogue").json()
        oran, alger = str(world.site.pk), str(two_sites["site"].pk)
        assert [s["id"] for s in body["sites"]] == sorted([oran, alger], key=lambda i: md.Site.objects.get(pk=i).code)
        assert all(set(s) == {"id", "name"} for s in body["sites"])
        lines = {ln["id"]: ln for ln in body["lines"]}
        assert lines[str(world.line.pk)]["siteId"] == oran and lines[str(two_sites["line"].pk)]["siteId"] == alger
        assert all(set(ln) == {"id", "name", "siteId"} for ln in body["lines"])
        shifts = {s["id"]: s for s in body["shifts"]}
        assert shifts[str(world.shift.pk)]["siteId"] == oran
        night = shifts[str(two_sites["night"].pk)]
        assert night == {
            "id": str(two_sites["night"].pk),
            "name": "Nuit",
            "siteId": alger,
            "startsAt": "23:00",
            "endsAt": "07:00",
        }
        assert shifts[str(two_sites["morning"].pk)]["startsAt"] == "07:00"
        assert body["stations"][str(two_sites["line"].pk)] == ["ST-90"]

    def test_inactive_assigned_site_leaves_the_catalogue(self, ins_api, world, cat, two_sites):
        md.Site.objects.filter(pk=two_sites["site"].pk).update(active=False)  # the line itself stays active
        body = ins_api.get("/api/v1/defects/catalogue").json()
        alger = str(two_sites["site"].pk)
        assert [s["id"] for s in body["sites"]] == [str(world.site.pk)]
        assert all(x["siteId"] != alger for x in body["lines"] + body["shifts"])
        assert str(two_sites["line"].pk) not in body["stations"]

    def test_user_without_sites_gets_empty_lists(self, api_as, world, cat):
        nobody = make_user("QI-7777", Role.QUALITY_INSPECTOR)
        body = api_as(nobody).get("/api/v1/defects/catalogue").json()
        assert body["sites"] == [] and body["lines"] == [] and body["shifts"] == [] and body["stations"] == {}

    # -- shift-at ------------------------------------------------------------------------------------------------
    def test_shift_at_by_site(self, ins_api, world, two_sites):
        alger = str(two_sites["site"].pk)
        m, n = str(two_sites["morning"].pk), str(two_sites["night"].pk)
        assert ins_api.get(self.SHIFT_AT, {"site": alger, "at": self._at(10)}).json() == {
            "siteId": alger,
            "shiftId": m,
            "candidates": [m],
        }
        # crossing midnight
        assert ins_api.get(self.SHIFT_AT, {"site": alger, "at": self._at(2)}).json()["shiftId"] == n
        # the same answer through a line of that site
        by_line = ins_api.get(self.SHIFT_AT, {"line": str(two_sites["line"].pk), "at": self._at(10)}).json()
        assert by_line == {"siteId": alger, "shiftId": m, "candidates": [m]}

    def test_shift_at_none_and_several_and_manual_choice_stays_complete(self, ins_api, world, cat, two_sites):
        from tests.factories import ShiftFactory

        alger = str(two_sites["site"].pk)
        two_sites["night"].active = False
        two_sites["night"].save()
        empty = ins_api.get(self.SHIFT_AT, {"site": alger, "at": self._at(23, 30)}).json()
        assert empty == {"siteId": alger, "shiftId": None, "candidates": []}
        # candidates are the shifts covering the time; the manual choice is every active shift of the site
        catalogue_shifts = [s["id"] for s in ins_api.get("/api/v1/defects/catalogue").json()["shifts"]]
        assert str(two_sites["morning"].pk) in catalogue_shifts
        overlap = ShiftFactory(site=two_sites["site"], code="X", name_fr="Renfort", starts_at=time(9), ends_at=time(12))
        several = ins_api.get(self.SHIFT_AT, {"site": alger, "at": self._at(10)}).json()
        assert several == {
            "siteId": alger,
            "shiftId": None,
            "candidates": [str(two_sites["morning"].pk), str(overlap.pk)],
        }

    @pytest.mark.parametrize("value", ["not-a-uuid", "00000000-0000-0000-0000-000000000000"])
    def test_shift_at_unknown_site_is_404(self, ins_api, world, value):
        assert ins_api.get(self.SHIFT_AT, {"site": value, "at": self._at(10)}).status_code == 404

    def test_shift_at_other_users_site_and_inactive_site_are_404(self, ins_api, world, other_site, two_sites):
        from tests.factories import LineFactory, SiteFactory

        foreign = SiteFactory(code="DZ-CNS", name_fr="Usine de Constantine")
        foreign_line = LineFactory(site=foreign, code="L7", name_fr="Ligne 7")
        assert ins_api.get(self.SHIFT_AT, {"site": str(foreign.pk), "at": self._at(10)}).status_code == 404
        assert ins_api.get(self.SHIFT_AT, {"line": str(foreign_line.pk), "at": self._at(10)}).status_code == 404
        md.Site.objects.filter(pk=other_site.pk).update(active=False)
        assert ins_api.get(self.SHIFT_AT, {"site": str(other_site.pk), "at": self._at(10)}).status_code == 404
        # both lookup paths: a still-active line of an inactive site is refused too
        assert ins_api.get(self.SHIFT_AT, {"line": str(two_sites["line"].pk), "at": self._at(10)}).status_code == 404

    def test_shift_at_needs_exactly_one_of_line_and_site(self, ins_api, world):
        both = ins_api.get(self.SHIFT_AT, {"line": str(world.line.pk), "site": str(world.site.pk), "at": self._at(10)})
        assert both.status_code == 400 and both.json()["errors"] == {"site": ["conflict"]}
        neither = ins_api.get(self.SHIFT_AT, {"at": self._at(10)})
        assert neither.status_code == 400 and neither.json()["errors"] == {"site": ["required"]}
        empty = ins_api.get(self.SHIFT_AT, {"line": "", "site": "", "at": self._at(10)})
        assert empty.status_code == 400 and empty.json()["errors"] == {"site": ["required"]}
        bad_at = ins_api.get(self.SHIFT_AT, {"site": str(world.site.pk), "at": "yesterday"})
        assert bad_at.status_code == 400 and bad_at.json()["errors"] == {"at": ["invalid"]}

    def test_shift_at_by_site_keeps_report_rights(self, api_as, world):
        auditor = make_user("AU-7002", Role.AUDITOR, sites=[world.site])
        assert api_as(auditor).get(self.SHIFT_AT, {"site": str(world.site.pk), "at": self._at(10)}).status_code == 403

    # -- POST /defects: inactive site ----------------------------------------------------------------------------
    def test_report_refuses_a_line_of_an_inactive_site(self, ins_api, world, cat, two_sites):
        md.Site.objects.filter(pk=two_sites["site"].pk).update(active=False)
        res = report(
            ins_api,
            world,
            cat,
            lotCode=None,
            lineId=str(two_sites["line"].pk),
            station="ST-90",
            shiftId=str(two_sites["morning"].pk),
        )
        assert res.status_code == 400 and res.json()["errors"] == {"lineId": ["invalid_choice"]}
        assert not Defect.objects.filter(line=two_sites["line"]).exists()

    # -- POST /defects: shiftOrigin -----------------------------------------------------------------------------
    @pytest.mark.parametrize("value", ["DEFAULT", "MANUAL"])
    def test_valid_shift_origin_is_accepted_and_recorded(self, ins_api, world, cat, value):
        res = report(ins_api, world, cat, shiftOrigin=value)
        assert res.status_code == 201, res.json()
        assert self._audit(res.json()["reference"])["shift"]["reported_origin"] == value

    def test_absent_shift_origin_is_accepted(self, ins_api, world, cat):
        res = report(ins_api, world, cat)
        assert res.status_code == 201
        assert self._audit(res.json()["reference"])["shift"]["reported_origin"] is None

    @pytest.mark.parametrize("value", [None, "", "manual", "AUTO", "INSPECTION", 1, True, [], {}, ["MANUAL"]])
    def test_invalid_shift_origin_is_a_field_error_and_writes_nothing(self, ins_api, world, cat, value):
        from apps.core.models import IdempotencyRecord

        before = (Defect.objects.count(), AuditEvent.objects.filter(action="DEFECT_REPORTED").count())
        payload = routine_payload(world, cat, shiftOrigin=value)
        res = ins_api.post("/api/v1/defects", payload, format="json", HTTP_IDEMPOTENCY_KEY="s2a-bad")
        assert res.status_code == 400 and res.json()["errors"] == {"shiftOrigin": ["invalid_choice"]}
        assert (Defect.objects.count(), AuditEvent.objects.filter(action="DEFECT_REPORTED").count()) == before
        assert not IdempotencyRecord.objects.filter(key="s2a-bad").exists()

    def test_invalid_shift_origin_is_reported_with_other_field_errors(self, ins_api, world, cat):
        res = report(ins_api, world, cat, shiftOrigin="sometimes", title="")
        assert res.status_code == 400
        assert res.json()["errors"] == {"shiftOrigin": ["invalid_choice"], "title": ["required"]}

    # -- POST /defects: inspection consistency -------------------------------------------------------------------
    def _failed(self, ins_api, world):
        ref = start(ins_api, world)
        put_result(ins_api, ref, 1, world.variable, value=10.2)  # FAIL
        return ref

    def _from_inspection(self, ins_api, world, cat, ref, **over):
        body = {"source": "INSPECTION", "inspectionId": ref, "unit": 1, "characteristicId": str(world.variable.pk)}
        return report(ins_api, world, cat, lotCode=None, **{**body, **over})

    def test_inspection_report_with_the_inspections_values(self, ins_api, world, cat):
        ref = self._failed(ins_api, world)
        res = self._from_inspection(ins_api, world, cat, ref, shiftOrigin="MANUAL")
        assert res.status_code == 201, res.json()
        shift = self._audit(res.json()["reference"])["shift"]
        # a valid shiftOrigin is accepted but not recorded on an inspection report; the origin is verified
        assert shift == {
            "id": str(world.shift.pk),
            "code": world.shift.code,
            "reported_origin": None,
            "derived_origin": "INSPECTION",
            "covering_at_receipt": [self._snap(world.shift)],
        }

    def test_inspection_report_refuses_another_line_station_or_shift(self, ins_api, world, cat):
        from tests.factories import LineFactory, ShiftFactory

        ref = self._failed(ins_api, world)
        other_line = LineFactory(site=world.site, code="L2", name_fr="Ligne 2")
        md.Station.objects.create(line=other_line, code="ST-20", name_fr="Poste 20")
        md.Station.objects.create(line=world.line, code="ST-08", name_fr="Poste 08")
        other_shift = ShiftFactory(site=world.site, code="B", name_fr="Équipe B", starts_at=time(6), ends_at=time(14))
        res = self._from_inspection(ins_api, world, cat, ref, lineId=str(other_line.pk), station="ST-20")
        assert res.status_code == 400 and res.json()["errors"] == {"lineId": ["mismatch"], "station": ["mismatch"]}
        res = self._from_inspection(ins_api, world, cat, ref, station="ST-08")
        assert res.status_code == 400 and res.json()["errors"] == {"station": ["mismatch"]}
        res = self._from_inspection(ins_api, world, cat, ref, shiftId=str(other_shift.pk))
        assert res.status_code == 400 and res.json()["errors"] == {"shiftId": ["mismatch"]}
        assert not Defect.objects.filter(inspection__reference=ref).exists()

    def test_auto_is_not_a_shift_origin(self, ins_api, world, cat):
        """ "AUTO" is not one of the two values (DEFAULT, MANUAL); it is refused like any other value."""
        before = Defect.objects.count()
        res = report(ins_api, world, cat, shiftOrigin="AUTO")
        assert res.status_code == 400 and res.json()["errors"] == {"shiftOrigin": ["invalid_choice"]}
        assert Defect.objects.count() == before

    def test_inspection_without_its_own_line_uses_its_stations_line(self, ins_api, world, cat):
        """An inspection whose line is empty (the field is optional) is checked against its station's line."""
        from apps.inspections.models import Inspection
        from tests.factories import LineFactory

        ref = self._failed(ins_api, world)
        Inspection.objects.filter(reference=ref).update(line=None)
        inspection = Inspection.objects.get(reference=ref)
        assert inspection.line_id is None and inspection.station.line_id == world.line.pk
        other_line = LineFactory(site=world.site, code="L2", name_fr="Ligne 2")
        md.Station.objects.create(line=other_line, code=world.station.code, name_fr="Poste homonyme")
        # another line of the same site (its station of the same code is not the inspection's station): refused
        res = self._from_inspection(ins_api, world, cat, ref, lineId=str(other_line.pk))
        assert res.status_code == 400 and res.json()["errors"] == {"lineId": ["mismatch"], "station": ["mismatch"]}
        assert not Defect.objects.filter(inspection__reference=ref).exists()
        # the station's line is accepted, and the origin is verified
        res = self._from_inspection(ins_api, world, cat, ref)
        assert res.status_code == 201, res.json()
        defect = Defect.objects.get(reference=res.json()["reference"])
        assert defect.line_id == world.line.pk and defect.station_id == inspection.station_id
        assert self._audit(defect.reference)["shift"]["derived_origin"] == "INSPECTION"

    def test_inspection_report_with_invalid_shift_origin_is_refused(self, ins_api, world, cat):
        ref = self._failed(ins_api, world)
        res = self._from_inspection(ins_api, world, cat, ref, shiftOrigin=None)
        assert res.status_code == 400 and res.json()["errors"] == {"shiftOrigin": ["invalid_choice"]}

    # -- audit record ----------------------------------------------------------------------------------------------
    def test_audit_shift_record_for_a_manual_pick_outside_the_covering_shifts(self, ins_api, world, cat):
        from tests.factories import ShiftFactory

        world.shift.starts_at, world.shift.ends_at = time(6), time(14)
        world.shift.save()
        late = ShiftFactory(site=world.site, code="B", name_fr="Équipe B", starts_at=time(14), ends_at=time(22))
        res = report(ins_api, world, cat, shiftId=str(late.pk), shiftOrigin="MANUAL", detectedAt=self._at(10))
        assert res.status_code == 201, res.json()
        values = self._audit(res.json()["reference"])
        assert values["shift"] == {
            "id": str(late.pk),
            "code": "B",
            "reported_origin": "MANUAL",
            "derived_origin": None,
            "covering_at_receipt": [self._snap(world.shift)],
        }
        # the existing keys are unchanged
        assert {"detail", "severity", "quantity", "code", "photos"} <= set(values)

    def test_audit_covering_follows_the_schedule_at_receipt(self, ins_api, world, cat):
        detected = self._at(10)
        # the schedule is changed after detection, before the report reaches the server
        world.shift.starts_at, world.shift.ends_at = time(12), time(20)
        world.shift.save()
        res = report(ins_api, world, cat, detectedAt=detected, shiftOrigin="DEFAULT")
        assert res.status_code == 201  # never refused on time grounds (decision 35)
        assert self._audit(res.json()["reference"])["shift"]["covering_at_receipt"] == []

    def test_audit_snapshot_keeps_the_schedule_at_receipt_after_the_shift_changes(self, ins_api, api_as, world, cat):
        """The snapshot holds the shift's id, code, start and end as processed, so a later rename, re-timing or
        deactivation of the shift does not change what the record says. It is read with the defect's detected_at,
        which is written once and not changed by later actions on the defect."""
        from datetime import datetime

        world.shift.starts_at, world.shift.ends_at = time(6), time(14)
        world.shift.save()
        detected = self._at(10, 15)
        res = report(ins_api, world, cat, detectedAt=detected, shiftOrigin="DEFAULT")
        assert res.status_code == 201, res.json()
        ref = res.json()["reference"]
        event = AuditEvent.objects.get(action="DEFECT_REPORTED", entity_ref=ref)
        snapshot = {"id": str(world.shift.pk), "code": world.shift.code, "starts_at": "06:00:00", "ends_at": "14:00:00"}
        assert event.new_values["shift"]["covering_at_receipt"] == [snapshot]
        defect = Defect.objects.get(reference=ref)
        assert event.entity_id == str(defect.pk)
        assert defect.detected_at == datetime.fromisoformat(detected)
        # the schedule changes afterwards, and the defect is acted on
        world.shift.code, world.shift.starts_at, world.shift.ends_at, world.shift.active = (
            "Z",
            time(12),
            time(20),
            False,
        )
        world.shift.save()
        qm = api_as(world.qm)
        version = get(qm, ref)["version"]
        assert (
            qm.post(f"/api/v1/defects/{ref}/reject", {"reason": "doublon", "expectedVersion": version}, format="json")
        ).status_code == 200
        event = AuditEvent.objects.get(pk=event.pk)
        assert event.new_values["shift"]["covering_at_receipt"] == [snapshot]
        defect.refresh_from_db()
        assert defect.detected_at == datetime.fromisoformat(detected)
        # interpreting the record: the detection time, in site-local time, lies inside the snapshot's hours
        local = timezone.localtime(defect.detected_at).time()
        assert time.fromisoformat(snapshot["starts_at"]) <= local < time.fromisoformat(snapshot["ends_at"])

    def test_audit_snapshot_of_a_shift_crossing_midnight(self, ins_api, world, cat, two_sites):
        st = md.Station.objects.get(line=two_sites["line"])
        res = report(
            ins_api,
            world,
            cat,
            lotCode=None,
            lineId=str(two_sites["line"].pk),
            station=st.code,
            shiftId=str(two_sites["night"].pk),
            detectedAt=self._at(2),
            shiftOrigin="DEFAULT",
        )
        assert res.status_code == 201, res.json()
        assert self._audit(res.json()["reference"])["shift"]["covering_at_receipt"] == [
            {"id": str(two_sites["night"].pk), "code": "N", "starts_at": "23:00:00", "ends_at": "07:00:00"}
        ]

    def test_history_display_is_unaffected_by_the_shift_record(self, ins_api, world, cat):
        res = report(ins_api, world, cat, shiftOrigin="DEFAULT")
        history = get(ins_api, res.json()["reference"])["history"]
        reported = next(h for h in history if h["action"] == "DEFECT_REPORTED")
        assert "changes" not in reported

    # -- idempotency ---------------------------------------------------------------------------------------------
    def test_replay_writes_no_second_defect_or_audit_event(self, ins_api, world, cat):
        payload = routine_payload(world, cat, shiftOrigin="DEFAULT")
        first = ins_api.post("/api/v1/defects", payload, format="json", HTTP_IDEMPOTENCY_KEY="s2a-1")
        event = AuditEvent.objects.get(action="DEFECT_REPORTED", entity_ref=first.json()["reference"])
        again = ins_api.post("/api/v1/defects", payload, format="json", HTTP_IDEMPOTENCY_KEY="s2a-1")
        assert again.status_code == 201 and again["Idempotent-Replayed"] == "true"
        assert again.json() == first.json()
        assert AuditEvent.objects.filter(action="DEFECT_REPORTED", entity_ref=first.json()["reference"]).count() == 1
        event.refresh_from_db()
        assert event.new_values["shift"]["reported_origin"] == "DEFAULT"
        other = ins_api.post(
            "/api/v1/defects", {**payload, "shiftOrigin": "MANUAL"}, format="json", HTTP_IDEMPOTENCY_KEY="s2a-1"
        )
        assert other.status_code == 409 and other.json()["code"] == "idempotency_mismatch"

    def test_refused_request_then_corrected_body_with_the_same_key(self, ins_api, world, cat, two_sites):
        """A refusal stores no idempotency record, so the corrected body is processed under the same key once."""
        wrong = routine_payload(world, cat, shiftId=str(two_sites["morning"].pk))  # an Alger shift on an Oran line
        res = ins_api.post("/api/v1/defects", wrong, format="json", HTTP_IDEMPOTENCY_KEY="s2a-fix")
        assert res.status_code == 400 and res.json()["errors"] == {"shiftId": ["invalid_choice"]}
        fixed = routine_payload(world, cat, shiftOrigin="MANUAL")
        ok = ins_api.post("/api/v1/defects", fixed, format="json", HTTP_IDEMPOTENCY_KEY="s2a-fix")
        assert ok.status_code == 201
        replay = ins_api.post("/api/v1/defects", fixed, format="json", HTTP_IDEMPOTENCY_KEY="s2a-fix")
        assert replay["Idempotent-Replayed"] == "true" and replay.json() == ok.json()
        assert Defect.objects.filter(reference=ok.json()["reference"]).count() == 1
