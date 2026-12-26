"""F4 responses checked against the frontend's own TypeScript interfaces.

tests/contract/frontend_types/ holds byte-for-byte copies of
  src/types/api.ts, src/features/inspections/types.ts and src/features/lots/types.ts
from the frontend this backend was built against. When the frontend folder is available
(CRUCIBLE_FRONTEND_DIR, default /mnt/project-files/crucible/frontend), test_copies_match_frontend fails
as soon as the frontend changes those files, so the copies (and this backend) are reviewed again.
"""

from pathlib import Path

import pytest

from apps.inspections.tests.helpers import build_world, fill, put_result, start
from tests.contract.frontend import FRONTEND, content, require_frontend
from tests.contract.ts_interfaces import check, parse_interfaces

HERE = Path(__file__).parent / "frontend_types"
COPIES = {
    "api.ts": "src/types/api.ts",
    "inspections.ts": "src/features/inspections/types.ts",
    "lots.ts": "src/features/lots/types.ts",
}

# Keys the backend adds on purpose; the frontend ignores unknown keys. Documented in docs/api.md.
EXTRAS = {
    "Sampling": {"tableId", "tableVerified", "tableChecksum"},
    "PlanSummary": {"samplingRule"},
}

# domain.ts holds the enums these files import (its copy is checked in test_f5_contract.py)
INTERFACES = parse_interfaces("".join((HERE / name).read_text(encoding="utf-8") for name in [*COPIES, "domain.ts"]))


def ok(value, type_name, arg=None):
    errors = check(value, ("ref", type_name, [arg] if arg else []), INTERFACES, extras=EXTRAS)
    assert errors == [], "\n".join(errors)


def test_copies_match_frontend():
    require_frontend()
    for copy, original in COPIES.items():
        assert content(HERE / copy) == content(FRONTEND / original), f"{original} changed"


def test_checker_catches_problems():
    errors = check({"id": "x"}, ("ref", "NamedRef", []), INTERFACES)
    assert errors == ["$.name: missing"]
    errors = check({"id": "x", "name": "y", "extra": 1}, ("ref", "NamedRef", []), INTERFACES)
    assert errors == ["$.extra: not in the interface"]


@pytest.fixture
def flow(site, users, api_as):
    """An inspection in each interesting state, with a task, a correction, a NOT_MEASURED and a held lot."""
    from datetime import timedelta

    from django.utils import timezone

    from apps.inspections.models import InspectionTask

    w = build_world(site, users)
    api = api_as(w.inspector)
    task = InspectionTask.objects.create(
        reference="TSK-2026-0001",
        site=site,
        lot=w.lot,
        stage="FINAL",
        plan_version=w.version,
        trigger_type="EVERY_LOT",
        trigger_key="contract",
        due_at=timezone.now() + timedelta(hours=1),
        shift=w.shift,
    )
    ref = start(api, w, taskId=task.reference)
    api.post(f"/api/v1/inspections/{ref}/units/1/serial", {"serial": "SN-1"}, format="json")
    fill(api, ref, w, units=2, fail_units=[2])
    put_result(api, ref, 1, w.attribute, version=1, notMeasuredReason="no light", correctionReason="lamp")
    return api, w, ref


def test_inspection_endpoints(flow):
    api, w, ref = flow
    ok(api.get(f"/api/v1/inspections/{ref}").json(), "Inspection")
    ok(api.get(f"/api/v1/inspections/{ref}/results").json(), "ResultsMatrix")
    ok(api.get(f"/api/v1/inspections/{ref}/recommendation").json(), "Recommendation")
    audit = api.get(f"/api/v1/inspections/{ref}/audit").json()
    assert audit
    for row in audit:
        ok(row, "AuditEvent")
    ok(api.get("/api/v1/inspections/start-context").json(), "StartContext")
    ok(api.get("/api/v1/inspections/schedule-filters").json(), "ScheduleFilters")
    for row in api.get("/api/v1/lots", {"workOrder": w.work_order.code}).json():
        ok(row, "LotOption")


def test_result_save_response(flow):
    api, w, ref = flow
    body = put_result(api, ref, 1, w.attribute, version=2, attribute="PASS", correctionReason="measured").json()
    assert set(body) == {"entry", "unitState", "version"}
    ok(body["entry"], "ResultEntry")


def test_task_endpoints(flow):
    api, w, ref = flow
    ok(api.get("/api/v1/inspection-tasks").json(), "TaskListResponse")
    ok(api.get("/api/v1/inspection-tasks/TSK-2026-0001").json(), "InspectionTask")


def test_eligibility(flow, site, users, api_as):
    api, w, ref = flow
    ok(api.get(f"/api/v1/lots/{w.lot.code}/eligibility", {"stage": "FINAL"}).json(), "Eligibility")
    ok(api.get(f"/api/v1/lots/{w.lot.code}/eligibility", {"stage": "INCOMING"}).json(), "Eligibility")


def test_sign_and_lot_endpoints(flow, api_as):
    api, w, ref = flow
    put_result(api, ref, 1, w.attribute, version=2, attribute="PASS", correctionReason="measured")
    version = api.get(f"/api/v1/inspections/{ref}").json()["version"]
    res = api.post(
        f"/api/v1/inspections/{ref}/sign",
        {"decision": "REJECTED", "pin": "2468", "expectedVersion": version},
        format="json",
    )
    assert res.status_code == 200, res.json()
    ok(res.json(), "SignResult")
    ok(api.get(f"/api/v1/inspections/{ref}").json(), "Inspection")  # signed shape (signature present)
    lot = api.get(f"/api/v1/lots/{w.lot.code}").json()
    ok(lot, "LotDetail")
    for row in api.get("/api/v1/lots/held").json():
        ok(row, "HeldLotSummary")
    qm = api_as(w.qm)
    res = qm.post(
        f"/api/v1/lots/{w.lot.code}/release",
        {"reason": "sorted", "expectedVersion": lot["version"]},
        format="json",
        HTTP_IF_MATCH=f'"{lot["version"]}"',
    )
    assert set(res.json()) == {"status", "version"}
    ok(qm.get(f"/api/v1/lots/{w.lot.code}").json(), "LotDetail")


def test_request_payloads_match_the_interfaces():
    """The fields the views read are exactly those of the frontend payload interfaces."""
    create = set(INTERFACES["CreateInspectionPayload"].fields)
    assert create == {"taskId", "lotCode", "stage", "planId", "planVersion", "shiftId", "station"}
    save = set(INTERFACES["SaveResultPayload"].fields)
    assert save == {
        "unit",
        "characteristicId",
        "value",
        "attribute",
        "notMeasuredReason",
        "correctionReason",
        "expectedVersion",
    }
    assert set(INTERFACES["SignPayload"].fields) == {"decision", "pin", "expectedVersion", "overrideReason"}
    assert INTERFACES["SignPayload"].fields["overrideReason"][0] is True  # optional: only when overriding


def test_allowed_actions_per_role(flow, api_as):
    """canOverride is a separate right from canSign: QM only (decision of 21 December 2026)."""
    from apps.accounts.roles import Role

    api, w, ref = flow
    expected = {
        Role.QUALITY_MANAGER: {"canExecute": True, "canSign": True, "canOverride": True},
        Role.QUALITY_INSPECTOR: {"canExecute": True, "canSign": True, "canOverride": False},
        Role.PRODUCTION_SUPERVISOR: {"canExecute": True, "canSign": False, "canOverride": False},
        Role.AUDITOR: {"canExecute": False, "canSign": False, "canOverride": False},
    }
    for role, actions in expected.items():
        body = api_as(w.users[role]).get(f"/api/v1/inspections/{ref}").json()
        ok(body, "Inspection")
        assert body["allowedActions"] == actions, role
