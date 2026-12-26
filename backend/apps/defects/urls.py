from django.urls import path

from apps.defects import views

urlpatterns = [
    path("defects", views.DefectListView.as_view(), name="defect-list"),
    path("defects/export", views.DefectExportView.as_view(), name="defect-export"),
    path("defects/catalogue", views.CatalogueView.as_view(), name="defect-catalogue"),
    path("defects/shift-at", views.ShiftAtView.as_view(), name="defect-shift-at"),
    path("defects/inspection-context", views.InspectionContextView.as_view(), name="defect-inspection-context"),
    path("defects/<str:ref>", views.DefectDetailView.as_view(), name="defect-detail"),
    path("defects/<str:ref>/triage", views.TriageView.as_view(), name="defect-triage"),
    path("defects/<str:ref>/reject", views.RejectView.as_view(), name="defect-reject"),
    path("defects/<str:ref>/attachments", views.EvidenceView.as_view(), name="defect-evidence"),
]
