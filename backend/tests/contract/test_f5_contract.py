"""F5 responses checked against the frontend's own TypeScript interfaces.

tests/contract/frontend_types/ holds byte-for-byte copies of src/features/defects/types.ts and
src/types/domain.ts (plus the F4 copies, which defects.ts imports from). test_copies_match_frontend fails
as soon as the frontend changes them, so the copies (and this backend) are reviewed again.
"""

from pathlib import Path

import pytest

from apps.defects.tests.helpers import catalogue, report, upload
from apps.inspections.tests.helpers import build_world, put_result, start
from tests.contract.frontend import FRONTEND, content, require_frontend
from tests.contract.ts_interfaces import check, parse_interfaces

HERE = Path(__file__).parent / "frontend_types"
COPIES = {
    "defects.ts": "src/features/defects/types.ts",
    "domain.ts": "src/types/domain.ts",
}
SOURCES = ["api.ts", "domain.ts", "inspections.ts", "lots.ts", "defects.ts"]

INTERFACES = parse_interfaces("".join((HERE / name).read_text(encoding="utf-8") for name in SOURCES))


def ok(value, type_name):
    errors = check(value, ("ref", type_name, []), INTERFACES)
    assert errors == [], "\n".join(errors)


# --- NF5 Stage 2a fields (decision 36) ------------------------------------------------------------------------
# Since Stage 2b the frontend types carry `sites`, `siteId`, `startsAt`/`endsAt`, `ShiftAtTime.siteId/candidates`
# and `CreateDefectPayload.shiftOrigin`, so the strict comparison covers them with no exception. The helpers below
# add the value rules a TypeScript type cannot express (UUIDs, HH:MM, sites that exist, the candidates rule).


def _uuid_str(value) -> bool:
    import uuid

    try:
        return isinstance(value, str) and str(uuid.UUID(value)) == value
    except ValueError:
        return False


def _hhmm(value) -> bool:
    import re

    return isinstance(value, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value) is not None


def ok_catalogue(body):
    """Strict check against DefectCatalogue, then the decision 36 value rules."""
    ok(body, "DefectCatalogue")
    site_ids = {x["id"] for x in body["sites"]}
    assert all(_uuid_str(x) for x in site_ids)
    assert all(row["siteId"] in site_ids for row in body["lines"])
    for row in body["shifts"]:
        assert row["siteId"] in site_ids
        assert _hhmm(row["startsAt"]) and _hhmm(row["endsAt"])


def ok_shift_at(body):
    """Strict check against ShiftAtTime, then the decision 35/36 rule: shiftId only when exactly one candidate."""
    ok(body, "ShiftAtTime")
    assert _uuid_str(body["siteId"]) and all(_uuid_str(x) for x in body["candidates"])
    assert (body["shiftId"] is None) == (len(body["candidates"]) != 1)
    assert body["shiftId"] is None or body["shiftId"] == body["candidates"][0]


def test_copies_match_frontend():
    require_frontend()
    for copy, original in COPIES.items():
        assert content(HERE / copy) == content(FRONTEND / original), f"{original} changed"


@pytest.fixture
def flow(site, users, api_as):
    """A routine defect with a photo, a classified one, a rejected one and one raised from an inspection."""
    w = build_world(site, users)
    cat = catalogue()
    w.variable.default_defect_code = cat["oversize"]
    w.variable.save()
    api = api_as(w.inspector)
    qm = api_as(w.qm)
    created = report(api, w, cat, attachmentIds=[upload(api)])
    assert created.status_code == 201, created.json()
    routine = created.json()
    classified = report(api, w, cat, severity="CRITICAL", code=cat["crack"].code).json()["reference"]
    rejected = report(api, w, cat).json()["reference"]
    for ref, path, body in (
        (
            classified,
            "triage",
            {
                "categoryId": str(cat["surf"].pk),
                "severity": "CRITICAL",
                "processAreaId": str(w.line.pk),
                "recurrence": "CONFIRMED",
                "note": "seen before",
            },
        ),
        (rejected, "reject", {"reason": "duplicate"}),
    ):
        version = qm.get(f"/api/v1/defects/{ref}").json()["version"]
        res = qm.post(f"/api/v1/defects/{ref}/{path}", {**body, "expectedVersion": version}, format="json")
        assert res.status_code == 200, res.json()
        ok(res.json(), "DefectDetail")
    return api, qm, w, cat, routine, classified, rejected


def test_create_result(flow):
    _api, _qm, _w, _cat, routine, *_ = flow
    ok(routine, "CreateDefectResult")


def test_inbox_and_details(flow):
    api, qm, w, cat, routine, classified, rejected = flow
    for client in (api, qm):
        body = client.get("/api/v1/defects", {"preset": "all"}).json()
        ok(body, "DefectListResponse")
        assert body["count"] == 3
    for ref in (routine["reference"], classified, rejected):
        ok(qm.get(f"/api/v1/defects/{ref}").json(), "DefectDetail")
    detail = qm.get(f"/api/v1/defects/{classified}").json()
    assert detail["related"]["defects"], "the other defects of the lot are listed"
    assert detail["lot"]["held"] is True


def test_from_inspection(site, users, api_as):
    w = build_world(site, users)
    cat = catalogue()
    w.variable.default_defect_code = cat["oversize"]
    w.variable.save()
    api = api_as(w.inspector)
    ins = start(api, w)
    put_result(api, ins, 1, w.variable, value=10.2)  # FAIL
    ctx = api.get(
        "/api/v1/defects/inspection-context", {"inspection": ins, "unit": 1, "characteristic": str(w.variable.pk)}
    ).json()
    ok(ctx, "DefectInspectionContext")
    res = report(
        api,
        w,
        cat,
        source="INSPECTION",
        inspectionId=ins,
        unit=1,
        characteristicId=str(w.variable.pk),
        lotCode=None,
        code=ctx["proposedCode"],
    )
    assert res.status_code == 201, res.json()
    ok(api.get(f"/api/v1/defects/{res.json()['reference']}").json(), "DefectDetail")


def test_catalogue_and_evidence(flow):
    api, qm, w, cat, routine, *_ = flow
    ok_catalogue(api.get("/api/v1/defects/catalogue").json())
    for at in ("2026-12-22T10:00:00+01:00", "2026-12-22T23:59:30+01:00"):  # decision 35: a shift, then none
        ok_shift_at(api.get("/api/v1/defects/shift-at", {"line": str(w.line.pk), "at": at}).json())
        ok_shift_at(api.get("/api/v1/defects/shift-at", {"site": str(w.site.pk), "at": at}).json())
    res = api.post(
        f"/api/v1/defects/{routine['reference']}/attachments", {"attachmentIds": [upload(api)]}, format="json"
    )
    assert res.status_code == 200, res.json()
    body = res.json()
    ok(body, "DefectDetail")
    for row in body["evidence"]:
        ok(row, "Attachment")


def test_export_shape(flow):
    _api, qm, *_ = flow
    body = qm.get("/api/v1/defects/export", {"preset": "all"}).json()
    assert set(body) == {"filename", "content"}  # inline type in defectService.exportCsv


def test_shift_origin_values_match_the_backend():
    """The frontend's ShiftOrigin values are exactly the ones report_defect accepts (decision 36)."""
    from apps.defects.services import SHIFT_ORIGINS

    assert INTERFACES.aliases["ShiftOrigin"] == ("lit", set(SHIFT_ORIGINS))


def test_request_payloads_match_the_interfaces():
    """The fields the views read are exactly those of the frontend payload interfaces (`shiftOrigin` included since
    Stage 2b, optional)."""
    assert INTERFACES["CreateDefectPayload"].fields["shiftOrigin"][0] is True, "shiftOrigin is optional"
    assert set(INTERFACES["CreateDefectPayload"].fields) == {
        "shiftOrigin",
        "source",
        "inspectionId",
        "unit",
        "characteristicId",
        "lotCode",
        "lineId",
        "station",
        "shiftId",
        "detectedAt",
        "code",
        "title",
        "description",
        "suggestedCategoryId",
        "severity",
        "quantity",
        "locationZoneId",
        "attachmentIds",
    }
    assert set(INTERFACES["TriagePayload"].fields) == {
        "categoryId",
        "severity",
        "processAreaId",
        "recurrence",
        "note",
        "expectedVersion",
    }
