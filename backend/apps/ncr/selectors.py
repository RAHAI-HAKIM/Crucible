from django.db.models import Prefetch, Q
from django.http import Http404

from apps.core.scoping import scope_to_sites
from apps.ncr.models import ContainmentAction, Ncr, NcrDefect


def ncrs_for_user(user):
    return scope_to_sites(Ncr.objects.select_related("lot"), user)


def get_ncr_for_user(user, reference: str) -> Ncr:
    queryset = Ncr.objects.select_related(
        "site",
        "lot",
        "inspection",
        "opened_by",
        "decided_by",
        "closed_by",
    ).prefetch_related(
        Prefetch(
            "defects",
            queryset=NcrDefect.objects.select_related("defect").order_by("defect__reference"),
        ),
        Prefetch(
            "containment_actions",
            queryset=ContainmentAction.objects.select_related("done_by").order_by("done_at", "id"),
        ),
    )
    ncr = scope_to_sites(queryset, user).filter(reference=reference).first()
    if ncr is None:
        raise Http404
    return ncr


def filtered(queryset, params):
    if status := params.get("status"):
        queryset = queryset.filter(status=status)
    if lot_code := params.get("lotCode"):
        queryset = queryset.filter(lot__code=lot_code)
    if disposition := params.get("disposition"):
        queryset = queryset.filter(disposition=disposition)
    if query := (params.get("q") or "").strip():
        queryset = queryset.filter(
            Q(reference__icontains=query) | Q(title__icontains=query) | Q(lot__code__icontains=query)
        )
    return queryset.order_by("-created_at", "-reference")
