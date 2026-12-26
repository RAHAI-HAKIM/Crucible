from django.urls import path

from apps.lots import views

urlpatterns = [
    path("lots", views.LotListView.as_view(), name="lot-list"),
    path("lots/held", views.HeldLotsView.as_view(), name="lot-held"),
    path("lots/<str:code>", views.LotDetailView.as_view(), name="lot-detail"),
    path("lots/<str:code>/eligibility", views.EligibilityView.as_view(), name="lot-eligibility"),
    path("lots/<str:code>/release", views.ReleaseView.as_view(), name="lot-release"),
]
