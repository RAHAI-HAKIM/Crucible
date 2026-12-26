from apps.audit.services import record_audit
from apps.core.scoping import user_site_ids


class SiteScopedAdmin:
    """Admin lists show only the user's sites (spec §5.2), unless the user is the bootstrap superuser."""

    site_path = "site_id"

    def get_queryset(self, request):
        qs = super().get_queryset(request)
        if request.user.is_superuser:
            return qs
        return qs.filter(**{f"{self.site_path}__in": user_site_ids(request.user)})

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        from apps.masterdata.models import Line, Site

        if not request.user.is_superuser:
            sites = user_site_ids(request.user)
            if db_field.related_model is Site:
                kwargs["queryset"] = Site.objects.filter(id__in=sites)
            elif db_field.related_model is Line:
                kwargs["queryset"] = Line.objects.filter(site_id__in=sites)
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


class AuditedAdmin:
    """Every admin create or change writes an audit event with the changed fields."""

    def save_model(self, request, obj, form, change):
        old = {}
        if change and form.changed_data:
            before = type(obj).objects.filter(pk=obj.pk).values(*[f for f in form.changed_data if hasattr(obj, f)])
            old = dict(before.first() or {})
        super().save_model(request, obj, form, change)
        new = {f: getattr(obj, f"{f}_id", getattr(obj, f, None)) for f in form.changed_data if hasattr(obj, f)}
        record_audit(
            actor=request.user,
            action="UPDATED" if change else "CREATED",
            entity=obj,
            entity_ref=getattr(obj, "code", "") or str(obj),
            old_values=old or None,
            new_values=new or None,
        )
