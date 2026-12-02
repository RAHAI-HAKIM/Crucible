"""Inspection execution (data model §3, SRS F4)."""

from django.db import models
from django.db.models import Q

from apps.core.models import BaseModel


class InspectionStatus(models.TextChoices):
    IN_PROGRESS = "IN_PROGRESS"
    SIGNED = "SIGNED"


class Decision(models.TextChoices):
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"


class Inspection(BaseModel):
    reference = models.CharField(max_length=20, unique=True)  # INS-YYYY-NNNN
    lot = models.ForeignKey("masterdata.Lot", on_delete=models.PROTECT, related_name="inspections")
    plan_version = models.ForeignKey("plans.PlanVersion", on_delete=models.PROTECT, related_name="inspections")
    stage = models.CharField(max_length=20)
    line = models.ForeignKey("masterdata.Line", on_delete=models.PROTECT)
    station = models.ForeignKey("masterdata.Station", on_delete=models.PROTECT)
    shift = models.ForeignKey("masterdata.Shift", on_delete=models.PROTECT)
    inspector = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="inspections")
    attempt = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=12, choices=InspectionStatus.choices, default=InspectionStatus.IN_PROGRESS)
    started_at = models.DateTimeField()
    # Sampling copied at start, so the record stays true if a table is corrected later (D3).
    lot_size = models.PositiveIntegerField()
    inspection_level = models.CharField(max_length=4)
    aql = models.CharField(max_length=8)
    code_letter = models.CharField(max_length=2)
    sample_size = models.PositiveIntegerField()
    ac = models.PositiveIntegerField()
    re = models.PositiveIntegerField()
    table_version = models.CharField(max_length=40)
    defective_units = models.PositiveIntegerField(null=True, blank=True)
    proposed_decision = models.CharField(max_length=10, choices=Decision.choices, blank=True)
    decision = models.CharField(max_length=10, choices=Decision.choices, blank=True)
    override_reason = models.TextField(blank=True)
    signed_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, null=True, blank=True, related_name="+")
    signed_at = models.DateTimeField(null=True, blank=True)
    client_created_at = models.DateTimeField(null=True, blank=True)
    version = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["-started_at"]
        constraints = [
            # C9: one inspection in progress per lot and stage
            models.UniqueConstraint(fields=["lot", "stage"], condition=Q(status="IN_PROGRESS"), name="insp_one_open_per_lot_stage"),
            models.UniqueConstraint(fields=["lot", "stage", "attempt"], name="insp_lot_stage_attempt_unique"),
            # C10: signed = proposal, decision, signer, date; a different decision has a reason (S6)
            models.CheckConstraint(
                condition=~Q(status="SIGNED") | (~Q(proposed_decision="") & ~Q(decision="") & Q(signed_by__isnull=False, signed_at__isnull=False)),
                name="insp_signed_complete",
            ),
            models.CheckConstraint(
                condition=Q(decision="") | Q(decision=models.F("proposed_decision")) | ~Q(override_reason=""),
                name="insp_override_has_reason",
            ),
            # C11
            models.CheckConstraint(condition=Q(ac__lt=models.F("re"), sample_size__gte=1), name="insp_sampling_valid"),
        ]


class InspectionUnit(BaseModel):
    inspection = models.ForeignKey(Inspection, on_delete=models.PROTECT, related_name="units")
    number = models.PositiveIntegerField()
    serial = models.CharField(max_length=60, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["number"]
        constraints = [models.UniqueConstraint(fields=["inspection", "number"], name="unit_inspection_number_unique")]


class ResultStatus(models.TextChoices):
    PASS = "PASS"
    FAIL = "FAIL"
    NOT_MEASURED = "NOT_MEASURED"


class Result(BaseModel):
    inspection_unit = models.ForeignKey(InspectionUnit, on_delete=models.PROTECT, related_name="results")
    characteristic = models.ForeignKey("plans.Characteristic", on_delete=models.PROTECT, related_name="results")
    value = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    attribute = models.CharField(max_length=4, blank=True)  # PASS / FAIL as answered for attribute checks
    status = models.CharField(max_length=12, choices=ResultStatus.choices)  # set by the server (S4)
    not_measured_reason = models.TextField(blank=True)
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT)
    recorded_at = models.DateTimeField()
    client_created_at = models.DateTimeField(null=True, blank=True)
    version = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["inspection_unit", "characteristic"], name="result_unit_char_unique"),
            models.CheckConstraint(condition=~Q(status="NOT_MEASURED") | ~Q(not_measured_reason=""), name="result_not_measured_reason"),
        ]
