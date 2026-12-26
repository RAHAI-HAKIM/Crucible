"""F5 endpoints, paths as in src/features/defects/services/defectService.ts."""

import csv
import io
import uuid
from collections import Counter

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count
from django.http import Http404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction, HasAnyAction
from apps.audit.services import record_audit
from apps.core.concurrency import expected_version
from apps.core.errors import ApiError
from apps.core.idempotency import idempotent
from apps.core.scoping import user_site_ids
from apps.defects import presenters, selectors, services
from apps.inspections import presenters as ip
from apps.masterdata import models as md
from apps.plans.models import Characteristic, VersionStatus

UUID_FILTERS = ("category", "line", "shift")


def _check_uuid_filters(params):

    for key in UUID_FILTERS:
        value = selectors._set(params.get(key))
        if value:
            try:
                uuid.UUID(value)
            except ValueError:
                raise ApiError("Unknown filter value.", code="invalid_filter", field=key) from None


class DefectListView(ListAPIView):
    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated(), HasAction("defect.report")()]
        return [IsAuthenticated(), HasAction("defect.view")()]

    def list(self, request, *args, **kwargs):
        _check_uuid_filters(request.query_params)
        self._scope = selectors.defects_for_user(request.user)
        qs = selectors.filtered(self._scope, request.query_params).annotate(n_photos=Count("attachments"))
        page = self.paginate_queryset(qs)
        return self.get_paginated_response([presenters.summary(d, d.n_photos) for d in page])

    def get_list_extra(self, _queryset):
        return {"summary": selectors.summary(self._scope)}

    @idempotent
    def post(self, request):
        defect, held = services.report_defect(actor=request.user, data=request.data)
        return Response(
            {
                "reference": defect.reference,
                "status": defect.status,
                "created_at": defect.created_at.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
                "lot_held": held,
            },
            status=status.HTTP_201_CREATED,
        )


def _cell(value) -> str:
    """CSV cell, protected against spreadsheet formula injection."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def _audit_export(user, filters, rows_by_site):
    """D6 (Stage 6.1.1, decision 25): one EXPORT event per site the export covered (every site in the user's
    scope, 0 rows included), linked by a shared export_id. Each event carries only its own site's row count, so
    a site's QM and auditor see their site's part and nothing about the others. A user with no site gets one
    site-less event, which only users.manage holders see (decision 20)."""
    export_id = str(uuid.uuid4())
    sites = {s.pk: s for s in md.Site.objects.filter(pk__in=user_site_ids(user))}
    # Stage 6.2: all parts of one export are committed together or not at all; on failure the request fails and
    # no CSV is returned, so an export is never delivered without its complete audit.
    with transaction.atomic():
        _write_export_events(user, filters, rows_by_site, export_id, sites)


def _write_export_events(user, filters, rows_by_site, export_id, sites):
    for site in sorted(sites.values(), key=lambda s: s.code) or [None]:
        record_audit(
            actor=user,
            action="EXPORT",
            entity_type="defects.defect",
            entity_id=export_id,
            entity_ref="defects.csv",
            new_values={
                "export_id": export_id,
                "filters": filters,
                "rows": rows_by_site.get(site.pk, 0) if site else 0,
            },
            site=site,
        )


class DefectExportView(APIView):
    """Same rows as the inbox with the same filters, all pages. Audited (spec F13)."""

    permission_classes = [IsAuthenticated, HasAction("defect.export")]

    def get(self, request):
        _check_uuid_filters(request.query_params)
        qs = selectors.filtered(selectors.defects_for_user(request.user), request.query_params)
        out = io.StringIO()
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(
            [
                "reference",
                "code",
                "title",
                "severity",
                "quantity",
                "status",
                "source",
                "line",
                "station",
                "lot",
                "detected_at",
            ]
        )
        rows_by_site = Counter()
        for d in qs.iterator(chunk_size=500):
            line = d.process_area if d.process_area_id else d.line
            writer.writerow(
                [
                    _cell(v)
                    for v in (
                        d.reference,
                        d.defect_code.code,
                        d.title,
                        d.severity.code,
                        d.quantity,
                        d.status,
                        d.source,
                        line.code,
                        d.station.code,
                        d.lot.code if d.lot_id else "",
                        timezone.localtime(d.detected_at).isoformat(timespec="minutes"),
                    )
                ]
            )
            rows_by_site[d.site_id] += 1
        filters = {k: v for k, v in request.query_params.items() if v not in ("", "all")}
        _audit_export(request.user, filters, rows_by_site)
        stamp = timezone.localtime().strftime("%Y%m%d-%H%M")
        return Response({"filename": f"defects-{stamp}.csv", "content": "\ufeff" + out.getvalue()})


class CatalogueView(APIView):
    """Read-only master data (codes, categories, the user's lines, shifts, stations, zones, policy). The inbox
    filters need it too, so viewers without report rights (the auditor) may read it (Stage 6.1.1, D4)."""

    permission_classes = [IsAuthenticated, HasAnyAction("defect.view", "defect.report")]

    def get(self, request):
        # NF5 Stage 2a: only active assigned sites; their lines and shifts carry the site (and shifts their hours)
        sites = services.active_site_ids(request.user)
        chars = Characteristic.objects.filter(
            plan_version__status=VersionStatus.APPROVED,
            plan_version__plan__site_id__in=sites,
            default_defect_code__isnull=False,
        ).values_list("default_defect_code_id", "id")
        by_code: dict = {}
        for code_id, char_id in chars:
            by_code.setdefault(code_id, []).append(str(char_id))
        lines = list(md.Line.objects.filter(site_id__in=sites, active=True).order_by("code"))
        stations = {str(line.pk): [] for line in lines}
        for st in md.Station.objects.filter(line__in=lines, active=True).order_by("code"):
            stations[str(st.line_id)].append(st.code)
        codes = md.DefectCode.objects.filter(active=True).select_related("default_severity").order_by("code")
        return Response(
            {
                "sites": [ip.named(x) for x in md.Site.objects.filter(id__in=sites).order_by("code")],
                "codes": [
                    {
                        "code": c.code,
                        "title": c.name,
                        "default_severity": c.default_severity.code,
                        "category_id": str(c.category_id),
                        "characteristic_ids": by_code.get(c.pk, []),
                    }
                    for c in codes
                ],
                "categories": [
                    ip.named(c) for c in md.DefectCategory.objects.filter(active=True).order_by("is_other", "code")
                ],
                "lines": [presenters.catalogue_line(x) for x in lines],
                "shifts": [
                    presenters.catalogue_shift(x)
                    for x in md.Shift.objects.filter(site_id__in=sites, active=True).order_by("starts_at")
                ],
                "stations": stations,
                "part_zones": [ip.named(z) for z in md.PartZone.objects.filter(active=True)],
                "policy": presenters.policy(),
            }
        )


class ShiftAtView(APIView):
    """Decision 35: the shift that applies at a detection time, for the report form's default. Uses the
    shift-at-time rule F4 scheduling uses (`md.shifts_at`), which is a per-site rule.

    NF5 Stage 2a: asked either for a line (`line=`, its site is used) or directly for a site (`site=`); exactly one.
    Only active assigned sites; anything else is 404, so nothing is revealed about other sites. The answer:
    `site_id` (the site answered for), `candidates` (the active shifts of that site covering the time, earliest
    start first) and `shift_id` (set only when there is exactly one candidate). `candidates` is not the list to
    choose from by hand: a manual choice is among every active shift of the site (catalogue `shifts`)."""

    permission_classes = [IsAuthenticated, HasAction("defect.report")]

    def get(self, request):
        p = request.query_params
        line_param, site_param = (p.get("line") or "").strip(), (p.get("site") or "").strip()
        if line_param and site_param:
            raise ValidationError({"site": ValidationError("conflict", code="conflict")})
        if not line_param and not site_param:
            raise ValidationError({"site": ValidationError("required", code="required")})
        sites = services.active_site_ids(request.user)
        if line_param:
            line = md.Line.objects.filter(pk=services._uuid(line_param), site_id__in=sites, active=True).first()
            if line is None:
                raise Http404
            site_id = line.site_id
        else:
            site_id = services._uuid(site_param)
            if site_id is None or site_id not in sites:
                raise Http404
        at = parse_datetime(p.get("at") or "")
        if at is None:
            raise ValidationError({"at": ValidationError("invalid", code="invalid")})
        if timezone.is_naive(at):
            at = timezone.make_aware(at)
        shifts = md.shifts_at(site_id, at)
        return Response(
            {
                "site_id": str(site_id),
                "shift_id": str(shifts[0].pk) if len(shifts) == 1 else None,
                "candidates": [str(x.pk) for x in shifts],
            }
        )


class InspectionContextView(APIView):
    permission_classes = [IsAuthenticated, HasAction("defect.report")]

    def get(self, request):
        from apps.inspections.models import Result
        from apps.inspections.selectors import inspections_for_user

        p = request.query_params
        ins = inspections_for_user(request.user).filter(reference=p.get("inspection") or "").first()
        try:
            unit = int(p.get("unit"))
        except (TypeError, ValueError):
            unit = None
        if ins is None or unit is None:
            raise Http404
        char = ins.plan_version.characteristics.filter(pk=services._uuid(p.get("characteristic"))).first()
        result = (
            Result.objects.filter(unit__inspection=ins, unit__number=unit, characteristic=char).first()
            if char
            else None
        )
        if result is None:
            raise Http404
        return Response(
            {
                "inspection_id": ins.reference,
                "unit": unit,
                "characteristic": ip.characteristic(char),
                "value": ip._num(result.value),
                "attribute": result.attribute or None,
                "lot_code": ins.lot.code,
                "site": ip.named(ins.site),
                "line": ip.named(ins.line),
                "station": ins.station.code,
                "shift": ip.named(ins.shift),
                "product": ip.product_ref(ins.lot.product),
                "detected_at": result.recorded_at,
                "proposed_code": char.default_defect_code.code if char.default_defect_code_id else None,
            }
        )


class DefectDetailView(APIView):
    permission_classes = [IsAuthenticated, HasAction("defect.view")]

    def get(self, request, ref):
        return Response(presenters.detail(selectors.get_defect_for_user(request.user, ref), request.user))


class TriageView(APIView):
    permission_classes = [IsAuthenticated, HasAction("defect.triage")]

    def post(self, request, ref):
        d = selectors.get_defect_for_user(request.user, ref)
        row = services.triage_defect(
            d, actor=request.user, data=request.data, expected_version=expected_version(request)
        )
        return Response(presenters.detail(selectors.get_defect_for_user(request.user, row.reference), request.user))


class RejectView(APIView):
    permission_classes = [IsAuthenticated, HasAction("defect.triage")]

    def post(self, request, ref):
        d = selectors.get_defect_for_user(request.user, ref)
        row = services.reject_defect(
            d, actor=request.user, reason=request.data.get("reason") or "", expected_version=expected_version(request)
        )
        return Response(presenters.detail(selectors.get_defect_for_user(request.user, row.reference), request.user))


class EvidenceView(APIView):
    permission_classes = [IsAuthenticated, HasAction("defect.report")]

    def post(self, request, ref):
        d = selectors.get_defect_for_user(request.user, ref)
        services.add_evidence(d, actor=request.user, attachment_ids=request.data.get("attachment_ids"))
        return Response(presenters.detail(selectors.get_defect_for_user(request.user, ref), request.user))
