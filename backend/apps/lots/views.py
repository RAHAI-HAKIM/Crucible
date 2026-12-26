"""Lot endpoints used by F4: lot options and eligibility on the start page, hold page and release."""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.core.concurrency import expected_version
from apps.core.errors import ApiError
from apps.lots import presenters, selectors, services
from apps.plans.models import Stage


class LotListView(APIView):
    """GET /lots?workOrder=<code>: a plain array (LotOption[]), not paginated, as the frontend expects."""

    permission_classes = [IsAuthenticated, HasAction("lot.view")]

    def get(self, request):
        qs = selectors.lots_for_user(request.user).order_by("code")
        work_order = request.query_params.get("workOrder") or request.query_params.get("work_order")
        if not work_order:
            raise ApiError("Give a work order.", code="work_order_required")
        qs = qs.filter(work_order__code=work_order)
        return Response([presenters.lot_option(lot) for lot in qs])


class HeldLotsView(APIView):
    permission_classes = [IsAuthenticated, HasAction("lot.view")]

    def get(self, request):
        qs = selectors.held_lots_for_user(request.user).select_related("work_order__line").order_by("-updated_at")
        return Response([presenters.held_summary(lot) for lot in qs])


class LotDetailView(APIView):
    permission_classes = [IsAuthenticated, HasAction("lot.view")]

    def get(self, request, code):
        lot = selectors.get_lot_for_user(request.user, code)
        return Response(presenters.lot_detail(lot, request.user))


class EligibilityView(APIView):
    permission_classes = [IsAuthenticated, HasAction("lot.view")]

    def get(self, request, code):
        from apps.inspections.services import eligibility

        stage = request.query_params.get("stage") or ""
        if stage not in Stage.values:
            raise ApiError("Give a valid stage.", code="invalid_stage")
        lot = selectors.get_lot_for_user(request.user, code)
        check = eligibility(lot, stage)
        v = check.version
        plan = None
        if v is not None:
            plan = {
                "id": v.plan.code,
                "version": v.number,
                "approved_by": v.approved_by.full_name if v.approved_by_id else "",
                "approved_at": v.approved_at,
                "characteristics_count": v.characteristics.count(),
                "aql": "" if v.aql is None else _aql_label(v.aql),
                "inspection_level": v.inspection_level,
                # additive: the sampling rule, so a FIXED or 100 % plan is not shown as an AQL plan
                "sampling_rule": v.sampling_rule,
            }
        return Response(
            {
                "eligible": check.eligible,
                "reason": check.reason,
                "related_inspection_id": check.related.reference if check.related else None,
                "plan": plan,
            }
        )


def _aql_label(aql) -> str:
    from apps.inspections.sampling import _aql_key

    try:
        return _aql_key(aql)
    except ApiError:
        return str(aql.normalize())


class ReleaseView(APIView):
    permission_classes = [IsAuthenticated, HasAction("lot.release")]

    def post(self, request, code):
        lot = selectors.get_lot_for_user(request.user, code)
        row = services.release_lot(
            lot, actor=request.user, reason=request.data.get("reason") or "", expected_version=expected_version(request)
        )
        return Response({"status": row.status, "version": row.version})
