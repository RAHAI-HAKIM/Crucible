from django.urls import path

from apps.attachments import views

urlpatterns = [
    path("attachments", views.UploadView.as_view(), name="attachment-upload"),
    path("attachments/<uuid:pk>/download", views.DownloadView.as_view(), name="attachment-download"),
]
