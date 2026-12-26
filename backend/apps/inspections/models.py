"""F4 inspection records: tasks, inspections, sampled units, results and their corrections.

An inspection is pinned to the approved plan version it started with (its characteristics never change
afterwards) and to a snapshot of the sampling plan. Results are corrected, never overwritten silently:
each correction keeps the previous and new value, who, when and why (spec F4).
"""

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import VersionedModel
from apps.plans.models import Stage


class TaskStatus(models.TextChoices):
    PENDING = "PENDING"
    ASSIGNED = "ASSIGNED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


OPEN_TASK_STATUSES = (TaskStatus.PENDING, TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS)


class TaskPriority(models.TextChoices):
    HIGH = "HIGH"
    NORMAL = "NORMAL"
    LOW = "LOW"


class TriggerType(models.TextChoices):
    EVERY_LOT = "EVERY_LOT"


class InspectionTask(VersionedModel):
    """A scheduled inspection. OVERDUE is not stored: an open, unstarted task past its due time is overdue."""

    reference = models.CharField(max_length=20, unique=True)
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="inspection_tasks")
    lot = models.ForeignKey("lots.Lot", null=True, blank=True, on_delete=models.PROTECT, related_name="tasks")
    stage = models.CharField(max_length=12, choices=Stage.choices)
    plan_version = models.ForeignKey("plans.PlanVersion", on_delete=models.PROTECT, related_name="tasks")
    trigger_type = models.CharField(max_length=20, choices=TriggerType.choices)
    trigger_key = models.CharField(max_length=120, unique=True, help_text="Makes task generation idempotent")
    priority = models.CharField(max_length=6, choices=TaskPriority.choices, default=TaskPriority.NORMAL)
    status = models.CharField(max_length=12, choices=TaskStatus.choices, default=TaskStatus.PENDING)
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="inspection_tasks"
    )
    shift = models.ForeignKey("masterdata.Shift", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    due_at = models.DateTimeField()

    class Meta:
        ordering = ["due_at", "reference"]
        constraints = [
            models.UniqueConstraint(
                fields=["lot", "stage"],
                condition=Q(status__in=["PENDING", "ASSIGNED", "IN_PROGRESS"]),
                name="task_one_open_per_lot_stage",
            ),
            models.CheckConstraint(
                condition=~Q(trigger_type="EVERY_LOT") | Q(lot__isnull=False), name="task_every_lot_has_lot"
            ),
        ]

    def __str__(self) -> str:
        return self.reference


class InspectionStatus(models.TextChoices):
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class Outcome(models.TextChoices):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"


class Inspection(VersionedModel):
    reference = models.CharField(max_length=20, unique=True)
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="inspections")
    lot = models.ForeignKey("lots.Lot", on_delete=models.PROTECT, related_name="inspections")
    stage = models.CharField(max_length=12, choices=Stage.choices)
    attempt = models.PositiveSmallIntegerField(
        default=1, help_text="Always 1 in v1; re-inspection is deferred (decision 15)"
    )
    task = models.OneToOneField(
        InspectionTask, null=True, blank=True, on_delete=models.PROTECT, related_name="inspection"
    )
    plan_version = models.ForeignKey("plans.PlanVersion", on_delete=models.PROTECT, related_name="inspections")
    line = models.ForeignKey("masterdata.Line", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    station = models.ForeignKey("masterdata.Station", on_delete=models.PROTECT, related_name="+")
    shift = models.ForeignKey("masterdata.Shift", on_delete=models.PROTECT, related_name="+")
    inspector = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="inspections")
    status = models.CharField(max_length=12, choices=InspectionStatus.choices, default=InspectionStatus.IN_PROGRESS)
    outcome = models.CharField(max_length=10, choices=Outcome.choices, default=Outcome.PENDING)
    # sampling snapshot (sampling.SamplingPlan.as_dict()) plus the numbers as columns for later queries
    sampling = models.JSONField()
    sample_size = models.PositiveIntegerField()
    acceptance_number = models.PositiveIntegerField()
    rejection_number = models.PositiveIntegerField()
    sampling_request_id = models.CharField(max_length=64, blank=True)
    started_at = models.DateTimeField()
    signed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    signed_at = models.DateTimeField(null=True, blank=True)
    recommendation_at_signing = models.JSONField(null=True, blank=True)
    override_reason = models.TextField(
        blank=True, help_text="Reason recorded when the signed decision differs from the proposal (spec F4)"
    )
    resume_unit = models.PositiveIntegerField(default=1)
    resume_characteristic = models.ForeignKey(
        "plans.Characteristic", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )

    class Meta:
        ordering = ["-started_at"]
        constraints = [
            models.UniqueConstraint(fields=["lot", "stage", "attempt"], name="inspection_lot_stage_attempt_uniq"),
            models.UniqueConstraint(
                fields=["lot", "stage"], condition=Q(status="IN_PROGRESS"), name="inspection_one_running_per_lot_stage"
            ),
            models.CheckConstraint(condition=Q(sample_size__gte=1), name="inspection_sample_positive"),
            models.CheckConstraint(
                condition=Q(rejection_number__gt=models.F("acceptance_number")), name="inspection_re_above_ac"
            ),
            models.CheckConstraint(
                condition=~Q(status="COMPLETED")
                | (Q(signed_by__isnull=False) & Q(signed_at__isnull=False) & ~Q(outcome="PENDING")),
                name="inspection_completed_is_signed",
            ),
        ]

    def __str__(self) -> str:
        return self.reference


class InspectionUnit(models.Model):
    inspection = models.ForeignKey(Inspection, on_delete=models.PROTECT, related_name="units")
    number = models.PositiveIntegerField()
    serial = models.CharField(max_length=80, blank=True)

    class Meta:
        ordering = ["inspection", "number"]
        constraints = [
            models.UniqueConstraint(fields=["inspection", "number"], name="unit_inspection_number_uniq"),
            models.UniqueConstraint(
                fields=["inspection", "serial"], condition=~Q(serial=""), name="unit_inspection_serial_uniq"
            ),
            models.CheckConstraint(condition=Q(number__gte=1), name="unit_number_positive"),
        ]

    def __str__(self) -> str:
        return f"{self.inspection_id} #{self.number}"


class ResultValue(models.TextChoices):
    PASS = "PASS"
    FAIL = "FAIL"
    NOT_MEASURED = "NOT_MEASURED"


class Result(VersionedModel):
    """One characteristic of one unit. Absent row = not yet recorded (version 0 on the wire)."""

    unit = models.ForeignKey(InspectionUnit, on_delete=models.PROTECT, related_name="results")
    characteristic = models.ForeignKey("plans.Characteristic", on_delete=models.PROTECT, related_name="+")
    value = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    attribute = models.CharField(max_length=4, blank=True, choices=[("PASS", "PASS"), ("FAIL", "FAIL")])
    result = models.CharField(max_length=12, choices=ResultValue.choices)
    not_measured_reason = models.TextField(blank=True)
    defect_ref = models.CharField(max_length=20, blank=True, help_text="Set by F5 when a defect is logged")
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    recorded_at = models.DateTimeField()

    class Meta:
        ordering = ["unit", "characteristic__position"]
        constraints = [
            models.UniqueConstraint(fields=["unit", "characteristic"], name="result_unit_char_uniq"),
            models.CheckConstraint(
                condition=~Q(result="NOT_MEASURED") | ~Q(not_measured_reason=""), name="result_not_measured_reason"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.unit} {self.characteristic_id} {self.result}"


class ResultCorrection(models.Model):
    """Append-only history of a result (spec F4: corrections keep the previous value and a reason)."""

    result = models.ForeignKey(Result, on_delete=models.PROTECT, related_name="corrections")
    previous = models.CharField(max_length=60)
    next = models.CharField(max_length=60)
    previous_data = models.JSONField()
    next_data = models.JSONField()
    reason = models.TextField()
    corrected_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    corrected_at = models.DateTimeField()

    class Meta:
        ordering = ["corrected_at", "id"]
        constraints = [models.CheckConstraint(condition=~Q(reason=""), name="correction_has_reason")]

    def __str__(self) -> str:
        return f"{self.result_id}: {self.previous} -> {self.next}"
