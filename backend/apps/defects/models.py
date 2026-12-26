"""F5 defects. The reported values are kept next to the current (triaged) values, so the classification
never hides what the reporter wrote (decision 2: NEW, CLASSIFIED, REJECTED; QM only)."""

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import VersionedModel


class Source(models.TextChoices):
    INSPECTION = "INSPECTION"
    ROUTINE_OPERATION = "ROUTINE_OPERATION"


class DefectStatus(models.TextChoices):
    NEW = "NEW"
    CLASSIFIED = "CLASSIFIED"
    REJECTED = "REJECTED"
    # IN_PROGRESS, PENDING_VERIFICATION, VERIFIED, CLOSED, REOPENED are reserved for F6/F7 (decision 2)


class Recurrence(models.TextChoices):
    NOT_ASSESSED = "NOT_ASSESSED"
    NONE = "NONE"
    POSSIBLE = "POSSIBLE"
    CONFIRMED = "CONFIRMED"


class Defect(VersionedModel):
    reference = models.CharField(max_length=20, unique=True)
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="defects")
    source = models.CharField(max_length=20, choices=Source.choices)
    lot = models.ForeignKey("lots.Lot", null=True, blank=True, on_delete=models.PROTECT, related_name="defects")
    inspection = models.ForeignKey(
        "inspections.Inspection", null=True, blank=True, on_delete=models.PROTECT, related_name="defects"
    )
    result = models.OneToOneField(
        "inspections.Result", null=True, blank=True, on_delete=models.PROTECT, related_name="defect"
    )
    unit_number = models.PositiveIntegerField(null=True, blank=True)
    characteristic = models.ForeignKey(
        "plans.Characteristic", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    line = models.ForeignKey("masterdata.Line", on_delete=models.PROTECT, related_name="+", help_text="As reported")
    station = models.ForeignKey("masterdata.Station", on_delete=models.PROTECT, related_name="+")
    shift = models.ForeignKey("masterdata.Shift", on_delete=models.PROTECT, related_name="+")
    product = models.ForeignKey("masterdata.Product", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    defect_code = models.ForeignKey("masterdata.DefectCode", on_delete=models.PROTECT, related_name="defects")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    reported_severity = models.ForeignKey("masterdata.Severity", on_delete=models.PROTECT, related_name="+")
    severity = models.ForeignKey("masterdata.Severity", on_delete=models.PROTECT, related_name="+")
    reported_quantity = models.PositiveIntegerField()
    quantity = models.PositiveIntegerField()
    suggested_category = models.ForeignKey(
        "masterdata.DefectCategory", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    category = models.ForeignKey(
        "masterdata.DefectCategory", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    process_area = models.ForeignKey(
        "masterdata.Line", null=True, blank=True, on_delete=models.PROTECT, related_name="+", help_text="Set at triage"
    )
    part_zone = models.ForeignKey(
        "masterdata.PartZone", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    detected_at = models.DateTimeField()
    reported_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="defects")
    status = models.CharField(max_length=12, choices=DefectStatus.choices, default=DefectStatus.NEW)
    recurrence = models.CharField(max_length=12, choices=Recurrence.choices, default=Recurrence.NOT_ASSESSED)
    classified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    classified_at = models.DateTimeField(null=True, blank=True)
    classification_note = models.TextField(blank=True)
    rejected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    rejected_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)

    class Meta:
        ordering = ["-detected_at", "-reference"]
        indexes = [
            models.Index(fields=["site", "status"], name="defect_site_status_idx"),
            models.Index(fields=["defect_code", "station", "detected_at"], name="defect_recurrence_idx"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0) & Q(reported_quantity__gt=0), name="defect_qty_pos"),
            models.CheckConstraint(
                condition=~Q(source="INSPECTION") | (Q(inspection__isnull=False) & Q(result__isnull=False)),
                name="defect_inspection_source_linked",
            ),
            models.CheckConstraint(
                condition=~Q(status="REJECTED")
                | (Q(rejected_by__isnull=False) & Q(rejected_at__isnull=False) & ~Q(rejection_reason="")),
                name="defect_rejected_has_reason",
            ),
            models.CheckConstraint(
                condition=~Q(status="CLASSIFIED")
                | (Q(classified_by__isnull=False) & Q(category__isnull=False) & Q(process_area__isnull=False)),
                name="defect_classified_complete",
            ),
        ]

    def __str__(self) -> str:
        return self.reference
