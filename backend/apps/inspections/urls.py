from django.urls import path

from . import views as v

urlpatterns = [
    path("auth/me", v.me),
    path("inspection-tasks", v.task_list),
    path("inspection-tasks/<str:task_id>", v.task_detail),
    path("inspections/start-context", v.start_context),
    path("inspections", v.inspection_create),
    path("inspections/<str:ref>", v.inspection_detail),
    path("inspections/<str:ref>/results", v.inspection_results),
    path("inspections/<str:ref>/units/<int:unit>/serial", v.unit_serial),
    path("inspections/<str:ref>/recommendation", v.inspection_recommendation),
    path("inspections/<str:ref>/sign", v.inspection_sign),
    path("inspections/<str:ref>/audit", v.inspection_audit),
    path("lots", v.lot_list),
    path("lots/held", v.lots_held),
    path("lots/<str:code>", v.lot_detail),
    path("lots/<str:code>/eligibility", v.lot_eligibility),
    path("lots/<str:code>/release", v.lot_release),
]
