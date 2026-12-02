"""
F4 business rules. Views only translate HTTP; every rule and every audit event lives here.
References: SRS INSP-01..07, BR-04/05/08/10, data model §5 (C*, S*).
"""

from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone

from apps.accounts.permissions import require, require_site
from apps.audit.services import record
from apps.core.errors import ApiFailure, field_error
from apps.core.models import ReferenceCounter
from apps.masterdata.models import Lot, LotEvent, LotEventType, LotStatus, Shift, Station
from apps.plans.models import InspectionPlan, Kind, SamplingRule, Stage, VersionStatus

from .models import Decision, Inspection, InspectionStatus, InspectionUnit, Result, ResultStatus
from .sampling import SamplingUnavailable, sampling_plan

STAGE_ORDER = [Stage.INCOMING, Stage.IN_PROCESS, Stage.FINAL]
MAX_PIN_ATTEMPTS = 3


# --------------------------------------------------------------------------- lookups
def approved_version(lot: Lot, stage: str):
    plan = InspectionPlan.objects.filter(site=lot.site, product=lot.product, stage=stage, active=True).first()
    return plan.versions.filter(status=VersionStatus.APPROVED).first() if plan else None


def get_inspection(user, reference: str) -> Inspection:
    ins = Inspection.objects.select_related("lot", "plan_version__plan", "line", "station", "shift", "inspector").filter(reference=reference).first()
    if not ins:
        raise ApiFailure(404, "not_found", "Inspection not found.")
    require_site(user, ins.lot.site_id)
    return ins


def get_lot(user, code: str) -> Lot:
    lot = Lot.objects.select_related("product", "work_order__line", "site").filter(code=code, site_id__in=user.site_ids).first()
    if not lot:
        raise ApiFailure(404, "not_found", "Lot not found.")
    return lot


# --------------------------------------------------------------------------- eligibility and start
def eligibility(lot: Lot, stage: str) -> dict:
    version = approved_version(lot, stage)
    result = {"eligible": False, "reason": None, "relatedInspectionId": None, "version": version}
    if lot.status == LotStatus.HELD:
        result["reason"] = "LOT_HELD"
        return result
    open_ins = lot.inspections.filter(stage=stage, status=InspectionStatus.IN_PROGRESS).first()
    if open_ins:
        result.update(reason="IN_PROGRESS", relatedInspectionId=open_ins.reference)
        return result
    done = lot.inspections.filter(stage=stage, status=InspectionStatus.SIGNED).first()
    if done:
        result.update(reason="ALREADY_INSPECTED", relatedInspectionId=done.reference)
        return result
    if not version:
        result["reason"] = "NO_APPROVED_PLAN"
        return result
    result["eligible"] = True
    return result


def _sampling_for(lot: Lot, version):
    if version.sampling_rule == SamplingRule.FULL:
        return ("—", lot.size, 0, 1, "full")
    if version.sampling_rule == SamplingRule.FIXED:
        return ("—", min(version.fixed_size, lot.size), 0, 1, "fixed")
    try:
        p = sampling_plan(lot.size, version.inspection_level, version.aql)
    except SamplingUnavailable as e:
        raise ApiFailure(409, "sampling_unavailable", str(e)) from None
    return (p.code_letter, p.sample_size, p.ac, p.re, p.table_version)


def start_inspection(user, payload: dict) -> Inspection:
    require(user, "inspection.execute")
    lot = get_lot(user, str(payload.get("lotCode", "")))
    stage = payload.get("stage")
    if stage not in STAGE_ORDER:
        raise field_error("stage", "Unknown stage.")
    with transaction.atomic():
        lot = Lot.objects.select_for_update().get(pk=lot.pk)
        e = eligibility(lot, stage)
        if not e["eligible"]:
            raise ApiFailure(409, e["reason"].lower(), e["reason"], inspectionId=e["relatedInspectionId"])
        version = e["version"]
        expected_plan = f"IP-{version.plan.product.code}-{version.plan.stage}"
        if payload.get("planId") and (str(payload["planId"]), payload.get("planVersion", version.number)) != (expected_plan, version.number):
            raise ApiFailure(409, "plan_changed", "The approved plan changed; reload the page.")
        line = lot.work_order.line if lot.work_order else None
        station = Station.objects.filter(line=line, code=payload.get("station", ""), active=True).first() if line else None
        if not station:
            raise field_error("station", "Choose a station of the lot's line.")
        shift = Shift.objects.filter(site=lot.site, id=payload.get("shiftId") or None, active=True).first() if payload.get("shiftId") else None
        now = timezone.now()
        if not shift:  # D14: the server finds the shift from the time
            local = timezone.localtime(now).time()
            shift = next((s for s in Shift.objects.filter(site=lot.site, active=True) if s.covers(local)), None)
        if not shift:
            raise field_error("shiftId", "No shift covers the current time.")
        letter, n, ac, re, table = _sampling_for(lot, version)
        attempt = lot.inspections.filter(stage=stage).count() + 1
        ins = Inspection.objects.create(
            reference=ReferenceCounter.next("INS"), lot=lot, plan_version=version, stage=stage, line=line, station=station, shift=shift,
            inspector=user, attempt=attempt, started_at=now, lot_size=lot.size, inspection_level=version.inspection_level, aql=version.aql,
            code_letter=letter, sample_size=n, ac=ac, re=re, table_version=table,
        )
        InspectionUnit.objects.bulk_create([InspectionUnit(inspection=ins, number=i) for i in range(1, n + 1)])
        lot.status = LotStatus.IN_INSPECTION
        lot.version += 1
        lot.save(update_fields=["status", "version", "updated_at"])
        LotEvent.objects.create(lot=lot, type=LotEventType.INSPECTION_STARTED, user=user, occurred_at=now, inspection=ins)
        record(actor=user, action="INSPECTION_STARTED", entity="Inspection", entity_id=ins.reference, site=lot.site,
               new={"lot": lot.code, "stage": stage, "sampleSize": n, "ac": ac, "re": re, "codeLetter": letter, "table": table})
    return ins


# --------------------------------------------------------------------------- results
def evaluate(char, value: Decimal | None, attribute: str | None) -> str | None:
    """S4: the server decides pass or fail; a missing answer is never a pass."""
    if char.kind == Kind.VARIABLE:
        if value is None:
            return None
        return ResultStatus.FAIL if (char.lsl is not None and value < char.lsl) or (char.usl is not None and value > char.usl) else ResultStatus.PASS
    return attribute if attribute in (ResultStatus.PASS, ResultStatus.FAIL) else None


def unit_state(unit, char_count: int) -> str:
    statuses = [r.status for r in unit.results.all()]
    if ResultStatus.FAIL in statuses:
        return "FAIL"
    if not statuses:
        return "EMPTY"
    if len(statuses) < char_count:
        return "PARTIAL"
    if ResultStatus.NOT_MEASURED in statuses:
        return "NOT_MEASURED"
    return "PASS"


def _display(r: Result | None, char) -> str:
    if r is None:
        return "—"
    if r.status == ResultStatus.NOT_MEASURED:
        return "NOT_MEASURED"
    return str(r.value.normalize()) if char.kind == Kind.VARIABLE and r.value is not None else r.attribute


def save_result(user, ins: Inspection, payload: dict) -> Result:
    require(user, "inspection.execute")
    if ins.status != InspectionStatus.IN_PROGRESS:
        raise ApiFailure(409, "inspection_signed", "Inspection already signed.")  # S7
    if ins.lot.status == LotStatus.HELD:
        raise ApiFailure(409, "lot_held", "Lot placed on hold.")
    try:
        number = int(payload.get("unit"))
    except (TypeError, ValueError):
        raise field_error("unit", "Unknown unit.") from None
    unit = ins.units.filter(number=number).first()
    char = ins.plan_version.characteristics.filter(id=payload.get("characteristicId")).first() if payload.get("characteristicId") else None
    if not unit or not char:  # S3
        raise ApiFailure(400, "validation", "Unknown unit or characteristic.")

    reason_nm = (payload.get("notMeasuredReason") or "").strip()
    value = None
    attribute = ""
    if reason_nm:
        status = ResultStatus.NOT_MEASURED
    elif char.kind == Kind.VARIABLE:
        raw = payload.get("value")
        try:
            value = Decimal(str(raw)) if raw is not None and raw != "" else None
        except InvalidOperation:
            raise field_error("value", "Enter a number.") from None
        if value is None:
            raise field_error("value", "Enter a number.")
        if max(0, -value.normalize().as_tuple().exponent) > char.decimals:  # trailing zeros do not count
            raise field_error("value", f"max_decimals:{char.decimals}")
        status = evaluate(char, value, None)
    else:
        attribute = payload.get("attribute") or ""
        status = evaluate(char, None, attribute)
        if status is None:
            raise field_error("attribute", "Answer pass or fail.")

    correction = (payload.get("correctionReason") or "").strip()
    expected = payload.get("expectedVersion")
    now = timezone.now()
    with transaction.atomic():
        current = Result.objects.select_for_update().filter(inspection_unit=unit, characteristic=char).first()
        current_version = current.version if current else 0
        if expected is not None and int(expected) != current_version:
            raise ApiFailure(409, "version_conflict", "The record changed since you loaded it.", currentVersion=current_version)
        if current and not correction:
            raise ApiFailure(409, "already_recorded", "Result already recorded; a correction reason is required.")
        before = _display(current, char)
        if current:
            current.value, current.attribute, current.status = value, attribute, status
            current.not_measured_reason = reason_nm
            current.recorded_by, current.recorded_at = user, now
            current.version += 1
            current.save()
            result = current
        else:
            result = Result.objects.create(inspection_unit=unit, characteristic=char, value=value, attribute=attribute, status=status,
                                           not_measured_reason=reason_nm, recorded_by=user, recorded_at=now)
        detail = {"unit": number, "characteristicId": str(char.id), "code": char.code, "value": _display(result, char)}
        if current is not None and correction:
            record(actor=user, action="RESULT_CORRECTED", entity="Inspection", entity_id=ins.reference, site=ins.lot.site,
                   old={**detail, "value": before}, new=detail, reason=correction)
        else:
            record(actor=user, action="RESULT_RECORDED", entity="Inspection", entity_id=ins.reference, site=ins.lot.site, new=detail)
        if unit.results.count() == ins.plan_version.characteristics.count() and not unit.completed_at:
            unit.completed_at = now
            unit.save(update_fields=["completed_at", "updated_at"])
        ins.version += 1
        ins.save(update_fields=["version", "updated_at"])
    return result


def assign_serial(user, ins: Inspection, number: int, serial: str) -> InspectionUnit:
    require(user, "inspection.execute")
    serial = (serial or "").strip()
    if not serial:
        raise field_error("serial", "Enter a serial number.")
    unit = ins.units.filter(number=number).first()
    if not unit:
        raise ApiFailure(404, "not_found", "Unknown unit.")
    dup = ins.units.filter(serial=serial).exclude(pk=unit.pk).first()
    if dup:
        raise ApiFailure(409, "duplicate_serial", f"Already assigned to unit {dup.number}", unit=dup.number)
    unit.serial = serial
    unit.save(update_fields=["serial", "updated_at"])
    record(actor=user, action="SERIAL_ASSIGNED", entity="Inspection", entity_id=ins.reference, site=ins.lot.site, new={"unit": number, "serial": serial})
    return unit


# --------------------------------------------------------------------------- decision
def recommendation(ins: Inspection) -> dict:
    """S5: proposal only when every unit is complete; a unit with any failed check is defective."""
    count = ins.plan_version.characteristics.count()
    units = list(ins.units.prefetch_related("results__characteristic"))
    states = [unit_state(u, count) for u in units]
    nonconforming = states.count("FAIL")
    incomplete = sum(1 for s in states if s in ("EMPTY", "PARTIAL"))
    status = "NOT_AVAILABLE" if incomplete else ("REJECT" if nonconforming >= ins.re else "ACCEPT")
    failed = [
        {"unit": u.number, "characteristics": [r.characteristic for r in u.results.all() if r.status == ResultStatus.FAIL]}
        for u, s in zip(units, states) if s == "FAIL"
    ]
    return {"status": status, "nonconforming": nonconforming, "incomplete": incomplete, "failed": failed}


def _is_last_planned_stage(lot: Lot, stage: str) -> bool:
    later = STAGE_ORDER[STAGE_ORDER.index(stage) + 1:]
    return not any(approved_version(lot, s) for s in later)


def sign(user, ins: Inspection, payload: dict) -> Inspection:
    require(user, "inspection.sign")
    decision = payload.get("decision")
    if decision not in (Decision.ACCEPTED, Decision.REJECTED):
        raise field_error("decision", "Choose accept or reject.")
    # The PIN is checked outside the signing transaction so a refused attempt is kept (AUTH-03, AUD-01).
    if user.pin_failed_attempts >= MAX_PIN_ATTEMPTS:
        raise ApiFailure(423, "pin_locked", "PIN locked. Ask an administrator.", attemptsRemaining=0, locked=True)
    if not user.check_pin(str(payload.get("pin", ""))):
        with transaction.atomic():
            user.pin_failed_attempts += 1
            user.save(update_fields=["pin_failed_attempts"])
            record(actor=user, action="PIN_REFUSED", entity="Inspection", entity_id=ins.reference, site=ins.lot.site)
        left = MAX_PIN_ATTEMPTS - user.pin_failed_attempts
        raise ApiFailure(423 if left <= 0 else 422, "pin_locked" if left <= 0 else "pin_invalid", "Wrong PIN.",
                         attemptsRemaining=max(left, 0), locked=left <= 0)
    with transaction.atomic():
        ins = Inspection.objects.select_for_update().select_related("lot").get(pk=ins.pk)
        if payload.get("expectedVersion") is not None and int(payload["expectedVersion"]) != ins.version:
            raise ApiFailure(409, "version_conflict", "The record changed since you loaded it.", currentVersion=ins.version)
        if ins.status != InspectionStatus.IN_PROGRESS:
            raise ApiFailure(409, "inspection_signed", "Already signed.")
        reco = recommendation(ins)
        if reco["status"] == "NOT_AVAILABLE":
            raise ApiFailure(409, "incomplete", "Results incomplete.")
        proposal = Decision.ACCEPTED if reco["status"] == "ACCEPT" else Decision.REJECTED
        reason = (payload.get("overrideReason") or "").strip()
        if decision != proposal and not reason:  # S6 / D16: free choice, but a different decision needs a reason
            raise ApiFailure(400, "override_reason_required", "Give a reason for deciding against the proposal.",
                             errors={"overrideReason": ["required"]})
        now = timezone.now()
        user.pin_failed_attempts = 0
        user.save(update_fields=["pin_failed_attempts"])
        ins.status, ins.decision, ins.proposed_decision = InspectionStatus.SIGNED, decision, proposal
        ins.override_reason = reason if decision != proposal else ""
        ins.defective_units = reco["nonconforming"]
        ins.signed_by, ins.signed_at = user, now
        ins.version += 1
        ins.save()
        record(actor=user, action="SIGNED", entity="Inspection", entity_id=ins.reference, site=ins.lot.site,
               new={"decision": decision, "proposal": proposal, "defectiveUnits": reco["nonconforming"]}, reason=ins.override_reason)
        lot = Lot.objects.select_for_update().get(pk=ins.lot_id)
        if decision == Decision.REJECTED:  # S8 / BR-08
            lot.status = LotStatus.HELD
            LotEvent.objects.create(lot=lot, type=LotEventType.HOLD, user=None, occurred_at=now, inspection=ins,
                                    reason=f"{ins.reference}: {reco['nonconforming']} ≥ Re {ins.re}")
            record(actor=None, action="LOT_HELD", entity="Lot", entity_id=lot.code, site=lot.site, new={"inspection": ins.reference})
        else:  # S10: accepted only after the last planned stage
            lot.status = LotStatus.ACCEPTED if _is_last_planned_stage(lot, ins.stage) else LotStatus.AWAITING
            LotEvent.objects.create(lot=lot, type=LotEventType.ACCEPTED, user=user, occurred_at=now, inspection=ins)
        lot.version += 1
        lot.save(update_fields=["status", "version", "updated_at"])
    return ins


def release_lot(user, lot: Lot, reason: str, expected_version) -> Lot:
    """BR-10: only a quality manager releases a held lot, with a reason. S9: nothing else releases it."""
    require(user, "lot.release")
    reason = (reason or "").strip()
    if not reason:
        raise field_error("reason", "required")
    with transaction.atomic():
        lot = Lot.objects.select_for_update().get(pk=lot.pk)
        if expected_version is not None and int(expected_version) != lot.version:
            raise ApiFailure(409, "version_conflict", "The record changed since you loaded it.", currentVersion=lot.version)
        if lot.status != LotStatus.HELD:
            raise ApiFailure(409, "not_held", "Lot is no longer on hold.")
        now = timezone.now()
        lot.status = LotStatus.RELEASED
        lot.version += 1
        lot.save(update_fields=["status", "version", "updated_at"])
        LotEvent.objects.create(lot=lot, type=LotEventType.RELEASE, user=user, occurred_at=now, reason=reason)
        record(actor=user, action="LOT_RELEASED", entity="Lot", entity_id=lot.code, site=lot.site, reason=reason)
    return lot
