from .models import AuditEvent


def record(*, actor, action: str, entity: str, entity_id, site=None, old=None, new=None, reason: str = "") -> AuditEvent:
    """Write one audit event. Call it inside the same transaction as the change (S11)."""
    return AuditEvent.objects.create(
        actor=actor if getattr(actor, "pk", None) else None,
        actor_label=getattr(actor, "full_name", None) or "System",
        site=site,
        action=action,
        entity=entity,
        entity_id=str(entity_id),
        old_values=old,
        new_values=new,
        reason=reason,
    )
