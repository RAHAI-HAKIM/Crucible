"""F9 read-only endpoints under /api/v1/metrics. Every one needs `dashboard.view` and is site-scoped."""

from django.core.exceptions import ValidationError
from django.http import Http404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.core.scoping import user_site_ids

from . import metrics, presenters
from .scope import scope_for, window_for


class MetricsView(APIView):
    permission_classes = [IsAuthenticated, HasAction("dashboard.view")]

    def scope(self, request):
        return scope_for(request.user, request.query_params)


class FilterOptionsView(MetricsView):
    def get(self, request):
        return Response(presenters.filter_options(request.user, user_site_ids(request.user)))


class KpisView(MetricsView):
    def get(self, request):
        scope = self.scope(request)
        return Response(presenters.kpis(scope, window_for(scope.period)))


class KpiRecordsView(MetricsView):
    def get(self, request, kpi):
        if kpi not in metrics.KPI_IDS:
            raise Http404
        scope = self.scope(request)
        return Response(presenters.drilldown(request.user, kpi, scope, window_for(scope.period)))


class ParetoView(MetricsView):
    def get(self, request):
        scope = self.scope(request)
        return Response(metrics.pareto(scope, window_for(scope.period)))


class TrendView(MetricsView):
    def get(self, request):
        scope = self.scope(request)
        granularity = (request.query_params.get("granularity") or "day").strip()
        if granularity not in metrics.BUCKETS:
            raise ValidationError({"granularity": ValidationError("invalid_choice", code="invalid_choice")})
        return Response(metrics.trend(scope, granularity))


class AttentionView(MetricsView):
    def get(self, request):
        return Response(presenters.attention(self.scope(request)))


class CapaStatusView(MetricsView):
    """CAPA arrives with F7 (decision 7). The counts are null, never zero; the page shows its empty state."""

    def get(self, request):
        self.scope(request)
        return Response(
            {"status": "NO_DATA", "open": None, "due_soon": None, "overdue": None, "completed_on_time": None}
        )


class RecentInspectionsView(MetricsView):
    def get(self, request):
        return Response(presenters.recent_inspections(self.scope(request)))


class ActivityView(MetricsView):
    def get(self, request):
        return Response(presenters.activity(self.scope(request)))


class RecurringDefectsView(MetricsView):
    """Spec F9 recurring-defect list (decision 17: endpoint now, dashboard panel deferred)."""

    def get(self, request):
        return Response(metrics.recurring(self.scope(request)))
