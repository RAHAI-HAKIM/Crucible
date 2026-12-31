from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import VersionedModel


class NcrStatus(models.TextChoices):
    OPEN = "OPEN"
    CONTAINED = "CONTAINED"
    DISPOSITIONED = "DISPOSITIONED"
    CLOSED = "CLOSED"


class NcrDisposition(models.TextChoices):
    REWORK = "REWORK"
    SCRAP = "SCRAP"
    USE_AS_IS = "USE_AS_IS"
    RETURN_TO_SUPPLIER = "RETURN_TO_SUPPLIER"
    REGRADE = "REGRADE"


class Ncr(VersionedModel):
    reference = models.CharField(max_length=20, unique=True)
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="ncrs")
    lot = models.ForeignKey("lots.Lot", on_delete=models.PROTECT, related_name="ncrs")
    inspection = models.ForeignKey(
        "inspections.Inspection", null=True, blank=True, on_delete=models.PROTECT, related_name="ncrs"
    )
    status = models.CharField(max_length=16, choices=NcrStatus.choices, default=NcrStatus.OPEN)
    title = models.CharField(max_length=200)
    description = models.TextField()
    affected_quantity = models.PositiveIntegerField()
    opened_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="opened_ncrs")
    disposition = models.CharField(max_length=24, choices=NcrDisposition.choices, blank=True)
    justification = models.TextField(blank=True)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    disposition_done_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-reference"]
        constraints = [
            models.CheckConstraint(condition=Q(affected_quantity__gt=0), name="ncr_affected_qty_pos"),
            models.CheckConstraint(
                condition=~Q(status__in=["DISPOSITIONED", "CLOSED"])
                | (
                    ~Q(disposition="")
                    & ~Q(justification="")
                    & Q(decided_by__isnull=False)
                    & Q(decided_at__isnull=False)
                ),
                name="ncr_disposition_complete",
            ),
            models.CheckConstraint(
                condition=~Q(status="CLOSED") | (Q(closed_by__isnull=False) & Q(closed_at__isnull=False)),
                name="ncr_closed_complete",
            ),
        ]

    def __str__(self) -> str:
        return self.reference


class NcrDefect(VersionedModel):
    ncr = models.ForeignKey(Ncr, on_delete=models.PROTECT, related_name="defects")
    defect = models.ForeignKey("defects.Defect", on_delete=models.PROTECT, related_name="ncrs")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["ncr", "defect"], name="ncr_defect_uniq"),
        ]


class ContainmentAction(VersionedModel):
    ncr = models.ForeignKey(Ncr, on_delete=models.PROTECT, related_name="containment_actions")
    description = models.TextField()
    done_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    done_at = models.DateTimeField()
