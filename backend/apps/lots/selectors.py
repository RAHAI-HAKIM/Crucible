from django.http import Http404

from apps.core.scoping import scope_to_sites
from apps.lots.models import Lot


def lots_for_user(user):
    return scope_to_sites(Lot.objects.select_related("site", "product", "line", "work_order", "supplier"), user)


def get_lot_for_user(user, code: str) -> Lot:
    """404 for unknown codes and for lots in a site the user cannot see (existence not revealed)."""
    lot = lots_for_user(user).filter(code=code).first()
    if lot is None:
        raise Http404
    return lot


def held_lots_for_user(user):
    return lots_for_user(user).filter(status="HELD").select_related("current_hold")
