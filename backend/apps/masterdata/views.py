"""F2 master-data endpoints (agent context §4, DO-3), all behind `masterdata.manage` (administrator, quality
manager). Lines, stations and shifts are site-scoped: another site's record answers 404. There is no DELETE
route: records are deactivated and reactivated instead (BR-06).

    GET   /masterdata/<resource>?active=true|false|all&q=   paginated list (active=true by default)
    POST  /masterdata/<resource>                            201 with the record
    PATCH /masterdata/<resource>/{id}                       If-Match or expectedVersion
    POST  /masterdata/<resource>/{id}/deactivate|activate   If-Match or expectedVersion
    POST  /masterdata/import/{products|work-orders|lots}    multipart CSV, ?dryRun=true (csv_import.py)
"""

from django.core.exceptions import ValidationError
from django.http import Http404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.core.concurrency import expected_version
from apps.core.pagination import PagePagination
from apps.masterdata import csv_import, selectors, services
from apps.masterdata.resources import RESOURCES, Resource
from apps.masterdata.serializers import serializer_for


def _resource(slug: str) -> Resource:
    try:
        return RESOURCES[slug]
    except KeyError:
        raise Http404 from None


class MasterDataView(APIView):
    permission_classes = [IsAuthenticated, HasAction("masterdata.manage")]

    def out(self, resource: Resource, obj, status_code=status.HTTP_200_OK) -> Response:
        return Response(serializer_for(resource)(obj, context={"request": self.request}).data, status=status_code)


class ResourceListView(MasterDataView):
    def get(self, request, resource):
        r = _resource(resource)
        qs = selectors.filtered(selectors.records_for_user(r, request.user), request.query_params)
        paginator = PagePagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        data = serializer_for(r)(page, many=True, context={"request": request}).data
        return paginator.get_paginated_response(data)

    def post(self, request, resource):
        r = _resource(resource)
        incoming = serializer_for(r)(data=request.data, context={"request": request})
        incoming.is_valid(raise_exception=True)
        obj = services.create(r, actor=request.user, values=incoming.validated_data)
        return self.out(r, obj, status.HTTP_201_CREATED)


class ResourceDetailView(MasterDataView):
    def patch(self, request, resource, pk):
        r = _resource(resource)
        version = expected_version(request)
        incoming = serializer_for(r)(data=request.data, partial=True, context={"request": request})
        incoming.is_valid(raise_exception=True)
        obj = services.update(
            r,
            selectors.records_for_user(r, request.user),
            pk,
            actor=request.user,
            values=incoming.validated_data,
            expected_version=version,
        )
        return self.out(r, obj)


class ResourceActivationView(MasterDataView):
    active = False  # set by as_view(active=...) in urls.py

    def post(self, request, resource, pk):
        r = _resource(resource)
        obj = services.set_active(
            r,
            selectors.records_for_user(r, request.user),
            pk,
            actor=request.user,
            active=self.active,
            expected_version=expected_version(request),
        )
        return self.out(r, obj)


DRY_RUN = {"true": True, "1": True, "false": False, "0": False}


class ImportView(MasterDataView):
    def post(self, request, kind):
        if kind not in csv_import.KINDS:
            raise Http404
        raw = (request.query_params.get("dryRun") or request.query_params.get("dry_run") or "false").lower()
        if raw not in DRY_RUN:
            raise ValidationError({"dry_run": ValidationError("Use true or false.", code="invalid_choice")})
        result = csv_import.run_import(kind, actor=request.user, upload=request.FILES.get("file"), dry_run=DRY_RUN[raw])
        return Response(result)
