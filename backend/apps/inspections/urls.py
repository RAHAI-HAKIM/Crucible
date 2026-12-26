from django.urls import path

from apps.inspections import views

urlpatterns = [
    path("inspection-tasks", views.TaskListView.as_view(), name="task-list"),
    path("inspection-tasks/<str:ref>", views.TaskDetailView.as_view(), name="task-detail"),
    path("inspections", views.InspectionCreateView.as_view(), name="inspection-create"),
    path("inspections/start-context", views.StartContextView.as_view(), name="inspection-start-context"),
    path("inspections/schedule-filters", views.ScheduleFiltersView.as_view(), name="inspection-schedule-filters"),
    path("inspections/<str:ref>", views.InspectionDetailView.as_view(), name="inspection-detail"),
    path("inspections/<str:ref>/results", views.ResultsView.as_view(), name="inspection-results"),
    path("inspections/<str:ref>/units/<int:unit>/serial", views.SerialView.as_view(), name="inspection-serial"),
    path("inspections/<str:ref>/recommendation", views.RecommendationView.as_view(), name="inspection-recommendation"),
    path("inspections/<str:ref>/sign", views.SignView.as_view(), name="inspection-sign"),
    path("inspections/<str:ref>/audit", views.InspectionAuditView.as_view(), name="inspection-audit"),
]
