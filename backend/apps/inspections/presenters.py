"""Builds the JSON shapes of frontend/src/features/inspections/types.ts and lots/types.ts, per language."""

from apps.accounts.permissions import can
from apps.audit.models import AuditEvent
from apps.masterdata.models import LotEventType, LotStatus
from apps.plans.models import Kind

from . import services
from .models import InspectionStatus, ResultStatus

ROLE_LABEL = {
    "QUALITY_MANAGER": {"fr": "Responsable qualité", "ar": "مدير الجودة", "en": "Quality manager"},
    "QUALITY_INSPECTOR": {"fr": "Inspecteur qualité", "ar": "مفتش الجودة", "en": "Quality inspector"},
    "PRODUCTION_SUPERVISOR": {"fr": "Superviseur de production", "ar": "مشرف الإنتاج", "en": "Production supervisor"},
    "ADMINISTRATOR": {"fr": "Administrateur", "ar": "المسؤول", "en": "Administrator"},
    "ACTION_OWNER": {"fr": "Responsable d'action", "ar": "مالك الإجراء", "en": "Action owner"},
    "AUDITOR": {"fr": "Auditeur", "ar": "المدقق", "en": "Auditor"},
}


def plan_code(pv) -> str:
    """Readable plan identifier shown on screens, e.g. IP-DS-20-FINAL."""
    return f"IP-{pv.plan.product.code}-{pv.plan.stage}"


def iso(dt):
    return dt.isoformat() if dt else None


def num(d):
    return float(d) if d is not None else None


def ref(obj, locale):
    return {"id": str(obj.id), "name": obj.name(locale)} if obj else None


def person(user, locale):
    if not user:
        return {"id": "", "name": "System"}
    role = next(iter(sorted(user.role_codes)), None)
    return {"id": str(user.id), "name": user.full_name, "workId": user.work_id,
            "roleLabel": ROLE_LABEL.get(role, {}).get(locale, role or "")}


def product_ref(p, locale):
    return {"id": p.code, "name": p.name(locale)}


def primary_role(user) -> str:
    order = ["QUALITY_MANAGER", "QUALITY_INSPECTOR", "PRODUCTION_SUPERVISOR", "AUDITOR", "ADMINISTRATOR", "ACTION_OWNER"]
    codes = user.role_codes
    return next((r for r in order if r in codes), "AUDITOR")


def session_user(user, locale):
    sites = [us.site for us in user.sites.select_related("site")]
    return {
        "id": str(user.id), "name": user.full_name, "workId": user.work_id, "role": primary_role(user), "initials": user.initials,
        "site": ref(sites[0], locale) if sites else {"id": "", "name": "—"},
        "siteScope": [ref(s, locale) for s in sites],
    }


def characteristic(c, locale):
    out = {"id": str(c.id), "code": c.code, "name": c.name(locale), "type": c.kind, "photoOnFail": c.photo_on_fail}
    if c.kind == Kind.VARIABLE:
        out.update(unit=c.unit.symbol_ar if locale == "ar" and c.unit.symbol_ar else c.unit.symbol_fr,
                   lsl=num(c.lsl), usl=num(c.usl), nominal=num(c.target), decimals=c.decimals)
    else:
        out["criterion"] = c.instruction(locale) or None
    return out


def _corrections(ins):
    rows = AuditEvent.objects.filter(entity="Inspection", entity_id=ins.reference, action="RESULT_CORRECTED").order_by("id")
    by_key: dict = {}
    for e in rows:
        n = e.new_values or {}
        by_key.setdefault((n.get("unit"), n.get("characteristicId")), []).append(
            {"at": iso(e.occurred_at), "by": e.actor_label, "previous": (e.old_values or {}).get("value"), "next": n.get("value"), "reason": e.reason})
    return by_key


def result_entry(r, char, corrections=None):
    if r is None:
        return {"characteristicId": str(char.id), "value": None, "attribute": None, "result": None, "corrections": [], "version": 0,
                "defectRef": None, "notMeasuredReason": None}
    return {
        "characteristicId": str(char.id), "value": num(r.value), "attribute": r.attribute or None, "result": r.status,
        "recordedAt": iso(r.recorded_at), "recordedBy": r.recorded_by.full_name, "defectRef": None,
        "notMeasuredReason": r.not_measured_reason or None, "corrections": corrections or [], "version": r.version,
    }


def units(ins):
    chars = list(ins.plan_version.characteristics.select_related("unit"))
    corr = _corrections(ins)
    out = []
    for u in ins.units.prefetch_related("results__recorded_by"):
        by_char = {r.characteristic_id: r for r in u.results.all()}
        out.append({
            "unit": u.number, "serial": u.serial or None, "state": services.unit_state(u, len(chars)),
            "results": [result_entry(by_char.get(c.id), c, corr.get((u.number, str(c.id)))) for c in chars],
        })
    return chars, out


def progress(ins):
    chars, us = units(ins)
    states = [u["state"] for u in us]
    return {
        "unitsTotal": len(us), "unitsComplete": sum(s not in ("EMPTY", "PARTIAL") for s in states),
        "passedUnits": states.count("PASS"), "failedUnits": states.count("FAIL"),
        "remainingUnits": sum(s in ("EMPTY", "PARTIAL") for s in states), "notMeasured": states.count("NOT_MEASURED"), "defectsLogged": 0,
    }, chars, us


def _resume(chars, us):
    for u in us:
        for c, r in zip(chars, u["results"]):
            if r["result"] is None:
                return {"unit": u["unit"], "characteristicId": str(c.id)}
    return {"unit": us[-1]["unit"] if us else 1, "characteristicId": str(chars[0].id) if chars else ""}


def explanation(ins, locale):
    level, aql, letter, n, ac, re = ins.inspection_level, ins.aql, ins.code_letter, ins.sample_size, ins.ac, ins.re
    if locale == "ar":
        return [f"حجم الدفعة {ins.lot_size} عند مستوى الفحص العام {level} يعطي حرف الرمز {letter}.",
                f"الحرف {letter} مع AQL {aql}، معاينة مفردة، شدة عادية: n = {n}، Ac = {ac}، Re = {re}.",
                f"تُفحص {n} وحدة. كل وحدة فيها خاصية فاشلة واحدة على الأقل تُعدّ غير مطابقة مرة واحدة."]
    if locale == "fr":
        return [f"Taille de lot {ins.lot_size} au niveau général {level} : lettre-code {letter}.",
                f"Lettre {letter}, NQA {aql}, échantillonnage simple, sévérité normale : n = {n}, Ac = {ac}, Re = {re}.",
                f"{n} unités à contrôler. Une unité avec au moins une caractéristique en échec compte une fois comme non conforme.",
                "Valeurs de table à vérifier par l'assurance qualité (RS-009)."]
    return [f"Lot size {ins.lot_size} at general inspection level {level} gives code letter {letter}.",
            f"Code letter {letter}, AQL {aql}, single sampling, normal severity: n = {n}, Ac = {ac}, Re = {re}.",
            f"Inspect {n} units. A unit with at least one failed characteristic counts once as nonconforming.",
            "Table values to be verified by QA (RS-009)."]


def inspection(ins, user, locale):
    prog, chars, us = progress(ins)
    lot = ins.lot
    pv = ins.plan_version
    outcome = ins.decision or "PENDING"
    return {
        "id": ins.reference, "taskId": f"TSK-{lot.code}-{ins.stage}",
        "status": "COMPLETED" if ins.status == InspectionStatus.SIGNED else "IN_PROGRESS",
        "stage": ins.stage, "site": ref(lot.site, locale),
        "lot": {"code": lot.code, "quantity": lot.size, "workOrder": lot.work_order.code if lot.work_order else "", "status": lot.status},
        "product": product_ref(lot.product, locale), "line": ref(ins.line, locale), "station": ins.station.code, "shift": ref(ins.shift, locale),
        "plan": {"id": plan_code(pv), "version": pv.number, "approvedBy": pv.approver.full_name if pv.approver else "", "approvedAt": iso(pv.approved_at)},
        "inspector": person(ins.inspector, locale),
        "sampling": {
            "standard": "ISO 2859-1", "edition": None, "samplingType": "SINGLE", "severity": "NORMAL", "inspectionLevel": ins.inspection_level,
            "aql": ins.aql, "lotSize": ins.lot_size, "codeLetter": ins.code_letter, "sampleSize": ins.sample_size,
            "acceptanceNumber": ins.ac, "rejectionNumber": ins.re, "tableReference": "Table 2-A", "calculatedAt": iso(ins.started_at),
            "serviceVersion": ins.table_version, "requestId": ins.reference, "explanation": explanation(ins, locale), "switchingHistory": [],
        },
        "characteristics": [characteristic(c, locale) for c in chars],
        "progress": prog, "outcome": outcome,
        "signature": {"by": person(ins.signed_by, locale), "at": iso(ins.signed_at), "decision": ins.decision} if ins.signed_at else None,
        "startedAt": iso(ins.started_at), "resumeAt": _resume(chars, us), "version": ins.version, "updatedAt": iso(ins.updated_at),
        "allowedActions": {
            "canExecute": ins.status == InspectionStatus.IN_PROGRESS and can(user, "inspection.execute") and lot.status != LotStatus.HELD,
            "canSign": ins.status == InspectionStatus.IN_PROGRESS and can(user, "inspection.sign"),
        },
    }


def recommendation(ins, locale):
    r = services.recommendation(ins)
    from django.utils import timezone
    return {
        "status": r["status"], "nonconformingUnits": r["nonconforming"], "acceptanceNumber": ins.ac, "rejectionNumber": ins.re,
        "incompleteUnits": r["incomplete"], "computedAt": iso(timezone.now()),
        "failedUnits": [{"unit": f["unit"], "characteristics": [{"id": str(c.id), "code": c.code, "name": c.name(locale), "defectRef": None}
                                                              for c in f["characteristics"]]} for f in r["failed"]],
    }


def audit(ins):
    rows = AuditEvent.objects.filter(entity="Inspection", entity_id=ins.reference).order_by("-id")
    out = []
    for e in rows:
        n, o = e.new_values or {}, e.old_values or {}
        detail = f"Unit {n.get('unit'):02d} · {n.get('code')} · {n.get('value')}" if "unit" in n and "code" in n else (n.get("decision") or n.get("lot") or "")
        out.append({"id": str(e.id), "at": iso(e.occurred_at), "actor": e.actor_label, "action": e.action, "detail": detail,
                    "before": o.get("value"), "after": n.get("value") if o else None, "reason": e.reason or None})
    return out


def lot_detail(lot, user, locale):
    events = list(lot.events.select_related("user", "inspection").order_by("-occurred_at"))
    hold = next((e for e in events if e.type == LotEventType.HOLD), None) if lot.status == LotStatus.HELD else None
    release = next((e for e in events if e.type == LotEventType.RELEASE), None)
    line = lot.work_order.line if lot.work_order else None
    inspections = list(lot.inspections.order_by("started_at"))
    chain = []
    for ins in inspections:
        pv = ins.plan_version
        chain.append({"kind": "PLAN", "ref": f"{pv.plan.product.code}-{ins.stage}-v{pv.number}", "status": "APPROVED", "tone": "ok"})
        tone = {"ACCEPTED": "ok", "REJECTED": "bad"}.get(ins.decision, "warn")
        chain.append({"kind": "INSPECTION", "ref": ins.reference, "status": ins.decision or "IN_PROGRESS", "tone": tone})
    if release:
        chain.append({"kind": "RELEASE", "ref": lot.code, "status": "RELEASED", "tone": "ok"})
    return {
        "code": lot.code, "product": product_ref(lot.product, locale), "workOrder": lot.work_order.code if lot.work_order else "",
        "quantity": lot.size, "line": ref(line, locale) if line else {"id": "", "name": "—"}, "status": lot.status,
        "hold": {"trigger": "INSPECTION_REJECTED", "sourceRef": hold.inspection.reference if hold.inspection else "", "reason": hold.reason,
                 "heldAt": iso(hold.occurred_at), "placedBy": "System", "responsible": ROLE_LABEL["QUALITY_MANAGER"].get(locale, "QM"),
                 "affectedQuantity": lot.size} if hold else None,
        "release": {"by": release.user.full_name, "at": iso(release.occurred_at), "reason": release.reason} if release else None,
        "containment": [],
        "history": [{"id": str(e.id), "at": iso(e.occurred_at), "action": {"HOLD": "LOT_HELD", "RELEASE": "LOT_RELEASED", "ACCEPTED": "LOT_ACCEPTED"}.get(e.type, e.type),
                     "actor": e.user.full_name if e.user else "System", "ref": e.inspection.reference if e.inspection else None, "reason": e.reason or None}
                    for e in events],
        "chain": chain, "relatedDefects": [], "ncrRef": None, "version": lot.version, "updatedAt": iso(lot.updated_at),
        "allowedActions": {"canRelease": lot.status == LotStatus.HELD and can(user, "lot.release")},
    }


def held_lot(lot, locale):
    hold = lot.events.filter(type=LotEventType.HOLD).order_by("-occurred_at").first()
    line = lot.work_order.line if lot.work_order else None
    return {"code": lot.code, "product": product_ref(lot.product, locale), "line": ref(line, locale) if line else {"id": "", "name": "—"},
            "reason": hold.reason if hold else "", "heldAt": iso(hold.occurred_at) if hold else None}


def task(lot, stage, locale, user):
    """Inspection tasks are derived (no task table in v1): one per lot and stage that has an approved plan."""
    ins = lot.inspections.filter(stage=stage).order_by("-attempt").first()
    if ins and ins.status == InspectionStatus.SIGNED:
        status = "COMPLETED"
    elif ins:
        status = "IN_PROGRESS"
    else:
        status = "PENDING"
    line = lot.work_order.line if lot.work_order else None
    shift = ins.shift if ins else lot.site.shifts.filter(active=True).order_by("starts_at").first()
    return {
        "id": f"TSK-{lot.code}-{stage}", "site": ref(lot.site, locale), "lotCode": lot.code, "workOrder": lot.work_order.code if lot.work_order else "",
        "line": ref(line, locale) if line else {"id": "", "name": "—"}, "product": product_ref(lot.product, locale), "stage": stage,
        "status": status, "priority": "NORMAL", "assignee": person(ins.inspector, locale) if ins else None,
        "dueAt": iso(lot.produced_at or lot.created_at), "shift": ref(shift, locale) if shift else {"id": "", "name": "—"},
        "inspectionId": ins.reference if ins else None, "outcome": ins.decision or None if ins else None,
    }
