"""The F4 lifecycle through the API: start, sample, record, correct, recommend, sign, accept or hold, release."""

from decimal import Decimal

import pytest
from django.test import override_settings

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.inspections.models import Inspection, InspectionTask, Result, ResultCorrection
from apps.lots.models import Lot, LotEvent
from apps.lots.services import change_status, hold_lot
from tests.factories import iso_version_fields

from .helpers import PIN, build_world, create_payload, fill, put_result, start


@pytest.fixture
def world(site, users):
    # lot of 10 at level II -> code letter B; AQL 6.5 -> arrow up to A: n = 2, Ac 0, Re 1
    return build_world(site, users)


@pytest.fixture
def ins_api(api_as, world):
    return api_as(world.inspector)


def sign(api, ref, decision, version, pin=PIN):
    return api.post(
        f"/api/v1/inspections/{ref}/sign", {"decision": decision, "pin": pin, "expectedVersion": version}, format="json"
    )


def detail(api, ref):
    res = api.get(f"/api/v1/inspections/{ref}")
    assert res.status_code == 200, res.json()
    return res.json()


class TestStart:
    def test_start_context(self, ins_api, world):
        body = ins_api.get("/api/v1/inspections/start-context").json()
        assert body["lines"] == [{"id": str(world.line.pk), "name": "Ligne 1"}]
        assert body["stations"] == {str(world.line.pk): ["ST-07"]}
        assert body["stages"] == ["INCOMING", "IN_PROCESS", "FINAL"]
        assert body["workOrders"][0] == {
            "id": "WO-2026-3318",
            "lineId": str(world.line.pk),
            "product": {"id": "DS-20", "name": "Arbre DS-20"},
            "quantity": 1000,
            "openedAt": body["workOrders"][0]["openedAt"],
        }

    def test_lots_of_work_order(self, ins_api, world):
        body = ins_api.get("/api/v1/lots", {"workOrder": "WO-2026-3318"}).json()
        assert body == [
            {
                "code": "LOT-24-1188",
                "workOrder": "WO-2026-3318",
                "quantity": 10,
                "producedAt": None,
                "status": "AWAITING",
            }
        ]

    def test_eligible(self, ins_api, world):
        body = ins_api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "FINAL"}).json()
        assert body["eligible"] is True and body["reason"] is None
        assert body["plan"]["id"] == "IP-DS20-FINAL" and body["plan"]["version"] == 1
        assert body["plan"]["aql"] == "6.5" and body["plan"]["inspectionLevel"] == "II"
        assert body["plan"]["characteristicsCount"] == 2

    def test_not_eligible_reasons(self, ins_api, world, qm):
        assert ins_api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "INCOMING"}).json()["reason"] == (
            "NO_APPROVED_PLAN"
        )
        hold_lot(world.lot, trigger="MANUAL", actor=qm, reason="check")
        assert ins_api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "FINAL"}).json()["reason"] == "LOT_HELD"

    def test_in_production_lot_is_not_complete(self, site, users, api_as):
        w = build_world(site, users, lot_status="IN_PRODUCTION")
        api = api_as(w.inspector)
        assert api.get(f"/api/v1/lots/{w.lot.code}/eligibility", {"stage": "FINAL"}).json()["reason"] == (
            "LOT_NOT_COMPLETE"
        )
        res = api.post("/api/v1/inspections", create_payload(w), format="json")
        assert res.status_code == 409 and res.json()["code"] == "lot_not_complete"

    def test_create(self, ins_api, world):
        ref = start(ins_api, world)
        assert ref.startswith("INS-") and len(ref) == len("INS-2026-0001")
        ins = Inspection.objects.get(reference=ref)
        assert ins.units.count() == 2 and (ins.acceptance_number, ins.rejection_number) == (0, 1)
        assert ins.sampling["table_id"] == "interim-mil-std-105e-v1" and ins.sampling["table_verified"] is False
        world.lot.refresh_from_db()
        assert world.lot.status == "IN_INSPECTION"
        assert LotEvent.objects.filter(lot=world.lot, trigger="INSPECTION_STARTED", source_ref=ref).exists()

    def test_create_is_idempotent(self, ins_api, world):
        payload = create_payload(world)
        first = ins_api.post("/api/v1/inspections", payload, format="json", HTTP_IDEMPOTENCY_KEY="k-1")
        again = ins_api.post("/api/v1/inspections", payload, format="json", HTTP_IDEMPOTENCY_KEY="k-1")
        assert first.status_code == 201 and again.status_code == 201
        assert again["Idempotent-Replayed"] == "true" and again.json() == first.json()
        assert Inspection.objects.count() == 1

    def test_duplicate(self, ins_api, world):
        ref = start(ins_api, world)
        res = ins_api.post("/api/v1/inspections", create_payload(world), format="json")
        assert res.status_code == 409
        assert res.json()["code"] == "duplicate_inspection" and res.json()["inspectionId"] == ref
        eligibility = ins_api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "FINAL"}).json()
        assert eligibility["reason"] == "IN_PROGRESS" and eligibility["relatedInspectionId"] == ref

    def test_stale_plan_version(self, ins_api, world):
        res = ins_api.post("/api/v1/inspections", create_payload(world, planVersion=7), format="json")
        assert res.status_code == 409 and res.json()["code"] == "plan_version_changed"
        assert res.json()["currentVersion"] == 1

    def test_bad_station_and_shift(self, ins_api, world):
        res = ins_api.post("/api/v1/inspections", create_payload(world, station="ST-99"), format="json")
        assert res.status_code == 400 and res.json()["errors"] == {"station": ["invalid_choice"]}
        res = ins_api.post("/api/v1/inspections", create_payload(world, shiftId="x"), format="json")
        assert res.status_code == 400 and res.json()["errors"] == {"shiftId": ["invalid_choice"]}

    def test_unknown_lot(self, ins_api, world):
        res = ins_api.post("/api/v1/inspections", create_payload(world, lotCode="NOPE"), format="json")
        assert res.status_code == 400 and "lotCode" in res.json()["errors"]

    def test_missing_fields(self, ins_api, world):
        res = ins_api.post("/api/v1/inspections", {}, format="json")
        assert res.status_code == 400 and set(res.json()["errors"]) >= {"lotCode", "planId", "station"}

    @override_settings(CRUCIBLE_MODE="prod")
    def test_prod_refuses_unverified_table(self, ins_api, world):
        res = ins_api.post("/api/v1/inspections", create_payload(world), format="json")
        assert res.status_code == 409 and res.json()["code"] == "sampling_table_unverified"
        assert Inspection.objects.count() == 0
        world.lot.refresh_from_db()
        assert world.lot.status == "AWAITING"

    @override_settings(CRUCIBLE_MODE="prod")
    def test_prod_allows_fixed_plans(self, site, users, api_as):
        w = build_world(
            site,
            users,
            sampling_rule="FIXED",
            fixed_sample_size=3,
            fixed_acceptance_number=0,
            frequency="EVERY_LOT",
        )
        ref = start(api_as(w.inspector), w)
        assert Inspection.objects.get(reference=ref).sample_size == 3

    @pytest.mark.parametrize(
        ("fields", "label"),
        [
            (
                {"sampling_rule": "FIXED", "fixed_sample_size": 3, "fixed_acceptance_number": 0},
                "Fixed sample (plan)",
            ),
            ({"sampling_rule": "HUNDRED_PERCENT"}, "100 % inspection (plan)"),
        ],
    )
    def test_plans_without_a_table_are_not_called_unverified(self, site, users, api_as, fields, label):
        w = build_world(site, users, frequency="EVERY_LOT", **fields)
        api = api_as(w.inspector)
        s = detail(api, start(api, w))["sampling"]
        assert s["standard"] == label
        assert (s["aql"], s["inspectionLevel"], s["codeLetter"], s["edition"], s["tableId"]) == ("", "", "", None, None)


class TestResults:
    def test_inspection_shape(self, ins_api, world):
        ref = start(ins_api, world)
        body = detail(ins_api, ref)
        assert body["status"] == "IN_PROGRESS" and body["outcome"] == "PENDING"
        assert body["product"] == {"id": "DS-20", "name": "Arbre DS-20"}
        assert body["plan"]["id"] == "IP-DS20-FINAL" and body["plan"]["version"] == 1
        s = body["sampling"]
        assert (s["lotSize"], s["codeLetter"], s["sampleSize"], s["acceptanceNumber"], s["rejectionNumber"]) == (
            10,
            "A",
            2,
            0,
            1,
        )
        # shown in the request language (Stage 6.1, L4); the client sends Accept-Language fr
        assert s["standard"] == "ISO 2859-1 (table non vérifiée)" and s["edition"] == "Interim: MIL-STD-105E values"
        assert any("non vérifiée" in line for line in s["explanation"])
        assert body["resumeAt"] == {"unit": 1, "characteristicId": str(world.variable.pk)}
        assert body["allowedActions"] == {"canExecute": True, "canSign": True, "canOverride": False}
        assert body["progress"]["unitsTotal"] == 2 and body["progress"]["remainingUnits"] == 2

    def test_variable_limits_are_inclusive(self, ins_api, world):
        ref = start(ins_api, world)
        res = put_result(ins_api, ref, 1, world.variable, value=10.05)
        assert res.status_code == 200 and res.json()["entry"]["result"] == "PASS"
        res = put_result(ins_api, ref, 2, world.variable, value=9.94)
        assert res.json()["entry"]["result"] == "FAIL" and res.json()["unitState"] == "FAIL"

    def test_entry_and_versions(self, ins_api, world):
        ref = start(ins_api, world)
        before = detail(ins_api, ref)["version"]
        res = put_result(ins_api, ref, 1, world.variable, value=10.0)
        body = res.json()
        assert body["entry"]["version"] == 1 and body["entry"]["value"] == 10.0
        assert body["entry"]["recordedBy"] == world.inspector.full_name and body["entry"]["corrections"] == []
        assert body["unitState"] == "PARTIAL" and body["version"] == before + 1
        assert detail(ins_api, ref)["resumeAt"] == {"unit": 1, "characteristicId": str(world.attribute.pk)}

    def test_attribute(self, ins_api, world):
        ref = start(ins_api, world)
        res = put_result(ins_api, ref, 1, world.attribute, attribute="FAIL")
        assert res.json()["entry"]["result"] == "FAIL" and res.json()["entry"]["attribute"] == "FAIL"
        assert put_result(ins_api, ref, 2, world.attribute, attribute="MAYBE").status_code == 400

    def test_too_many_decimals(self, ins_api, world):
        ref = start(ins_api, world)
        res = put_result(ins_api, ref, 1, world.variable, value=10.001)
        assert res.status_code == 400 and res.json()["errors"] == {"value": ["max_decimals:2"]}

    def test_missing_version(self, ins_api, world):
        ref = start(ins_api, world)
        payload = {"unit": 1, "characteristicId": str(world.variable.pk), "value": 10}
        assert ins_api.put(f"/api/v1/inspections/{ref}/results", payload, format="json").status_code == 428

    def test_version_conflict(self, ins_api, world):
        ref = start(ins_api, world)
        put_result(ins_api, ref, 1, world.variable, value=10.0)
        res = put_result(ins_api, ref, 1, world.variable, version=0, value=10.01, correctionReason="typo")
        assert res.status_code == 409 and res.json()["code"] == "version_conflict" and res.json()["currentVersion"] == 1

    def test_already_recorded_needs_a_reason(self, ins_api, world):
        ref = start(ins_api, world)
        put_result(ins_api, ref, 1, world.variable, value=10.0)
        res = put_result(ins_api, ref, 1, world.variable, version=1, value=10.01)
        assert res.status_code == 409 and res.json()["code"] == "already_recorded"

    def test_correction_keeps_history(self, ins_api, world):
        ref = start(ins_api, world)
        put_result(ins_api, ref, 1, world.variable, value=10.0)
        res = put_result(ins_api, ref, 1, world.variable, version=1, value=10.2, correctionReason="re-read gauge")
        entry = res.json()["entry"]
        assert entry["result"] == "FAIL" and entry["version"] == 2
        assert entry["corrections"][0]["previous"] == "10.00" and entry["corrections"][0]["next"] == "10.20"
        assert entry["corrections"][0]["reason"] == "re-read gauge"
        audit = ins_api.get(f"/api/v1/inspections/{ref}/audit").json()
        assert (
            audit[0]["action"] == "RESULT_CORRECTED" and audit[0]["before"] == "10.00" and audit[0]["after"] == "10.20"
        )
        assert audit[0]["reason"] == "re-read gauge"

    def test_result_entry_idempotent_replay(self, ins_api, world):
        ref = start(ins_api, world)
        payload = {"unit": 1, "characteristicId": str(world.variable.pk), "value": 10.0, "expectedVersion": 0}
        url = f"/api/v1/inspections/{ref}/results"
        a = ins_api.put(url, payload, format="json", HTTP_IDEMPOTENCY_KEY="r-1")
        b = ins_api.put(url, payload, format="json", HTTP_IDEMPOTENCY_KEY="r-1")
        assert a.status_code == b.status_code == 200 and b["Idempotent-Replayed"] == "true"
        assert Result.objects.count() == 1

    def test_unknown_unit_or_characteristic(self, ins_api, world):
        ref = start(ins_api, world)
        assert put_result(ins_api, ref, 9, world.variable, value=10).status_code == 400
        res = ins_api.put(
            f"/api/v1/inspections/{ref}/results",
            {"unit": 1, "characteristicId": "nope", "value": 1, "expectedVersion": 0},
            format="json",
        )
        assert res.status_code == 400

    def test_results_matrix(self, ins_api, world):
        ref = start(ins_api, world)
        put_result(ins_api, ref, 1, world.variable, value=10.0)
        body = ins_api.get(f"/api/v1/inspections/{ref}/results").json()
        assert body["inspectionId"] == ref and len(body["characteristics"]) == 2
        assert [u["state"] for u in body["units"]] == ["PARTIAL", "EMPTY"]
        assert body["units"][1]["results"][0] == {
            "characteristicId": str(world.variable.pk),
            "value": None,
            "attribute": None,
            "result": None,
            "defectRef": None,
            "notMeasuredReason": None,
            "corrections": [],
            "version": 0,
        }

    def test_serial(self, ins_api, world):
        ref = start(ins_api, world)
        res = ins_api.post(f"/api/v1/inspections/{ref}/units/1/serial", {"serial": "SN-1"}, format="json")
        assert res.json() == {"unit": 1, "serial": "SN-1"}
        res = ins_api.post(f"/api/v1/inspections/{ref}/units/2/serial", {"serial": "SN-1"}, format="json")
        assert res.status_code == 409 and res.json()["code"] == "duplicate_serial" and res.json()["unit"] == 1

    def test_held_lot_blocks_entry(self, ins_api, world, qm):
        ref = start(ins_api, world)
        hold_lot(world.lot, trigger="CRITICAL_DEFECT", actor=qm, reason="crack")
        res = put_result(ins_api, ref, 1, world.variable, value=10.0)
        assert res.status_code == 409 and res.json()["code"] == "lot_held"
        assert detail(ins_api, ref)["allowedActions"] == {"canExecute": False, "canSign": False, "canOverride": False}


class TestNotMeasured:
    """Option B: NOT_MEASURED blocks the recommendation and signing until it is measured."""

    def test_blocks_then_measure_now(self, ins_api, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        res = put_result(
            ins_api, ref, 2, world.attribute, version=1, notMeasuredReason="no light", correctionReason="x"
        )
        assert res.json()["entry"]["result"] == "NOT_MEASURED" and res.json()["unitState"] == "NOT_MEASURED"

        rec = ins_api.get(f"/api/v1/inspections/{ref}/recommendation").json()
        assert rec["status"] == "NOT_AVAILABLE" and rec["incompleteUnits"] == 1
        body = detail(ins_api, ref)
        assert body["progress"]["notMeasured"] == 1 and body["progress"]["remainingUnits"] == 1
        res = sign(ins_api, ref, "ACCEPTED", body["version"])
        assert res.status_code == 409 and res.json()["code"] == "incomplete"

        # "Measure now": the correction flow with a value and a reason
        res = put_result(
            ins_api, ref, 2, world.attribute, version=2, attribute="PASS", correctionReason="measured later"
        )
        entry = res.json()["entry"]
        assert entry["result"] == "PASS" and entry["notMeasuredReason"] is None
        assert entry["corrections"][-1]["previous"] == "NOT_MEASURED" and entry["corrections"][-1]["next"] == "PASS"
        assert ins_api.get(f"/api/v1/inspections/{ref}/recommendation").json()["status"] == "ACCEPT"

    def test_first_entry_not_measured(self, ins_api, world):
        ref = start(ins_api, world)
        res = put_result(ins_api, ref, 1, world.variable, notMeasuredReason="gauge broken")
        assert res.json()["entry"]["result"] == "NOT_MEASURED" and res.json()["entry"]["value"] is None
        res = put_result(ins_api, ref, 1, world.variable, version=1, value=10.0, correctionReason="gauge replaced")
        assert res.json()["entry"]["result"] == "PASS"
        assert ResultCorrection.objects.get().previous == "NOT_MEASURED"


class TestSigning:
    def test_accept(self, ins_api, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        rec = ins_api.get(f"/api/v1/inspections/{ref}/recommendation").json()
        assert rec["status"] == "ACCEPT" and rec["nonconformingUnits"] == 0 and rec["failedUnits"] == []
        res = sign(ins_api, ref, "ACCEPTED", detail(ins_api, ref)["version"])
        assert res.status_code == 200, res.json()
        assert res.json()["outcome"] == "ACCEPTED" and res.json()["lotStatus"] == "ACCEPTED"
        assert res.json()["lotHeld"] is False
        body = detail(ins_api, ref)
        assert body["status"] == "COMPLETED" and body["signature"]["by"]["name"] == world.inspector.full_name
        assert body["allowedActions"] == {"canExecute": False, "canSign": False, "canOverride": False}
        res = put_result(ins_api, ref, 1, world.variable, version=1, value=10.0, correctionReason="late")
        assert res.status_code == 409 and res.json()["code"] == "inspection_signed"
        actions = [e["action"] for e in ins_api.get(f"/api/v1/inspections/{ref}/audit").json()]
        assert actions[:2] == ["LOT_ACCEPTED", "SIGNED"] and actions[-2:] == [
            "SAMPLING_CALCULATED",
            "INSPECTION_CREATED",
        ]

    def test_reject_holds_the_lot(self, ins_api, world, api_as):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2, fail_units=[2])
        rec = ins_api.get(f"/api/v1/inspections/{ref}/recommendation").json()
        assert rec["status"] == "REJECT" and rec["nonconformingUnits"] == 1
        assert rec["failedUnits"] == [
            {
                "unit": 2,
                "characteristics": [
                    {"id": str(world.variable.pk), "code": "C-01", "name": "Diamètre", "defectRef": None}
                ],
            }
        ]
        res = sign(ins_api, ref, "REJECTED", detail(ins_api, ref)["version"])
        assert res.json() == {**res.json(), "outcome": "REJECTED", "lotStatus": "HELD", "lotHeld": True}

        lot = ins_api.get("/api/v1/lots/LOT-24-1188").json()
        assert lot["status"] == "HELD" and lot["allowedActions"] == {"canRelease": False}
        assert lot["hold"]["trigger"] == "INSPECTION_REJECTED" and lot["hold"]["sourceRef"] == ref
        assert lot["hold"]["reason"] == "1 unités non conformes ≥ Re 1 · NQA 6.5"
        assert lot["hold"]["placedBy"] == f"Système · à la signature de {world.inspector.full_name}"
        assert [h["action"] for h in lot["history"]][:3] == ["LOT_HELD", "INSPECTION_STARTED", "LOT_PRODUCED"]
        assert [n["kind"] for n in lot["chain"]] == ["PLAN", "INSPECTION"] and lot["chain"][1]["tone"] == "bad"

        held = ins_api.get("/api/v1/lots/held").json()
        assert held[0]["code"] == "LOT-24-1188" and held[0]["product"] == {"id": "DS-20", "name": "Arbre DS-20"}

        # release by the quality manager with a reason (F6 rule, decision 10)
        qm_api = api_as(world.qm)
        lot = qm_api.get("/api/v1/lots/LOT-24-1188").json()
        assert lot["allowedActions"] == {"canRelease": True}
        res = qm_api.post(
            "/api/v1/lots/LOT-24-1188/release",
            {"reason": "Sorted 100 %", "expectedVersion": lot["version"]},
            format="json",
            HTTP_IF_MATCH=f'"{lot["version"]}"',
        )
        assert res.status_code == 200 and res.json()["status"] == "RELEASED"
        lot = qm_api.get("/api/v1/lots/LOT-24-1188").json()
        assert lot["release"]["reason"] == "Sorted 100 %" and lot["chain"][-1]["kind"] == "RELEASE"
        assert lot["history"][0]["action"] == "LOT_RELEASED"

    def test_wrong_pin(self, ins_api, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        version = detail(ins_api, ref)["version"]
        res = sign(ins_api, ref, "ACCEPTED", version, pin="0000")
        assert res.status_code == 422 and res.json()["code"] == "pin_invalid" and res.json()["attemptsRemaining"] == 2
        sign(ins_api, ref, "ACCEPTED", version, pin="0000")
        res = sign(ins_api, ref, "ACCEPTED", version, pin="0000")
        assert res.status_code == 423 and res.json()["locked"] is True
        assert sign(ins_api, ref, "ACCEPTED", version).status_code == 423  # locked even with the right PIN
        assert Inspection.objects.get(reference=ref).status == "IN_PROGRESS"

    def test_stale_version(self, ins_api, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        res = sign(ins_api, ref, "ACCEPTED", 1)
        assert res.status_code == 409 and res.json()["code"] == "version_conflict"

    def _override(self, api, ref, reason=None, pin=PIN):
        body = {"decision": "REJECTED", "pin": pin, "expectedVersion": detail(api, ref)["version"]}
        if reason is not None:
            body["overrideReason"] = reason
        return api.post(f"/api/v1/inspections/{ref}/sign", body, format="json")

    def test_inspector_cannot_decide_against_the_proposal(self, ins_api, world):
        """Decision of 21 December 2026: only the QM overrides; signing does not imply overriding."""
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        assert detail(ins_api, ref)["allowedActions"] == {"canExecute": True, "canSign": True, "canOverride": False}
        for reason in (None, "Burr seen on every part"):
            res = self._override(ins_api, ref, reason)
            assert res.status_code == 403 and res.json()["code"] == "override_not_allowed"
        # refused before the PIN check: no PIN attempt is used, even with a wrong PIN
        assert self._override(ins_api, ref, "x", pin="0000").json()["code"] == "override_not_allowed"
        world.inspector.refresh_from_db()
        assert world.inspector.pin_failed_attempts == 0
        assert Inspection.objects.get(reference=ref).status == "IN_PROGRESS"
        # the inspector can still sign the proposal
        assert sign(ins_api, ref, "ACCEPTED", detail(ins_api, ref)["version"]).status_code == 200

    def test_supervisor_cannot_sign_or_override(self, ins_api, api_as, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        sup = api_as(world.users[Role.PRODUCTION_SUPERVISOR])
        assert detail(sup, ref)["allowedActions"]["canSign"] is False
        assert detail(sup, ref)["allowedActions"]["canOverride"] is False
        assert sign(sup, ref, "ACCEPTED", detail(sup, ref)["version"]).status_code == 403
        assert self._override(sup, ref, "reason").status_code == 403

    def test_auditor_reads_the_review_but_cannot_sign_or_enter(self, ins_api, api_as, world):
        """Decision 22: the auditor opens the review page read-only; the backend still refuses every write."""
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        au = api_as(world.users[Role.AUDITOR])
        assert detail(au, ref)["allowedActions"] == {"canExecute": False, "canSign": False, "canOverride": False}
        assert au.get(f"/api/v1/inspections/{ref}/recommendation").status_code == 200
        assert au.get(f"/api/v1/inspections/{ref}/results").status_code == 200
        version = detail(au, ref)["version"]
        assert sign(au, ref, "ACCEPTED", version).status_code == 403
        assert self._override(au, ref, "reason").status_code == 403
        assert put_result(au, ref, 1, world.variable, version=1, value=10.0).status_code == 403
        assert (
            au.post(f"/api/v1/inspections/{ref}/units/1/serial", {"serial": "SN-1"}, format="json").status_code == 403
        )
        ins = Inspection.objects.get(reference=ref)
        assert ins.status == "IN_PROGRESS" and ins.signed_by is None
        assert not AuditEvent.objects.filter(entity_id=str(ins.pk), action="SIGNED").exists()

    def test_quality_manager_override_needs_a_reason(self, ins_api, api_as, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        qm = api_as(world.qm)
        assert detail(qm, ref)["allowedActions"] == {"canExecute": True, "canSign": True, "canOverride": True}
        for reason in (None, "   "):
            res = self._override(qm, ref, reason)
            assert res.status_code == 400 and res.json()["errors"] == {"overrideReason": ["required"]}
        assert Inspection.objects.get(reference=ref).status == "IN_PROGRESS"

    def test_whitespace_only_override_reason_is_refused(self, ins_api, api_as, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        qm = api_as(world.qm)
        for reason in ("", "   ", " \t\n "):
            res = self._override(qm, ref, reason)
            assert res.status_code == 400, reason
            assert res.json()["errors"] == {"overrideReason": ["required"]}
        ins = Inspection.objects.get(reference=ref)
        assert ins.status == "IN_PROGRESS" and ins.override_reason in ("", None)
        assert not AuditEvent.objects.filter(entity_id=str(ins.pk), action="SIGNED").exists()

    def test_quality_manager_overrides_with_a_reason(self, ins_api, api_as, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        qm = api_as(world.qm)
        res = self._override(qm, ref, "Burr seen on every part")
        assert res.status_code == 200 and res.json()["outcome"] == "REJECTED" and res.json()["lotHeld"] is True
        ins = Inspection.objects.get(reference=ref)
        assert ins.override_reason == "Burr seen on every part" and ins.signed_by == world.qm
        assert ins.recommendation_at_signing["status"] == "ACCEPT"
        signed = AuditEvent.objects.get(entity_id=str(ins.pk), action="SIGNED")
        assert signed.reason == "Burr seen on every part" and signed.actor == world.qm
        assert signed.new_values["overridden"] is True and signed.new_values["proposal"] == "ACCEPTED"
        assert signed.new_values["detail"] == "REJECTED"
        lot = qm.get("/api/v1/lots/LOT-24-1188").json()
        assert lot["hold"]["reason"] == "Rejeté contre la proposition : Burr seen on every part"

    def test_signing_the_proposal_keeps_no_reason(self, ins_api, api_as, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        qm = api_as(world.qm)
        res = qm.post(
            f"/api/v1/inspections/{ref}/sign",
            {"decision": "ACCEPTED", "pin": PIN, "expectedVersion": detail(qm, ref)["version"], "overrideReason": "x"},
            format="json",
        )
        assert res.status_code == 200
        ins = Inspection.objects.get(reference=ref)
        assert ins.override_reason == ""
        assert AuditEvent.objects.get(entity_id=str(ins.pk), action="SIGNED").new_values["overridden"] is False

    def test_wrong_pin_attempt_is_not_rolled_back(self, ins_api, world):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        sign(ins_api, ref, "ACCEPTED", detail(ins_api, ref)["version"], pin="0000")
        world.inspector.refresh_from_db()
        assert world.inspector.pin_failed_attempts == 1

    def test_held_during_inspection_cannot_be_signed(self, ins_api, world, qm):
        ref = start(ins_api, world)
        fill(ins_api, ref, world, units=2)
        version = detail(ins_api, ref)["version"]
        hold_lot(world.lot, trigger="CRITICAL_DEFECT", actor=qm, reason="crack")
        res = sign(ins_api, ref, "ACCEPTED", version)
        assert res.status_code == 409 and res.json()["code"] == "lot_held"


class TestPermissionsAndScope:
    def test_supervisor_executes_but_cannot_sign(self, api_as, world):
        api = api_as(world.users[Role.PRODUCTION_SUPERVISOR])
        ref = start(api, world)
        fill(api, ref, world, units=2)
        assert detail(api, ref)["allowedActions"] == {"canExecute": True, "canSign": False, "canOverride": False}
        assert sign(api, ref, "ACCEPTED", detail(api, ref)["version"]).status_code == 403

    def test_auditor_reads_only(self, api_as, ins_api, world):
        ref = start(ins_api, world)
        api = api_as(world.users[Role.AUDITOR])
        assert detail(api, ref)["allowedActions"] == {"canExecute": False, "canSign": False, "canOverride": False}
        assert api.get(f"/api/v1/inspections/{ref}/results").status_code == 200
        assert put_result(api, ref, 1, world.variable, value=10.0).status_code == 403
        assert api.post("/api/v1/inspections", create_payload(world), format="json").status_code == 403
        assert api.get("/api/v1/inspections/start-context").status_code == 403

    @pytest.mark.parametrize("role", [Role.ADMINISTRATOR, Role.ACTION_OWNER])
    def test_roles_without_inspection_rights(self, api_as, ins_api, world, role):
        ref = start(ins_api, world)
        api = api_as(world.users[role])
        assert api.get(f"/api/v1/inspections/{ref}").status_code == 403
        assert api.get("/api/v1/inspection-tasks").status_code == 403
        assert api.get("/api/v1/lots/LOT-24-1188").status_code == 403

    def test_only_quality_manager_releases(self, ins_api, world):
        hold_lot(world.lot, trigger="MANUAL", actor=world.qm, reason="check")
        lot = Lot.objects.get(pk=world.lot.pk)
        res = ins_api.post(
            "/api/v1/lots/LOT-24-1188/release", {"reason": "x", "expectedVersion": lot.version}, format="json"
        )
        assert res.status_code == 403

    def test_other_site_is_invisible(self, api_as, ins_api, world, other_site):
        from tests.factories import make_user

        ref = start(ins_api, world)
        stranger = make_user("QI-9999", Role.QUALITY_INSPECTOR, sites=[other_site])
        api = api_as(stranger)
        assert api.get(f"/api/v1/inspections/{ref}").status_code == 404
        assert api.get("/api/v1/lots/LOT-24-1188").status_code == 404
        assert api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "FINAL"}).status_code == 404
        res = api.post("/api/v1/inspections", create_payload(world), format="json")
        assert res.status_code == 400  # the lot is unknown to this user
        assert api.get("/api/v1/inspections/start-context").json()["lines"] == []

    def test_anonymous(self, api, world):
        assert api.get("/api/v1/inspection-tasks").status_code == 401


class TestLotInteractions:
    def test_accepted_lot_can_go_to_another_stage(self, site, users, api_as, world):
        from apps.plans.models import InspectionPlan

        from .helpers import approved_version

        plan = InspectionPlan.objects.create(
            site=site, product=world.product, stage="IN_PROCESS", code="IP-DS20-INPR", name_fr="En cours"
        )
        in_process = approved_version(
            plan, author=world.qm, approver=world.users[Role.ADMINISTRATOR], **iso_version_fields(aql=Decimal("6.5"))
        )
        api = api_as(world.inspector)
        ref = start(api, world, stage="IN_PROCESS", planId="IP-DS20-INPR")
        # while it runs, the other stage is refused
        assert api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "FINAL"}).json()["reason"] == "IN_PROGRESS"
        fill(api, ref, world, units=2, version=in_process)
        assert sign(api, ref, "ACCEPTED", detail(api, ref)["version"]).status_code == 200
        assert api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "FINAL"}).json()["eligible"] is True
        assert api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "IN_PROCESS"}).json()["reason"] == (
            "ALREADY_INSPECTED"
        )

    def test_closed_lot(self, ins_api, world):
        change_status(world.lot, "CLOSED")
        assert ins_api.get("/api/v1/lots/LOT-24-1188/eligibility", {"stage": "FINAL"}).json()["reason"] == "LOT_CLOSED"

    def test_inspection_pinned_to_its_plan_version(self, ins_api, world):
        from .helpers import approved_version

        ref = start(ins_api, world)
        approved_version(world.plan, author=world.qm, approver=world.users[Role.ADMINISTRATOR])  # v2 retires v1
        body = detail(ins_api, ref)
        assert body["plan"]["version"] == 1 and len(body["characteristics"]) == 2
        assert {c["id"] for c in body["characteristics"]} == {str(world.variable.pk), str(world.attribute.pk)}

    def test_audit_trail_records_actor(self, ins_api, world):
        ref = start(ins_api, world)
        ev = AuditEvent.objects.filter(entity_type="inspections.inspection", action="INSPECTION_CREATED").get()
        assert ev.actor == world.inspector and ev.entity_ref == ref


class TestTaskLink:
    def test_start_from_task(self, ins_api, world, site):
        from datetime import timedelta

        from django.utils import timezone

        task = InspectionTask.objects.create(
            reference="TSK-2026-0001",
            site=site,
            lot=world.lot,
            stage="FINAL",
            plan_version=world.version,
            trigger_type="EVERY_LOT",
            trigger_key="manual-test",
            due_at=timezone.now() + timedelta(hours=1),
        )
        ref = start(ins_api, world, taskId=task.reference)
        task.refresh_from_db()
        assert task.status == "IN_PROGRESS" and task.assignee == world.inspector
        t = ins_api.get(f"/api/v1/inspection-tasks/{task.reference}").json()
        assert t["inspectionId"] == ref and t["outcome"] is None
        fill(ins_api, ref, world, units=2)
        sign(ins_api, ref, "ACCEPTED", detail(ins_api, ref)["version"])
        t = ins_api.get(f"/api/v1/inspection-tasks/{task.reference}").json()
        assert t["status"] == "COMPLETED" and t["outcome"] == "ACCEPTED"
        assert detail(ins_api, ref)["taskId"] == task.reference


@pytest.mark.parametrize(
    ("lang", "label"),
    [
        ("fr", "ISO 2859-1 (table non vérifiée)"),
        ("en", "ISO 2859-1 (table not verified)"),
        ("ar", "ISO 2859-1 (جدول غير مُتحقَّق منه)"),
    ],
)
def test_sampling_standard_follows_the_language(ins_api, world, lang, label):
    """Stage 6.1, L4: the unverified-table label is shown in the user's language."""
    ref = start(ins_api, world)
    res = ins_api.get(f"/api/v1/inspections/{ref}", HTTP_ACCEPT_LANGUAGE=lang)
    assert res.status_code == 200 and res.json()["sampling"]["standard"] == label
