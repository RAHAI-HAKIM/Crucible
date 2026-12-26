"""F9 formulas. Every number comes from recorded rows; nothing is estimated or filled in.

Defect rate and first-pass yield use signed inspections only, dated by their signature time (proposal
13.5), so a half-finished inspection never moves a KPI. Defect counts use defect records by detection time,
rejected defects excluded.
"""

from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Count, Exists, OuterRef, Q
from django.utils import timezone

from apps.core.settings_registry import get_setting
from apps.defects.models import Defect, DefectStatus
from apps.inspections.models import (
    Inspection,
    InspectionStatus,
    InspectionTask,
    InspectionUnit,
    Result,
    ResultCorrection,
)
from apps.lots.models import Lot, LotStatus

from .scope import Scope, Window, local_midnight

KPI_IDS = (
    "defect_rate",
    "first_pass_yield",
    "open_ncrs",
    "capa_on_time",
    "inspections_today",
    "held_lots",
    "overdue_actions",
)
# KPIs whose records do not exist before F6 / F7 (decision 7): never a zero, always NO_DATA.
NOT_BUILT = {"open_ncrs": "F6", "capa_on_time": "F7", "overdue_actions": "F7"}


def pct(part: int, whole: int) -> float | None:
    if not whole:
        return None
    return float((Decimal(part) * 100 / Decimal(whole)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def min_units() -> int:
    return int(get_setting("analytics.insufficient_data_min_units"))


# -- inspections ------------------------------------------------------------------------------
def signed_inspections(scope: Scope, window: Window):
    qs = Inspection.objects.filter(
        status=InspectionStatus.COMPLETED, signed_at__gte=window.start, signed_at__lt=window.end
    )
    return scope.inspections(qs)


def unit_rows(inspections):
    """Units of these inspections that have results, each flagged nonconforming and first-pass."""
    results = Result.objects.filter(unit=OuterRef("pk"))
    return (
        InspectionUnit.objects.filter(inspection__in=inspections)
        .annotate(
            has_result=Exists(results),
            has_fail=Exists(results.filter(result="FAIL")),
            has_not_pass=Exists(results.exclude(result="PASS")),
            # a FAIL ever recorded for the unit, including one later corrected (decision 5)
            failed_before=Exists(
                ResultCorrection.objects.filter(result__unit=OuterRef("pk"), previous_data__result="FAIL")
            ),
        )
        .filter(has_result=True)
    )


def unit_counts(inspections) -> dict:
    rows = unit_rows(inspections)
    return {
        "inspected": rows.count(),
        "nonconforming": rows.filter(has_fail=True).count(),
        # FPY (decision 5): every result PASS and no FAIL ever recorded; other corrections do not count
        "first_pass": rows.filter(has_not_pass=False, failed_before=False).count(),
    }


def per_inspection_counts(inspections) -> dict:
    """inspection id -> (inspected, nonconforming, first_pass), for the drill-down rows."""
    out = {}
    rows = unit_rows(inspections).values("inspection_id", "has_fail", "has_not_pass", "failed_before")
    for r in rows:
        n, nc, fp = out.get(r["inspection_id"], (0, 0, 0))
        out[r["inspection_id"]] = (
            n + 1,
            nc + (1 if r["has_fail"] else 0),
            fp + (1 if not r["has_not_pass"] and not r["failed_before"] else 0),
        )
    return out


# -- KPI values ---------------------------------------------------------------------------------
def _base(kpi_id, unit, improvement, basis, endpoint=None):
    return {
        "id": kpi_id,
        "status": "NO_DATA",
        "value": None,
        "previous": None,
        "delta": None,
        "unit": unit,
        "improvement": improvement,
        "definition": {
            "endpoint": endpoint or f"/metrics/kpis/{kpi_id}/records",
            "formula_confirmed": False,
            "basis": basis,
        },
        "sample_base": None,
    }


def _ratio_kpi(kpi_id, improvement, basis, scope, window, part_key):
    k = _base(kpi_id, "percent", improvement, basis)
    if scope.own_only:
        return k
    now = unit_counts(signed_inspections(scope, window))
    before = unit_counts(signed_inspections(scope, window.previous()))
    k["sample_base"] = now["inspected"]
    floor = min_units()
    if now["inspected"] == 0:
        return k
    if now["inspected"] < floor:
        k["status"] = "INSUFFICIENT_DATA"
        return k
    k["status"] = "OK"
    k["value"] = pct(now[part_key], now["inspected"])
    if before["inspected"] >= floor:
        k["previous"] = pct(before[part_key], before["inspected"])
        k["delta"] = round(k["value"] - k["previous"], 2)
    return k


def kpi(kpi_id: str, scope: Scope, window: Window, texts: dict, now=None) -> dict:
    now = now or timezone.now()
    if kpi_id == "defect_rate":
        return _ratio_kpi(kpi_id, "down", texts["basis_defect_rate"], scope, window, "nonconforming")
    if kpi_id == "first_pass_yield":
        return _ratio_kpi(kpi_id, "up", texts["basis_fpy"], scope, window, "first_pass")
    if kpi_id in NOT_BUILT:
        unit = "percent" if kpi_id == "capa_on_time" else "count"
        improvement = "up" if kpi_id == "capa_on_time" else "down"
        return _base(kpi_id, unit, improvement, texts[f"basis_{NOT_BUILT[kpi_id].lower()}"])
    if kpi_id == "inspections_today":
        k = _base(kpi_id, "count", None, texts["basis_today"])
        if scope.own_only:
            return k
        start = local_midnight(now)
        today = scope.inspections(Inspection.objects.filter(started_at__gte=start, started_at__lte=now))
        counts = today.aggregate(
            total=Count("id"),
            completed=Count("id", filter=Q(status=InspectionStatus.COMPLETED)),
            in_progress=Count("id", filter=Q(status=InspectionStatus.IN_PROGRESS)),
        )
        planned = (
            scope.tasks(InspectionTask.objects.filter(due_at__gte=start, due_at__lt=start + timedelta(days=1)))
            .filter(inspection__isnull=True)
            .exclude(status__in=["CANCELLED", "COMPLETED"])
            .count()
        )
        k.update(status="OK", value=counts["total"])
        k["breakdown"] = {"completed": counts["completed"], "in_progress": counts["in_progress"], "planned": planned}
        return k
    if kpi_id == "held_lots":
        k = _base(kpi_id, "count", "down", texts["basis_held"])
        if scope.own_only:
            return k
        held = held_lots(scope)
        k.update(status="OK", value=held.count())
        oldest = held.order_by("current_hold__occurred_at").values_list("current_hold__occurred_at", flat=True).first()
        k["breakdown"] = {"oldest_hours": int((now - oldest).total_seconds() // 3600)} if oldest else {}
        return k
    raise KeyError(kpi_id)


def held_lots(scope: Scope):
    return scope.lots(Lot.objects.filter(status=LotStatus.HELD)).select_related(
        "product", "line", "work_order__line", "current_hold"
    )


# -- defects --------------------------------------------------------------------------------------
def counted_defects(scope: Scope):
    return scope.defects(Defect.objects.exclude(status=DefectStatus.REJECTED))


def pareto(scope: Scope, window: Window) -> dict:
    """Decision 13: by defect category, counting defect records. The category is the QM's triage category
    when classified, otherwise the catalogue category of the defect code. 'Other' categories go last."""
    ref_line = get_setting("analytics.pareto_reference_line")
    empty = {"status": "NO_DATA", "total": 0, "categories": [], "reference_line": ref_line}
    if scope.own_only:
        return empty
    rows = {}
    qs = counted_defects(scope).filter(detected_at__gte=window.start, detected_at__lt=window.end)
    for d in qs.select_related("category", "defect_code__category"):
        cat = d.category if d.category_id else d.defect_code.category
        entry = rows.setdefault(cat.pk, [cat, 0])
        entry[1] += 1
    total = sum(n for _c, n in rows.values())
    if not total:
        return empty
    ordered = sorted(rows.values(), key=lambda e: (bool(getattr(e[0], "is_other", False)), -e[1], e[0].code))
    out, cum = [], 0
    for cat, n in ordered:
        cum += n
        out.append(
            {
                "id": str(cat.pk),
                "label": cat.name,
                "count": n,
                "share": round(n * 100 / total, 1),
                "cumulative": round(cum * 100 / total, 1),
            }
        )
    return {"status": "OK", "total": total, "categories": out, "reference_line": ref_line}


BUCKETS = {"day": 30, "week": 12, "month": 12}


def _bucket_starts(granularity: str, now) -> list:
    today = local_midnight(now)
    n = BUCKETS[granularity]
    if granularity == "day":
        return [today - timedelta(days=i) for i in range(n - 1, -1, -1)]
    if granularity == "week":
        monday = today - timedelta(days=today.weekday())
        return [monday - timedelta(weeks=i) for i in range(n - 1, -1, -1)]
    first = today.replace(day=1)
    out = [first]
    for _ in range(n - 1):
        prev = local_midnight((out[0] - timedelta(days=1)).replace(day=1))
        out.insert(0, prev)
    return out


def _next(start, granularity):
    if granularity == "day":
        return local_midnight(start + timedelta(days=1, hours=12))
    if granularity == "week":
        return local_midnight(start + timedelta(days=7, hours=12))
    return local_midnight((start + timedelta(days=32)).replace(day=1))


def trend(scope: Scope, granularity: str, now=None) -> dict:
    """Defects per bucket over the last 30 days, 12 weeks or 12 months (the dashboard period does not
    apply). previousDefects: the same bucket one series earlier. defectRate: nonconforming ÷ inspected
    units of the bucket's signed inspections, null when none was signed in it."""
    now = now or timezone.now()
    empty = {"status": "NO_DATA", "granularity": granularity, "points": []}
    if scope.own_only:
        return empty
    starts = _bucket_starts(granularity, now)
    edges = [*starts, _next(starts[-1], granularity)]
    span_start = starts[0]
    shift = edges[-1] - span_start
    defects = list(
        counted_defects(scope)
        .filter(detected_at__gte=span_start - shift, detected_at__lt=edges[-1])
        .values_list("detected_at", flat=True)
    )
    points, any_data = [], False
    for i, start in enumerate(starts):
        end = edges[i + 1]
        n = sum(1 for t in defects if start <= t < end)
        prev_start, prev_end = start - shift, end - shift
        prev = sum(1 for t in defects if prev_start <= t < prev_end)
        units = unit_counts(signed_inspections(scope, Window(start, end)))
        any_data = any_data or n > 0 or units["inspected"] > 0
        points.append(
            {
                "bucket_start": start.isoformat(),
                "defects": n,
                "previous_defects": prev,
                "defect_rate": pct(units["nonconforming"], units["inspected"]),
            }
        )
    if not any_data:
        return empty
    return {"status": "OK", "granularity": granularity, "points": points}


def recurring(scope: Scope, now=None) -> dict:
    """Spec F9: any defect code at the same station at least `threshold` times in `window` days, counted
    over the window that ends now. Rejected defects do not count."""
    now = now or timezone.now()
    threshold = int(get_setting("defects.recurrence_threshold"))
    days = int(get_setting("defects.recurrence_window_days"))
    since = now - timedelta(days=days)
    base = {"threshold": threshold, "window_days": days, "from": since.isoformat(), "to": now.isoformat()}
    if scope.own_only:
        return {**base, "status": "NO_DATA", "items": []}
    qs = counted_defects(scope).filter(detected_at__gte=since, detected_at__lte=now)
    groups = qs.values("defect_code_id", "station_id").annotate(n=Count("id")).filter(n__gte=threshold).order_by("-n")
    items = []
    for g in groups:
        rows = list(
            qs.filter(defect_code_id=g["defect_code_id"], station_id=g["station_id"])
            .select_related("defect_code", "station__line", "site")
            .order_by("detected_at")
        )
        first = rows[0]
        items.append(
            {
                "code": first.defect_code.code,
                "title": first.defect_code.name,
                "station": first.station.code,
                "line": {"id": str(first.station.line_id), "name": first.station.line.name},
                "site": {"id": str(first.site_id), "name": first.site.name},
                "count": len(rows),
                "first_at": rows[0].detected_at.isoformat(),
                "last_at": rows[-1].detected_at.isoformat(),
                "defects": [d.reference for d in rows],
            }
        )
    items.sort(key=lambda x: (-x["count"], x["code"], x["station"]))
    return {**base, "status": "OK" if qs.exists() else "NO_DATA", "items": items}
