"""F4 writes. Each public function checks the user's right and site, runs in one transaction with its
audit events, and raises ApiError subclasses that the API turns into the frontend's error codes."""

from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone

from apps.accounts.permissions import user_can
from apps.accounts.pin import verify_pin
from apps.audit.services import record_audit
from apps.core import events
from apps.core.errors import ApiError, Conflict, VersionConflict, VersionRequired
from apps.core.middleware import current_request_id
from apps.core.references import next_reference
from apps.core.scoping import user_site_ids
from apps.inspections import policies, sampling
from apps.inspections.models import (
    OPEN_TASK_STATUSES,
    Inspection,
    InspectionStatus,
    InspectionTask,
    InspectionUnit,
    Outcome,
    Result,
    ResultCorrection,
    TaskStatus,
)
from apps.lots import services as lot_services
from apps.lots.models import Lot, LotStatus
from apps.masterdata.models import Shift, Station
from apps.plans.models import CharacteristicKind, PlanVersion, Stage, VersionStatus


def _require(user, action: str):
    if not user_can(user, action):
        raise ApiError("Your role does not allow this action.", code="permission_denied")


def _field_error(field_name: str, code: str, message: str = ""):
    return ValidationError({field_name: ValidationError(message or code, code=code)})


# --- eligibility -------------------------------------------------------------------------------------


def approved_version_for(lot: Lot, stage: str) -> PlanVersion | None:
    return (
        PlanVersion.objects.filter(
            status=VersionStatus.APPROVED,
            plan__active=True,
            plan__site_id=lot.site_id,
            plan__product_id=lot.product_id,
            plan__stage=stage,
        )
        .select_related("plan", "approved_by")
        .first()
    )


@dataclass
class Eligibility:
    eligible: bool
    reason: str | None
    related: Inspection | None
    version: PlanVersion | None
    extra: dict = field(default_factory=dict)


def eligibility(lot: Lot, stage: str) -> Eligibility:
    """Same order as the frontend contract: hold, closed, not complete, existing inspection, plan."""
    version = approved_version_for(lot, stage)

    def no(reason, related=None):
        return Eligibility(False, reason, related, version)

    if lot.status == LotStatus.HELD:
        return no("LOT_HELD")
    if lot.status == LotStatus.CLOSED:
        return no("LOT_CLOSED")
    if lot.status == LotStatus.IN_PRODUCTION:
        return no("LOT_NOT_COMPLETE")
    existing = (
        lot.inspections.filter(stage=stage)
        .exclude(status=InspectionStatus.CANCELLED)
        .order_by("-attempt")
        .first()
    )
    if existing:
        if existing.status == InspectionStatus.IN_PROGRESS:
            return no("IN_PROGRESS", existing)
        if existing.outcome == Outcome.ACCEPTED:
            return no("ALREADY_INSPECTED", existing)
        # Re-inspection (attempt > 1) is allowed after a REJECTED inspection once the lot is no longer held.
    running = lot.inspections.filter(status=InspectionStatus.IN_PROGRESS).first()
    if running:  # another stage is being inspected; a lot is in one inspection at a time
        return no("IN_PROGRESS", running)
    if version is None:
        return no("NO_APPROVED_PLAN")
    return Eligibility(True, None, existing, version)


def applicable_stages(lot: Lot) -> list[str]:
    """Stages that apply to a lot by its origin (interpretation, docs/decisions.md): incoming for supplier
    lots, in-process and final for work-order lots. Shared with task generation."""
    return [Stage.INCOMING] if lot.supplier_id else [Stage.IN_PROCESS, Stage.FINAL]


def remaining_stages(lot: Lot) -> list[str]:
    """Applicable stages that have an approved plan and no signed inspection yet (decisions 48 and 54).
    A rejected stage counts as done unless re-inspected: the lot was held, and after a quality manager's
    release with a reason it may either continue to the next stage or be re-inspected at the rejected stage
    (decision 55). Called inside the signing transaction, after the current inspection was saved as COMPLETED."""
    done = set(lot.inspections.filter(status=InspectionStatus.COMPLETED).values_list("stage", flat=True))
    return [s for s in applicable_stages(lot) if s not in done and approved_version_for(lot, s) is not None]


# --- start an inspection -----------------------------------------------------------------------------


def create_inspection(
    *,
    actor,
    lot_code: str,
    stage: str,
    plan_id: str,
    plan_version: int,
    shift_id: str,
    station: str,
    task_id: str | None = None,
) -> Inspection:
    _require(actor, "inspection.execute")
    if stage not in Stage.values:
        raise _field_error("stage", "invalid_choice")
    lot = Lot.objects.filter(code=lot_code, site_id__in=user_site_ids(actor)).select_related("work_order").first()
    if lot is None:
        raise _field_error("lot_code", "not_found")

    check = eligibility(lot, stage)
    if not check.eligible:
        if check.reason in ("IN_PROGRESS", "ALREADY_INSPECTED"):
            raise Conflict(
                "An inspection already exists for this lot.",
                code="duplicate_inspection",
                inspection_id=check.related.reference,
                reason=check.reason,
            )
        codes = {
            "LOT_HELD": "lot_held",
            "LOT_CLOSED": "lot_closed",
            "LOT_NOT_COMPLETE": "lot_not_complete",
            "NO_APPROVED_PLAN": "no_approved_plan",
        }
        raise Conflict("This lot cannot be inspected now.", code=codes[check.reason], reason=check.reason)

    version = check.version
    if version.plan.code != plan_id or version.number != plan_version:
        raise Conflict(
            "The approved plan version changed. Reload and confirm the new version.",
            code="plan_version_changed",
            plan_id=version.plan.code,
            current_version=version.number,
        )

    shift = Shift.objects.filter(pk=_uuid_or_none(shift_id), site_id=lot.site_id, active=True).first()
    if shift is None:
        raise _field_error("shift_id", "invalid_choice")
    line_id = lot.line_id or (lot.work_order.line_id if lot.work_order_id else None)
    stations = Station.objects.filter(code=station, active=True)
    stations = stations.filter(line_id=line_id) if line_id else stations.filter(line__site_id=lot.site_id)
    station_row = stations.first()
    if station_row is None:
        raise _field_error("station", "invalid_choice")

    task = None
    if task_id:
        task = InspectionTask.objects.filter(reference=task_id, site_id=lot.site_id).first()
        if task is None:
            raise _field_error("task_id", "not_found")
        if task.lot_id != lot.pk or task.stage != stage or task.status not in OPEN_TASK_STATUSES:
            raise Conflict("This task does not match the lot and stage, or is closed.", code="task_mismatch")
        if hasattr(task, "inspection"):
            raise Conflict(
                "This task already has an inspection.",
                code="duplicate_inspection",
                inspection_id=task.inspection.reference,
            )

    if task is None:
        # An inspection started without a task (start page) takes over the open task of the same tracking
        # operation, if there is one, so the schedule never shows a second, orphaned task (decision 47).
        task = (
            InspectionTask.objects.filter(lot=lot, stage=stage, status__in=OPEN_TASK_STATUSES, inspection__isnull=True)
            .order_by("due_at")
            .first()
        )

    plan = sampling.plan_for_version(version, lot.quantity)
    now = timezone.now()
    try:
        with transaction.atomic():
            Lot.objects.select_for_update().get(pk=lot.pk)
            last_attempt = Inspection.objects.filter(lot=lot, stage=stage).aggregate(m=Max("attempt"))["m"] or 0
            attempt = last_attempt + 1
            first_char = version.characteristics.order_by("position").first()
            inspection = Inspection.objects.create(
                reference=next_reference("INS"),
                site_id=lot.site_id,
                lot=lot,
                stage=stage,
                attempt=attempt,
                task=task,
                plan_version=version,
                line_id=line_id,
                station=station_row,
                shift=shift,
                inspector=actor,
                sampling=plan.as_dict(),
                sample_size=plan.sample_size,
                acceptance_number=plan.acceptance_number,
                rejection_number=plan.rejection_number,
                sampling_request_id=current_request_id() or "",
                started_at=now,
                resume_characteristic=first_char,
            )
            InspectionUnit.objects.bulk_create(
                [InspectionUnit(inspection=inspection, number=n) for n in range(1, plan.sample_size + 1)]
            )
            lot_services.change_status(
                lot, LotStatus.IN_INSPECTION, actor=actor, trigger="INSPECTION_STARTED", source_ref=inspection.reference
            )
            if task is not None:
                task.status = TaskStatus.IN_PROGRESS
                task.assignee = task.assignee or actor
                task.save(update_fields=["status", "assignee"])
            detail = f"{lot.code} · {stage} · {version.plan.code} v{version.number}"
            if attempt > 1:
                detail = f"{detail} · attempt {attempt}"
            _audit(
                inspection,
                actor,
                "INSPECTION_CREATED",
                detail=detail,
            )
            _audit(
                inspection,
                actor,
                "SAMPLING_CALCULATED",
                detail=(
                    f"n = {plan.sample_size} · Ac = {plan.acceptance_number} · Re = {plan.rejection_number}"
                    + (f" · {plan.table_id}" if plan.table_id else "")
                ),
                extra={"sampling": plan.as_dict()},
            )
    except IntegrityError:
        existing = Inspection.objects.filter(lot=lot, stage=stage).order_by("-attempt").first()
        raise Conflict(
            "An inspection already exists for this lot.",
            code="duplicate_inspection",
            inspection_id=existing.reference if existing else None,
        ) from None
    return inspection


def _uuid_or_none(value):
    import uuid

    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def _audit(inspection, actor, action, *, detail="", before=None, after=None, reason="", extra=None):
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
        entity=inspection,
        entity_ref=inspection.reference,
        site=inspection.site,
        new_values=values,
        reason=reason,
    )


# --- results matrix -----------------------------------------------------------------------------------


@dataclass
class Matrix:
    characteristics: list
    units: list  # [(InspectionUnit, [Result | None per characteristic])]

    def results_of(self, unit_results) -> list[str | None]:
        return [r.result if r else None for r in unit_results]

    def states(self) -> list[str]:
        return [policies.unit_state(self.results_of(rs)) for _, rs in self.units]

    def summary(self) -> dict:
        states = self.states()
        complete = [policies.unit_complete(self.results_of(rs)) for _, rs in self.units]
        not_measured = sum(1 for _, rs in self.units if policies.NOT_MEASURED in self.results_of(rs))
        return {
            "units_total": len(self.units),
            "units_complete": sum(complete),
            "incomplete_units": len(self.units) - sum(complete),
            "passed_units": states.count("PASS"),
            "failed_units": states.count("FAIL"),
            "not_measured_units": not_measured,
            "defects_logged": sum(1 for _, rs in self.units for r in rs if r and r.defect_ref),
        }


def load_matrix(inspection: Inspection) -> Matrix:
    chars = list(inspection.plan_version.characteristics.select_related("unit").order_by("position"))
    index = {c.pk: i for i, c in enumerate(chars)}
    units = list(inspection.units.order_by("number"))
    by_unit = {u.pk: [None] * len(chars) for u in units}
    results = (
        Result.objects.filter(unit__inspection=inspection)
        .select_related("recorded_by")
        .prefetch_related("corrections__corrected_by")
    )
    for r in results:
        by_unit[r.unit_id][index[r.characteristic_id]] = r
    return Matrix(chars, [(u, by_unit[u.pk]) for u in units])


def recommendation(inspection: Inspection, matrix: Matrix | None = None) -> dict:
    matrix = matrix or load_matrix(inspection)
    s = matrix.summary()
    status = policies.recommendation_status(
        incomplete_units=s["incomplete_units"],
        nonconforming_units=s["failed_units"],
        rejection_number=inspection.rejection_number,
    )
    failed = []
    for unit, rs in matrix.units:
        bad = [(c, r) for c, r in zip(matrix.characteristics, rs, strict=True) if r and r.result == policies.FAIL]
        if bad:
            failed.append({"unit": unit.number, "characteristics": bad})
    return {
        "status": status,
        "nonconforming_units": s["failed_units"],
        "acceptance_number": inspection.acceptance_number,
        "rejection_number": inspection.rejection_number,
        "incomplete_units": s["incomplete_units"],
        "failed_units": failed,
        "computed_at": timezone.now(),
    }


# --- record and correct results ------------------------------------------------------------------------


def _assert_running(inspection: Inspection):
    if inspection.status != InspectionStatus.IN_PROGRESS:
        raise Conflict("This inspection is already signed.", code="inspection_signed", status=inspection.status)


def _assert_lot_not_held(inspection: Inspection):
    status = Lot.objects.filter(pk=inspection.lot_id).values_list("status", flat=True).first()
    if status == LotStatus.HELD:
        raise Conflict("The lot was placed on hold. Results can no longer be recorded.", code="lot_held")


def _parse_value(raw) -> Decimal | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, bool):
        raise _field_error("value", "invalid")
    try:
        value = Decimal(str(raw))
    except (InvalidOperation, ValueError):
        raise _field_error("value", "invalid") from None
    if not value.is_finite() or abs(value) >= Decimal("1e8"):
        raise _field_error("value", "invalid")
    return value


def _display(characteristic, result: str | None, value, attribute) -> str:
    if result == policies.NOT_MEASURED:
        return "NOT_MEASURED"
    if result is None:
        return ""
    if characteristic.kind == CharacteristicKind.VARIABLE:
        return f"{Decimal(value):.{characteristic.decimals}f}"
    return attribute or ""


def _snapshot(result: Result) -> dict:
    return {
        "value": None if result.value is None else str(result.value),
        "attribute": result.attribute or None,
        "result": result.result,
        "not_measured_reason": result.not_measured_reason or None,
    }


@dataclass
class SavedResult:
    result: Result
    unit: InspectionUnit
    unit_state: str
    inspection_version: int


def save_result(
    inspection: Inspection,
    *,
    actor,
    unit_number: int,
    characteristic_id,
    value=None,
    attribute: str | None = None,
    not_measured_reason: str | None = None,
    correction_reason: str | None = None,
    expected_version: int | None,
) -> SavedResult:
    _require(actor, "inspection.execute")
    if expected_version is None:
        raise VersionRequired()
    not_measured_reason = (not_measured_reason or "").strip()
    correction_reason = (correction_reason or "").strip()

    with transaction.atomic():
        ins = Inspection.objects.select_for_update().select_related("site", "plan_version").get(pk=inspection.pk)
        _assert_running(ins)
        _assert_lot_not_held(ins)
        unit = InspectionUnit.objects.filter(inspection=ins, number=unit_number).first()
        if unit is None:
            raise _field_error("unit", "not_found")
        char = ins.plan_version.characteristics.filter(pk=_uuid_or_none(characteristic_id)).first()
        if char is None:
            raise _field_error("characteristic_id", "not_found")

        row = Result.objects.select_for_update().filter(unit=unit, characteristic=char).first()
        current = row.version if row else 0
        if int(expected_version) != current:
            raise VersionConflict(current_version=current)
        if row is not None and not correction_reason:
            raise Conflict("This result is already recorded. A correction needs a reason.", code="already_recorded")

        # the new content
        if not_measured_reason:
            new_value, new_attr, new_result = None, "", policies.NOT_MEASURED
        elif char.kind == CharacteristicKind.VARIABLE:
            new_value = _parse_value(value)
            if new_value is None:
                raise _field_error("value", "required")
            if policies.decimals_of(str(value)) > char.decimals:
                raise _field_error("value", f"max_decimals:{char.decimals}")
            new_attr = ""
            new_result = policies.evaluate(char, new_value, None)
        else:
            if attribute not in ("PASS", "FAIL"):
                raise _field_error("attribute", "required" if not attribute else "invalid_choice")
            new_value, new_attr = None, attribute
            new_result = policies.evaluate(char, None, attribute)

        now = timezone.now()
        if row is None:
            row = Result(unit=unit, characteristic=char)
            previous = None
        else:
            previous = (_snapshot(row), _display(char, row.result, row.value, row.attribute))
        row.value = new_value
        row.attribute = new_attr
        row.result = new_result
        row.not_measured_reason = not_measured_reason
        row.recorded_by = actor
        row.recorded_at = now
        row.save()
        shown = _display(char, new_result, new_value, new_attr)
        detail = f"Unit {unit.number:02d} · {char.code}"
        if previous is not None:
            ResultCorrection.objects.create(
                result=row,
                previous=previous[1],
                next=shown,
                previous_data=previous[0],
                next_data=_snapshot(row),
                reason=correction_reason,
                corrected_by=actor,
                corrected_at=now,
            )
            _audit(
                ins, actor, "RESULT_CORRECTED", detail=detail, before=previous[1], after=shown, reason=correction_reason
            )
        else:
            _audit(ins, actor, "RESULT_RECORDED", detail=f"{detail} · {shown}", reason=not_measured_reason)

        # where the inspector continues: next characteristic of this unit, else first of the next unit
        chars = list(ins.plan_version.characteristics.order_by("position").values_list("pk", flat=True))
        pos = chars.index(char.pk)
        if pos + 1 < len(chars):
            ins.resume_unit, ins.resume_characteristic_id = unit.number, chars[pos + 1]
        else:
            ins.resume_unit, ins.resume_characteristic_id = min(unit.number + 1, ins.sample_size), chars[0]
        ins.save(update_fields=["resume_unit", "resume_characteristic"])

        unit_results = dict(Result.objects.filter(unit=unit).values_list("characteristic_id", "result"))
        state = policies.unit_state([unit_results.get(pk) for pk in chars])
    return SavedResult(result=row, unit=unit, unit_state=state, inspection_version=ins.version)


def assign_serial(inspection: Inspection, *, actor, unit_number: int, serial: str) -> InspectionUnit:
    _require(actor, "inspection.execute")
    serial = (serial or "").strip()
    if not serial:
        raise _field_error("serial", "required")
    if len(serial) > 80:
        raise _field_error("serial", "max_length")
    with transaction.atomic():
        ins = Inspection.objects.select_for_update().select_related("site").get(pk=inspection.pk)
        _assert_running(ins)
        unit = InspectionUnit.objects.select_for_update().filter(inspection=ins, number=unit_number).first()
        if unit is None:
            raise ApiError("Unknown unit.", code="not_found")
        other = InspectionUnit.objects.filter(inspection=ins, serial=serial).exclude(pk=unit.pk).first()
        if other:
            raise Conflict(f"Already assigned to unit {other.number}.", code="duplicate_serial", unit=other.number)
        before = unit.serial
        unit.serial = serial
        unit.save(update_fields=["serial"])
        _audit(ins, actor, "SERIAL_ASSIGNED", detail=f"Unit {unit.number:02d}", before=before or None, after=serial)
    return unit


# --- signing ---------------------------------------------------------------------------------------------


@dataclass
class SignOutcome:
    inspection: Inspection
    lot: Lot


class OverrideNotAllowed(ApiError):
    status_code = 403


def _check_signable(ins: Inspection, expected_version: int, decision: str, override_reason: str, actor) -> dict:
    if ins.version != expected_version:
        raise VersionConflict(current_version=ins.version)
    _assert_running(ins)
    if Lot.objects.filter(pk=ins.lot_id, status=LotStatus.HELD).exists():
        raise Conflict("The lot was placed on hold during the inspection.", code="lot_held")
    rec = recommendation(ins)
    if rec["status"] == "NOT_AVAILABLE":
        raise Conflict(
            "Results are incomplete. Every unit needs a PASS or FAIL result for each characteristic.",
            code="incomplete",
            incomplete_units=rec["incomplete_units"],
        )
    # Spec F4: a decision may differ from the proposal "with a recorded reason" (proposal item 12). Only a
    # quality manager may make it (`inspection.override`, decision of 21 December 2026); an inspector signs
    # the proposal. The right is checked before the reason, and before the PIN.
    if decision != policies.DECISION_FOR[rec["status"]]:
        if not user_can(actor, "inspection.override"):
            raise OverrideNotAllowed(
                "Only a quality manager can decide against the system's proposal.", code="override_not_allowed"
            )
        if not override_reason:
            raise _field_error("override_reason", "required", "A decision against the proposal needs a reason.")
    return rec


def sign_inspection(
    inspection: Inspection, *, actor, decision: str, pin: str, expected_version, override_reason: str = ""
) -> SignOutcome:
    _require(actor, "inspection.sign")
    override_reason = (override_reason or "").strip()
    if decision not in ("ACCEPTED", "REJECTED"):
        raise _field_error("decision", "invalid_choice")
    if expected_version is None:
        raise VersionRequired()
    expected_version = int(expected_version)

    # Check the state before asking for the PIN, so a stale screen does not burn PIN attempts.
    _check_signable(Inspection.objects.get(pk=inspection.pk), expected_version, decision, override_reason, actor)
    verify_pin(actor, pin)  # its own durable transaction (apps/accounts/pin.py)

    with transaction.atomic():
        ins = (
            Inspection.objects.select_for_update(of=("self",))
            .select_related("site", "lot", "task")
            .get(pk=inspection.pk)
        )
        rec = _check_signable(ins, expected_version, decision, override_reason, actor)
        overridden = decision != policies.DECISION_FOR[rec["status"]]
        now = timezone.now()
        ins.status = InspectionStatus.COMPLETED
        ins.outcome = Outcome.ACCEPTED if decision == "ACCEPTED" else Outcome.REJECTED
        ins.signed_by = actor
        ins.signed_at = now
        ins.recommendation_at_signing = {
            "status": rec["status"],
            "nonconforming_units": rec["nonconforming_units"],
            "acceptance_number": rec["acceptance_number"],
            "rejection_number": rec["rejection_number"],
        }
        ins.override_reason = override_reason if overridden else ""
        ins.save(
            update_fields=[
                "status",
                "outcome",
                "signed_by",
                "signed_at",
                "recommendation_at_signing",
                "override_reason",
            ]
        )
        _audit(
            ins,
            actor,
            "SIGNED",
            detail=decision,
            reason=ins.override_reason,
            extra={"proposal": policies.DECISION_FOR[rec["status"]], "overridden": overridden},
        )
        if ins.task_id:
            task = InspectionTask.objects.select_for_update().get(pk=ins.task_id)
            task.status = TaskStatus.COMPLETED
            task.save(update_fields=["status"])

        if ins.outcome == Outcome.ACCEPTED:
            remaining = remaining_stages(ins.lot)
            if remaining:
                # Multi-stage life cycle (decision 48): the lot is accepted only after the last applicable
                # stage; until then it goes back to AWAITING for the next stage.
                lot = lot_services.change_status(
                    ins.lot, LotStatus.AWAITING, actor=actor, trigger="INSPECTION_ACCEPTED", source_ref=ins.reference
                )
                _audit(
                    ins,
                    actor,
                    "STATUS_CHANGED",
                    detail=f"{lot.code} · {LotStatus.AWAITING} · {', '.join(remaining)}",
                    extra={"remaining_stages": remaining},
                )
            else:
                lot = lot_services.change_status(
                    ins.lot, LotStatus.ACCEPTED, actor=actor, trigger="INSPECTION_ACCEPTED", source_ref=ins.reference
                )
                _audit(ins, actor, "LOT_ACCEPTED", detail=lot.code)
        else:
            details = {
                "kind": "INSPECTION_REJECTED",
                "nonconforming_units": rec["nonconforming_units"],
                "rejection_number": rec["rejection_number"],
                "aql": ins.sampling.get("aql") or None,
                "signed_by": actor.full_name,
                "override_reason": ins.override_reason or None,
            }
            lot = lot_services.hold_lot(
                ins.lot, trigger="INSPECTION_REJECTED", source_ref=ins.reference, actor=None, details=details
            )
            _audit(ins, None, "LOT_HELD", detail=lot.code)
        events.emit("inspection.signed", inspection_id=str(ins.pk), outcome=ins.outcome, lot_id=str(ins.lot_id))
    return SignOutcome(inspection=ins, lot=lot)
