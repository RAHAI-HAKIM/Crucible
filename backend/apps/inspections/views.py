"""HTTP layer for F4. Rules live in services.py; shapes in presenters.py."""

from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.accounts.permissions import require
from apps.core.errors import ApiFailure
from apps.masterdata.models import Line, Lot, LotStatus, Shift, Station, WorkOrder
from apps.plans.models import InspectionPlan, Stage, VersionStatus

from . import presenters as P
from . import services as S


def lang(request) -> str:
    code = (request.headers.get("Accept-Language") or "fr")[:2].lower()
    return code if code in ("fr", "ar", "en") else "fr"


@api_view(["GET"])
def me(request):
    return Response(P.session_user(request.user, lang(request)))


# --------------------------------------------------------------------------- tasks and start
def _tasks(user, locale):
    plans = InspectionPlan.objects.filter(site_id__in=user.site_ids, active=True, versions__status=VersionStatus.APPROVED).values_list("product_id", "stage")
    stages_by_product: dict = {}
    for product_id, stage in plans:
        stages_by_product.setdefault(product_id, []).append(stage)
    lots = Lot.objects.filter(site_id__in=user.site_ids).select_related("product", "work_order__line", "site").order_by("produced_at", "code")
    return [P.task(lot, stage, locale, user) for lot in lots for stage in sorted(stages_by_product.get(lot.product_id, []), key=S.STAGE_ORDER.index)]


@api_view(["GET"])
def task_list(request):
    require(request.user, "inspection.view")
    rows = _tasks(request.user, lang(request))
    q = request.query_params
    counts = {"ALL": len(rows), **{s: sum(r["status"] == s for r in rows) for s in ("PENDING", "ASSIGNED", "IN_PROGRESS", "OVERDUE", "COMPLETED")}}
    if q.get("status"):
        rows = [r for r in rows if r["status"] == q["status"]]
    if q.get("line"):
        rows = [r for r in rows if r["line"]["id"] == q["line"]]
    if q.get("mine") == "true":
        rows = [r for r in rows if r["assignee"] and r["assignee"]["id"] == str(request.user.id)]
    if q.get("q"):
        needle = q["q"].lower()
        rows = [r for r in rows if any(needle in (x or "").lower() for x in (r["id"], r["lotCode"], r["workOrder"], r["inspectionId"]))]
    page = max(int(q.get("page", 1) or 1), 1)
    size = 10
    return Response({"count": len(rows), "page": page, "pageSize": size, "results": rows[(page - 1) * size: page * size], "counts": counts})


@api_view(["GET"])
def task_detail(request, task_id: str):
    require(request.user, "inspection.view")
    found = next((t for t in _tasks(request.user, lang(request)) if t["id"] == task_id), None)
    if not found:
        raise ApiFailure(404, "not_found", "Task not found.")
    return Response(found)


@api_view(["GET"])
def start_context(request):
    require(request.user, "inspection.view")
    locale = lang(request)
    sites = request.user.site_ids
    lines = Line.objects.filter(site_id__in=sites, active=True).order_by("code")
    return Response({
        "lines": [P.ref(x, locale) for x in lines],
        "shifts": [P.ref(x, locale) for x in Shift.objects.filter(site_id__in=sites, active=True).order_by("starts_at")],
        "stages": [Stage.INCOMING, Stage.IN_PROCESS, Stage.FINAL],
        "workOrders": [{"id": w.code, "lineId": str(w.line_id), "product": P.product_ref(w.product, locale), "quantity": w.quantity, "openedAt": P.iso(w.opened_at)}
                       for w in WorkOrder.objects.filter(site_id__in=sites, active=True).select_related("product").order_by("code")],
        "stations": {str(line.id): list(Station.objects.filter(line=line, active=True).order_by("code").values_list("code", flat=True)) for line in lines},
    })


@api_view(["GET"])
def lot_list(request):
    require(request.user, "lot.view")
    lots = Lot.objects.filter(site_id__in=request.user.site_ids).select_related("work_order").order_by("code")
    if request.query_params.get("workOrder"):
        lots = lots.filter(work_order__code=request.query_params["workOrder"])
    return Response([{"code": x.code, "workOrder": x.work_order.code if x.work_order else "", "quantity": x.size,
                      "producedAt": P.iso(x.produced_at), "status": x.status} for x in lots])


@api_view(["GET"])
def lot_eligibility(request, code: str):
    require(request.user, "inspection.view")
    lot = S.get_lot(request.user, code)
    stage = request.query_params.get("stage", Stage.FINAL)
    e = S.eligibility(lot, stage)
    v = e["version"]
    plan = None
    if v:
        plan = {"id": P.plan_code(v), "version": v.number, "approvedBy": v.approver.full_name if v.approver else "", "approvedAt": P.iso(v.approved_at),
                "characteristicsCount": v.characteristics.count(), "aql": v.aql, "inspectionLevel": v.inspection_level}
    return Response({"eligible": e["eligible"], "reason": e["reason"], "relatedInspectionId": e["relatedInspectionId"], "plan": plan})


# --------------------------------------------------------------------------- inspections
@api_view(["POST"])
def inspection_create(request):
    ins = S.start_inspection(request.user, request.data)
    return Response({"id": ins.reference}, status=201)


@api_view(["GET"])
def inspection_detail(request, ref: str):
    require(request.user, "inspection.view")
    return Response(P.inspection(S.get_inspection(request.user, ref), request.user, lang(request)))


@api_view(["GET", "PUT"])
def inspection_results(request, ref: str):
    ins = S.get_inspection(request.user, ref)
    if request.method == "GET":
        require(request.user, "inspection.view")
        chars, units = P.units(ins)
        return Response({"inspectionId": ins.reference, "characteristics": [P.characteristic(c, lang(request)) for c in chars], "units": units})
    result = S.save_result(request.user, ins, request.data)
    ins.refresh_from_db()
    unit = result.inspection_unit
    chars, units = P.units(ins)
    state = next(u["state"] for u in units if u["unit"] == unit.number)
    entry = next(e for e in next(u for u in units if u["unit"] == unit.number)["results"] if e["characteristicId"] == str(result.characteristic_id))
    return Response({"entry": entry, "unitState": state, "version": ins.version})


@api_view(["POST"])
def unit_serial(request, ref: str, unit: int):
    unit_obj = S.assign_serial(request.user, S.get_inspection(request.user, ref), unit, request.data.get("serial", ""))
    return Response({"unit": unit_obj.number, "serial": unit_obj.serial})


@api_view(["GET"])
def inspection_recommendation(request, ref: str):
    require(request.user, "inspection.view")
    return Response(P.recommendation(S.get_inspection(request.user, ref), lang(request)))


@api_view(["POST"])
def inspection_sign(request, ref: str):
    ins = S.sign(request.user, S.get_inspection(request.user, ref), request.data)
    ins.lot.refresh_from_db()
    return Response({"outcome": ins.decision, "signedAt": P.iso(ins.signed_at), "lotStatus": ins.lot.status, "lotHeld": ins.lot.status == LotStatus.HELD})


@api_view(["GET"])
def inspection_audit(request, ref: str):
    require(request.user, "inspection.view")
    return Response(P.audit(S.get_inspection(request.user, ref)))


# --------------------------------------------------------------------------- lots
@api_view(["GET"])
def lots_held(request):
    require(request.user, "lot.view")
    lots = Lot.objects.filter(site_id__in=request.user.site_ids, status=LotStatus.HELD).select_related("product", "work_order__line")
    return Response([P.held_lot(x, lang(request)) for x in lots])


@api_view(["GET"])
def lot_detail(request, code: str):
    require(request.user, "lot.view")
    return Response(P.lot_detail(S.get_lot(request.user, code), request.user, lang(request)))


@api_view(["POST"])
def lot_release(request, code: str):
    lot = S.release_lot(request.user, S.get_lot(request.user, code), request.data.get("reason", ""), request.data.get("expectedVersion"))
    return Response({"status": lot.status, "version": lot.version})

