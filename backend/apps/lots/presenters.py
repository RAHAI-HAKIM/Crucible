"""Lot wire shapes for src/features/lots/types.ts (LotDetail, HeldLotSummary) and the start page's LotOption."""

from apps.accounts.permissions import user_can
from apps.core.i18n import current_language
from apps.lots.models import LotEvent, LotStatus

TEXT = {
    "fr": {
        "rejected": "{nc} unités non conformes ≥ Re {re} · NQA {aql}",
        "rejected_no_aql": "{nc} unités non conformes ≥ Re {re}",
        "rejected_override": "Rejeté contre la proposition : {reason}",
        "critical": "Défaut critique {ref}",
        "critical_rule": "Système · règle défaut critique",
        "system": "Système",
        "on_signature": "Système · à la signature de {who}",
        "responsible": "Responsable qualité",
    },
    "en": {
        "rejected": "{nc} nonconforming units ≥ Re {re} · AQL {aql}",
        "rejected_no_aql": "{nc} nonconforming units ≥ Re {re}",
        "rejected_override": "Rejected against the proposal: {reason}",
        "critical": "Critical defect {ref}",
        "critical_rule": "System · critical-defect rule",
        "system": "System",
        "on_signature": "System · on signature by {who}",
        "responsible": "Quality manager",
    },
    "ar": {
        "rejected": "{nc} وحدات غير مطابقة ≥ Re {re} · AQL {aql}",
        "rejected_no_aql": "{nc} وحدات غير مطابقة ≥ Re {re}",
        "rejected_override": "رُفض خلافاً للاقتراح: {reason}",
        "critical": "عيب حرج {ref}",
        "critical_rule": "النظام · قاعدة العيب الحرج",
        "system": "النظام",
        "on_signature": "النظام · عند توقيع {who}",
        "responsible": "مدير الجودة",
    },
}


# Lot status names for the history line "from → to", worded as the frontend's enums.lotStatus (Stage 6.1, L5).
STATUS_NAMES = {
    "fr": {
        "IN_PRODUCTION": "En production",
        "AWAITING": "En attente de contrôle",
        "IN_INSPECTION": "En contrôle",
        "ACCEPTED": "Accepté",
        "HELD": "Bloqué",
        "RELEASED": "Libéré",
        "CLOSED": "Clôturé",
    },
    "en": {
        "IN_PRODUCTION": "In production",
        "AWAITING": "Awaiting inspection",
        "IN_INSPECTION": "In inspection",
        "ACCEPTED": "Accepted",
        "HELD": "On hold",
        "RELEASED": "Released",
        "CLOSED": "Closed",
    },
    "ar": {
        "IN_PRODUCTION": "قيد الإنتاج",
        "AWAITING": "بانتظار الفحص",
        "IN_INSPECTION": "قيد الفحص",
        "ACCEPTED": "مقبول",
        "HELD": "موقوف",
        "RELEASED": "مُفرج عنه",
        "CLOSED": "مغلق",
    },
}


def _status(code: str) -> str:
    return STATUS_NAMES.get(current_language(), STATUS_NAMES["fr"]).get(code, code)


def _t(key: str, **kw) -> str:
    return TEXT.get(current_language(), TEXT["fr"])[key].format(**kw)


def _named(obj) -> dict:
    return {"id": str(obj.pk), "name": obj.name} if obj is not None else {"id": "", "name": ""}


def _product(p) -> dict:
    return {"id": p.code, "name": p.name}


def _line(lot):
    if lot.line_id:
        return lot.line
    return lot.work_order.line if lot.work_order_id else None


def hold_reason(event: LotEvent) -> str:
    d = event.details or {}
    if d.get("kind") == "CRITICAL_DEFECT":
        return _t("critical", ref=d.get("defect_ref") or event.source_ref)
    if d.get("kind") == "INSPECTION_REJECTED" and d.get("override_reason"):
        return _t("rejected_override", reason=d["override_reason"])
    if d.get("kind") == "INSPECTION_REJECTED":
        key = "rejected" if d.get("aql") else "rejected_no_aql"
        return _t(key, nc=d.get("nonconforming_units"), re=d.get("rejection_number"), aql=d.get("aql"))
    return event.reason


def placed_by(event: LotEvent) -> str:
    if event.actor_id:
        return event.actor.full_name
    if (event.details or {}).get("kind") == "CRITICAL_DEFECT":
        return _t("critical_rule")
    who = (event.details or {}).get("signed_by")
    return _t("on_signature", who=who) if who else _t("system")


def lot_option(lot) -> dict:
    return {
        "code": lot.code,
        "work_order": lot.work_order.code if lot.work_order_id else "",
        "quantity": lot.quantity,
        "produced_at": lot.produced_at,
        "status": lot.status,
    }


def held_summary(lot) -> dict:
    hold = lot.current_hold
    return {
        "code": lot.code,
        "product": _product(lot.product),
        "line": _named(_line(lot)),
        "reason": hold_reason(hold) if hold else "",
        "held_at": hold.occurred_at if hold else lot.updated_at,
    }


HISTORY_ACTION = {
    LotEvent.Type.CREATED: "LOT_PRODUCED",
    LotEvent.Type.HELD: "LOT_HELD",
    LotEvent.Type.RELEASED: "LOT_RELEASED",
}


def history_action(event: LotEvent) -> str:
    if event.type in HISTORY_ACTION:
        return HISTORY_ACTION[event.type]
    if event.trigger == "INSPECTION_STARTED":
        return "INSPECTION_STARTED"
    if event.to_status == LotStatus.ACCEPTED:
        return "LOT_ACCEPTED"
    return "STATUS_CHANGED"


def history_row(event: LotEvent) -> dict:
    row = {
        "id": str(event.pk),
        "at": event.occurred_at,
        "action": history_action(event),
        "actor": event.actor.full_name if event.actor_id else _t("system"),
    }
    if event.source_ref:
        row["ref"] = event.source_ref
    elif event.type == LotEvent.Type.STATUS_CHANGED and history_action(event) == "STATUS_CHANGED":
        row["ref"] = f"{_status(event.from_status)} → {_status(event.to_status)}"
    if event.reason and event.type != LotEvent.Type.HELD:
        row["reason"] = event.reason
    elif event.type == LotEvent.Type.HELD:
        row["reason"] = hold_reason(event)
    return row


def _chain(lot) -> list[dict]:
    from apps.inspections.models import InspectionStatus

    nodes, seen_versions = [], set()
    for ins in lot.inspections.select_related("plan_version__plan").order_by("started_at"):
        v = ins.plan_version
        if v.pk not in seen_versions:
            seen_versions.add(v.pk)
            nodes.append({"kind": "PLAN", "ref": f"{v.plan.code} v{v.number}", "status": v.status, "tone": "ok"})
        if ins.status == InspectionStatus.IN_PROGRESS:
            nodes.append({"kind": "INSPECTION", "ref": ins.reference, "status": "IN_PROGRESS", "tone": "warn"})
        else:
            tone = "ok" if ins.outcome == "ACCEPTED" else "bad" if ins.outcome == "REJECTED" else "neutral"
            nodes.append({"kind": "INSPECTION", "ref": ins.reference, "status": ins.outcome, "tone": tone})
    for d in lot.defects.select_related("severity").order_by("detected_at")[:10]:
        tone = "neutral" if d.status == "REJECTED" else "bad" if d.severity.is_critical else "warn"
        nodes.append({"kind": "DEFECT", "ref": d.reference, "status": d.severity.code, "tone": tone})
    if lot.events.filter(type=LotEvent.Type.RELEASED).exists():
        nodes.append({"kind": "RELEASE", "ref": lot.code, "status": "RELEASED", "tone": "ok"})
    return nodes


def lot_detail(lot, user) -> dict:
    events = list(lot.events.select_related("actor").order_by("occurred_at", "id"))
    last_hold = next((e for e in reversed(events) if e.type == LotEvent.Type.HELD), None)
    last_release = next((e for e in reversed(events) if e.type == LotEvent.Type.RELEASED), None)
    hold = None
    if last_hold:
        hold = {
            "trigger": last_hold.trigger,
            "source_ref": last_hold.source_ref,
            "reason": hold_reason(last_hold),
            "held_at": last_hold.occurred_at,
            "placed_by": placed_by(last_hold),
            "responsible": _t("responsible"),
            "affected_quantity": lot.quantity,
        }
    release = None
    if last_release and (last_hold is None or last_release.occurred_at >= last_hold.occurred_at):
        release = {"by": last_release.actor.full_name, "at": last_release.occurred_at, "reason": last_release.reason}
    return {
        "code": lot.code,
        "product": _product(lot.product),
        "work_order": lot.work_order.code if lot.work_order_id else "",
        "quantity": lot.quantity,
        "line": _named(_line(lot)),
        "status": lot.status,
        "hold": hold,
        "release": release,
        "containment": [],  # containment is F6 (not in v1)
        "history": [history_row(e) for e in reversed(events)],
        "chain": _chain(lot),
        "related_defects": [
            {
                "ref": d.reference,
                "title": d.title,
                "severity": d.severity.code,
                "status": d.status,
                "detected_at": d.detected_at,
            }
            for d in lot.defects.select_related("severity").order_by("-detected_at")
        ],
        "ncr_ref": None,  # no NCR in v1 (decision 7)
        "version": lot.version,
        "updated_at": lot.updated_at,
        "allowed_actions": {"can_release": lot.status == LotStatus.HELD and user_can(user, "lot.release")},
    }
