"""Wire shapes of F4, written to match the frontend TypeScript interfaces field by field
(src/features/inspections/types.ts). Keys are snake_case here; the renderer camelCases them.
tests/contract/test_inspection_contract.py checks the keys against those interfaces."""

from django.utils import timezone

from apps.accounts.permissions import user_can
from apps.core.i18n import current_language
from apps.inspections import policies, sampling
from apps.inspections.models import InspectionStatus, TaskStatus
from apps.lots.models import LotStatus


def named(obj) -> dict:
    return {"id": str(obj.pk), "name": obj.name} if obj is not None else {"id": "", "name": ""}


def product_ref(product) -> dict:
    """The product code is its id on screen ('name · id')."""
    return {"id": product.code, "name": product.name}


def person(user) -> dict | None:
    if user is None:
        return None
    return {"id": str(user.pk), "name": user.full_name, "work_id": user.work_id}


def _num(value):
    return None if value is None else float(value)


def characteristic(c) -> dict:
    out = {"id": str(c.pk), "code": c.code, "name": c.name, "type": c.kind, "photo_on_fail": c.photo_on_fail}
    if c.kind == "VARIABLE":
        out.update(
            unit=c.unit.symbol if c.unit_id else None,
            lsl=_num(c.lsl),
            usl=_num(c.usl),
            nominal=_num(c.nominal),
            decimals=c.decimals,
        )
    else:
        out["criterion"] = c.criterion or None
    return {k: v for k, v in out.items() if v is not None}


def correction(k) -> dict:
    return {
        "at": k.corrected_at,
        "by": k.corrected_by.full_name,
        "previous": k.previous,
        "next": k.next,
        "reason": k.reason,
    }


def result_entry(characteristic_obj, r) -> dict:
    if r is None:
        return {
            "characteristic_id": str(characteristic_obj.pk),
            "value": None,
            "attribute": None,
            "result": None,
            "defect_ref": None,
            "not_measured_reason": None,
            "corrections": [],
            "version": 0,
        }
    return {
        "characteristic_id": str(characteristic_obj.pk),
        "value": _num(r.value),
        "attribute": r.attribute or None,
        "result": r.result,
        "recorded_at": r.recorded_at,
        "recorded_by": r.recorded_by.full_name,
        "defect_ref": r.defect_ref or None,
        "not_measured_reason": r.not_measured_reason or None,
        "corrections": [correction(k) for k in r.corrections.all()],
        "version": r.version,
    }


def units(matrix) -> list[dict]:
    return [
        {
            "unit": u.number,
            "serial": u.serial or None,
            "state": policies.unit_state(matrix.results_of(rs)),
            "results": [result_entry(c, r) for c, r in zip(matrix.characteristics, rs, strict=True)],
        }
        for u, rs in matrix.units
    ]


# The table file names its standard in English with this suffix; the API shows it in the user's language
# (Stage 6.1, L4). The stored snapshot is unchanged.
UNVERIFIED_SUFFIX = " (table not verified)"
STANDARD_SUFFIX = {"fr": " (table non vérifiée)", "en": UNVERIFIED_SUFFIX, "ar": " (جدول غير مُتحقَّق منه)"}


def standard_label(s: dict) -> str:
    name = s.get("standard") or ""
    if not name:
        return ""
    base = name.removesuffix(UNVERIFIED_SUFFIX)
    if s.get("table_verified") or not s.get("table_id"):  # fixed and 100 % plans use no table
        return base
    return base + STANDARD_SUFFIX.get(current_language(), STANDARD_SUFFIX["fr"])


def sampling_block(ins) -> dict:
    s = ins.sampling
    return {
        "standard": standard_label(s),
        "edition": s.get("edition") or None,
        "sampling_type": "SINGLE",
        "severity": "NORMAL",
        "inspection_level": s.get("inspection_level") or "",
        "aql": s.get("aql") or "",
        "lot_size": s["lot_size"],
        "code_letter": s.get("table_code_letter") or s.get("code_letter") or "",
        "sample_size": s["sample_size"],
        "acceptance_number": s["acceptance_number"],
        "rejection_number": s["rejection_number"],
        "table_reference": s.get("table_reference") or "",
        "calculated_at": ins.started_at,
        "service_version": s.get("service_version") or sampling.SERVICE_VERSION,
        "request_id": ins.sampling_request_id,
        "explanation": sampling.explanation(s, current_language()),
        # extra, additive: the snapshot that makes the plan reproducible
        "table_id": s.get("table_id") or None,
        "table_verified": bool(s.get("table_verified")),
        "table_checksum": s.get("table_checksum") or None,
        "switching_history": [],  # switching rules are not implemented (normal severity only)
    }


def plan_ref(version) -> dict:
    return {
        "id": version.plan.code,
        "version": version.number,
        "approved_by": version.approved_by.full_name if version.approved_by_id else "",
        "approved_at": version.approved_at,
    }


def inspection(ins, matrix, user) -> dict:
    lot = ins.lot
    s = matrix.summary()
    chars = matrix.characteristics
    resume_char = ins.resume_characteristic_id or (chars[0].pk if chars else None)
    running = ins.status == InspectionStatus.IN_PROGRESS
    lot_held = lot.status == LotStatus.HELD
    return {
        "id": ins.reference,
        "task_id": ins.task.reference if ins.task_id else None,
        "status": ins.status,
        "stage": ins.stage,
        "site": named(ins.site),
        "lot": {
            "code": lot.code,
            "quantity": lot.quantity,
            "work_order": lot.work_order.code if lot.work_order_id else "",
            "status": lot.status,
        },
        "product": product_ref(lot.product),
        "line": named(ins.line),
        "station": ins.station.code,
        "shift": named(ins.shift),
        "plan": plan_ref(ins.plan_version),
        "inspector": person(ins.inspector),
        "sampling": sampling_block(ins),
        "characteristics": [characteristic(c) for c in chars],
        "progress": {
            "units_complete": s["units_complete"],
            "units_total": s["units_total"],
            "passed_units": s["passed_units"],
            "failed_units": s["failed_units"],
            "remaining_units": s["incomplete_units"],
            "defects_logged": s["defects_logged"],
            "not_measured": s["not_measured_units"],
        },
        "outcome": ins.outcome,
        "signature": (
            {"by": person(ins.signed_by), "at": ins.signed_at, "decision": ins.outcome} if ins.signed_at else None
        ),
        "started_at": ins.started_at,
        "resume_at": {"unit": ins.resume_unit, "characteristic_id": str(resume_char) if resume_char else ""},
        "version": ins.version,
        "updated_at": ins.updated_at,
        "allowed_actions": {
            "can_execute": running and not lot_held and user_can(user, "inspection.execute"),
            "can_sign": running and not lot_held and user_can(user, "inspection.sign"),
            # signing does not imply overriding: a separate right, quality manager only
            "can_override": running
            and not lot_held
            and user_can(user, "inspection.sign")
            and user_can(user, "inspection.override"),
        },
    }


def recommendation(rec) -> dict:
    return {
        **{k: rec[k] for k in ("status", "nonconforming_units", "acceptance_number", "rejection_number")},
        "incomplete_units": rec["incomplete_units"],
        "failed_units": [
            {
                "unit": f["unit"],
                "characteristics": [
                    {"id": str(c.pk), "code": c.code, "name": c.name, "defect_ref": r.defect_ref or None}
                    for c, r in f["characteristics"]
                ],
            }
            for f in rec["failed_units"]
        ],
        "computed_at": rec["computed_at"],
    }


def api_task_status(task, now=None) -> str:
    now = now or timezone.now()
    if task.status in (TaskStatus.PENDING, TaskStatus.ASSIGNED) and task.due_at < now:
        return "OVERDUE"
    return task.status


def task(t, now=None) -> dict:
    lot = t.lot
    ins = getattr(t, "inspection", None)
    line = lot.line if lot and lot.line_id else (lot.work_order.line if lot and lot.work_order_id else None)
    return {
        "id": t.reference,
        "site": named(t.site),
        "lot_code": lot.code if lot else "",
        "work_order": lot.work_order.code if lot and lot.work_order_id else "",
        "line": named(line),
        "product": product_ref(lot.product if lot else t.plan_version.plan.product),
        "stage": t.stage,
        "status": api_task_status(t, now),
        "priority": t.priority,
        "assignee": person(t.assignee),
        "due_at": t.due_at,
        "shift": named(t.shift),
        "inspection_id": ins.reference if ins else None,
        "outcome": ins.outcome if ins and ins.outcome != "PENDING" else None,
    }


SYSTEM = {"fr": "Système", "en": "System", "ar": "النظام"}


def system_label() -> str:
    return SYSTEM.get(current_language(), SYSTEM["fr"])
