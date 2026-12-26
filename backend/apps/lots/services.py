"""Lot writes. Each function is one transaction that also writes the audit event and the LotEvent."""

from django.core.exceptions import ValidationError
from django.db import transaction

from apps.accounts.permissions import user_can
from apps.audit.services import record_audit
from apps.core import events
from apps.core.concurrency import assert_version
from apps.core.errors import ApiError, Conflict
from apps.lots import policies
from apps.lots.models import Lot, LotEvent, LotStatus


def create_lot(*, actor=None, **fields) -> Lot:
    with transaction.atomic():
        lot = Lot(**fields)
        if lot.work_order_id and not lot.line_id:
            lot.line_id = lot.work_order.line_id
        lot.full_clean()
        lot.save()
        LotEvent.objects.create(lot=lot, type=LotEvent.Type.CREATED, to_status=lot.status, actor=actor)
        record_audit(
            actor=actor,
            action="CREATED",
            entity=lot,
            entity_ref=lot.code,
            site=lot.site,
            new_values={"status": lot.status, "quantity": lot.quantity},
        )
        events.emit("lot.created", lot_id=str(lot.id), status=lot.status)
    return lot


def change_status(lot: Lot, to_status: str, *, actor=None, trigger: str = "", source_ref: str = "") -> Lot:
    """Move a lot along its state machine. HELD and RELEASED go through hold_lot() / release_lot()."""
    if to_status in (LotStatus.HELD, LotStatus.RELEASED):
        raise ValueError("Use hold_lot() or release_lot()")
    with transaction.atomic():
        row = Lot.objects.select_for_update().get(pk=lot.pk)
        if to_status not in policies.ALLOWED_TRANSITIONS[row.status]:
            raise Conflict(
                f"A lot cannot go from {row.status} to {to_status}.", code="invalid_lot_transition", status=row.status
            )
        old = row.status
        row.status = to_status
        row.save(update_fields=["status"])
        LotEvent.objects.create(
            lot=row,
            type=LotEvent.Type.STATUS_CHANGED,
            from_status=old,
            to_status=to_status,
            trigger=trigger,
            source_ref=source_ref,
            actor=actor,
        )
        record_audit(
            actor=actor,
            action="STATUS_CHANGED",
            entity=row,
            entity_ref=row.code,
            site=row.site,
            old_values={"status": old},
            new_values={"status": to_status},
        )
        events.emit("lot.status_changed", lot_id=str(row.id), from_status=old, to_status=to_status)
    return row


def mark_ready_for_inspection(lot: Lot, *, actor) -> Lot:
    """Production of the lot is complete: IN_PRODUCTION -> AWAITING, and nothing else. The other ways to
    AWAITING (a stage signed, decision 48) belong to the inspection services."""
    with transaction.atomic():
        row = Lot.objects.select_for_update().get(pk=lot.pk)
        if row.status != LotStatus.IN_PRODUCTION:
            raise Conflict(
                f"Only a lot in production can be marked ready; this lot is {row.status}.",
                code="invalid_lot_transition",
                status=row.status,
            )
        return change_status(row, LotStatus.AWAITING, actor=actor, trigger="PRODUCTION_COMPLETE")


def hold_lot(
    lot: Lot, *, trigger: str, source_ref: str = "", actor=None, reason: str = "", details: dict | None = None
) -> Lot:
    """Put a lot on hold. Holding an already held lot keeps the first hold and records nothing new."""
    if trigger not in policies.HOLD_TRIGGERS:
        raise ValueError(f"Unknown hold trigger {trigger!r}")
    with transaction.atomic():
        row = Lot.objects.select_for_update().get(pk=lot.pk)
        if row.status == LotStatus.HELD:
            return row
        if LotStatus.HELD not in policies.ALLOWED_TRANSITIONS[row.status]:
            raise Conflict(f"A {row.status} lot cannot be held.", code="invalid_lot_transition", status=row.status)
        old = row.status
        event = LotEvent.objects.create(
            lot=row,
            type=LotEvent.Type.HELD,
            trigger=trigger,
            source_ref=source_ref,
            from_status=old,
            to_status=LotStatus.HELD,
            actor=actor,
            reason=reason,
            details=details or {},
        )
        row.status = LotStatus.HELD
        row.current_hold = event
        row.save(update_fields=["status", "current_hold"])
        record_audit(
            actor=actor,
            action="HELD",
            entity=row,
            entity_ref=row.code,
            site=row.site,
            reason=reason,
            old_values={"status": old},
            new_values={"status": "HELD", "trigger": trigger, "sourceRef": source_ref},
        )
        events.emit("lot.held", lot_id=str(row.id), trigger=trigger, source_ref=source_ref)
    return row


def release_lot(lot: Lot, *, actor, reason: str, expected_version: int) -> Lot:
    """Spec F6: only a quality manager releases a held lot, with a reason. Nothing else is checked in v1;
    later preconditions are added to policies.RELEASE_PRECONDITIONS (decision 10)."""
    if not user_can(actor, "lot.release"):
        raise ApiError("Only a quality manager can release a held lot.", code="permission_denied")
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError({"reason": ValidationError("A reason is required.", code="required")})
    with transaction.atomic():
        row = Lot.objects.select_for_update().get(pk=lot.pk)
        assert_version(row, expected_version)
        if row.status != LotStatus.HELD:
            raise Conflict("This lot is not on hold.", code="not_held", status=row.status)
        for precondition in policies.RELEASE_PRECONDITIONS:
            precondition(row, actor)
        hold = row.current_hold
        LotEvent.objects.create(
            lot=row,
            type=LotEvent.Type.RELEASED,
            from_status=LotStatus.HELD,
            to_status=LotStatus.RELEASED,
            actor=actor,
            reason=reason,
            source_ref=hold.source_ref if hold else "",
        )
        row.status = LotStatus.RELEASED
        row.current_hold = None
        row.save(update_fields=["status", "current_hold"])
        record_audit(
            actor=actor,
            action="RELEASED",
            entity=row,
            entity_ref=row.code,
            site=row.site,
            reason=reason,
            old_values={"status": "HELD"},
            new_values={"status": "RELEASED"},
        )
        events.emit("lot.released", lot_id=str(row.id))
    return row
