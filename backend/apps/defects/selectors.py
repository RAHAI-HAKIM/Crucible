from datetime import timedelta

from django.db.models import Case, IntegerField, Q, Value, When
from django.http import Http404
from django.utils import timezone

from apps.core.scoping import scope_to_sites
from apps.defects.models import Defect, DefectStatus, Recurrence

OPEN = ~Q(status=DefectStatus.REJECTED)  # CLOSED and VERIFIED do not exist before F6/F7
PERIODS = {"24h": timedelta(hours=24), "7d": timedelta(days=7), "30d": timedelta(days=30)}
ORDERING = {
    "detectedAt": ["detected_at", "reference"],
    "ref": ["reference"],
    "severity": ["severity_rank", "-detected_at"],
    "status": ["status", "-detected_at"],
    "lot": ["lot__code", "-detected_at"],
    "quantity": ["quantity", "-detected_at"],
}


def defects_for_user(user):
    qs = Defect.objects.select_related(
        "site",
        "lot",
        "inspection",
        "line",
        "process_area",
        "station",
        "shift",
        "product",
        "defect_code",
        "severity",
        "reported_severity",
        "category",
        "suggested_category",
        "part_zone",
        "reported_by",
        "classified_by",
        "rejected_by",
    )
    return scope_to_sites(qs, user)


def get_defect_for_user(user, reference: str) -> Defect:
    d = defects_for_user(user).filter(reference=reference).first()
    if d is None:
        raise Http404
    return d


def _set(v):
    return None if v in (None, "", "all") else v


def filtered(qs, params, *, now=None):
    """The inbox selector, shared by the list and the export (same rows, no paging)."""
    now = now or timezone.now()
    preset = _set(params.get("preset"))
    if preset == "mine":  # proposal: "mine" = awaiting triage
        qs = qs.filter(status=DefectStatus.NEW)
    elif preset == "critical":
        qs = qs.filter(OPEN, severity__is_critical=True)
    elif preset == "held":
        qs = qs.filter(lot__status="HELD")
    elif preset == "inspection":
        qs = qs.filter(source="INSPECTION")
    elif preset == "routine":
        qs = qs.filter(source="ROUTINE_OPERATION")
    elif preset == "recurrence":
        qs = qs.filter(recurrence__in=[Recurrence.POSSIBLE, Recurrence.CONFIRMED])
    if v := _set(params.get("severity")):
        qs = qs.filter(severity__code=v)
    if v := _set(params.get("status")):
        qs = qs.filter(status=v)
    if v := _set(params.get("source")):
        qs = qs.filter(source=v)
    if v := _set(params.get("category")):
        qs = qs.filter(category_id=v)
    if v := _set(params.get("line")):
        qs = qs.filter(Q(process_area_id=v) | Q(process_area__isnull=True, line_id=v))
    if v := _set(params.get("shift")):
        qs = qs.filter(shift_id=v)
    if v := _set(params.get("lot")):
        qs = qs.filter(lot__code=v)
    if v := _set(params.get("product")):
        qs = qs.filter(product__code=v)
    if (v := _set(params.get("period"))) and v in PERIODS:
        qs = qs.filter(detected_at__gte=now - PERIODS[v])
    if q := (params.get("q") or "").strip():
        qs = qs.filter(
            Q(reference__icontains=q)
            | Q(defect_code__code__icontains=q)
            | Q(lot__code__icontains=q)
            | Q(inspection__reference__icontains=q)
            | Q(title__icontains=q)
        )
    qs = qs.annotate(
        severity_rank=Case(
            When(severity__code="CRITICAL", then=Value(0)),
            When(severity__code="MAJOR", then=Value(1)),
            default=Value(2),
            output_field=IntegerField(),
        )
    )
    ordering = params.get("ordering") or "-detectedAt"
    key = ordering.lstrip("-")
    fields = ORDERING.get(key, ORDERING["detectedAt"])
    if ordering.startswith("-"):
        fields = [f[1:] if f.startswith("-") else f"-{f}" for f in fields]
    return qs.order_by(*fields)


def summary(qs) -> dict:
    return {
        "awaiting_triage": qs.filter(status=DefectStatus.NEW).count(),
        "critical_open": qs.filter(OPEN, severity__is_critical=True).count(),
        "on_held_lots": qs.filter(lot__status="HELD").count(),
        "possible_recurrence": qs.filter(recurrence__in=[Recurrence.POSSIBLE, Recurrence.CONFIRMED]).count(),
    }
