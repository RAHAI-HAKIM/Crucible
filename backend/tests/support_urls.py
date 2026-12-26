"""Test-only endpoints that exercise the core mechanisms before the F4/F5 endpoints exist.

Mounted only in tests through @pytest.mark.urls("tests.support_urls"); never part of config/urls.py.
"""

from django.core.exceptions import ValidationError as DjangoValidationError
from django.urls import include, path
from rest_framework import serializers
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.pin import verify_pin
from apps.core.concurrency import expected_version
from apps.core.idempotency import idempotent
from apps.core.references import next_reference
from apps.lots.selectors import get_lot_for_user
from apps.lots.services import release_lot
from apps.masterdata.models import Site
from config.urls import urlpatterns as real_urlpatterns


class RefView(APIView):
    class Input(serializers.Serializer):
        label = serializers.CharField(max_length=20)
        quantity = serializers.IntegerField(min_value=1)

    @idempotent
    def post(self, request):
        data = self.Input(data=request.data)
        data.is_valid(raise_exception=True)
        return Response({"reference": next_reference("TST"), "label": data.validated_data["label"]}, status=201)


class ReleaseView(APIView):
    def post(self, request, code):
        lot = get_lot_for_user(request.user, code)
        lot = release_lot(
            lot, actor=request.user, reason=request.data.get("reason", ""), expected_version=expected_version(request)
        )
        return Response({"status": lot.status, "version": lot.version})


class PinView(APIView):
    def post(self, request):
        verify_pin(request.user, request.data.get("pin", ""))
        return Response({"ok": True})


class BoomView(APIView):
    def get(self, request):
        raise RuntimeError("boom")


class DjangoValidationView(APIView):
    def get(self, request):
        raise DjangoValidationError({"reason": DjangoValidationError("needed", code="required")})


class SiteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Site
        fields = ["id", "code", "name_fr"]


class SiteList(ListAPIView):
    serializer_class = SiteSerializer
    queryset = Site.objects.order_by("code")

    def get_list_extra(self, queryset):
        return {"counts": {"total": queryset.count()}}


support = [
    path("ref", RefView.as_view()),
    path("lots/<str:code>/release", ReleaseView.as_view()),
    path("pin", PinView.as_view()),
    path("boom", BoomView.as_view()),
    path("django-validation", DjangoValidationView.as_view()),
    path("sites", SiteList.as_view()),
]

urlpatterns = [path("api/v1/test/", include(support)), *real_urlpatterns]
handler404 = "apps.core.errors.not_found_view"
handler500 = "apps.core.errors.server_error_view"
