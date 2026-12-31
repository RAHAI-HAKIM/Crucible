from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.core.concurrency import expected_version
from apps.core.idempotency import idempotent
from apps.ncr import presenters, selectors, services


class NcrListView(ListAPIView):
    def get_permissions(self):
        action = "ncr.open" if self.request.method == "POST" else "ncr.view"
        return [IsAuthenticated(), HasAction(action)()]

    def list(self, request, *args, **kwargs):
        queryset = selectors.filtered(selectors.ncrs_for_user(request.user), request.query_params)
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response([presenters.summary(ncr) for ncr in page])

    @idempotent
    def post(self, request):
        if not request.headers.get("Idempotency-Key", "").strip():
            raise ValidationError({"idempotency_key": ValidationError("required", code="required")})
        ncr = services.open_ncr(actor=request.user, data=request.data)
        detail = selectors.get_ncr_for_user(request.user, ncr.reference)
        return Response(presenters.detail(detail, request.user), status=status.HTTP_201_CREATED)


class NcrDetailView(APIView):
    permission_classes = [IsAuthenticated, HasAction("ncr.view")]

    def get(self, request, ref):
        return Response(presenters.detail(selectors.get_ncr_for_user(request.user, ref), request.user))


class NcrContainmentView(APIView):
    permission_classes = [IsAuthenticated, HasAction("ncr.contain")]

    def post(self, request, ref):
        ncr = selectors.get_ncr_for_user(request.user, ref)
        updated = services.add_containment(
            ncr,
            actor=request.user,
            description=request.data.get("description", ""),
            expected_version=expected_version(request),
        )
        return Response(presenters.detail(selectors.get_ncr_for_user(request.user, updated.reference), request.user))


class NcrDispositionView(APIView):
    permission_classes = [IsAuthenticated, HasAction("ncr.disposition")]

    def post(self, request, ref):
        ncr = selectors.get_ncr_for_user(request.user, ref)
        updated = services.decide_disposition(
            ncr,
            actor=request.user,
            disposition=request.data.get("disposition", ""),
            justification=request.data.get("justification", ""),
            expected_version=expected_version(request),
        )
        return Response(presenters.detail(selectors.get_ncr_for_user(request.user, updated.reference), request.user))


class NcrCloseView(APIView):
    permission_classes = [IsAuthenticated, HasAction("ncr.disposition")]

    def post(self, request, ref):
        ncr = selectors.get_ncr_for_user(request.user, ref)
        updated = services.close_ncr(ncr, actor=request.user, expected_version=expected_version(request))
        return Response(presenters.detail(selectors.get_ncr_for_user(request.user, updated.reference), request.user))
