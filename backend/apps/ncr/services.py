import uuid

from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import Http404
from django.utils import timezone

from apps.accounts.permissions import user_can
from apps.audit.services import record_audit
from apps.core.concurrency import assert_version
from apps.core.errors import ApiError, Conflict
from apps.core.references import next_reference
from apps.core.scoping import scope_to_sites
from apps.defects.models import Defect
from apps.inspections.models import Inspection
from apps.lots.models import Lot
from apps.ncr.models import ContainmentAction, Ncr, NcrDefect, NcrDisposition, NcrStatus


class _Errors:
    def __init__(self):
        self.items = {}

    def add(self, field, code):
        self.items.setdefault(field, []).append(ValidationError(code, code=code))

    def raise_if_any(self):
        if self.items:
            raise ValidationError(self.items)


def _require(actor, action):
    if not user_can(actor, action):
        raise ApiError("Your role does not allow this action.", code="permission_denied")


def _lock_ncr(ncr: Ncr, actor) -> Ncr:
    row = (
        scope_to_sites(
            Ncr.objects.select_for_update(of=("self",)).select_related("site", "lot"),
            actor,
        )
        .filter(pk=ncr.pk)
        .first()
    )
    if row is None:
        raise Http404
    return row


def _transition_error(row: Ncr, target: str) -> Conflict:
    return Conflict(
        f"An NCR cannot move from {row.status} to {target}.",
        code="invalid_ncr_transition",
        status=row.status,
    )


def open_ncr(*, actor, data: dict) -> Ncr:
    _require(actor, "ncr.open")
    errors = _Errors()
    lot_code = (data.get("lot_code") or "").strip() if isinstance(data.get("lot_code"), str) else ""
    lot = (
        scope_to_sites(Lot.objects.select_related("site"), actor).filter(code=lot_code).first() if lot_code else None
    )
    if lot is None:
        errors.add("lot_code", "not_found" if lot_code else "required")

    title = data.get("title")
    title = title.strip() if isinstance(title, str) else ""
    if not title:
        errors.add("title", "required")
    elif len(title) > Ncr._meta.get_field("title").max_length:
        errors.add("title", "max_length")

    description = data.get("description")
    description = description.strip() if isinstance(description, str) else ""
    if not description:
        errors.add("description", "required")

    quantity = data.get("affected_quantity")
    if isinstance(quantity, bool) or not isinstance(quantity, int):
        errors.add("affected_quantity", "integer" if quantity not in (None, "") else "required")
    elif quantity <= 0:
        errors.add("affected_quantity", "positive")

    inspection = None
    inspection_id = data.get("inspection_id")
    if inspection_id not in (None, ""):
        try:
            parsed_inspection_id = uuid.UUID(str(inspection_id))
        except (TypeError, ValueError, AttributeError):
            errors.add("inspection_id", "invalid")
        else:
            inspection = (
                scope_to_sites(Inspection.objects.select_related("lot"), actor)
                .filter(pk=parsed_inspection_id)
                .first()
            )
            if inspection is None:
                errors.add("inspection_id", "not_found")
            elif lot is not None and (
                inspection.lot_id != lot.pk or inspection.site_id != lot.site_id
            ):
                errors.add("inspection_id", "mismatch")

    raw_defect_refs = data.get("defect_refs", [])
    if raw_defect_refs is None:
        raw_defect_refs = []
    defect_refs = []
    if not isinstance(raw_defect_refs, list):
        errors.add("defect_refs", "invalid")
    else:
        for defect_ref in raw_defect_refs:
            if not isinstance(defect_ref, str) or not defect_ref.strip():
                errors.add("defect_refs", "invalid")
            else:
                defect_refs.append(defect_ref.strip())
        if len(defect_refs) != len(set(defect_refs)):
            errors.add("defect_refs", "duplicate")

    errors.raise_if_any()

    defects = list(
        scope_to_sites(Defect.objects, actor)
        .filter(reference__in=defect_refs, site_id=lot.site_id, lot_id=lot.pk)
        .only("id", "reference")
        .order_by("reference")
    )
    if len(defects) != len(defect_refs):
        raise ValidationError({"defect_refs": ValidationError("not_found", code="not_found")})

    with transaction.atomic():
        ncr = Ncr.objects.create(
            reference=next_reference("NCR"),
            site=lot.site,
            lot=lot,
            inspection=inspection,
            title=title,
            description=description,
            affected_quantity=quantity,
            opened_by=actor,
        )
        NcrDefect.objects.bulk_create([NcrDefect(ncr=ncr, defect=defect) for defect in defects])
        record_audit(
            actor=actor,
            action="NCR_OPENED",
            entity=ncr,
            entity_ref=ncr.reference,
            site=ncr.site,
            new_values={
                "status": NcrStatus.OPEN,
                "openedBy": str(actor.pk),
                "lotCode": lot.code,
                "inspectionId": str(inspection.pk) if inspection else None,
                "defectRefs": [defect.reference for defect in defects],
                "title": ncr.title,
                "description": ncr.description,
                "affectedQuantity": ncr.affected_quantity,
            },
        )
    return ncr


def add_containment(ncr: Ncr, *, actor, description: str, expected_version: int) -> Ncr:
    _require(actor, "ncr.contain")
    description = description.strip() if isinstance(description, str) else ""
    if not description:
        raise ValidationError({"description": ValidationError("required", code="required")})

    with transaction.atomic():
        row = _lock_ncr(ncr, actor)
        assert_version(row, expected_version)
        if row.status not in (NcrStatus.OPEN, NcrStatus.CONTAINED):
            raise _transition_error(row, NcrStatus.CONTAINED)

        old_status = row.status
        old_action_count = row.containment_actions.count()
        action = ContainmentAction.objects.create(
            ncr=row,
            description=description,
            done_by=actor,
            done_at=timezone.now(),
        )
        row.status = NcrStatus.CONTAINED
        row.save(update_fields=["status"])
        record_audit(
            actor=actor,
            action="NCR_CONTAINMENT_ADDED",
            entity=row,
            entity_ref=row.reference,
            site=row.site,
            old_values={"status": old_status, "containmentActionCount": old_action_count},
            new_values={
                "status": row.status,
                "containmentActionCount": old_action_count + 1,
                "containmentAction": {
                    "description": action.description,
                    "doneBy": str(action.done_by_id),
                    "doneAt": action.done_at,
                },
            },
        )
    return row


def decide_disposition(
    ncr: Ncr, *, actor, disposition: str, justification: str, expected_version: int
) -> Ncr:
    _require(actor, "ncr.disposition")
    justification = justification.strip() if isinstance(justification, str) else ""
    if not justification:
        raise ValidationError({"justification": ValidationError("required", code="required")})
    if disposition not in NcrDisposition.values:
        raise ValidationError({"disposition": ValidationError("invalid_choice", code="invalid_choice")})

    with transaction.atomic():
        row = _lock_ncr(ncr, actor)
        assert_version(row, expected_version)
        if row.status != NcrStatus.CONTAINED:
            raise _transition_error(row, NcrStatus.DISPOSITIONED)

        old_values = {
            "status": row.status,
            "disposition": row.disposition,
            "justification": row.justification,
            "decidedBy": None if row.decided_by_id is None else str(row.decided_by_id),
            "decidedAt": row.decided_at,
        }
        row.status = NcrStatus.DISPOSITIONED
        row.disposition = disposition
        row.justification = justification
        row.decided_by = actor
        row.decided_at = timezone.now()
        row.save(update_fields=["status", "disposition", "justification", "decided_by", "decided_at"])
        record_audit(
            actor=actor,
            action="NCR_DISPOSITION_DECIDED",
            entity=row,
            entity_ref=row.reference,
            site=row.site,
            old_values=old_values,
            new_values={
                "status": row.status,
                "disposition": row.disposition,
                "justification": row.justification,
                "decidedBy": str(row.decided_by_id),
                "decidedAt": row.decided_at,
            },
            reason=row.justification,
        )
    return row


def close_ncr(ncr: Ncr, *, actor, expected_version: int) -> Ncr:
    _require(actor, "ncr.disposition")

    with transaction.atomic():
        row = _lock_ncr(ncr, actor)
        assert_version(row, expected_version)
        if row.status != NcrStatus.DISPOSITIONED:
            raise _transition_error(row, NcrStatus.CLOSED)

        old_values = {
            "status": row.status,
            "closedBy": None if row.closed_by_id is None else str(row.closed_by_id),
            "closedAt": row.closed_at,
        }
        row.status = NcrStatus.CLOSED
        row.closed_by = actor
        row.closed_at = timezone.now()
        row.save(update_fields=["status", "closed_by", "closed_at"])
        record_audit(
            actor=actor,
            action="NCR_CLOSED",
            entity=row,
            entity_ref=row.reference,
            site=row.site,
            old_values=old_values,
            new_values={
                "status": row.status,
                "closedBy": str(row.closed_by_id),
                "closedAt": row.closed_at,
            },
        )
    return row
