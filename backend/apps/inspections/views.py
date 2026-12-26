"""F4 endpoints, paths as in src/features/inspections/services/inspectionService.ts."""

from django.db.models import Case, Count, IntegerField, Q, Value, When
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.audit.models import AuditEvent
from apps.core.concurrency import expected_version
from apps.core.errors import ApiError
from apps.core.idempotency import idempotent
from apps.core.scoping import user_site_ids
from apps.inspections import presenters, selectors, services
from apps.lots.models import WorkOrder
from apps.masterdata.models import Line, Shift, Station
from apps.plans.models import Stage

TASK_STATUSES = ["PENDING", "ASSIGNED", "IN_PROGRESS", "OVERDUE", "COMPLETED"]
ORDERING = {
    "dueAt": ["due_at", "reference"],
    "-dueAt": ["-due_at", "-reference"],
    "status": ["api_status", "due_at"],
    "-status": ["-api_status", "due_at"],
    "lot": ["lot__code", "due_at"],
    "-lot": ["-lot__code", "due_at"],
    "priority": ["priority_rank", "due_at"],
    "-priority": ["-priority_rank", "due_at"],
}


def _set(value) -> str | None:
    """The schedule page sends 'all' for an unset filter."""
    return None if value in (None, "", "all") else value


class TaskListView(ListAPIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.view")]

    def get_queryset(self):
        qs = selectors.tasks_for_user(self.request.user).annotate(
            priority_rank=Case(
                When(priority="HIGH", then=Value(0)),
                When(priority="NORMAL", then=Value(1)),
                default=Value(2),
                output_field=IntegerField(),
            )
        )
        self._counted = qs
        p = self.request.query_params
        if status_ := _set(p.get("status")):
            qs = qs.filter(api_status=status_)
        if line := _set(p.get("line")):
            qs = qs.filter(Q(lot__line_id=line) | Q(lot__line__isnull=True, lot__work_order__line_id=line))
        if priority := _set(p.get("priority")):
            qs = qs.filter(priority=priority)
        if shift := _set(p.get("shift")):
            qs = qs.filter(shift_id=shift)
        if p.get("mine") in ("true", "1"):
            qs = qs.filter(assignee=self.request.user)
        if q := (p.get("q") or "").strip():
            qs = qs.filter(
                Q(reference__icontains=q)
                | Q(lot__code__icontains=q)
                | Q(lot__work_order__code__icontains=q)
                | Q(inspection__reference__icontains=q)
            )
        return qs.order_by(*ORDERING.get(p.get("ordering") or "dueAt", ORDERING["dueAt"]))

    def _validate_uuid_filters(self):
        import uuid

        for key in ("line", "shift"):
            value = _set(self.request.query_params.get(key))
            if value:
                try:
                    uuid.UUID(value)
                except ValueError:
                    raise ApiError("Unknown filter value.", code="invalid_filter", field=key) from None

    def list(self, request, *args, **kwargs):
        self._validate_uuid_filters()
        qs = self.get_queryset()
        page = self.paginate_queryset(qs)
        return self.get_paginated_response([presenters.task(t) for t in page])

    def get_list_extra(self, _queryset):
        rows = dict(self._counted.values_list("api_status").annotate(n=Count("id")).values_list("api_status", "n"))
        counts = {s: rows.get(s, 0) for s in TASK_STATUSES}
        counts["ALL"] = sum(counts.values())
        return {"counts": counts}


class TaskDetailView(APIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.view")]

    def get(self, request, ref):
        return Response(presenters.task(selectors.get_task_for_user(request.user, ref)))


def _active_lines(sites):
    return list(Line.objects.filter(site_id__in=sites, active=True).order_by("code"))


def _active_shifts(sites):
    return list(Shift.objects.filter(site_id__in=sites, active=True).order_by("starts_at"))


class ScheduleFiltersView(APIView):
    """Read-only filter options of the inspection schedule (Stage 6.2 B): the same lines and shifts as
    start-context, for every inspection viewer (the auditor included), and nothing else: no work orders, stations
    or stages, and no execution right."""

    permission_classes = [IsAuthenticated, HasAction("inspection.view")]

    def get(self, request):
        sites = user_site_ids(request.user)
        return Response(
            {
                "lines": [presenters.named(x) for x in _active_lines(sites)],
                "shifts": [presenters.named(x) for x in _active_shifts(sites)],
            }
        )


class StartContextView(APIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.execute")]

    def get(self, request):
        sites = user_site_ids(request.user)
        lines = _active_lines(sites)
        stations: dict[str, list[str]] = {str(line.pk): [] for line in lines}
        for st in Station.objects.filter(line__in=lines, active=True).order_by("code"):
            stations[str(st.line_id)].append(st.code)
        orders = (
            WorkOrder.objects.filter(site_id__in=sites, closed_at__isnull=True)
            .select_related("product")
            .order_by("-opened_at")
        )
        return Response(
            {
                "lines": [presenters.named(x) for x in lines],
                "shifts": [presenters.named(x) for x in _active_shifts(sites)],
                "stages": list(Stage.values),
                "work_orders": [
                    {
                        "id": w.code,
                        "line_id": str(w.line_id),
                        "product": presenters.product_ref(w.product),
                        "quantity": w.quantity,
                        "opened_at": w.opened_at,
                    }
                    for w in orders
                ],
                "stations": stations,
            }
        )


class InspectionCreateView(APIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.execute")]

    @extend_schema(responses={201: None})
    @idempotent
    def post(self, request):
        d = request.data
        missing = [
            k for k in ("lot_code", "stage", "plan_id", "plan_version", "shift_id", "station") if d.get(k) in (None, "")
        ]
        if missing:
            from django.core.exceptions import ValidationError

            raise ValidationError({k: ValidationError("required", code="required") for k in missing})
        try:
            plan_version = int(d["plan_version"])
        except (TypeError, ValueError):
            from django.core.exceptions import ValidationError

            raise ValidationError({"plan_version": ValidationError("invalid", code="invalid")}) from None
        ins = services.create_inspection(
            actor=request.user,
            task_id=d.get("task_id") or None,
            lot_code=str(d["lot_code"]),
            stage=str(d["stage"]),
            plan_id=str(d["plan_id"]),
            plan_version=plan_version,
            shift_id=str(d["shift_id"]),
            station=str(d["station"]),
        )
        return Response({"id": ins.reference}, status=status.HTTP_201_CREATED)


class InspectionDetailView(APIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.view")]

    def get(self, request, ref):
        ins = selectors.get_inspection_for_user(request.user, ref)
        return Response(presenters.inspection(ins, services.load_matrix(ins), request.user))


class ResultsView(APIView):
    def get_permissions(self):
        action = "inspection.execute" if self.request.method == "PUT" else "inspection.view"
        return [IsAuthenticated(), HasAction(action)()]

    def get(self, request, ref):
        ins = selectors.get_inspection_for_user(request.user, ref)
        matrix = services.load_matrix(ins)
        return Response(
            {
                "inspection_id": ins.reference,
                "characteristics": [presenters.characteristic(c) for c in matrix.characteristics],
                "units": presenters.units(matrix),
            }
        )

    @idempotent
    def put(self, request, ref):
        ins = selectors.get_inspection_for_user(request.user, ref)
        d = request.data
        try:
            unit = int(d.get("unit"))
        except (TypeError, ValueError):
            from django.core.exceptions import ValidationError

            raise ValidationError({"unit": ValidationError("required", code="required")}) from None
        version = d.get("expected_version")
        if version in (None, ""):
            version = None
        else:
            try:
                version = int(version)
            except (TypeError, ValueError):
                raise ApiError("The version must be a whole number.", code="invalid_version") from None
        saved = services.save_result(
            ins,
            actor=request.user,
            unit_number=unit,
            characteristic_id=d.get("characteristic_id"),
            value=d.get("value"),
            attribute=d.get("attribute"),
            not_measured_reason=d.get("not_measured_reason"),
            correction_reason=d.get("correction_reason"),
            expected_version=version,
        )
        saved.result.refresh_from_db()
        return Response(
            {
                "entry": presenters.result_entry(saved.result.characteristic, saved.result),
                "unit_state": saved.unit_state,
                "version": saved.inspection_version,
            }
        )


class SerialView(APIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.execute")]

    def post(self, request, ref, unit):
        ins = selectors.get_inspection_for_user(request.user, ref)
        u = services.assign_serial(
            ins, actor=request.user, unit_number=unit, serial=str(request.data.get("serial") or "")
        )
        return Response({"unit": u.number, "serial": u.serial})


class RecommendationView(APIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.view")]

    def get(self, request, ref):
        ins = selectors.get_inspection_for_user(request.user, ref)
        return Response(presenters.recommendation(services.recommendation(ins)))


class SignView(APIView):
    """No Idempotency-Key here: the PIN check commits on its own and must run outside any transaction."""

    permission_classes = [IsAuthenticated, HasAction("inspection.sign")]

    def post(self, request, ref):
        ins = selectors.get_inspection_for_user(request.user, ref)
        out = services.sign_inspection(
            ins,
            actor=request.user,
            decision=request.data.get("decision"),
            pin=str(request.data.get("pin") or ""),
            expected_version=expected_version(request),
            override_reason=str(request.data.get("override_reason") or ""),
        )
        return Response(
            {
                "outcome": out.inspection.outcome,
                "signed_at": out.inspection.signed_at,
                "lot_status": out.lot.status,
                "lot_held": out.lot.status == "HELD",
            }
        )


class InspectionAuditView(APIView):
    permission_classes = [IsAuthenticated, HasAction("inspection.view")]

    def get(self, request, ref):
        ins = selectors.get_inspection_for_user(request.user, ref)
        events = AuditEvent.objects.filter(entity_type="inspections.inspection", entity_id=str(ins.pk)).select_related(
            "actor"
        )
        out = []
        for e in events:  # newest first (model ordering)
            v = e.new_values or {}
            row = {
                "id": str(e.pk),
                "at": e.occurred_at,
                "actor": e.actor.full_name if e.actor else presenters.system_label(),
                "action": e.action,
            }
            for key in ("detail", "before", "after"):
                if v.get(key) not in (None, ""):
                    row[key] = str(v[key])
            if e.reason:
                row["reason"] = e.reason
            out.append(row)
        return Response(out)
