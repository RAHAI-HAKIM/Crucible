"""List exports (spec F11: CSV and Excel of any list). Defects keep their own export in apps.defects."""

from collections import Counter

from django.utils import timezone

from apps.core.scoping import scope_to_sites
from apps.inspections.selectors import inspections_for_user
from apps.lots.models import Lot
from apps.ncr import selectors as ncr_selectors

from .labels import texts


def _when(value):
    return timezone.localtime(value).strftime("%Y-%m-%d %H:%M") if value else ""


def _ncrs(user, params, t):
    keys = ("reference", "site", "lot", "title_field", "status", "affected", "disposition", "opened_at", "closed_at")
    queryset = ncr_selectors.filtered(ncr_selectors.ncrs_for_user(user), params).select_related("site")
    return keys, (
        (
            n.site_id,
            [
                n.reference,
                n.site.code,
                n.lot.code,
                n.title,
                t.get(n.status, n.status),
                n.affected_quantity,
                t.get(n.disposition, n.disposition),
                _when(n.created_at),
                _when(n.closed_at),
            ],
        )
        for n in queryset
    )


def _inspections(user, params, t):
    keys = ("reference", "site", "lot", "stage", "decision", "sample", "inspector", "signed_at")
    queryset = inspections_for_user(user).order_by("-started_at", "reference")
    return keys, (
        (
            i.site_id,
            [
                i.reference,
                i.site.code,
                i.lot.code,
                t.get(i.stage, i.stage),
                t.get(i.outcome, ""),
                i.sample_size,
                i.inspector.full_name,
                _when(i.signed_at),
            ],
        )
        for i in queryset
    )


def _lots(user, params, t):
    keys = ("lot", "site", "product", "quantity", "lot_status")
    queryset = scope_to_sites(Lot.objects.select_related("site", "product"), user).order_by("code")
    return keys, (
        (lot.site_id, [lot.code, lot.site.code, lot.product.code, lot.quantity, t.get(lot.status, lot.status)])
        for lot in queryset
    )


LISTS = {"ncrs": _ncrs, "inspections": _inspections, "lots": _lots}


def list_rows(name, user, params, lang):
    t = texts(lang)
    keys, pairs = LISTS[name](user, params, t)
    rows, counts = [], Counter()
    for site_id, row in pairs:
        rows.append(row)
        counts[site_id] += 1
    return [t[k] for k in keys], rows, counts
