from django.urls import path

from apps.ncr import views

urlpatterns = [
    path("ncr", views.NcrListView.as_view(), name="ncr-list"),
    path("ncr/<str:ref>", views.NcrDetailView.as_view(), name="ncr-detail"),
    path("ncr/<str:ref>/containment", views.NcrContainmentView.as_view(), name="ncr-containment"),
    path("ncr/<str:ref>/disposition", views.NcrDispositionView.as_view(), name="ncr-disposition"),
    path("ncr/<str:ref>/close", views.NcrCloseView.as_view(), name="ncr-close"),
]
