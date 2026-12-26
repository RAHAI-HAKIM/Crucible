"""Dashboard scope: the user's sites, the filters in the URL and the period windows (Africa/Algiers days)."""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from django.core.exceptions import ValidationError
from django.db.models import Q
from django.utils import timezone

from apps.accounts.permissions import user_can
from apps.accounts.roles import Role
from apps.core.scoping import user_site_ids

PERIODS = ("today", "yesterday", "7d", "30d", "month")


@dataclass(frozen=True)
class Window:
    start: datetime
    end: datetime

    def previous(self) -> "Window":
        """The window of equal length just before this one."""
        return Window(self.start - (self.end - self.start), self.start)


@dataclass(frozen=True)
class Scope:
    site_ids: frozenset
    line: str | None
    product: str | None
    shift: str | None
    period: str
    own_only: bool  # an action owner sees only their own actions, which exist from F7

    # -- filters per record type -------------------------------------------------------------
    def inspections(self, qs):
        qs = qs.filter(site_id__in=self.site_ids)
        if self.line:
            qs = qs.filter(line_id=self.line)
        if self.product:
            qs = qs.filter(lot__product__code=self.product)
        if self.shift:
            qs = qs.filter(shift_id=self.shift)
        return qs

    def defects(self, qs):
        qs = qs.filter(site_id__in=self.site_ids)
        if self.line:
            qs = qs.filter(Q(process_area_id=self.line) | Q(process_area__isnull=True, line_id=self.line))
        if self.product:
            qs = qs.filter(product__code=self.product)
        if self.shift:
            qs = qs.filter(shift_id=self.shift)
        return qs

    def lots(self, qs):
        """Lots have no shift, so the shift filter does not apply to them."""
        qs = qs.filter(site_id__in=self.site_ids)
        if self.line:
            qs = qs.filter(Q(line_id=self.line) | Q(line__isnull=True, work_order__line_id=self.line))
        if self.product:
            qs = qs.filter(product__code=self.product)
        return qs

    def tasks(self, qs):
        qs = qs.filter(site_id__in=self.site_ids)
        if self.line:
            qs = qs.filter(Q(lot__line_id=self.line) | Q(lot__line__isnull=True, lot__work_order__line_id=self.line))
        if self.product:
            qs = qs.filter(plan_version__plan__product__code=self.product)
        if self.shift:
            qs = qs.filter(shift_id=self.shift)
        return qs


def _value(params, key):
    v = (params.get(key) or "").strip()
    return None if v in ("", "all") else v


def _uuid(params, key, errors):
    v = _value(params, key)
    if v is None:
        return None
    try:
        return str(uuid.UUID(v))
    except ValueError:
        errors[key] = ValidationError("invalid", code="invalid")
        return None


def scope_for(user, params) -> Scope:
    """400 `errors.<filter>: ["invalid"]` for a malformed id or period. A site outside the user's sites
    gives an empty scope, not an error, like every other site-scoped read."""
    errors: dict = {}
    sites = user_site_ids(user)
    site = _uuid(params, "site", errors)
    line = _uuid(params, "line", errors)
    shift = _uuid(params, "shift", errors)
    product = _value(params, "product")
    period = _value(params, "period") or "7d"
    if period not in PERIODS:
        errors["period"] = ValidationError("invalid_choice", code="invalid_choice")
    if errors:
        raise ValidationError(errors)
    if site is not None:
        sites = frozenset(s for s in sites if str(s) == site)
    roles = set(user.role_set)
    return Scope(
        site_ids=sites,
        line=line,
        product=product,
        shift=shift,
        period=period,
        own_only=bool(roles) and roles <= {Role.ACTION_OWNER},
    )


def local_midnight(moment: datetime) -> datetime:
    local = timezone.localtime(moment)
    return local.replace(hour=0, minute=0, second=0, microsecond=0)


def window_for(period: str, now: datetime | None = None) -> Window:
    now = now or timezone.now()
    today = local_midnight(now)
    if period == "today":
        return Window(today, now)
    if period == "yesterday":
        return Window(local_midnight(today - timedelta(hours=12)), today)
    if period == "30d":
        return Window(now - timedelta(days=30), now)
    if period == "month":
        return Window(today.replace(day=1), now)
    return Window(now - timedelta(days=7), now)


def can_open(user, kind: str) -> bool:
    """Whether the frontend page of a record kind would open for this user."""
    action = {"inspection": "inspection.view", "lot": "lot.view", "defect": "defect.view"}.get(kind)
    return bool(action) and user_can(user, action)
