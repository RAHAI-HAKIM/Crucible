from django.urls import path

from apps.reports.views import ListExportView, LotInspectionPdfView, NcrPdfView, PeriodExportView

urlpatterns = [
    path("reports/period/export", PeriodExportView.as_view(), name="reports-period-export"),
    path("reports/lots/<str:code>/inspection.pdf", LotInspectionPdfView.as_view(), name="reports-lot-pdf"),
    path("reports/ncr/<str:ref>/report.pdf", NcrPdfView.as_view(), name="reports-ncr-pdf"),
    path("reports/lists/<str:name>/export", ListExportView.as_view(), name="reports-list-export"),
]
