"""F5 writes: report, triage, reject, add evidence. Each runs in one transaction with its audit events.

Rules and where they come from:
- spec F5: code, quantity, severity, location on the part, lot, station, shift, up to five photos;
  reference DEF-YYYY-NNNN.
- spec F6 (applied here): a critical defect holds its lot automatically, in the same transaction.
- decision 2: triage by the quality manager only; NEW -> CLASSIFIED (reclassification allowed) or
  NEW -> REJECTED with a reason; a rejected defect is read-only.
- proposal item 9: the server sets recurrence POSSIBLE with the spec F9 rule (same code at the same
  station at least `defects.recurrence_threshold` times in `defects.recurrence_window_days`); the quality
  manager may set NONE or CONFIRMED at triage.
"""

from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.accounts.permissions import user_can
from apps.attachments import services as attachments
from apps.audit.services import record_audit
from apps.core.concurrency import assert_version
from apps.core.errors import ApiError, Conflict
from apps.core.references import next_reference
from apps.core.scoping import user_site_ids
from apps.core.settings_registry import get_setting
from apps.defects.models import Defect, DefectStatus, Recurrence, Source
from apps.lots import services as lot_services
from apps.lots.models import Lot, LotStatus
from apps.masterdata import models as md

# a client clock a little ahead of the server is not a "future" detection
CLOCK_SKEW = timedelta(minutes=2)
TITLE_MAX = 200
DESCRIPTION_MAX = 4000


def _require(user, action):
    if not user_can(user, action):
        raise ApiError("Your role does not allow this action.", code="permission_denied")


class _Errors:
    def __init__(self):
        self.items = {}

    def add(self, field, code):
        self.items.setdefault(field, []).append(ValidationError(code, code=code))

    def raise_if_any(self):
        if self.items:
            raise ValidationError(self.items)


def active_site_ids(user) -> frozenset:
    """The user's assigned sites that are active (NF5 Stage 2a). An inactive site's lines, stations and shifts are
    not offered in the report catalogue, not answered by shift-at and not accepted in a report, even when the line
    itself is still marked active."""
    return frozenset(md.Site.objects.filter(id__in=user_site_ids(user), active=True).values_list("id", flat=True))


SHIFT_ORIGINS = ("DEFAULT", "MANUAL")


def _uuid(value):
    import uuid

    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def _current_line_code(defect):
    """The process area once classified, otherwise the reported line (what the defect list shows)."""
    return (defect.process_area if defect.process_area_id else defect.line).code


def _severity(code):
    return md.Severity.objects.filter(code=code, active=True).first() if code else None


def _audit(defect, actor, action, *, detail="", before=None, after=None, reason="", extra=None):
    values = {"detail": detail}
    if before is not None:
        values["before"] = before
    if after is not None:
        values["after"] = after
    if extra:
        values.update(extra)
    record_audit(
        actor=actor,
        action=action,
        entity=defect,
        entity_ref=defect.reference,
        site=defect.site,
        new_values=values,
        reason=reason,
    )


def _hold_if_critical(defect: Defect, actor) -> bool:
    """Spec F6: a critical defect holds the lot automatically. True when this call placed the hold."""
    if not defect.severity.is_critical or defect.lot_id is None:
        return False
    lot = Lot.objects.select_for_update().get(pk=defect.lot_id)
    if lot.status in (LotStatus.HELD, LotStatus.CLOSED):
        return False  # already held (first hold kept) or closed (nothing left to hold)
    lot_services.hold_lot(
        lot,
        trigger="CRITICAL_DEFECT",
        source_ref=defect.reference,
        actor=None,
        details={"kind": "CRITICAL_DEFECT", "defect_ref": defect.reference},
    )
    _audit(defect, None, "LOT_HELD", detail=lot.code)
    return True


def apply_recurrence_rule(defect: Defect) -> list[Defect]:
    """Flag POSSIBLE on the defects of one code at one station inside the window, when the count reaches the
    threshold. Only NOT_ASSESSED defects change, so a quality manager's NONE or CONFIRMED is kept."""
    threshold = get_setting("defects.recurrence_threshold")
    days = get_setting("defects.recurrence_window_days")
    if not threshold or not days:
        return []
    window_start = defect.detected_at - timedelta(days=int(days))
    group = Defect.objects.filter(
        defect_code_id=defect.defect_code_id,
        station_id=defect.station_id,
        detected_at__gte=window_start,
        detected_at__lte=defect.detected_at,
    ).exclude(status=DefectStatus.REJECTED)
    if group.count() < int(threshold):
        return []
    flagged = list(group.select_for_update(of=("self",)).filter(recurrence=Recurrence.NOT_ASSESSED))
    for row in flagged:
        row.recurrence = Recurrence.POSSIBLE
        row.save(update_fields=["recurrence"])
        _audit(
            row,
            None,
            "RECURRENCE_FLAGGED",
            detail=f"{defect.defect_code.code} · {defect.station.code}",
            before=Recurrence.NOT_ASSESSED,  # only NOT_ASSESSED defects are flagged (filter above)
            after="POSSIBLE",
            extra={"threshold": int(threshold), "window_days": int(days), "trigger": defect.reference},
        )
    return flagged


def _shift_audit(shift, detected_at, reported_origin, from_inspection: bool) -> dict:
    """NF5 Stage 2a: how the shift was set, written once in the creating transaction. (NF5 Stage 2 investigation
    item 5, approved 23 Dec 2026; documented in decision 36, approved 24 Dec 2026.)

    reported_origin: the client's own statement (DEFAULT or MANUAL), verbatim, never checked or rewritten; always
    None on an inspection-linked report, where a valid value is accepted but not recorded (investigation item 8).
    derived_origin: INSPECTION when the server verified that the report comes from a failed result of that
    inspection and carries its line, station and shift; otherwise None.
    covering_at_receipt: the active shifts of the shift's site containing detected_at, by the schedule stored when
    this request was processed (not the schedule at detection time), earliest start first. Each entry is a snapshot
    of that schedule: the shift's stable id, its code and its scheduled start and end (site-local wall-clock times,
    ISO "HH:MM:SS"; an end earlier than the start crosses midnight), so the record stays interpretable after the
    shift is renamed, re-timed or deactivated. Read it with the defect's own detected_at, which is written once
    with the defect and never changed.
    """
    return {
        "id": str(shift.pk),
        "code": shift.code,
        "reported_origin": None if from_inspection else reported_origin,
        "derived_origin": "INSPECTION" if from_inspection else None,
        "covering_at_receipt": [
            {"id": str(s.pk), "code": s.code, "starts_at": s.starts_at.isoformat(), "ends_at": s.ends_at.isoformat()}
            for s in md.shifts_at(shift.site_id, detected_at)
        ],
    }


def report_defect(*, actor, data: dict) -> tuple[Defect, bool]:
    """Create a defect from CreateDefectPayload (snake_case keys). Returns (defect, lot_held_now)."""
    _require(actor, "defect.report")
    sites = user_site_ids(actor)
    err = _Errors()

    source = data.get("source")
    if source not in Source.values:
        err.add("source", "invalid_choice")
    code = md.DefectCode.objects.filter(code=data.get("code") or "", active=True).select_related("category").first()
    if code is None:
        err.add("code", "required" if not data.get("code") else "invalid_choice")
    title = (data.get("title") or "").strip()
    if not title:
        err.add("title", "required")
    elif len(title) > TITLE_MAX:
        err.add("title", "tooLong")
    description = (data.get("description") or "").strip()
    if len(description) > DESCRIPTION_MAX:
        err.add("description", "tooLong")
    severity = _severity(data.get("severity"))
    if severity is None:
        err.add("severity", "required" if not data.get("severity") else "invalid_choice")
    quantity = data.get("quantity")
    if isinstance(quantity, bool) or not isinstance(quantity, int | float) or quantity != int(quantity):
        err.add("quantity", "integer" if quantity not in (None, "") else "required")
    elif int(quantity) < 1:
        err.add("quantity", "positive")
    detected_raw = data.get("detected_at")
    detected_at = parse_datetime(detected_raw) if isinstance(detected_raw, str) else None
    if detected_at is None:
        err.add("detected_at", "required" if not detected_raw else "invalid")
    else:
        if timezone.is_naive(detected_at):
            detected_at = timezone.make_aware(detected_at)
        if detected_at > timezone.now() + CLOCK_SKEW and not get_setting("defects.allow_future_detected_at"):
            err.add("detected_at", "future")

    # NF5 Stage 2a: optional client report of how the shift was set; present means it must be valid (field-level 400)
    origin_sent = "shift_origin" in data
    origin = data.get("shift_origin")
    if origin_sent and not (isinstance(origin, str) and origin in SHIFT_ORIGINS):
        err.add("shift_origin", "invalid_choice")

    line = md.Line.objects.filter(
        pk=_uuid(data.get("line_id")), site_id__in=active_site_ids(actor), active=True
    ).first()
    if line is None:
        err.add("line_id", "required" if not data.get("line_id") else "invalid_choice")
    station = (
        md.Station.objects.filter(line=line, code=data.get("station") or "", active=True).first() if line else None
    )
    if line and station is None:
        err.add("station", "required" if not data.get("station") else "invalid_choice")
    shift = (
        md.Shift.objects.filter(pk=_uuid(data.get("shift_id")), site_id=line.site_id, active=True).first()
        if line
        else None
    )
    if line and shift is None:
        err.add("shift_id", "required" if not data.get("shift_id") else "invalid_choice")
    zone = None
    if data.get("location_zone_id"):
        zone = md.PartZone.objects.filter(pk=_uuid(data["location_zone_id"]), active=True).first()
        if zone is None:
            err.add("location_zone_id", "invalid_choice")
    suggested = None
    if data.get("suggested_category_id"):
        suggested = md.DefectCategory.objects.filter(pk=_uuid(data["suggested_category_id"]), active=True).first()
        if suggested is None:
            err.add("suggested_category_id", "invalid_choice")
    lot = None
    if data.get("lot_code"):
        lot = Lot.objects.filter(code=str(data["lot_code"]).strip(), site_id__in=sites).first()
        if lot is None or (line and lot.site_id != line.site_id):
            err.add("lot_code", "not_found")
    if len(data.get("attachment_ids") or []) > attachments.MAX_PHOTOS_PER_DEFECT:
        err.add("attachments", "max5")

    # from a failed check: the inspection result carries lot and context
    inspection = result = characteristic = None
    unit_number = None
    if source == Source.INSPECTION:
        from apps.inspections.models import Inspection, Result

        inspection = Inspection.objects.filter(reference=data.get("inspection_id") or "", site_id__in=sites).first()
        if inspection is None:
            err.add("inspection_id", "not_found")
        else:
            unit_number = data.get("unit")
            characteristic = inspection.plan_version.characteristics.filter(
                pk=_uuid(data.get("characteristic_id"))
            ).first()
            result = (
                Result.objects.filter(
                    unit__inspection=inspection, unit__number=unit_number, characteristic=characteristic
                ).first()
                if characteristic and isinstance(unit_number, int)
                else None
            )
            if result is None:
                err.add("characteristic_id", "not_found")
            elif result.result != "FAIL":
                err.add("characteristic_id", "not_failed")
            elif hasattr(result, "defect"):
                err.add("characteristic_id", "already_logged")
            if lot is None:
                lot = inspection.lot
            elif lot.pk != inspection.lot_id:
                err.add("lot_code", "mismatch")
            # NF5 Stage 2a (investigation item 7): the line, station and shift of an inspection-linked report are the
            # inspection's; a different one is refused, never replaced. Checked only for values that resolved
            # (a missing or unknown value keeps its own error). An inspection without a line uses its station's line.
            inspection_line_id = inspection.line_id or inspection.station.line_id
            if line and line.pk != inspection_line_id:
                err.add("line_id", "mismatch")
            if station and station.pk != inspection.station_id:
                err.add("station", "mismatch")
            if shift and shift.pk != inspection.shift_id:
                err.add("shift_id", "mismatch")
    err.raise_if_any()

    with transaction.atomic():
        defect = Defect.objects.create(
            reference=next_reference("DEF"),
            site_id=line.site_id,
            source=source,
            lot=lot,
            inspection=inspection,
            result=result,
            unit_number=unit_number if inspection else None,
            characteristic=characteristic,
            line=line,
            station=station,
            shift=shift,
            product=lot.product if lot else None,
            defect_code=code,
            title=title,
            description=description,
            reported_severity=severity,
            severity=severity,
            reported_quantity=int(quantity),
            quantity=int(quantity),
            suggested_category=suggested,
            part_zone=zone,
            detected_at=detected_at,
            reported_by=actor,
        )
        photos = attachments.claim_for_defect(data.get("attachment_ids"), user=actor, defect=defect)
        _audit(
            defect,
            actor,
            "DEFECT_REPORTED",
            detail=defect.reference,
            extra={
                "severity": severity.code,
                "quantity": int(quantity),
                "code": code.code,
                "photos": len(photos),
                "shift": _shift_audit(shift, detected_at, origin if origin_sent else None, inspection is not None),
            },
        )
        if result is not None:
            from apps.inspections.models import Result

            # the measured value is unchanged, so the result's version is not bumped
            Result.objects.filter(pk=result.pk).update(defect_ref=defect.reference)
            record_audit(
                actor=actor,
                action="DEFECT_LOGGED",
                entity=inspection,
                entity_ref=inspection.reference,
                site=inspection.site,
                new_values={"detail": defect.reference},
            )
        held = _hold_if_critical(defect, actor)
        apply_recurrence_rule(defect)
    defect.refresh_from_db()
    return defect, held


def _locked(defect: Defect, expected_version: int) -> Defect:
    row = (
        Defect.objects.select_for_update(of=("self",)).select_related("severity", "category", "site").get(pk=defect.pk)
    )
    assert_version(row, expected_version)
    return row


def triage_defect(defect: Defect, *, actor, data: dict, expected_version: int) -> Defect:
    _require(actor, "defect.triage")
    err = _Errors()
    category = md.DefectCategory.objects.filter(pk=_uuid(data.get("category_id")), active=True).first()
    if category is None:
        err.add("category_id", "required" if not data.get("category_id") else "invalid_choice")
    severity = _severity(data.get("severity"))
    if severity is None:
        err.add("severity", "required" if not data.get("severity") else "invalid_choice")
    area = md.Line.objects.filter(pk=_uuid(data.get("process_area_id")), site_id=defect.site_id).first()
    if area is None:
        err.add("process_area_id", "required" if not data.get("process_area_id") else "invalid_choice")
    recurrence = data.get("recurrence") or None
    if recurrence is not None and recurrence not in Recurrence.values:
        err.add("recurrence", "invalid_choice")
    note = (data.get("note") or "").strip()
    if len(note) > DESCRIPTION_MAX:
        err.add("note", "tooLong")
    err.raise_if_any()

    with transaction.atomic():
        row = _locked(defect, expected_version)
        if row.status == DefectStatus.REJECTED:
            raise Conflict("A rejected defect is read-only.", code="defect_rejected")
        before = f"{row.severity.code}/{row.category.code if row.category_id else '—'}"
        area_before = _current_line_code(row)
        recurrence_before = row.recurrence
        row.category = category
        row.severity = severity
        row.process_area = area
        if recurrence is not None:
            row.recurrence = recurrence
        row.classification_note = note
        row.classified_by = actor
        row.classified_at = timezone.now()
        row.status = DefectStatus.CLASSIFIED
        row.save()
        _audit(
            row,
            actor,
            "DEFECT_CLASSIFIED",
            before=before,
            after=f"{severity.code}/{category.code}",
            reason=note,
            extra={
                "process_area": area.code,
                "recurrence": row.recurrence,
                # C1: the values before this change, so the history can show what changed
                "process_area_before": area_before,
                "recurrence_before": recurrence_before,
            },
        )
        _hold_if_critical(row, actor)  # raised to critical at triage: the F6 rule applies too
    row.refresh_from_db()
    return row


def reject_defect(defect: Defect, *, actor, reason: str, expected_version: int) -> Defect:
    _require(actor, "defect.triage")
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError({"reason": ValidationError("required", code="required")})
    with transaction.atomic():
        row = _locked(defect, expected_version)
        if row.status != DefectStatus.NEW:
            raise Conflict("Only a new defect can be rejected.", code="invalid_defect_status", status=row.status)
        row.status = DefectStatus.REJECTED
        row.rejected_by = actor
        row.rejected_at = timezone.now()
        row.rejection_reason = reason
        row.save()
        _audit(row, actor, "DEFECT_REJECTED", reason=reason)
    row.refresh_from_db()
    return row


def add_evidence(defect: Defect, *, actor, attachment_ids) -> Defect:
    _require(actor, "defect.report")
    with transaction.atomic():
        row = Defect.objects.select_for_update(of=("self",)).select_related("site").get(pk=defect.pk)
        if row.status == DefectStatus.REJECTED:
            raise Conflict("A rejected defect is read-only.", code="defect_rejected")
        ids = list(attachment_ids or [])
        if not ids:
            raise ValidationError({"attachment_ids": ValidationError("required", code="required")})
        photos = attachments.claim_for_defect(ids, user=actor, defect=row, existing=row.attachments.count())
        row.save(update_fields=["updated_at"])  # bumps the version: the evidence list changed
        _audit(row, actor, "EVIDENCE_ADDED", detail=str(len(photos)))
    row.refresh_from_db()
    return row
