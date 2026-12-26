"""F9 formulas on hand-built data, with the expected numbers written out; scoping, roles and contracts
of the metrics endpoints."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from django.utils import timezone

from apps.accounts.roles import Role
from apps.analytics.scope import window_for
from apps.core.models import Setting
from apps.defects.models import Defect
from apps.defects.tests.helpers import catalogue, report
from apps.inspections.models import Inspection, ResultCorrection
from apps.inspections.tests.helpers import PIN, build_world, put_result, start
from apps.lots.models import Lot
from tests.factories import make_lot, make_user

ALGIERS = ZoneInfo("Africa/Algiers")


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def cat(db):
    return catalogue()


@pytest.fixture
def ins_api(api_as, world):
    return api_as(world.inspector)


def min_units(n):
    Setting.objects.update_or_create(key="analytics.insufficient_data_min_units", defaults={"value": n})


def new_lot(world, code):
    return make_lot(world.site, code=code, status="AWAITING", work_order=world.work_order, quantity=10)


def run(api, world, lot, *, fail=(), corrected=(), sign=True):
    """One inspection on `lot`: units in `fail` FAIL, units in `corrected` FAIL first then corrected to PASS."""
    ref = start(api, world, lotCode=lot.code)
    n = Inspection.objects.get(reference=ref).sample_size
    for u in range(1, n + 1):
        value = 10.2 if (u in fail or u in corrected) else 10.0
        assert put_result(api, ref, u, world.variable, value=value).status_code == 200
        assert put_result(api, ref, u, world.attribute, attribute="PASS").status_code == 200
        if u in corrected:
            res = put_result(api, ref, u, world.variable, version=1, value=10.0, correctionReason="typo")
            assert res.status_code == 200, res.json()
    if sign:
        rec = api.get(f"/api/v1/inspections/{ref}/recommendation").json()
        version = api.get(f"/api/v1/inspections/{ref}").json()["version"]
        decision = "REJECTED" if rec["status"] == "REJECT" else "ACCEPTED"
        res = api.post(
            f"/api/v1/inspections/{ref}/sign",
            {"decision": decision, "pin": PIN, "expectedVersion": version},
            format="json",
        )
        assert res.status_code == 200, res.json()
    return ref, n


def kpis(api, **params):
    res = api.get("/api/v1/metrics/kpis", params)
    assert res.status_code == 200, res.json()
    return {k["id"]: k for k in res.json()["kpis"]}


class TestRatioKpis:
    def test_defect_rate_and_strict_fpy(self, ins_api, world):
        min_units(1)
        a, n = run(ins_api, world, world.lot)  # all pass
        b, _ = run(ins_api, world, new_lot(world, "LOT-B"), fail=[1], corrected=[2])
        run(ins_api, world, new_lot(world, "LOT-C"), fail=[1, 2], sign=False)  # unsigned: never counted
        k = kpis(ins_api)
        units = 2 * n
        assert k["defect_rate"]["sampleBase"] == units
        assert k["defect_rate"]["value"] == round(100 * 1 / units, 2)  # one nonconforming unit (B1)
        # strict FPY: B1 failed and B2 was corrected, so both are out
        assert k["first_pass_yield"]["value"] == round(100 * (units - 2) / units, 2)
        assert k["defect_rate"]["status"] == "OK" and k["defect_rate"]["definition"]["formulaConfirmed"] is False
        assert k["first_pass_yield"]["definition"]["formulaConfirmed"] is False
        # move A into the previous 7 days: current = B only, previous = A only
        Inspection.objects.filter(reference=a).update(signed_at=timezone.now() - timedelta(days=8))
        k = kpis(ins_api)
        assert k["defect_rate"]["value"] == round(100 / n, 2) and k["defect_rate"]["previous"] == 0.0
        assert k["defect_rate"]["delta"] == round(100 / n, 2)
        assert k["first_pass_yield"]["previous"] == 100.0
        drill = ins_api.get("/api/v1/metrics/kpis/defect_rate/records").json()
        assert [r["ref"] for r in drill["records"]] == [b] and drill["count"] == 1
        assert drill["records"][0]["title"] == f"LOT-B · 1 non conformes / {n} unités"

    def test_fpy_counts_a_recorded_fail_not_other_corrections(self, ins_api, world):
        """Decision 5 (24 Dec 2026): a unit loses first pass only if a FAIL was ever recorded for it."""
        min_units(1)

        def inspect(lot, first_entries):
            """Unit u's variable result is first entered as first_entries[u], then corrected to 10.01 (PASS)."""
            ref = start(ins_api, world, lotCode=lot.code)
            assert Inspection.objects.get(reference=ref).sample_size == len(first_entries)
            for u, first in enumerate(first_entries, start=1):
                assert put_result(ins_api, ref, u, world.attribute, attribute="PASS").status_code == 200
                assert put_result(ins_api, ref, u, world.variable, **first).status_code == 200
                res = put_result(ins_api, ref, u, world.variable, version=1, value=10.01, correctionReason="entry")
                assert res.status_code == 200, res.json()
            version = ins_api.get(f"/api/v1/inspections/{ref}").json()["version"]
            res = ins_api.post(
                f"/api/v1/inspections/{ref}/sign",
                {"decision": "ACCEPTED", "pin": PIN, "expectedVersion": version},
                format="json",
            )
            assert res.status_code == 200, res.json()
            return ref

        # A: unit 1 PASS corrected to another PASS value; unit 2 FAIL corrected to PASS
        a = inspect(world.lot, [{"value": 10.0}, {"value": 10.2}])
        # B: units 1 and 2 NOT_MEASURED, then measured PASS
        b = inspect(new_lot(world, "LOT-B"), [{"notMeasuredReason": "gauge unavailable"}] * 2)
        history = sorted(
            ResultCorrection.objects.values_list(
                "result__unit__inspection__reference",
                "result__unit__number",
                "previous_data__result",
                "next_data__result",
            )
        )
        assert history == [
            (a, 1, "PASS", "PASS"),
            (a, 2, "FAIL", "PASS"),
            (b, 1, "NOT_MEASURED", "PASS"),
            (b, 2, "NOT_MEASURED", "PASS"),
        ]
        k = kpis(ins_api)
        # only A's unit 2 is out: every final result is PASS, but a FAIL was recorded for it
        assert k["first_pass_yield"]["sampleBase"] == 4 and k["first_pass_yield"]["value"] == 75.0
        assert k["defect_rate"]["value"] == 0.0  # no unit is nonconforming in its final state
        drill = ins_api.get("/api/v1/metrics/kpis/first_pass_yield/records").json()
        titles = {r["ref"]: r["title"] for r in drill["records"]}
        assert titles == {
            a: f"{world.lot.code} · 1 du premier coup / 2 unités",
            b: "LOT-B · 2 du premier coup / 2 unités",
        }

    def test_insufficient_and_no_data(self, ins_api, world):
        k = kpis(ins_api)
        assert k["defect_rate"]["status"] == "NO_DATA" and k["defect_rate"]["value"] is None
        _, n = run(ins_api, world, world.lot)
        k = kpis(ins_api)  # default minimum: 30 units
        assert k["defect_rate"]["status"] == "INSUFFICIENT_DATA" and k["defect_rate"]["value"] is None
        assert k["defect_rate"]["sampleBase"] == n and k["first_pass_yield"]["status"] == "INSUFFICIENT_DATA"

    def test_previous_below_minimum_is_not_compared(self, ins_api, world):
        min_units(1)
        run(ins_api, world, world.lot)
        k = kpis(ins_api)
        assert k["defect_rate"]["previous"] is None and k["defect_rate"]["delta"] is None


class TestCountKpis:
    def test_features_not_built_are_never_zero(self, ins_api, world):
        k = kpis(ins_api)
        for kid in ("open_ncrs", "capa_on_time", "overdue_actions"):
            assert k[kid]["status"] == "NO_DATA" and k[kid]["value"] is None and k[kid]["previous"] is None
            assert k[kid]["definition"]["basis"].startswith("Disponible avec")
            drill = ins_api.get(f"/api/v1/metrics/kpis/{kid}/records").json()
            assert drill["count"] == 0 and drill["records"] == []
        capa = ins_api.get("/api/v1/metrics/capa-status").json()
        assert capa == {"status": "NO_DATA", "open": None, "dueSoon": None, "overdue": None, "completedOnTime": None}

    def test_inspections_today_and_held_lots(self, ins_api, world):
        run(ins_api, world, world.lot, fail=[1])  # rejected: holds LOT-24-1188
        run(ins_api, world, new_lot(world, "LOT-B"), sign=False)
        k = kpis(ins_api)
        assert k["inspections_today"]["value"] == 2
        assert k["inspections_today"]["breakdown"] == {"completed": 1, "inProgress": 1, "planned": 0}
        assert k["held_lots"]["value"] == 1 and k["held_lots"]["breakdown"] == {"oldestHours": 0}
        for kid in ("inspections_today", "held_lots"):
            drill = ins_api.get(f"/api/v1/metrics/kpis/{kid}/records").json()
            assert drill["count"] == k[kid]["value"] == len(drill["records"])
        lot_row = ins_api.get("/api/v1/metrics/kpis/held_lots/records").json()["records"][0]
        assert lot_row["ref"] == "LOT-24-1188" and lot_row["statusTone"] == "bad" and lot_row["linkable"] is True
        Lot.objects.filter(code="LOT-24-1188").update(status="RELEASED", current_hold=None)
        assert kpis(ins_api)["held_lots"]["value"] == 0

    def test_unknown_kpi(self, ins_api, world):
        assert ins_api.get("/api/v1/metrics/kpis/ppm/records").status_code == 404


class TestPareto:
    def test_counts_defect_records_by_category(self, ins_api, api_as, world, cat):
        for _ in range(3):
            report(ins_api, world, cat, code="SCR-01")  # SURF
        report(ins_api, world, cat, code="DIM-01")  # DIM
        rejected = report(ins_api, world, cat, code="DIM-01").json()["reference"]
        reclassified = report(ins_api, world, cat, code="SCR-01").json()["reference"]
        qm = api_as(world.qm)
        v = qm.get(f"/api/v1/defects/{rejected}").json()["version"]
        qm.post(f"/api/v1/defects/{rejected}/reject", {"reason": "dup", "expectedVersion": v}, format="json")
        v = qm.get(f"/api/v1/defects/{reclassified}").json()["version"]
        res = qm.post(
            f"/api/v1/defects/{reclassified}/triage",
            {
                "categoryId": str(cat["other"].pk),
                "severity": "MINOR",
                "processAreaId": str(world.line.pk),
                "recurrence": "NONE",
                "note": "",
                "expectedVersion": v,
            },
            format="json",
        )
        assert res.status_code == 200, res.json()
        body = ins_api.get("/api/v1/metrics/defect-pareto").json()
        assert body["status"] == "OK" and body["total"] == 5 and body["referenceLine"] is None
        assert [(c["label"], c["count"], c["share"], c["cumulative"]) for c in body["categories"]] == [
            ("Surface", 3, 60.0, 60.0),
            ("Dimension", 1, 20.0, 80.0),
            ("Autre", 1, 20.0, 100.0),  # the 'other' category goes last
        ]
        Defect.objects.update(detected_at=timezone.now() - timedelta(days=10))
        assert ins_api.get("/api/v1/metrics/defect-pareto").json()["status"] == "NO_DATA"
        assert ins_api.get("/api/v1/metrics/defect-pareto", {"period": "30d"}).json()["total"] == 5


class TestTrend:
    def test_daily_buckets_and_previous_series(self, ins_api, world, cat):
        assert ins_api.get("/api/v1/metrics/defect-trend").json() == {
            "status": "NO_DATA",
            "granularity": "day",
            "points": [],
        }
        report(ins_api, world, cat)
        old = report(ins_api, world, cat).json()["reference"]
        Defect.objects.filter(reference=old).update(detected_at=timezone.now() - timedelta(days=30))
        body = ins_api.get("/api/v1/metrics/defect-trend", {"granularity": "day"}).json()
        assert body["status"] == "OK" and len(body["points"]) == 30
        last = body["points"][-1]
        assert last["defects"] == 1 and last["previousDefects"] == 1 and last["defectRate"] is None
        assert sum(p["defects"] for p in body["points"]) == 1
        start = datetime.fromisoformat(last["bucketStart"]).astimezone(ALGIERS)
        assert (start.hour, start.minute) == (0, 0)
        assert len(ins_api.get("/api/v1/metrics/defect-trend", {"granularity": "week"}).json()["points"]) == 12
        months = ins_api.get("/api/v1/metrics/defect-trend", {"granularity": "month"}).json()["points"]
        assert len(months) == 12 and all(
            datetime.fromisoformat(p["bucketStart"]).astimezone(ALGIERS).day == 1 for p in months
        )
        assert ins_api.get("/api/v1/metrics/defect-trend", {"granularity": "year"}).status_code == 400

    def test_rate_per_bucket(self, ins_api, world):
        _, n = run(ins_api, world, world.lot, fail=[1])
        last = ins_api.get("/api/v1/metrics/defect-trend").json()["points"][-1]
        assert last["defectRate"] == round(100 / n, 2)


class TestRecurring:
    def test_spec_rule(self, ins_api, api_as, world, cat):
        refs = [report(ins_api, world, cat).json()["reference"] for _ in range(2)]
        assert ins_api.get("/api/v1/metrics/recurring-defects").json()["items"] == []
        refs.append(report(ins_api, world, cat).json()["reference"])
        body = ins_api.get("/api/v1/metrics/recurring-defects").json()
        assert body["threshold"] == 3 and body["windowDays"] == 30
        assert [(i["code"], i["station"], i["count"]) for i in body["items"]] == [("SCR-01", "ST-07", 3)]
        assert body["items"][0]["defects"] == refs
        qm = api_as(world.qm)
        v = qm.get(f"/api/v1/defects/{refs[0]}").json()["version"]
        qm.post(f"/api/v1/defects/{refs[0]}/reject", {"reason": "dup", "expectedVersion": v}, format="json")
        assert ins_api.get("/api/v1/metrics/recurring-defects").json()["items"] == []


class TestScopeAndRoles:
    def test_other_site_and_filters(self, ins_api, api_as, world, cat, other_site):
        report(ins_api, world, cat)
        stranger = make_user("QI-999", Role.QUALITY_INSPECTOR, sites=[other_site])
        assert api_as(stranger).get("/api/v1/metrics/defect-pareto").json()["total"] == 0
        assert ins_api.get("/api/v1/metrics/defect-pareto", {"site": str(other_site.pk)}).json()["total"] == 0
        assert (
            ins_api.get("/api/v1/metrics/defect-pareto", {"site": str(world.site.pk), "line": "all"}).json()["total"]
            == 1
        )
        assert ins_api.get("/api/v1/metrics/defect-pareto", {"product": "NOPE"}).json()["total"] == 0
        assert ins_api.get("/api/v1/metrics/defect-pareto", {"shift": str(world.shift.pk)}).json()["total"] == 1
        res = ins_api.get("/api/v1/metrics/kpis", {"line": "L1", "period": "week"})
        assert res.status_code == 400 and res.json()["errors"] == {"line": ["invalid"], "period": ["invalid_choice"]}

    def test_activity_follows_the_selected_site(self, ins_api, api_as, world, cat, other_site):
        """Recent activity: the site filter narrows it, and nothing outside the user's sites is ever listed."""
        from apps.audit.models import AuditEvent

        report(ins_api, world, cat)  # a defect at the world site
        AuditEvent.objects.create(
            site=other_site,
            action="EVIDENCE_ADDED",
            entity_type="defects.defect",
            entity_id="x",
            entity_ref="DEF-OTHER",
        )
        both = api_as(make_user("QM-998", Role.QUALITY_MANAGER, sites=[world.site, other_site]))
        refs = lambda api, **p: {a["ref"] for a in api.get("/api/v1/metrics/activity", p).json()}  # noqa: E731
        here = refs(both, site=str(world.site.pk))
        assert here and "DEF-OTHER" not in here
        assert refs(both, site=str(other_site.pk)) == {"DEF-OTHER"}
        assert refs(both) == here | {"DEF-OTHER"}  # no site: every assigned site
        assert "DEF-OTHER" not in refs(ins_api)  # single-site user
        assert refs(ins_api, site=str(other_site.pk)) == set()  # a site outside the user's sites gives nothing
        assert ins_api.get("/api/v1/metrics/activity", {"site": "nope"}).status_code == 400

    def test_action_owner_sees_no_data(self, api_as, world, cat, ins_api):
        report(ins_api, world, cat)
        ao = api_as(world.users[Role.ACTION_OWNER])
        assert all(k["status"] == "NO_DATA" for k in kpis(ao).values())
        assert ao.get("/api/v1/metrics/defect-pareto").json()["status"] == "NO_DATA"
        assert ao.get("/api/v1/metrics/activity").json() == []
        assert ao.get("/api/v1/metrics/attention").json() == {"heldLots": [], "criticalDefects": []}

    @pytest.mark.parametrize(
        "role", [Role.ADMINISTRATOR, Role.AUDITOR, Role.PRODUCTION_SUPERVISOR, Role.QUALITY_MANAGER]
    )
    def test_dashboard_roles(self, api_as, world, role):
        assert api_as(world.users[role]).get("/api/v1/metrics/kpis").status_code == 200

    def test_admin_records_are_not_linkable(self, ins_api, api_as, world):
        min_units(1)
        run(ins_api, world, world.lot)
        admin = api_as(world.users[Role.ADMINISTRATOR])
        rows = admin.get("/api/v1/metrics/kpis/defect_rate/records").json()["records"]
        assert rows and all(r["linkable"] is False for r in rows)

    def test_anonymous(self, api, world):
        assert api.get("/api/v1/metrics/kpis").status_code in (401, 403)


class TestPanels:
    def test_attention_recent_activity(self, ins_api, world, cat, other_site):
        report(ins_api, world, cat, severity="CRITICAL", code="CRK-01")  # holds LOT-24-1188
        run(ins_api, world, new_lot(world, "LOT-B"))
        att = ins_api.get("/api/v1/metrics/attention").json()
        assert [h["code"] for h in att["heldLots"]] == ["LOT-24-1188"]
        assert att["heldLots"][0]["reason"].startswith("Défaut critique DEF-")
        assert [d["lotCode"] for d in att["criticalDefects"]] == ["LOT-24-1188"]
        recent = ins_api.get("/api/v1/metrics/recent-inspections").json()
        assert recent[0]["lotCode"] == "LOT-B" and recent[0]["outcome"] == "ACCEPTED" and recent[0]["line"] == "L1"
        kinds = [a["kind"] for a in ins_api.get("/api/v1/metrics/activity").json()]
        assert {"hold", "accepted", "defect", "plan"} <= set(kinds)
        en = ins_api.get("/api/v1/metrics/activity", HTTP_ACCEPT_LANGUAGE="en").json()
        assert any(
            a["text"].endswith("placed on hold · Critical defect " + a["text"].split()[-1])
            for a in en
            if a["kind"] == "hold"
        )

    def test_filter_options(self, ins_api, world):
        body = ins_api.get("/api/v1/metrics/filter-options").json()
        assert body["defaultSite"] == str(world.site.pk)
        assert [s["id"] for s in body["sites"]] == [str(world.site.pk)]
        assert {"id": "DS-20", "name": "Arbre DS-20"} in body["products"]
        assert [x["id"] for x in body["lines"]] == [str(world.line.pk)]


class TestWindows:
    def test_algiers_day_boundaries(self):
        now = datetime(2026, 12, 20, 0, 30, tzinfo=ALGIERS)  # 23:30 UTC on the 19th
        today = window_for("today", now)
        assert today.start == datetime(2026, 12, 20, 0, 0, tzinfo=ALGIERS) and today.end == now
        y = window_for("yesterday", now)
        assert y.start == datetime(2026, 12, 19, tzinfo=ALGIERS) and y.end == datetime(2026, 12, 20, tzinfo=ALGIERS)
        assert y.previous().start == datetime(2026, 12, 18, tzinfo=ALGIERS)
        m = window_for("month", now)
        assert m.start == datetime(2026, 12, 1, tzinfo=ALGIERS)
        w = window_for("7d", now)
        assert w.end - w.start == timedelta(days=7) and w.previous().end == w.start
