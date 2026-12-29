from django.urls import path

from apps.masterdata import views

urlpatterns = [
    path("masterdata/import/<slug:kind>", views.ImportView.as_view(), name="masterdata-import"),
    path("masterdata/<slug:resource>", views.ResourceListView.as_view(), name="masterdata-list"),
    path("masterdata/<slug:resource>/<uuid:pk>", views.ResourceDetailView.as_view(), name="masterdata-detail"),
    path(
        "masterdata/<slug:resource>/<uuid:pk>/deactivate",
        views.ResourceActivationView.as_view(active=False),
        name="masterdata-deactivate",
    ),
    path(
        "masterdata/<slug:resource>/<uuid:pk>/activate",
        views.ResourceActivationView.as_view(active=True),
        name="masterdata-activate",
    ),
]
