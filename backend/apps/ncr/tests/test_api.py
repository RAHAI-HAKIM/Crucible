from datetime import datetime

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.defects.tests.helpers import catalogue, report
from apps.inspections.models import Inspection
from apps.inspections.tests.helpers import start
from apps.lots.models import Lot
from apps.lots.services import hold_lot
from apps.ncr.models import Ncr, NcrStatus
from tests.factories import make_lot, make_user


@pytest.fixture
def ins_api(api_as, world):
    return api_as(world.inspector)


@pytest.fixture
def qm_api(api_as, world):
    return api_as(world.qm)


@pytest.fixture
def cat(db):
    return catalogue()


def payload(lot, **overrides):
    body = {
        "lotCode": lot.code,
        "title": "Sample NCR",
        "description": "A verified nonconformance",
        "affectedQuantity": 2,
    }
    body.update(overrides)
    return body


def open_ncr(api, lot, *, key="open-1", **overrides):
    return api.post(
        "/api/v1/ncr",
        payload(lot, **overrides),
        format="json",
        HTTP_IDEMPOTENCY_KEY=key,
    )


def contain(api, reference, version, description="Segregate affected units"):
    return api.post(
        f"/api/v1/ncr/{reference}/containment",
        {"description": description, "expectedVersion": version},
        format="json",
    )


def disposition(api, reference, version, *, justification="Disposition reviewed", value="REWORK"):
    return api.post(
        f"/api/v1/ncr/{reference}/disposition",
        {"disposition": value, "justification": justification, "expectedVersion": version},
        format="json",
    )


def close(api, reference, version):
    return api.post(f"/api/v1/ncr/{reference}/close", {"expectedVersion": version}, format="json")


def ncr_events(ncr):
    return AuditEvent.objects.filter(entity_type="ncr.ncr", entity_id=str(ncr.pk)).order_by("id")


def millisecond_timestamp(value):
    timestamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return timestamp.replace(microsecond=timestamp.microsecond // 1000 * 1000)


def test_full_flow_audits_each_change_and_preserves_held_lot(ins_api, qm_api, world):
    hold_lot(world.lot, trigger="MANUAL", actor=world.qm, reason="Existing hold")
    world.lot.refresh_from_db()
    initial_lot = (world.lot.status, world.lot.current_hold_id, world.lot.version)

    opened = open_ncr(ins_api, world.lot, key="flow-open")
    assert opened.status_code == 201, opened.json()
    reference = opened.json()["reference"]
    ncr = Ncr.objects.get(reference=reference)
    assert opened.json()["allowedActions"] == {"canContain": True, "canDisposition": False, "canClose": False}
    lot = Lot.objects.get(pk=world.lot.pk)
    assert (lot.status, lot.current_hold_id) == initial_lot[:2]

    first = contain(ins_api, reference, opened.json()["version"])
    assert first.status_code == 200, first.json()
    assert first.json()["status"] == NcrStatus.CONTAINED
    assert first.json()["version"] == 2
    assert first.json()["allowedActions"] == {"canContain": True, "canDisposition": False, "canClose": False}

    second = contain(ins_api, reference, first.json()["version"], "Check remaining containers")
    assert second.status_code == 200, second.json()
    assert len(second.json()["containmentActions"]) == 2
    assert second.json()["version"] == 3

    decided = disposition(qm_api, reference, second.json()["version"])
    assert decided.status_code == 200, decided.json()
    assert decided.json()["status"] == NcrStatus.DISPOSITIONED
    assert decided.json()["dispositionDoneAt"] is None
    assert decided.json()["allowedActions"] == {"canContain": False, "canDisposition": False, "canClose": True}

    closed = close(qm_api, reference, decided.json()["version"])
    assert closed.status_code == 200, closed.json()
    assert closed.json()["status"] == NcrStatus.CLOSED
    assert closed.json()["allowedActions"] == {"canContain": False, "canDisposition": False, "canClose": False}
    ncr.refresh_from_db()
    assert ncr.closed_by_id == world.qm.pk and ncr.closed_at is not None
    assert ncr.disposition_done_at is None

    events = list(ncr_events(ncr))
    assert [event.action for event in events] == [
        "NCR_OPENED",
        "NCR_CONTAINMENT_ADDED",
        "NCR_CONTAINMENT_ADDED",
        "NCR_DISPOSITION_DECIDED",
        "NCR_CLOSED",
    ]
    assert all(event.site_id == world.site.pk for event in events)
    assert events[0].new_values["status"] == NcrStatus.OPEN
    assert events[1].old_values["status"] == NcrStatus.OPEN
    assert events[1].new_values["status"] == NcrStatus.CONTAINED
    assert events[-1].old_values["status"] == NcrStatus.DISPOSITIONED
    assert events[-1].new_values["status"] == NcrStatus.CLOSED

    lot = Lot.objects.get(pk=world.lot.pk)
    assert (lot.status, lot.current_hold_id, lot.version) == initial_lot


def test_invalid_transitions_and_closed_immutability(ins_api, qm_api, world):
    opened = open_ncr(ins_api, world.lot, key="invalid-flow")
    reference = opened.json()["reference"]
    ncr = Ncr.objects.get(reference=reference)

    assert disposition(qm_api, reference, 1).status_code == 409
    assert close(qm_api, reference, 1).status_code == 409
    contained = contain(ins_api, reference, 1)
    assert contained.status_code == 200
    assert close(qm_api, reference, contained.json()["version"]).status_code == 409

    decided = disposition(qm_api, reference, contained.json()["version"])
    assert decided.status_code == 200
    assert contain(ins_api, reference, decided.json()["version"]).status_code == 409
    assert disposition(qm_api, reference, decided.json()["version"]).status_code == 409
    closed = close(qm_api, reference, decided.json()["version"])
    assert closed.status_code == 200

    version = closed.json()["version"]
    event_count = ncr_events(ncr).count()
    assert contain(ins_api, reference, version).status_code == 409
    assert disposition(qm_api, reference, version).status_code == 409
    assert close(qm_api, reference, version).status_code == 409
    ncr.refresh_from_db()
    assert ncr.status == NcrStatus.CLOSED and ncr.version == version
    assert ncr_events(ncr).count() == event_count


def test_expected_version_is_required_and_stale_versions_conflict(ins_api, world):
    opened = open_ncr(ins_api, world.lot, key="version-open")
    reference = opened.json()["reference"]
    ncr = Ncr.objects.get(reference=reference)
    audit_count = ncr_events(ncr).count()

    missing = ins_api.post(
        f"/api/v1/ncr/{reference}/containment", {"description": "Contain"}, format="json"
    )
    assert missing.status_code == 428
    assert contain(ins_api, reference, 0).status_code == 409
    assert ncr_events(ncr).count() == audit_count

    current = contain(ins_api, reference, opened.json()["version"])
    assert current.status_code == 200
    after_success = ncr_events(ncr).count()
    assert contain(ins_api, reference, opened.json()["version"]).status_code == 409
    assert ncr_events(ncr).count() == after_success


def test_open_requires_idempotency_key_and_replays_once(ins_api, world):
    data = payload(world.lot)
    before_ncrs = Ncr.objects.count()
    before_audits = AuditEvent.objects.filter(action="NCR_OPENED").count()

    missing = ins_api.post("/api/v1/ncr", data, format="json")
    assert missing.status_code == 400
    assert Ncr.objects.count() == before_ncrs
    assert AuditEvent.objects.filter(action="NCR_OPENED").count() == before_audits

    first = ins_api.post("/api/v1/ncr", data, format="json", HTTP_IDEMPOTENCY_KEY="single-open")
    replay = ins_api.post("/api/v1/ncr", data, format="json", HTTP_IDEMPOTENCY_KEY="single-open")
    assert first.status_code == 201 and replay.status_code == 201
    assert replay["Idempotent-Replayed"] == "true"
    first_body, replay_body = first.json(), replay.json()
    assert first_body.keys() == replay_body.keys()
    # DjangoJSONEncoder stores idempotent timestamps at millisecond precision; the initial response has microseconds.
    for field in ("createdAt", "updatedAt"):
        assert millisecond_timestamp(first_body[field]) == millisecond_timestamp(replay_body[field])
    assert {key: value for key, value in first_body.items() if key not in {"createdAt", "updatedAt"}} == {
        key: value for key, value in replay_body.items() if key not in {"createdAt", "updatedAt"}
    }
    assert Ncr.objects.count() == before_ncrs + 1
    assert AuditEvent.objects.filter(action="NCR_OPENED").count() == before_audits + 1

    changed = ins_api.post(
        "/api/v1/ncr",
        payload(world.lot, title="Different body"),
        format="json",
        HTTP_IDEMPOTENCY_KEY="single-open",
    )
    assert changed.status_code == 409
    assert Ncr.objects.count() == before_ncrs + 1
    assert AuditEvent.objects.filter(action="NCR_OPENED").count() == before_audits + 1


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"title": "   "}, "title"),
        ({"description": " \t "}, "description"),
        ({"affectedQuantity": 0}, "affectedQuantity"),
        ({"affectedQuantity": -1}, "affectedQuantity"),
    ],
)
def test_open_rejects_blank_fields_and_nonpositive_quantity(ins_api, world, changes, field):
    before_ncrs = Ncr.objects.count()
    before_audits = AuditEvent.objects.filter(action="NCR_OPENED").count()
    response = open_ncr(ins_api, world.lot, key=f"invalid-{field}-{changes.get('affectedQuantity', 'text')}", **changes)
    assert response.status_code == 400
    assert field in response.json()["errors"]
    assert Ncr.objects.count() == before_ncrs
    assert AuditEvent.objects.filter(action="NCR_OPENED").count() == before_audits


def test_containment_and_justification_must_not_be_blank(ins_api, qm_api, world):
    opened = open_ncr(ins_api, world.lot, key="blank-actions")
    reference = opened.json()["reference"]
    ncr = Ncr.objects.get(reference=reference)
    before = ncr_events(ncr).count()

    blank_containment = contain(ins_api, reference, 1, " \t ")
    assert blank_containment.status_code == 400
    assert ncr_events(ncr).count() == before

    contained = contain(ins_api, reference, 1)
    assert contained.status_code == 200
    before = ncr_events(ncr).count()
    blank_justification = disposition(
        qm_api, reference, contained.json()["version"], justification=" \t "
    )
    assert blank_justification.status_code == 400
    assert ncr_events(ncr).count() == before


def test_duplicate_defects_and_links_from_other_lots_are_rejected(ins_api, world, cat):
    same_lot_defect = report(ins_api, world, cat)
    assert same_lot_defect.status_code == 201
    defect_ref = same_lot_defect.json()["reference"]

    duplicate = open_ncr(
        ins_api, world.lot, key="duplicate-defects", defectRefs=[defect_ref, defect_ref]
    )
    assert duplicate.status_code == 400
    assert "defectRefs" in duplicate.json()["errors"]

    other_lot = make_lot(
        world.site,
        code="LOT-OTHER",
        status="AWAITING",
        work_order=world.work_order,
        quantity=10,
    )
    foreign_lot_defect = report(ins_api, world, cat, lotCode=other_lot.code)
    assert foreign_lot_defect.status_code == 201
    wrong_defect = open_ncr(
        ins_api,
        world.lot,
        key="wrong-lot-defect",
        defectRefs=[foreign_lot_defect.json()["reference"]],
    )
    assert wrong_defect.status_code == 400
    assert "defectRefs" in wrong_defect.json()["errors"]

    other_inspection_ref = start(ins_api, world, lotCode=other_lot.code)
    other_inspection = Inspection.objects.get(reference=other_inspection_ref)
    assert other_inspection.lot_id == other_lot.pk
    wrong_inspection = open_ncr(
        ins_api,
        world.lot,
        key="wrong-lot-inspection",
        inspectionId=str(other_inspection.pk),
    )
    assert wrong_inspection.status_code == 400
    assert "inspectionId" in wrong_inspection.json()["errors"]


def test_wrong_role_is_forbidden_for_every_ncr_endpoint(api_as, world, users):
    opened = open_ncr(api_as(world.inspector), world.lot, key="wrong-role-base")
    reference = opened.json()["reference"]
    admin_api = api_as(users[Role.ADMINISTRATOR])

    responses = [
        admin_api.get("/api/v1/ncr"),
        admin_api.post(
            "/api/v1/ncr",
            payload(world.lot),
            format="json",
            HTTP_IDEMPOTENCY_KEY="wrong-role-open",
        ),
        admin_api.get(f"/api/v1/ncr/{reference}"),
        admin_api.post(
            f"/api/v1/ncr/{reference}/containment",
            {"description": "Contain", "expectedVersion": 1},
            format="json",
        ),
        admin_api.post(
            f"/api/v1/ncr/{reference}/disposition",
            {"disposition": "REWORK", "justification": "Review", "expectedVersion": 1},
            format="json",
        ),
        admin_api.post(f"/api/v1/ncr/{reference}/close", {"expectedVersion": 1}, format="json"),
    ]
    assert [response.status_code for response in responses] == [403] * len(responses)
    assert all(response.json()["code"] == "permission_denied" for response in responses)


def test_other_site_cannot_read_or_change_ncr(api_as, world, other_site):
    opened = open_ncr(api_as(world.inspector), world.lot, key="cross-site-base")
    reference = opened.json()["reference"]
    other_qm = make_user("OTHER-QM", Role.QUALITY_MANAGER, sites=[other_site])
    other_api = api_as(other_qm)

    responses = [
        other_api.get(f"/api/v1/ncr/{reference}"),
        other_api.post(
            f"/api/v1/ncr/{reference}/containment",
            {"description": "Contain", "expectedVersion": 1},
            format="json",
        ),
        other_api.post(
            f"/api/v1/ncr/{reference}/disposition",
            {"disposition": "REWORK", "justification": "Review", "expectedVersion": 1},
            format="json",
        ),
        other_api.post(f"/api/v1/ncr/{reference}/close", {"expectedVersion": 1}, format="json"),
    ]
    assert [response.status_code for response in responses] == [404] * len(responses)


def test_list_filters_and_list_detail_queries_do_not_grow_per_ncr(ins_api, qm_api, world, cat):
    first = open_ncr(ins_api, world.lot, key="list-first", title="Alpha item")
    other_lot = make_lot(
        world.site,
        code="LOT-LIST-OTHER",
        status="AWAITING",
        work_order=world.work_order,
        quantity=10,
    )
    second = open_ncr(ins_api, other_lot, key="list-second", title="Beta item")
    contained = contain(ins_api, second.json()["reference"], second.json()["version"])
    decided = disposition(qm_api, second.json()["reference"], contained.json()["version"], value="SCRAP")
    assert decided.status_code == 200

    def list_refs(**params):
        response = ins_api.get("/api/v1/ncr", params)
        assert response.status_code == 200, response.json()
        return {row["reference"] for row in response.json()["results"]}

    first_ref, second_ref = first.json()["reference"], second.json()["reference"]
    assert list_refs(status="OPEN") == {first_ref}
    assert list_refs(lotCode=other_lot.code) == {second_ref}
    assert list_refs(disposition="SCRAP") == {second_ref}
    assert list_refs(q="Beta") == {second_ref}
    assert list_refs(q=other_lot.code) == {second_ref}

    first_detail = ins_api.get(f"/api/v1/ncr/{first_ref}")
    assert first_detail.status_code == 200
    with CaptureQueriesContext(connection) as one_detail:
        one_detail_response = ins_api.get(f"/api/v1/ncr/{first_ref}")
    assert one_detail_response.status_code == 200
    one_detail_count = len(one_detail.captured_queries)
    assert one_detail_count > 0

    defects = [report(ins_api, world, cat, title=f"Linked defect {number}").json()["reference"] for number in (1, 2)]
    linked = open_ncr(
        ins_api,
        world.lot,
        key="list-linked",
        defectRefs=defects,
        title="Linked NCR",
    )
    assert linked.status_code == 201
    linked_ref = linked.json()["reference"]
    current = linked.json()["version"]
    current = contain(ins_api, linked_ref, current).json()["version"]
    contain(ins_api, linked_ref, current, "Second containment action")

    with CaptureQueriesContext(connection) as many_detail:
        response = ins_api.get(f"/api/v1/ncr/{linked_ref}")
    assert response.status_code == 200
    assert len(response.json()["defects"]) == 2
    assert len(response.json()["containmentActions"]) == 2
    assert len(many_detail.captured_queries) == one_detail_count

    with CaptureQueriesContext(connection) as few_list:
        few_list_response = ins_api.get("/api/v1/ncr")
    assert few_list_response.status_code == 200
    few_list_count = len(few_list.captured_queries)
    assert few_list_count > 0
    for index in range(3, 6):
        lot = make_lot(world.site, code=f"LOT-LIST-{index}", work_order=world.work_order)
        open_ncr(ins_api, lot, key=f"list-{index}")
    with CaptureQueriesContext(connection) as many_list:
        response = ins_api.get("/api/v1/ncr")
    assert response.status_code == 200
    assert len(many_list.captured_queries) == few_list_count
