from django.contrib import admin

from apps.core.admin_mixins import AuditedAdmin, SiteScopedAdmin
from apps.masterdata import models as m

NAMES = ("name_fr", "name_ar", "name_en")


class MasterAdmin(AuditedAdmin, admin.ModelAdmin):
    list_display = ("code", "name_fr", "active")
    list_filter = ("active",)
    search_fields = ("code", *NAMES)

    def has_delete_permission(self, request, obj=None):
        return False  # deactivate instead (spec F2)


@admin.register(m.Site)
class SiteAdmin(SiteScopedAdmin, MasterAdmin):
    site_path = "id"


@admin.register(m.Line)
class LineAdmin(SiteScopedAdmin, MasterAdmin):
    site_path = "site_id"
    list_display = ("code", "name_fr", "site", "active")


@admin.register(m.Station)
class StationAdmin(SiteScopedAdmin, MasterAdmin):
    site_path = "line__site_id"
    list_display = ("code", "name_fr", "line", "active")


@admin.register(m.Shift)
class ShiftAdmin(SiteScopedAdmin, MasterAdmin):
    site_path = "site_id"
    list_display = ("code", "name_fr", "site", "starts_at", "ends_at", "active")


admin.site.register(m.ProductFamily, MasterAdmin)


@admin.register(m.Product)
class ProductAdmin(MasterAdmin):
    list_display = ("code", "name_fr", "family", "active")


admin.site.register(m.Supplier, MasterAdmin)


@admin.register(m.Unit)
class UnitAdmin(MasterAdmin):
    list_display = ("code", "symbol", "name_fr", "active")


@admin.register(m.Severity)
class SeverityAdmin(MasterAdmin):
    list_display = ("code", "name_fr", "rank", "is_critical", "active")

    def has_add_permission(self, request):
        return False  # codes are fixed to CRITICAL, MAJOR, MINOR in v1 (item 7); labels stay editable

    def get_readonly_fields(self, request, obj=None):
        return ("code",) if obj else ()


@admin.register(m.DefectCategory)
class DefectCategoryAdmin(MasterAdmin):
    list_display = ("code", "name_fr", "is_other", "active")


@admin.register(m.DefectCode)
class DefectCodeAdmin(MasterAdmin):
    list_display = ("code", "name_fr", "category", "default_severity", "active")
    list_filter = ("active", "category")


@admin.register(m.PartZone)
class PartZoneAdmin(MasterAdmin):
    list_display = ("code", "name_fr", "product_family", "position", "active")
