import json

from django.core.serializers.json import DjangoJSONEncoder

from apps.audit.models import AuditEvent
from apps.core.middleware import current_request_id


def _plain(values):
    return None if values is None else json.loads(json.dumps(values, cls=DjangoJSONEncoder))


def actor_label(user) -> str:
    if not user or not getattr(user, "is_authenticated", False):
        return ""
    return f"{user.full_name} ({user.work_id})"


def record_audit(
    *,
    actor,
    action: str,
    entity=None,
    entity_type: str | None = None,
    entity_id: str | None = None,
    entity_ref: str = "",
    old_values=None,
    new_values=None,
    reason: str = "",
    site=None,
) -> AuditEvent:
    """Write one audit event. Call it inside the same transaction as the change it records."""
    if entity is not None:
        entity_type = entity_type or entity._meta.label_lower
        entity_id = entity_id or str(entity.pk)
    user = actor if actor is not None and getattr(actor, "is_authenticated", False) else None
    return AuditEvent.objects.create(
        actor=user,
        actor_label=actor_label(user),
        site=site,
        action=action,
        entity_type=entity_type or "",
        entity_id=entity_id or "",
        entity_ref=entity_ref or "",
        old_values=_plain(old_values),
        new_values=_plain(new_values),
        reason=reason or "",
        request_id=current_request_id() or "",
    )
