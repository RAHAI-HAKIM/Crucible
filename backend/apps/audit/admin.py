from django.contrib import admin

from apps.accounts.permissions import user_can
from apps.audit.models import AuditEvent
from apps.core.scoping import user_site_ids


@admin.register(AuditEvent)
class AuditEventAdmin(admin.ModelAdmin):
    """Read-only viewer for administrator, quality manager and auditor (spec §5.2).

    Site scope (decision 20): an event with a site is shown only to users assigned to that site; an event
    without a site only to holders of `users.manage`. Administrators are deployment-wide (decision 21) and see
    every event; the bootstrap superuser too. The change view uses this queryset, so another site's event is
    refused like a missing one.
    """

    list_display = ("occurred_at", "action", "entity_type", "entity_ref", "actor_label", "site", "request_id")
    list_filter = ("action", "entity_type")
    search_fields = ("entity_ref", "entity_id", "actor_label", "request_id")
    readonly_fields = [f.name for f in AuditEvent._meta.fields]

    def get_queryset(self, request):
        qs = super().get_queryset(request).select_related("site")
        user = request.user
        if user.is_superuser or user_can(user, "users.manage"):
            return qs
        # site_id__in never matches NULL, so site-less events stay hidden here
        return qs.filter(site_id__in=user_site_ids(user))

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
