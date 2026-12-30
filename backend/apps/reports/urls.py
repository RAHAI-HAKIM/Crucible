from django.urls import path

from apps.reports.views import LotInspectionPdfView, PeriodExportView

urlpatterns = [
    path("reports/period/export", PeriodExportView.as_view(), name="reports-period-export"),
    path("reports/lots/<str:code>/inspection.pdf", LotInspectionPdfView.as_view(), name="reports-lot-pdf"),
]
