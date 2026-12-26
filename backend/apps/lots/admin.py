from django.contrib import admin, messages

from apps.core.admin_mixins import AuditedAdmin, SiteScopedAdmin
from apps.core.errors import ApiError
from apps.lots.models import Lot, LotEvent, WorkOrder
from apps.lots.services import create_lot, mark_ready_for_inspection


@admin.register(WorkOrder)
class WorkOrderAdmin(SiteScopedAdmin, AuditedAdmin, admin.ModelAdmin):
    list_display = ("code", "site", "product", "line", "quantity", "opened_at", "closed_at")
    search_fields = ("code",)

    def has_delete_permission(self, request, obj=None):
        return False


class LotEventInline(admin.TabularInline):
    model = LotEvent
    extra = 0
    can_delete = False
    fields = ("occurred_at", "type", "from_status", "to_status", "trigger", "source_ref", "actor", "reason")
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Lot)
class LotAdmin(SiteScopedAdmin, AuditedAdmin, admin.ModelAdmin):
    """Lots are registered here (and later by CSV import, F2). Status changes, holds and releases go
    through the services, never by editing the status field."""

    list_display = ("code", "site", "product", "status", "quantity", "work_order", "supplier", "version")
    list_filter = ("status", "site")
    search_fields = ("code", "supplier_lot")
    inlines = [LotEventInline]
    actions = ["mark_ready"]

    def get_readonly_fields(self, request, obj=None):
        return ("status", "version") if obj else ("version",)

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        if change:
            return super().save_model(request, obj, form, change)
        fields = {f: form.cleaned_data[f] for f in form.cleaned_data if f != "status"}
        new = create_lot(actor=request.user, **fields)
        obj.pk, obj.id = new.pk, new.id
        obj._state.adding = False

    @admin.action(description="Mark ready for inspection (production complete)", permissions=["change"])
    def mark_ready(self, request, queryset):
        for lot in queryset:
            try:
                mark_ready_for_inspection(lot, actor=request.user)
                messages.success(request, f"{lot} is ready for inspection.")
            except ApiError as exc:
                messages.error(request, f"{lot}: {exc}")
