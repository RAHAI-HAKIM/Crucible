from rest_framework import serializers

from apps.accounts.permissions import allowed_actions
from apps.core.queue_owner import issue_token
from apps.core.scoping import user_site_ids
from apps.masterdata.models import Site


class NamedRefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()


class SessionUserSerializer(serializers.Serializer):
    """frontend: features/auth/types.ts SessionUser, plus roles and allowedActions (additive)."""

    id = serializers.UUIDField()
    name = serializers.CharField(source="full_name")
    work_id = serializers.CharField()
    role = serializers.CharField(source="display_role")
    initials = serializers.CharField()
    site = serializers.SerializerMethodField()
    site_scope = serializers.SerializerMethodField()
    roles = serializers.SerializerMethodField()
    allowed_actions = serializers.SerializerMethodField()
    queue_owner_token = serializers.SerializerMethodField()

    def _sites(self, user):
        if not hasattr(self, "_site_cache"):
            self._site_cache = list(Site.objects.filter(id__in=user_site_ids(user), active=True).order_by("code"))
        return self._site_cache

    def get_site(self, user) -> dict | None:
        sites = self._sites(user)
        chosen = next((s for s in sites if s.id == user.default_site_id), sites[0] if sites else None)
        return {"id": chosen.id, "name": chosen.name} if chosen else None

    def get_site_scope(self, user) -> list[dict]:
        return [{"id": s.id, "name": s.name} for s in self._sites(user)]

    def get_queue_owner_token(self, user) -> str:
        """Signed owner stamp for operations queued offline (Stage 6.2, decision 30)."""
        return issue_token(user)

    def get_roles(self, user) -> list[str]:
        return sorted(user.role_set)

    def get_allowed_actions(self, user) -> list[str]:
        return allowed_actions(user)
