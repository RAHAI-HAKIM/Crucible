"""F5 wire shapes for src/features/defects/types.ts (DefectSummary, DefectDetail, DefectCatalogue, ...)."""

from django.urls import reverse

from apps.accounts.permissions import user_can
from apps.attachments.services import MAX_PHOTOS_PER_DEFECT
from apps.audit.models import AuditEvent
from apps.core.settings_registry import get_setting
from apps.defects.models import DefectStatus
from apps.inspections import presenters as ip
from apps.masterdata import models as md

TRIAGE = {DefectStatus.NEW: "AWAITING", DefectStatus.REJECTED: "REJECTED"}


def named(obj):
    return ip.named(obj)


def catalogue_line(line) -> dict:
    """A line of the report catalogue with its site (NF5 Stage 2a): the form groups lines by site."""
    return {**ip.named(line), "site_id": str(line.site_id)}


def catalogue_shift(shift) -> dict:
    """A shift of the report catalogue with its site and hours (NF5 Stage 2a). starts_at/ends_at are "HH:MM" wall
    times for display only; ends_at earlier than starts_at means the shift crosses midnight. The client never works
    out which shift covers a time: that is the server's shift-at answer."""
    return {
        **ip.named(shift),
        "site_id": str(shift.site_id),
        "starts_at": shift.starts_at.strftime("%H:%M"),
        "ends_at": shift.ends_at.strftime("%H:%M"),
    }


def _current_line(d):
    return d.process_area if d.process_area_id else d.line


def summary(d, photo_count: int | None = None) -> dict:
    return {
        "ref": d.reference,
        "code": d.defect_code.code,
        "title": d.title,
        "severity": d.severity.code,
        "quantity": d.quantity,
        "status": d.status,
        "triage": TRIAGE.get(d.status, "DONE"),
        "category": named(d.category) if d.category_id else None,
        "source": d.source,
        "site": named(d.site),
        "line": named(_current_line(d)),
        "station": d.station.code,
        "shift": named(d.shift),
        "product": ip.product_ref(d.product) if d.product_id else {"id": "", "name": ""},
        "lot": {"code": d.lot.code, "held": d.lot.status == "HELD"} if d.lot_id else None,
        "inspection_ref": d.inspection.reference if d.inspection_id else None,
        "detected_at": d.detected_at,
        "reported_by": ip.person(d.reported_by),
        "recurrence": d.recurrence,
        "ncr_ref": None,  # no NCR in v1 (decision 7)
        "photo_count": d.attachments.count() if photo_count is None else photo_count,
    }


def attachment(a) -> dict:
    return {
        "id": str(a.id),
        "name": a.original_name,
        "size": a.size,
        "url": reverse("attachment-download", args=[a.id]),
        "uploaded_at": a.uploaded_at,
        "uploaded_by": a.uploaded_by.full_name,
    }


def _split_classification(value):
    """'MAJOR/SURF' or 'MAJOR/—' (the format triage_defect stores) -> (severity code, category code or None)."""
    if not isinstance(value, str) or "/" not in value:
        return None, None
    sev, cat = value.split("/", 1)
    return sev or None, (cat if cat and cat != "—" else None)


def _change(field, before, after, names=None):
    names = names or {}
    return {
        "field": field,
        "before": before,
        "after": after,
        "before_label": names.get(before) if before else None,
        "after_label": names.get(after) if after else None,
    }


def _history_changes(d, action, v) -> list[dict] | None:
    """C1: the structured changes of an event, for the screen to translate. Read from the stored audit values,
    which stay as they were written; names of master data are looked up for display only."""
    if action == "DEFECT_CLASSIFIED":
        sev_b, cat_b = _split_classification(v.get("before"))
        sev_a, cat_a = _split_classification(v.get("after"))
        cats = {c.code: c.name for c in md.DefectCategory.objects.filter(code__in=[x for x in (cat_b, cat_a) if x])}
        changes = [_change("severity", sev_b, sev_a), _change("category", cat_b, cat_a, cats)]
        area_b, area_a = v.get("process_area_before") or None, v.get("process_area") or None
        if area_a or area_b:
            codes = [x for x in (area_b, area_a) if x]
            areas = {x.code: x.name for x in md.Line.objects.filter(site_id=d.site_id, code__in=codes)}
            changes.append(_change("processArea", area_b, area_a, areas))
        if v.get("recurrence"):
            changes.append(_change("recurrence", v.get("recurrence_before") or None, v["recurrence"]))
        return changes
    if action == "RECURRENCE_FLAGGED" and v.get("after"):
        return [_change("recurrence", v.get("before") or None, v["after"])]
    return None


def history(d) -> list[dict]:
    rows = []
    for e in AuditEvent.objects.filter(entity_type="defects.defect", entity_id=str(d.pk)).select_related("actor"):
        v = e.new_values or {}
        row = {
            "id": str(e.pk),
            "at": e.occurred_at,
            "actor": e.actor.full_name if e.actor else ip.system_label(),
            "action": e.action,
        }
        for key in ("detail", "before", "after"):
            if v.get(key) not in (None, ""):
                row[key] = str(v[key])
        if e.reason:
            row["reason"] = e.reason
        changes = _history_changes(d, e.action, v)
        if changes is not None:
            row["changes"] = changes
        rows.append(row)
    return rows


def allowed_actions(d, user) -> dict:
    open_ = d.status != DefectStatus.REJECTED
    return {
        "can_triage": open_ and user_can(user, "defect.triage"),
        "can_reject": d.status == DefectStatus.NEW and user_can(user, "defect.triage"),
        "can_initiate_ncr": False,  # decision 7: no NCR until F6
        "can_correct": False,  # no correction of a report by its author in the spec or the approved design
        "can_add_evidence": open_ and user_can(user, "defect.report"),
    }


def detail(d, user) -> dict:
    photos = list(d.attachments.select_related("uploaded_by").order_by("linked_at", "uploaded_at"))
    ctx = None
    if d.inspection_id and d.result_id:
        r = d.result
        ctx = {
            "inspection_id": d.inspection.reference,
            "unit": d.unit_number,
            "characteristic": ip.characteristic(d.characteristic),
            "value": ip._num(r.value),
            "attribute": r.attribute or None,
        }
    related_defects = []
    if d.lot_id:
        from apps.defects.models import Defect

        for x in (
            Defect.objects.filter(lot_id=d.lot_id)
            .exclude(pk=d.pk)
            .select_related(*_SUMMARY_RELATED)
            .order_by("-detected_at")[:5]
        ):
            related_defects.append(summary(x))
    related_inspections = []
    if d.inspection_id:
        related_inspections.append(
            {"id": d.inspection.reference, "outcome": d.inspection.outcome, "at": d.inspection.started_at}
        )
    return {
        **summary(d, len(photos)),
        "description": d.description,
        "location": {"zone_id": str(d.part_zone_id), "label": d.part_zone.name} if d.part_zone_id else None,
        "reported": {
            "severity": d.reported_severity.code,
            "category_suggested": named(d.suggested_category) if d.suggested_category_id else None,
            "line": named(d.line),
            "station": d.station.code,
            "quantity": d.reported_quantity,
        },
        "classification": (
            {
                "category": named(d.category),
                "severity": d.severity.code,
                "process_area": named(d.process_area),
                "note": d.classification_note,
                "by": d.classified_by.full_name,
                "at": d.classified_at,
            }
            if d.classified_at
            else None
        ),
        "rejection": (
            {"reason": d.rejection_reason, "by": d.rejected_by.full_name, "at": d.rejected_at}
            if d.rejected_at
            else None
        ),
        "inspection_context": ctx,
        "evidence": [attachment(a) for a in photos],
        "ncr": None,
        "related": {"inspections": related_inspections, "defects": related_defects},
        "history": history(d),
        "version": d.version,
        "updated_at": d.updated_at,
        "allowed_actions": allowed_actions(d, user),
    }


_SUMMARY_RELATED = (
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
    "category",
    "reported_by",
)


def policy() -> dict:
    max_bytes = int(get_setting("uploads.max_photo_bytes"))
    return {
        "future_detection_allowed": bool(get_setting("defects.allow_future_detected_at")),
        "max_photos": MAX_PHOTOS_PER_DEFECT,
        "max_photo_mb": round(max_bytes / (1024 * 1024), 1)
        if max_bytes % (1024 * 1024)
        else max_bytes // (1024 * 1024),
        "critical_auto_hold": True,  # spec F6, not configurable
    }
