from django import forms
from django.contrib import admin, messages
from django.contrib.auth.password_validation import validate_password

from apps.accounts.models import User, UserRole, UserSite
from apps.accounts.pin import set_pin, validate_pin_format
from apps.accounts.services import unlock_user
from apps.audit.services import record_audit


class UserRoleInline(admin.TabularInline):
    model = UserRole
    extra = 0


class UserSiteInline(admin.TabularInline):
    model = UserSite
    extra = 0


class UserForm(forms.ModelForm):
    new_password = forms.CharField(
        required=False,
        widget=forms.PasswordInput(render_value=False),
        help_text="Password reset is done by the administrator only (spec F1). Leave empty to keep it.",
    )
    new_pin = forms.CharField(
        required=False,
        max_length=4,
        widget=forms.PasswordInput(render_value=False),
        help_text="Initial signing PIN, 4 digits (decision 12). Leave empty to keep it.",
    )

    class Meta:
        model = User
        fields = [
            "work_id",
            "full_name",
            "badge_number",
            "email",
            "phone",
            "language",
            "default_site",
            "is_active",
            "must_change_password",
        ]

    def clean_new_password(self):
        value = self.cleaned_data.get("new_password")
        if value:
            validate_password(value, self.instance)
        elif not self.instance.pk:
            raise forms.ValidationError("A password is required for a new user.", code="required")
        return value

    def clean_new_pin(self):
        value = self.cleaned_data.get("new_pin")
        if value:
            try:
                validate_pin_format(value)
            except Exception as exc:  # noqa: BLE001
                raise forms.ValidationError("A PIN has exactly 4 digits.", code="pin_format") from exc
        return value


def _assignments(user) -> dict:
    return {
        "roles": sorted(UserRole.objects.filter(user=user).values_list("role", flat=True)),
        "sites": sorted(UserSite.objects.filter(user=user).values_list("site__code", flat=True)),
    }


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    form = UserForm
    list_display = ("work_id", "full_name", "display_role", "default_site", "is_active", "locked_until")
    search_fields = ("work_id", "full_name", "badge_number")
    list_filter = ("is_active", "role_links__role")
    inlines = [UserRoleInline, UserSiteInline]
    actions = ["unlock"]

    def has_delete_permission(self, request, obj=None):
        return False  # users are deactivated, never deleted (audit references stay valid)

    def save_model(self, request, obj, form, change):
        password = form.cleaned_data.get("new_password")
        if password:
            obj.set_password(password)
            # a password set by an administrator is temporary (decision 51), except on their own account
            if obj.pk != request.user.pk:
                obj.must_change_password = True
        super().save_model(request, obj, form, change)
        record_audit(
            actor=request.user,
            action="USER_CHANGED" if change else "USER_CREATED",
            entity=obj,
            entity_ref=obj.work_id,
            new_values={"password_changed": bool(password)},
        )
        pin = form.cleaned_data.get("new_pin")
        if pin:
            set_pin(obj, pin, actor=request.user)

    def save_related(self, request, form, formsets, change):
        """Role and site assignments are inlines; record what changed (decision 21: administrators are
        deployment-wide, so every assignment change, including one to their own account, is audited)."""
        user = form.instance
        before = _assignments(user)
        super().save_related(request, form, formsets, change)
        after = _assignments(user)
        if before != after:
            record_audit(
                actor=request.user,
                action="USER_ACCESS_CHANGED",
                entity=user,
                entity_ref=user.work_id,
                old_values=before,
                new_values=after,
            )

    @admin.action(description="Unlock login and PIN")
    def unlock(self, request, queryset):
        for user in queryset:
            unlock_user(user, actor=request.user)
        messages.success(request, f"{queryset.count()} user(s) unlocked.")
