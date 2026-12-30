"""Data for the lot inspection report (F11). Every value is read through the user's site scope."""

from django.http import Http404
from django.utils import timezone

from apps.core.i18n import label
from apps.defects.selectors import defects_for_user
from apps.inspections.models import InspectionStatus
from apps.inspections.selectors import inspections_for_user
from apps.inspections.services import load_matrix

from .labels import texts


def _when(value):
    return timezone.localtime(value).strftime("%d/%m/%Y %H:%M") if value else ""


def _number(value, decimals):
    return "" if value is None else f"{value:.{decimals}f}"


def _limits(characteristic):
    if characteristic.kind != "VARIABLE":
        return characteristic.criterion
    d = characteristic.decimals
    low, high = _number(characteristic.lsl, d), _number(characteristic.usl, d)
    unit = characteristic.unit.symbol if characteristic.unit else ""
    if low and high:
        text = f"{low} – {high}"
    else:
        text = f"≥ {low}" if low else f"≤ {high}" if high else ""
    return f"{text}\u00a0{unit}".strip()


def _inspection_block(inspection, lang, t):
    matrix = load_matrix(inspection)
    rows, corrections = [], []
    for unit, results in matrix.units:
        for characteristic, result in zip(matrix.characteristics, results, strict=True):
            name = label(characteristic, lang=lang)
            value, code = "", ""
            if result:
                code = result.result
                if result.value is not None:
                    value = _number(result.value, characteristic.decimals)
                else:
                    value = t.get(result.attribute, result.attribute)
                for c in result.corrections.all():
                    corrections.append(
                        {
                            "unit": unit.number,
                            "characteristic": name,
                            "before": c.previous,
                            "after": c.next,
                            "reason": c.reason,
                            "by": c.corrected_by.full_name,
                            "date": _when(c.corrected_at),
                        }
                    )
            rows.append(
                {
                    "unit": unit.number,
                    "serial": unit.serial,
                    "characteristic": name,
                    "limits": _limits(characteristic),
                    "variable": characteristic.kind == "VARIABLE",
                    "value": value,
                    "code": code,
                    "result": t.get(code, "—"),
                    "reason": result.not_measured_reason if result else "",
                }
            )

    version, sampling = inspection.plan_version, inspection.sampling
    return {
        "reference": inspection.reference,
        "stage": t[inspection.stage],
        "plan": f"{version.plan.code} v{version.number}",
        "rule": t.get(version.sampling_rule, version.sampling_rule),
        "level": sampling.get("inspection_level", ""),
        "aql": sampling.get("aql", ""),
        "table": sampling.get("edition", ""),
        "unverified": bool(sampling.get("table_id")) and not sampling.get("table_verified"),
        "sample": inspection.sample_size,
        "ac_re": f"Ac {inspection.acceptance_number} · Re {inspection.rejection_number}",
        "line": label(inspection.line, lang=lang) if inspection.line else "",
        "station": label(inspection.station, lang=lang),
        "shift": label(inspection.shift, lang=lang),
        "inspector": inspection.inspector.full_name,
        "signed_by": inspection.signed_by.full_name if inspection.signed_by else "",
        "signed_at": _when(inspection.signed_at),
        "outcome": inspection.outcome,
        "decision": t.get(inspection.outcome, inspection.outcome),
        "override": inspection.override_reason,
        "rows": rows,
        "corrections": corrections,
    }


def build_lot_report(user, lot_code, lang):
    """Return (lot, template context). 404 when the user can see no signed inspection of this lot."""
    inspections = list(
        inspections_for_user(user)
        .filter(lot__code=lot_code, status=InspectionStatus.COMPLETED)
        .select_related("lot__supplier")
        .order_by("started_at", "reference")
    )
    if not inspections:
        raise Http404
    lot, t = inspections[0].lot, texts(lang)
    defects = defects_for_user(user).filter(lot=lot).select_related("severity").order_by("reference")
    context = {
        "t": t,
        "lang": lang,
        "direction": "rtl" if lang == "ar" else "ltr",
        "generated_at": _when(timezone.now()),
        "lot": {
            "code": lot.code,
            "site": label(inspections[0].site, lang=lang),
            "product": f"{lot.product.code} — {label(lot.product, lang=lang)}",
            "quantity": lot.quantity,
            "work_order": lot.work_order.code if lot.work_order else "",
            "supplier": label(lot.supplier, lang=lang) if lot.supplier else "",
            "supplier_lot": lot.supplier_lot,
            "status": t.get(lot.status, lot.status),
        },
        "inspections": [_inspection_block(i, lang, t) for i in inspections],
        "defects": [
            {
                "reference": d.reference,
                "title": d.title,
                "severity": label(d.severity, lang=lang),
                "quantity": d.quantity,
            }
            for d in defects
        ],
    }
    return lot, context
