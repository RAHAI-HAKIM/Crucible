"""Site scoping: every query a user makes is restricted to the sites assigned to them (spec §7.3)."""


def user_site_ids(user) -> frozenset:
    if not user or not user.is_authenticated:
        return frozenset()
    cached = getattr(user, "_site_ids_cache", None)
    if cached is None:
        cached = frozenset(user.site_links.values_list("site_id", flat=True))
        user._site_ids_cache = cached
    return cached


def scope_to_sites(queryset, user, site_field: str = "site"):
    """Rows whose site (reached through `site_field`) is one of the user's sites."""
    return queryset.filter(**{f"{site_field}__in": user_site_ids(user)})
