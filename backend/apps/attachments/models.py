"""Uploaded files (spec F5 photos; later F4 photo-on-fail and F7 evidence).

Files live under MEDIA_ROOT with a random name, outside any web root, and are only served by a view that
checks the user's right on the parent record. The content type is sniffed from the bytes, never taken from
the browser. An upload that is not linked to a record within `uploads.orphan_purge_hours` is purged.
"""

import uuid

from django.conf import settings
from django.db import models


class Attachment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    storage_name = models.CharField(max_length=200, unique=True, help_text="Random path under MEDIA_ROOT")
    original_name = models.CharField(max_length=200)
    content_type = models.CharField(max_length=60, help_text="Sniffed from the content")
    size = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    uploaded_at = models.DateTimeField(auto_now_add=True)
    defect = models.ForeignKey(
        "defects.Defect", null=True, blank=True, on_delete=models.PROTECT, related_name="attachments"
    )
    linked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["uploaded_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(defect__isnull=True) | models.Q(linked_at__isnull=False),
                name="attachment_linked_has_time",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.original_name} ({self.id})"

    @property
    def path(self):
        from pathlib import Path

        return Path(settings.MEDIA_ROOT) / self.storage_name
