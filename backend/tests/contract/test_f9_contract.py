"""F9 responses checked against src/features/dashboard/types.ts (byte-for-byte copy in frontend_types/)."""

from pathlib import Path

import pytest

from apps.accounts.roles import Role
from apps.analytics.tests.test_metrics import min_units, new_lot, run
from apps.defects.tests.helpers import catalogue, report
from apps.inspections.tests.helpers import build_world
from tests.contract.frontend import FRONTEND, content, require_frontend
from tests.contract.ts_interfaces import check, parse_interfaces

HERE = Path(__file__).parent / "frontend_types"
COPIES = {"dashboard.ts": "src/features/dashboard/types.ts"}
INTERFACES = parse_interfaces("".join((HERE / n).read_text(encoding="utf-8") for n in ("api.ts", "dashboard.ts")))
KPIS = [
    "defect_rate",
    "first_pass_yield",
    "open_ncrs",
    "capa_on_time",
    "inspections_today",
    "held_lots",
    "overdue_actions",
]


def ok(value, type_name):
    errors = check(value, ("ref", type_name, []), INTERFACES)
    assert errors == [], "\n".join(errors)


def ok_list(values, type_name):
    assert isinstance(values, list)
    for v in values:
        ok(v, type_name)


def test_copies_match_frontend():
    require_frontend()
    for copy, original in COPIES.items():
        assert content(HERE / copy) == content(FRONTEND / original), f"{original} changed"


def test_kpi_ids_match_the_frontend():
    src = (HERE / "dashboard.ts").read_text(encoding="utf-8")
    for kid in KPIS:
        assert f"'{kid}'" in src


@pytest.fixture(params=["empty", "data"])
def dash(request, site, users, api_as):
    w = build_world(site, users)
    api = api_as(w.inspector)
    if request.param == "data":
        min_units(1)
        cat = catalogue()
        run(api, w, w.lot, fail=[1], corrected=[2])
        run(api, w, new_lot(w, "LOT-B"), sign=False)
        for _ in range(3):
            report(api, w, cat, lotCode="LOT-B")
        report(api, w, cat, lotCode="LOT-B", severity="CRITICAL", code="CRK-01")
    return api


def test_dashboard_endpoints(dash):
    api = dash
    ok(api.get("/api/v1/metrics/filter-options").json(), "FilterOptions")
    for period in ("today", "yesterday", "7d", "30d", "month"):
        body = api.get("/api/v1/metrics/kpis", {"period": period}).json()
        ok(body, "KpiResponse")
        assert [k["id"] for k in body["kpis"]] == KPIS
    ok(api.get("/api/v1/metrics/defect-pareto").json(), "ParetoResponse")
    for g in ("day", "week", "month"):
        ok(api.get("/api/v1/metrics/defect-trend", {"granularity": g}).json(), "TrendResponse")
    ok(api.get("/api/v1/metrics/attention").json(), "AttentionResponse")
    capa = api.get("/api/v1/metrics/capa-status").json()
    ok(capa, "CapaStatusResponse")  # the union: NO_DATA with four null counts (CAPA arrives with F7)
    assert (
        capa["status"] == "NO_DATA"
        and [capa[k] for k in ("open", "dueSoon", "overdue", "completedOnTime")] == [None] * 4
    )
    ok_list(api.get("/api/v1/metrics/recent-inspections").json(), "RecentInspection")
    ok_list(api.get("/api/v1/metrics/activity").json(), "ActivityItem")
    for kid in KPIS:
        ok(api.get(f"/api/v1/metrics/kpis/{kid}/records").json(), "DrilldownResponse")


def test_activity_kinds_are_known(dash):
    api = dash
    kinds = {"hold", "accepted", "evidence", "disposition", "plan", "defect"}
    assert {a["kind"] for a in api.get("/api/v1/metrics/activity").json()} <= kinds


def test_breakdown_keys_are_known(dash):
    api = dash
    allowed = {"critical", "completed", "inProgress", "planned", "oldestHours", "overdueVsPrevious"}
    for k in api.get("/api/v1/metrics/kpis").json()["kpis"]:
        assert set(k.get("breakdown", {})) <= allowed


def test_action_owner_shapes(site, users, api_as):
    build_world(site, users)
    ao = api_as(users[Role.ACTION_OWNER])
    ok(ao.get("/api/v1/metrics/kpis").json(), "KpiResponse")
    ok(ao.get("/api/v1/metrics/kpis/held_lots/records").json(), "DrilldownResponse")
