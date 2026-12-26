"""Inspection plans (spec F3): one plan per site, product and stage; versioned; approved before use."""

from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.i18n import label
from apps.core.models import VersionedModel


class Stage(models.TextChoices):
    INCOMING = "INCOMING"
    IN_PROCESS = "IN_PROCESS"
    FINAL = "FINAL"


class SamplingRule(models.TextChoices):
    ISO_2859_1 = "ISO_2859_1", "ISO 2859-1 AQL"
    FIXED = "FIXED", "Fixed sample size"
    HUNDRED_PERCENT = "HUNDRED_PERCENT", "100 %"


class InspectionLevel(models.TextChoices):
    I = "I"  # noqa: E741
    II = "II"
    III = "III"
    S1 = "S1"
    S2 = "S2"
    S3 = "S3"
    S4 = "S4"


class Frequency(models.TextChoices):
    EVERY_LOT = "EVERY_LOT", "Every lot"
    EVERY_N_UNITS = "EVERY_N_UNITS", "Every N units"
    EVERY_N_HOURS = "EVERY_N_HOURS", "Every N hours"
    ONCE_PER_SHIFT = "ONCE_PER_SHIFT", "Once per shift"
    FIRST_PIECE = "FIRST_PIECE", "First piece of each work order"


# Preferred AQL values of the ISO 2859-1 / MIL-STD-105E tables.
AQL_VALUES = [
    Decimal(v)
    for v in (
        "0.010",
        "0.015",
        "0.025",
        "0.040",
        "0.065",
        "0.10",
        "0.15",
        "0.25",
        "0.40",
        "0.65",
        "1.0",
        "1.5",
        "2.5",
        "4.0",
        "6.5",
        "10",
        "15",
        "25",
        "40",
        "65",
        "100",
        "150",
        "250",
        "400",
        "650",
        "1000",
    )
]


class InspectionPlan(VersionedModel):
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="plans")
    product = models.ForeignKey("masterdata.Product", on_delete=models.PROTECT, related_name="plans")
    stage = models.CharField(max_length=12, choices=Stage.choices)
    code = models.CharField(max_length=40)
    name_fr = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200, blank=True)
    name_en = models.CharField(max_length=200, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(fields=["site", "code"], name="plan_site_code_uniq"),
            models.UniqueConstraint(
                fields=["site", "product", "stage"], condition=Q(active=True), name="plan_one_active_per_product_stage"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.code} · {self.name_fr}"

    @property
    def name(self) -> str:
        return label(self)


class VersionStatus(models.TextChoices):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    APPROVED = "APPROVED"
    RETIRED = "RETIRED"


class PlanVersion(VersionedModel):
    plan = models.ForeignKey(InspectionPlan, on_delete=models.PROTECT, related_name="versions")
    number = models.PositiveIntegerField()
    status = models.CharField(max_length=10, choices=VersionStatus.choices, default=VersionStatus.DRAFT, editable=False)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True, editable=False)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+", editable=False
    )
    approved_at = models.DateTimeField(null=True, blank=True, editable=False)
    override_reason = models.TextField(
        blank=True,
        help_text="Reason for approving your own version; in the admin also the comment of a return to draft",
    )
    sampling_rule = models.CharField(max_length=20, choices=SamplingRule.choices)
    inspection_level = models.CharField(max_length=3, choices=InspectionLevel.choices, blank=True)
    aql = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    fixed_sample_size = models.PositiveIntegerField(null=True, blank=True)
    fixed_acceptance_number = models.PositiveIntegerField(null=True, blank=True)
    frequency = models.CharField(max_length=20, choices=Frequency.choices, default=Frequency.EVERY_LOT)
    frequency_value = models.PositiveIntegerField(null=True, blank=True, help_text="N for every N units or hours")

    class Meta:
        ordering = ["plan", "-number"]
        constraints = [
            models.UniqueConstraint(fields=["plan", "number"], name="planversion_plan_number_uniq"),
            models.UniqueConstraint(fields=["plan"], condition=Q(status="APPROVED"), name="planversion_one_approved"),
            models.CheckConstraint(
                condition=~Q(sampling_rule="ISO_2859_1") | (~Q(inspection_level="") & Q(aql__isnull=False)),
                name="planversion_iso_needs_level_aql",
            ),
            models.CheckConstraint(
                condition=~Q(sampling_rule="FIXED") | Q(fixed_sample_size__gte=1),
                name="planversion_fixed_needs_size",
            ),
            models.CheckConstraint(
                condition=~Q(frequency__in=["EVERY_N_UNITS", "EVERY_N_HOURS"]) | Q(frequency_value__gte=1),
                name="planversion_frequency_value",
            ),
            models.CheckConstraint(
                condition=~Q(status="APPROVED") | (Q(approved_by__isnull=False) & Q(approved_at__isnull=False)),
                name="planversion_approved_has_approver",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.plan.code} v{self.number} ({self.status})"

    @property
    def editable(self) -> bool:
        return self.status == VersionStatus.DRAFT

    def clean(self):
        errors = {}
        if self.sampling_rule == SamplingRule.ISO_2859_1:
            if not self.inspection_level:
                errors["inspection_level"] = ValidationError("Required for ISO 2859-1", code="required")
            if self.aql is None:
                errors["aql"] = ValidationError("Required for ISO 2859-1", code="required")
            elif self.aql not in AQL_VALUES:
                errors["aql"] = ValidationError("Not a preferred AQL value", code="invalid_choice")
        if self.sampling_rule == SamplingRule.FIXED:
            if not self.fixed_sample_size:
                errors["fixed_sample_size"] = ValidationError("Required for a fixed sample", code="required")
            if (
                self.fixed_acceptance_number is not None
                and self.fixed_sample_size
                and self.fixed_acceptance_number >= self.fixed_sample_size
            ):
                errors["fixed_acceptance_number"] = ValidationError("Must be below the sample size", code="max_value")
        if self.frequency in (Frequency.EVERY_N_UNITS, Frequency.EVERY_N_HOURS) and not self.frequency_value:
            errors["frequency_value"] = ValidationError("Required for this frequency", code="required")
        if errors:
            raise ValidationError(errors)


class ReviewOutcome(models.TextChoices):
    APPROVED = "APPROVED", "Approved"
    REJECTED = "REJECTED", "Returned to draft"


class PlanReview(models.Model):
    """One review decision on a submitted plan version (decision 49, adopted from the team backend and the
    architecture blueprint F3). Append-only history: every approval and every return to draft keeps its
    reviewer, comment and whether the reviewer was the version's author (role-based self-review)."""

    id = models.BigAutoField(primary_key=True)
    plan_version = models.ForeignKey(PlanVersion, on_delete=models.PROTECT, related_name="reviews")
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    outcome = models.CharField(max_length=10, choices=ReviewOutcome.choices)
    comment = models.TextField(blank=True)
    self_review = models.BooleanField(default=False)
    reviewed_at = models.DateTimeField()

    class Meta:
        ordering = ["plan_version", "reviewed_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(outcome="REJECTED") | ~Q(comment=""), name="planreview_rejection_has_comment"
            ),
            models.CheckConstraint(condition=Q(self_review=False) | ~Q(comment=""), name="planreview_self_has_reason"),
        ]

    def __str__(self) -> str:
        return f"{self.plan_version} {self.outcome} by {self.reviewer_id}"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise ValueError("Plan reviews are append-only")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("Plan reviews are append-only")


class CharacteristicKind(models.TextChoices):
    VARIABLE = "VARIABLE"
    ATTRIBUTE = "ATTRIBUTE"


class Characteristic(VersionedModel):
    plan_version = models.ForeignKey(PlanVersion, on_delete=models.PROTECT, related_name="characteristics")
    stable_key = models.CharField(max_length=40, help_text="Same key across versions of a plan")
    code = models.CharField(max_length=40)
    position = models.PositiveSmallIntegerField()
    kind = models.CharField(max_length=10, choices=CharacteristicKind.choices)
    name_fr = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200, blank=True)
    name_en = models.CharField(max_length=200, blank=True)
    unit = models.ForeignKey("masterdata.Unit", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    lsl = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    usl = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    nominal = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    decimals = models.PositiveSmallIntegerField(default=2)
    criterion = models.TextField(blank=True, help_text="Pass criterion of an attribute check")
    severity = models.ForeignKey("masterdata.Severity", on_delete=models.PROTECT, related_name="+")
    photo_on_fail = models.BooleanField(default=False)
    failure_instruction = models.TextField(blank=True)
    default_defect_code = models.ForeignKey(
        "masterdata.DefectCode", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )

    class Meta:
        ordering = ["plan_version", "position"]
        constraints = [
            models.UniqueConstraint(fields=["plan_version", "stable_key"], name="char_version_key_uniq"),
            models.UniqueConstraint(fields=["plan_version", "position"], name="char_version_position_uniq"),
            # adopted from the team backend (decision 50): a code names one characteristic of a version,
            # so audit lines such as "Unit 01 · C-01" stay unambiguous
            models.UniqueConstraint(fields=["plan_version", "code"], name="char_version_code_uniq"),
            models.CheckConstraint(
                condition=~Q(kind="VARIABLE") | (Q(unit__isnull=False) & (Q(lsl__isnull=False) | Q(usl__isnull=False))),
                name="char_variable_unit_limit",
            ),
            models.CheckConstraint(
                condition=~Q(kind="ATTRIBUTE") | (Q(unit__isnull=True) & Q(lsl__isnull=True) & Q(usl__isnull=True)),
                name="char_attribute_no_limits",
            ),
            models.CheckConstraint(
                condition=Q(lsl__isnull=True) | Q(usl__isnull=True) | Q(lsl__lt=models.F("usl")),
                name="char_lsl_below_usl",
            ),
            models.CheckConstraint(condition=Q(decimals__lte=6), name="char_decimals_max6"),
        ]

    def __str__(self) -> str:
        return f"{self.code} · {self.name_fr}"

    @property
    def name(self) -> str:
        return label(self)

    def clean(self):
        errors = {}
        if self.kind == CharacteristicKind.VARIABLE:
            if not self.unit_id:
                errors["unit"] = ValidationError("A variable characteristic needs a unit", code="required")
            if self.lsl is None and self.usl is None:
                errors["lsl"] = ValidationError("Give at least one limit", code="required")
            if self.lsl is not None and self.usl is not None and self.lsl >= self.usl:
                errors["usl"] = ValidationError("USL must be above LSL", code="lsl_usl")
        else:
            for field in ("unit", "lsl", "usl"):
                if getattr(self, f"{field}_id" if field == "unit" else field) is not None:
                    errors[field] = ValidationError("Not used by an attribute check", code="not_allowed")
        if errors:
            raise ValidationError(errors)
