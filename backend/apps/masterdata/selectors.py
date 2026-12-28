"""F2 master-data reads. Lines, stations and shifts are filtered on the user's sites (DAT-01, SEC-04)."""

from django.core.exceptions import ValidationError
from django.db.models import Q

from apps.core.scoping import user_site_ids
from apps.masterdata.resources import NAME_FIELDS, Resource

ACTIVE_FILTERS = {"true": True, "false": False, "all": None}


def records_for_user(resource: Resource, user):
    qs = resource.model.objects.all()
    if resource.site_path:
        qs = qs.filter(**{f"{resource.site_path}__in": user_site_ids(user)})
    related = [name for name in resource.foreign_keys]
    return qs.select_related(*related) if related else qs


def filtered(qs, params):
    """`active` = true (default) | false | all; `q` searches the code and the three names."""
    active = (params.get("active") or "true").lower()
    if active not in ACTIVE_FILTERS:
        raise ValidationError({"active": ValidationError("Use true, false or all.", code="invalid_choice")})
    if ACTIVE_FILTERS[active] is not None:
        qs = qs.filter(active=ACTIVE_FILTERS[active])
    text = (params.get("q") or "").strip()
    if text:
        match = Q(code__icontains=text)
        for name in NAME_FIELDS:
            match |= Q(**{f"{name}__icontains": text})
        qs = qs.filter(match)
    return qs
