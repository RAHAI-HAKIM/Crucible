from django.contrib import admin, messages
from django.core.exceptions import ValidationError

from apps.core.admin_mixins import AuditedAdmin, SiteScopedAdmin
from apps.core.errors import ApiError
from apps.plans.models import Characteristic, InspectionPlan, PlanReview, PlanVersion, VersionStatus
from apps.plans.services import approve_version, reject_version, submit_version


@admin.register(InspectionPlan)
class InspectionPlanAdmin(SiteScopedAdmin, AuditedAdmin, admin.ModelAdmin):
    list_display = ("code", "name_fr", "site", "product", "stage", "active")
    list_filter = ("stage", "active", "site")
    search_fields = ("code", "name_fr")

    def has_delete_permission(self, request, obj=None):
        return False


class CharacteristicInline(admin.StackedInline):
    model = Characteristic
    extra = 0

    def _locked(self, obj):
        return obj is not None and obj.status != VersionStatus.DRAFT

    def has_add_permission(self, request, obj=None):
        return not self._locked(obj) and super().has_add_permission(request, obj)

    def has_change_permission(self, request, obj=None):
        return not self._locked(obj) and super().has_change_permission(request, obj)

    def has_delete_permission(self, request, obj=None):
        return not self._locked(obj) and super().has_delete_permission(request, obj)


class PlanReviewInline(admin.TabularInline):
    """Read-only review history (decision 49)."""

    model = PlanReview
    extra = 0
    can_delete = False
    fields = ("reviewed_at", "reviewer", "outcome", "self_review", "comment")
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(PlanVersion)
class PlanVersionAdmin(SiteScopedAdmin, admin.ModelAdmin):
    site_path = "plan__site_id"
    list_display = ("plan", "number", "status", "sampling_rule", "frequency", "author", "approved_by", "approved_at")
    list_filter = ("status", "sampling_rule")
    inlines = [CharacteristicInline, PlanReviewInline]
    actions = ["submit", "approve", "return_to_draft"]
    readonly_fields = ("number", "status", "author", "submitted_at", "approved_by", "approved_at")

    def get_readonly_fields(self, request, obj=None):
        if obj and obj.status != VersionStatus.DRAFT:
            return [f.name for f in PlanVersion._meta.fields if f.name != "override_reason"] + ["status"]
        return self.readonly_fields

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        if obj.status not in (VersionStatus.DRAFT, VersionStatus.SUBMITTED) and change:
            messages.error(request, "An approved or retired version cannot be edited.")
            return
        if not change:
            from django.db.models import Max

            obj.author = request.user
            obj.number = (obj.plan.versions.aggregate(m=Max("number"))["m"] or 0) + 1
        super().save_model(request, obj, form, change)

    @admin.action(description="Submit for approval")
    def submit(self, request, queryset):
        for version in queryset:
            try:
                submit_version(version, actor=request.user)
                messages.success(request, f"{version} submitted.")
            except (ApiError, ValidationError) as exc:
                messages.error(request, f"{version}: {exc}")

    @admin.action(description="Approve (uses the override reason only for self-approval)")
    def approve(self, request, queryset):
        for version in queryset:
            try:
                approve_version(version, approver=request.user, reason=version.override_reason)
                messages.success(request, f"{version} approved.")
            except (ApiError, ValidationError) as exc:
                messages.error(request, f"{version}: {exc}")

    @admin.action(description="Return to draft (uses the override reason field as the review comment)")
    def return_to_draft(self, request, queryset):
        for version in queryset:
            try:
                reject_version(version, reviewer=request.user, comment=version.override_reason)
                messages.success(request, f"{version} returned to draft.")
            except (ApiError, ValidationError) as exc:
                messages.error(request, f"{version}: {exc}")
