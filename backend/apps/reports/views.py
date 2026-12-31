from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.audit.services import record_audit
from apps.reports.exports import audit_export, csv_response, period_bounds, period_rows, translated, xlsx_response
from apps.reports.labels import LANGUAGES
from apps.reports.lot_report import build_lot_report
from apps.reports.pdf import render_pdf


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
            OpenApiParameter(name="lang", type=OpenApiTypes.STR, enum=list(LANGUAGES)),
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
        file_format = (request.query_params.get("file_format") or "csv").lower()

        if file_format not in {"csv", "xlsx"}:
            from rest_framework.exceptions import ValidationError

            raise ValidationError({"format": "Choose csv or xlsx."})

        rows, counts = period_rows(request.user, start, end)
        filters = {
            "from": request.query_params.get("from"),
            "to": request.query_params.get("to"),
        }
        stamp = timezone.localtime().strftime("%Y%m%d-%H%M")
        filename = f"crucible-period-report-{stamp}.{file_format}"

        lang = request.query_params.get("lang") or request.user.language
        if lang not in LANGUAGES:
            raise ValidationError({"lang": "Choose fr, ar or en."})
        headers, rows = translated(rows, lang)
        if file_format == "xlsx":
            response = xlsx_response(rows, filename, headers, rtl=lang == "ar")
        else:
            response = csv_response(rows, filename, headers)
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
        lang = request.query_params.get("lang") or request.user.language
        if lang not in LANGUAGES:
            raise ValidationError({"lang": "Choose fr, ar or en."})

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
