from django.contrib import admin

from apps.audit.services import record_audit
from apps.core.models import ReferenceCounter, Setting
from apps.core.settings_registry import REGISTRY


@admin.register(Setting)
class SettingAdmin(admin.ModelAdmin):
    list_display = ("key", "value", "source", "updated_at", "updated_by")
    readonly_fields = ("key", "source", "description", "updated_at", "updated_by")
    fields = ("key", "description", "source", "value", "updated_at", "updated_by")

    @admin.display(description="Source")
    def source(self, obj):
        d = REGISTRY.get(obj.key)
        return d.source if d else "unknown"

    @admin.display(description="Description")
    def description(self, obj):
        d = REGISTRY.get(obj.key)
        return d.description if d else ""

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        old = Setting.objects.filter(pk=obj.pk).values_list("value", flat=True).first()
        obj.updated_by = request.user
        super().save_model(request, obj, form, change)
        record_audit(
            actor=request.user,
            action="SETTING_CHANGED",
            entity=obj,
            entity_ref=obj.key,
            old_values={"value": old},
            new_values={"value": obj.value},
        )


@admin.register(ReferenceCounter)
class ReferenceCounterAdmin(admin.ModelAdmin):
    list_display = ("prefix", "year", "last_number")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
