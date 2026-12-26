"""Wire shapes for src/features/dashboard/types.ts. Keys are snake_case here; the renderer camelCases them."""

from django.db.models import Q
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.defects.models import Defect, DefectStatus
from apps.inspections.models import Inspection, InspectionStatus
from apps.lots import presenters as lp
from apps.lots.models import LotEvent
from apps.masterdata.models import Line, Product, Shift, Site
from apps.plans.models import PlanVersion, VersionStatus

from . import metrics
from .scope import Scope, Window, can_open, local_midnight
from .texts import texts

OUTCOME_TONE = {"ACCEPTED": "ok", "REJECTED": "bad", "PENDING": "warn"}


def _named(obj):
    return {"id": str(obj.pk), "name": obj.name}


def _line_code(line):
    return line.code if line is not None else ""


def _lot_line(lot):
    return lot.line if lot.line_id else (lot.work_order.line if lot.work_order_id else None)


def _who(user, t):
    return user.full_name if user is not None else t["system"]


# -- filter options ---------------------------------------------------------------------------------
def filter_options(user, site_ids) -> dict:
    sites = list(Site.objects.filter(id__in=site_ids, active=True).order_by("code"))
    lines = Line.objects.filter(site_id__in=site_ids, active=True).order_by("code")
    shifts = Shift.objects.filter(site_id__in=site_ids, active=True).order_by("code")
    products = (
        Product.objects.filter(active=True)
        .filter(Q(lots__site_id__in=site_ids) | Q(plans__site_id__in=site_ids))
        .distinct()
        .order_by("code")
    )
    default = next((s for s in sites if s.pk == user.default_site_id), sites[0] if sites else None)
    return {
        "sites": [_named(s) for s in sites],
        "lines": [_named(x) for x in lines],
        "products": [{"id": p.code, "name": p.name} for p in products],
        "shifts": [_named(x) for x in shifts],
        "default_site": str(default.pk) if default else "",
    }


# -- KPIs -------------------------------------------------------------------------------------------------
def kpis(scope: Scope, window: Window) -> dict:
    t = texts()
    return {
        "period": {"from": window.start.isoformat(), "to": window.end.isoformat()},
        "generated_at": timezone.now().isoformat(),
        "kpis": [metrics.kpi(k, scope, window, t) for k in metrics.KPI_IDS],
    }


# -- attention, recent, activity -------------------------------------------------------------------------
ATTENTION_LIMIT = 50


def attention(scope: Scope) -> dict:
    if scope.own_only:
        return {"held_lots": [], "critical_defects": []}
    held = metrics.held_lots(scope).order_by("current_hold__occurred_at")[:ATTENTION_LIMIT]
    crit = (
        metrics.counted_defects(scope)
        .filter(severity__code="CRITICAL")
        .select_related("lot")
        .order_by("-detected_at")[:ATTENTION_LIMIT]
    )
    return {
        "held_lots": [
            {
                "code": lot.code,
                "product": lot.product.name,
                "line": (_lot_line(lot).name if _lot_line(lot) else ""),
                "reason": lp.hold_reason(lot.current_hold) if lot.current_hold_id else "",
                "held_at": lot.current_hold.occurred_at.isoformat() if lot.current_hold_id else None,
            }
            for lot in held
        ],
        "critical_defects": [
            {
                "ref": d.reference,
                "title": d.title,
                "lot_code": d.lot.code if d.lot_id else None,
                "detected_at": d.detected_at.isoformat(),
            }
            for d in crit
        ],
    }


RECENT_LIMIT = 8


def recent_inspections(scope: Scope) -> list:
    if scope.own_only:
        return []
    qs = scope.inspections(Inspection.objects.all()).select_related("lot", "line", "inspector").order_by("-started_at")
    rows = []
    for i in qs[:RECENT_LIMIT]:
        rows.append(
            {
                "id": i.reference,
                "lot_code": i.lot.code,
                "line": _line_code(i.line),
                "inspector": i.inspector.full_name,
                "outcome": i.outcome,
                "at": (i.signed_at or i.started_at).isoformat(),
            }
        )
    return rows


ACTIVITY_LIMIT = 12


def activity(scope: Scope) -> list:
    """Recent recorded events of the user's sites, newest first. Release decisions use the
    'disposition' kind (the closest of the frontend's kinds); nothing is shown for features not built."""
    if scope.own_only:
        return []
    t = texts()
    sites = scope.site_ids
    items = []
    for e in (
        LotEvent.objects.filter(lot__site_id__in=sites, type__in=[LotEvent.Type.HELD, LotEvent.Type.RELEASED])
        .select_related("lot", "actor")
        .order_by("-occurred_at")[:ACTIVITY_LIMIT]
    ):
        if e.type == LotEvent.Type.HELD:
            text = t["act_hold"].format(lot=e.lot.code, reason=lp.hold_reason(e))
            kind = "hold"
        else:
            text = t["act_release"].format(lot=e.lot.code, who=_who(e.actor, t), reason=e.reason)
            kind = "disposition"
        items.append({"id": f"lot-{e.pk}", "kind": kind, "text": text, "at": e.occurred_at, "ref": e.lot.code})
    for i in (
        Inspection.objects.filter(site_id__in=sites, status=InspectionStatus.COMPLETED, outcome="ACCEPTED")
        .select_related("signed_by")
        .order_by("-signed_at")[:ACTIVITY_LIMIT]
    ):
        text = t["act_accepted"].format(ref=i.reference, who=_who(i.signed_by, t))
        items.append({"id": f"ins-{i.pk}", "kind": "accepted", "text": text, "at": i.signed_at, "ref": i.reference})
    for d in (
        Defect.objects.filter(site_id__in=sites)
        .exclude(status=DefectStatus.REJECTED)
        .order_by("-created_at")[:ACTIVITY_LIMIT]
    ):
        text = t["act_defect"].format(ref=d.reference, title=d.title)
        items.append({"id": f"def-{d.pk}", "kind": "defect", "text": text, "at": d.created_at, "ref": d.reference})
    for a in (
        AuditEvent.objects.filter(site_id__in=sites, action="EVIDENCE_ADDED", entity_type="defects.defect")
        .select_related("actor")
        .order_by("-occurred_at")[:ACTIVITY_LIMIT]
    ):
        text = t["act_evidence"].format(ref=a.entity_ref, who=_who(a.actor, t))
        items.append({"id": f"aud-{a.pk}", "kind": "evidence", "text": text, "at": a.occurred_at, "ref": a.entity_ref})
    for v in (
        PlanVersion.objects.filter(plan__site_id__in=sites, status=VersionStatus.APPROVED, approved_at__isnull=False)
        .select_related("plan", "approved_by")
        .order_by("-approved_at")[:ACTIVITY_LIMIT]
    ):
        ref = f"{v.plan.code} v{v.number}"
        text = t["act_plan"].format(ref=ref, who=_who(v.approved_by, t))
        items.append({"id": f"plan-{v.pk}", "kind": "plan", "text": text, "at": v.approved_at, "ref": v.plan.code})
    items.sort(key=lambda x: x["at"], reverse=True)
    out = items[:ACTIVITY_LIMIT]
    for x in out:
        x["at"] = x["at"].isoformat()
    return out


# -- drill-downs ------------------------------------------------------------------------------------------------
def _inspection_record(user, i, title):
    return {
        "kind": "inspection",
        "ref": i.reference,
        "title": title,
        "status": i.outcome,
        "status_tone": OUTCOME_TONE.get(i.outcome, "neutral"),
        "line": _line_code(i.line),
        "at": (i.signed_at or i.started_at).isoformat(),
        "linkable": can_open(user, "inspection"),
    }


def drilldown(user, kpi_id: str, scope: Scope, window: Window) -> dict:
    """The records behind a KPI, in the same scope. Count KPIs: one row per counted record. Ratio KPIs:
    one row per signed inspection in the base. KPIs of features not built: no rows."""
    t = texts()
    value = metrics.kpi(kpi_id, scope, window, t)
    records = []
    if scope.own_only or kpi_id in metrics.NOT_BUILT:
        pass
    elif kpi_id in ("defect_rate", "first_pass_yield"):
        ins = list(metrics.signed_inspections(scope, window).select_related("lot", "line").order_by("-signed_at"))
        counts = metrics.per_inspection_counts([i.pk for i in ins])
        for i in ins:
            n, nc, fp = counts.get(i.pk, (0, 0, 0))
            if not n:
                continue
            title = (
                t["units"].format(lot=i.lot.code, nc=nc, n=n)
                if kpi_id == "defect_rate"
                else t["units_fpy"].format(lot=i.lot.code, fp=fp, n=n)
            )
            records.append(_inspection_record(user, i, title))
    elif kpi_id == "inspections_today":
        start = local_midnight(timezone.now())
        qs = scope.inspections(Inspection.objects.filter(started_at__gte=start)).select_related("lot", "line")
        for i in qs.order_by("-started_at"):
            records.append(_inspection_record(user, i, i.lot.code))
    elif kpi_id == "held_lots":
        for lot in metrics.held_lots(scope).order_by("current_hold__occurred_at"):
            line = _lot_line(lot)
            records.append(
                {
                    "kind": "lot",
                    "ref": lot.code,
                    "title": lp.hold_reason(lot.current_hold) if lot.current_hold_id else "",
                    "status": "HELD",
                    "status_tone": "bad",
                    "line": _line_code(line),
                    "at": lot.current_hold.occurred_at.isoformat()
                    if lot.current_hold_id
                    else lot.updated_at.isoformat(),
                    "linkable": can_open(user, "lot"),
                }
            )
    return {"kpi": kpi_id, "kpi_value": value, "count": len(records), "records": records}
