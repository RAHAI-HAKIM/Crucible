from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    # Session login page for the demo (no login screen in the frontend yet).
    path("api-auth/", include("rest_framework.urls")),
    path("api/v1/", include("apps.inspections.urls")),
]
