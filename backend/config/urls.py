from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.accounts.views import LoginView, PasswordChangeView

api_v1 = [
    path("", include("apps.accounts.urls")),
    path("", include("apps.lots.urls")),
    path("", include("apps.inspections.urls")),
    path("", include("apps.attachments.urls")),
    path("", include("apps.defects.urls")),
    path("", include("apps.ncr.urls")),
    path("", include("apps.analytics.urls")),
    path("", include("apps.masterdata.urls")),
]

urlpatterns = [
    path("accounts/login/", LoginView.as_view(), name="login"),
    path("accounts/password/", PasswordChangeView.as_view(), name="password-change"),
    path("api/v1/", include(api_v1)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("admin/", admin.site.urls),
]

if settings.DEBUG:
    urlpatterns.append(path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"))

handler404 = "apps.core.errors.not_found_view"
handler500 = "apps.core.errors.server_error_view"
