"""Append-only audit log (SRS F13, data model C14). Written by services, never by the UI."""

from django.db import models


class AuditEvent(models.Model):
    id = models.BigAutoField(primary_key=True)  # keeps the order of events
    occurred_at = models.DateTimeField(auto_now_add=True)
    actor = models.ForeignKey("accounts.User", on_delete=models.PROTECT, null=True, blank=True)
    actor_label = models.CharField(max_length=150)
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, null=True, blank=True)
    action = models.CharField(max_length=40)
    entity = models.CharField(max_length=40)
    entity_id = models.CharField(max_length=64)
    old_values = models.JSONField(null=True, blank=True)
    new_values = models.JSONField(null=True, blank=True)
    reason = models.TextField(blank=True)

    class Meta:
        indexes = [models.Index(fields=["entity", "entity_id"])]

    def save(self, *args, **kwargs):
        if self.pk:
            raise RuntimeError("Audit events are append-only (AUD-06).")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise RuntimeError("Audit events are append-only (AUD-06).")
