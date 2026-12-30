from django.http import Http404, HttpResponse
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.audit.services import record_audit
from apps.reports.exports import audit_export, csv_response, period_bounds, period_rows, translated, xlsx_response
from apps.reports.labels import LANGUAGES
from apps.reports.lists import LISTS, list_rows
from apps.reports.lot_report import build_lot_report
from apps.reports.ncr_report import build_ncr_report
from apps.reports.pdf import render_pdf


def _language(request):
    lang = request.query_params.get("lang") or request.user.language
    if lang not in LANGUAGES:
        raise ValidationError({"lang": "Choose fr, ar or en."})
    return lang


def _file_format(request):
    value = (request.query_params.get("file_format") or "csv").lower()
    if value not in {"csv", "xlsx"}:
        raise ValidationError({"file_format": "Choose csv or xlsx."})
    return value


def _table_response(request, rows, headers, filename, file_format):
    if file_format == "xlsx":
        return xlsx_response(rows, filename, headers, rtl=_language(request) == "ar")
    return csv_response(rows, filename, headers)


class PeriodExportView(APIView):
    """Audit-ready period export of defects and NCRs, scoped to the user's assigned sites."""

    permission_classes = [IsAuthenticated, HasAction("defect.export")]

    @extend_schema(
        parameters=[
            OpenApiParameter(
                name="from",
                type=OpenApiTypes.DATE,
                location=OpenApiParameter.QUERY,
                required=True,
                description="Start date (YYYY-MM-DD).",
            ),
            OpenApiParameter(
                name="to",
                type=OpenApiTypes.DATE,
                location=OpenApiParameter.QUERY,
                required=True,
                description="End date (YYYY-MM-DD).",
            ),
            OpenApiParameter(
                name="file_format",
                type=OpenApiTypes.STR,
                location=OpenApiParameter.QUERY,
                required=False,
                enum=["csv", "xlsx"],
                description="Export format. Defaults to csv.",
            ),
        ],
        responses={200: OpenApiTypes.BINARY},
    )
    def get(self, request):
        start, end = period_bounds(request.query_params)
        file_format = _file_format(request)

        rows, counts = period_rows(request.user, start, end)
        filters = {
            "from": request.query_params.get("from"),
            "to": request.query_params.get("to"),
        }
        stamp = timezone.localtime().strftime("%Y%m%d-%H%M")
        filename = f"crucible-period-report-{stamp}.{file_format}"

        headers, rows = translated(rows, _language(request))
        response = _table_response(request, rows, headers, filename, file_format)
        audit_export(request.user, filters, counts, file_format)
        return response


class LotInspectionPdfView(APIView):
    """Signed inspections of one lot as a PDF, in French, Arabic or English."""

    permission_classes = [IsAuthenticated, HasAction("defect.export")]

    @extend_schema(
        parameters=[OpenApiParameter(name="lang", type=OpenApiTypes.STR, enum=list(LANGUAGES))],
        responses={(200, "application/pdf"): OpenApiTypes.BINARY},
    )
    def get(self, request, code):
        lang = _language(request)

        lot, context = build_lot_report(request.user, code, lang)
        content = render_pdf("reports/lot_inspection.html", context)
        record_audit(
            actor=request.user,
            action="EXPORT",
            entity_type="reports.lot_inspection",
            entity_id=str(lot.pk),
            entity_ref=lot.code,
            new_values={"lang": lang, "inspections": [i["reference"] for i in context["inspections"]]},
            site=lot.site,
        )
        response = HttpResponse(content, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="lot-inspection-{lot.pk}-{lang}.pdf"'
        return response


class NcrPdfView(APIView):
    """One NCR as a PDF. CAPA content is added with F7."""

    permission_classes = [IsAuthenticated, HasAction("defect.export")]

    @extend_schema(
        parameters=[OpenApiParameter(name="lang", type=OpenApiTypes.STR, enum=list(LANGUAGES))],
        responses={(200, "application/pdf"): OpenApiTypes.BINARY},
    )
    def get(self, request, ref):
        lang = _language(request)
        ncr, context = build_ncr_report(request.user, ref, lang)
        content = render_pdf("reports/ncr.html", context)
        record_audit(
            actor=request.user,
            action="EXPORT",
            entity_type="reports.ncr",
            entity_id=str(ncr.pk),
            entity_ref=ncr.reference,
            new_values={"lang": lang},
            site=ncr.site,
        )
        response = HttpResponse(content, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{ncr.reference}-{lang}.pdf"'
        return response


class ListExportView(APIView):
    """CSV or Excel of the NCR, inspection or lot list, limited to the user's sites."""

    permission_classes = [IsAuthenticated, HasAction("defect.export")]

    @extend_schema(
        parameters=[
            OpenApiParameter(name="file_format", type=OpenApiTypes.STR, enum=["csv", "xlsx"]),
            OpenApiParameter(name="lang", type=OpenApiTypes.STR, enum=list(LANGUAGES)),
        ],
        responses={200: OpenApiTypes.BINARY},
    )
    def get(self, request, name):
        if name not in LISTS:
            raise Http404
        file_format, lang = _file_format(request), _language(request)
        headers, rows, counts = list_rows(name, request.user, request.query_params, lang)
        filename = f"crucible-{name}-{timezone.localtime():%Y%m%d-%H%M}.{file_format}"
        response = _table_response(request, rows, headers, filename, file_format)
        audit_export(request.user, request.query_params.dict(), counts, file_format, name=name)
        return response
