from django.urls import path

from apps.analytics import views

urlpatterns = [
    path("metrics/filter-options", views.FilterOptionsView.as_view(), name="metrics-filter-options"),
    path("metrics/kpis", views.KpisView.as_view(), name="metrics-kpis"),
    path("metrics/kpis/<str:kpi>/records", views.KpiRecordsView.as_view(), name="metrics-kpi-records"),
    path("metrics/defect-pareto", views.ParetoView.as_view(), name="metrics-pareto"),
    path("metrics/defect-trend", views.TrendView.as_view(), name="metrics-trend"),
    path("metrics/attention", views.AttentionView.as_view(), name="metrics-attention"),
    path("metrics/capa-status", views.CapaStatusView.as_view(), name="metrics-capa-status"),
    path("metrics/recent-inspections", views.RecentInspectionsView.as_view(), name="metrics-recent-inspections"),
    path("metrics/activity", views.ActivityView.as_view(), name="metrics-activity"),
    path("metrics/recurring-defects", views.RecurringDefectsView.as_view(), name="metrics-recurring-defects"),
]
