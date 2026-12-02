"""Inspection plans (data model §3, SRS F3). In sprint 1 plans are seeded, not edited in screens."""

import uuid

from django.db import models
from django.db.models import F, Q

from apps.core.models import BaseModel, Bilingual


class Stage(models.TextChoices):
    INCOMING = "INCOMING"
    IN_PROCESS = "IN_PROCESS"
    FINAL = "FINAL"


class InspectionPlan(BaseModel, Bilingual):
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="plans")
    product = models.ForeignKey("masterdata.Product", on_delete=models.PROTECT, related_name="plans")
    stage = models.CharField(max_length=20, choices=Stage.choices)
    active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            # C2: one active plan per site, product and stage
            models.UniqueConstraint(fields=["site", "product", "stage"], condition=Q(active=True), name="plan_one_active_per_product_stage"),
        ]

    def approved_version(self):
        return self.versions.filter(status=VersionStatus.APPROVED).first()


class VersionStatus(models.TextChoices):
    DRAFT = "DRAFT"
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    SUPERSEDED = "SUPERSEDED"
    RETIRED = "RETIRED"


class SamplingRule(models.TextChoices):
    ISO2859_1 = "ISO2859_1"
    FIXED = "FIXED"
    FULL = "FULL"


class PlanVersion(BaseModel):
    plan = models.ForeignKey(InspectionPlan, on_delete=models.PROTECT, related_name="versions")
    number = models.PositiveIntegerField()
    status = models.CharField(max_length=12, choices=VersionStatus.choices, default=VersionStatus.DRAFT)
    author = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    approver = models.ForeignKey("accounts.User", on_delete=models.PROTECT, null=True, blank=True, related_name="+")
    approved_at = models.DateTimeField(null=True, blank=True)
    sampling_rule = models.CharField(max_length=12, choices=SamplingRule.choices, default=SamplingRule.ISO2859_1)
    inspection_level = models.CharField(max_length=4, blank=True)
    aql = models.CharField(max_length=8, blank=True)
    fixed_size = models.PositiveIntegerField(null=True, blank=True)
    frequency_type = models.CharField(max_length=20, default="EVERY_LOT")
    frequency_value = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["plan", "number"], name="planversion_plan_number_unique"),
            # C3: one approved version per plan
            models.UniqueConstraint(fields=["plan"], condition=Q(status="APPROVED"), name="planversion_one_approved"),
            # C4: approver is not the author; approved versions carry approver and date (BR-02)
            models.CheckConstraint(condition=Q(approver__isnull=True) | ~Q(approver=F("author")), name="planversion_approver_not_author"),
            models.CheckConstraint(
                condition=~Q(status__in=["APPROVED", "SUPERSEDED"]) | Q(approver__isnull=False, approved_at__isnull=False),
                name="planversion_approved_has_approver",
            ),
            # C5: the ISO rule needs level and AQL; the fixed rule needs a size
            models.CheckConstraint(condition=~Q(sampling_rule="ISO2859_1") | (~Q(inspection_level="") & ~Q(aql="")), name="planversion_iso_has_level_aql"),
            models.CheckConstraint(condition=~Q(sampling_rule="FIXED") | Q(fixed_size__isnull=False), name="planversion_fixed_has_size"),
        ]


class PlanReview(BaseModel):
    plan_version = models.ForeignKey(PlanVersion, on_delete=models.PROTECT, related_name="reviews")
    reviewer = models.ForeignKey("accounts.User", on_delete=models.PROTECT)
    outcome = models.CharField(max_length=10, choices=[("APPROVED", "APPROVED"), ("REJECTED", "REJECTED")])
    comment = models.TextField(blank=True)
    reviewed_at = models.DateTimeField()


class Kind(models.TextChoices):
    ATTRIBUTE = "ATTRIBUTE"
    VARIABLE = "VARIABLE"


class Characteristic(BaseModel, Bilingual):
    plan_version = models.ForeignKey(PlanVersion, on_delete=models.PROTECT, related_name="characteristics")
    # Same value across versions of a plan, so measurements of one check stay one series (F10).
    stable_key = models.UUIDField(default=uuid.uuid4)
    code = models.CharField(max_length=20)
    position = models.PositiveSmallIntegerField()
    kind = models.CharField(max_length=10, choices=Kind.choices)
    instruction_fr = models.TextField(blank=True)
    instruction_ar = models.TextField(blank=True)
    severity = models.ForeignKey("masterdata.Severity", on_delete=models.PROTECT)
    unit = models.ForeignKey("masterdata.Unit", on_delete=models.PROTECT, null=True, blank=True)
    lsl = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    usl = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    target = models.DecimalField(max_digits=14, decimal_places=6, null=True, blank=True)
    decimals = models.PositiveSmallIntegerField(default=0)
    photo_on_fail = models.BooleanField(default=False)
    failure_instruction_fr = models.TextField(blank=True)
    failure_instruction_ar = models.TextField(blank=True)
    subgroup_size = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["plan_version", "stable_key"], name="char_version_key_unique"),
            models.UniqueConstraint(fields=["plan_version", "position"], name="char_version_position_unique"),
            models.UniqueConstraint(fields=["plan_version", "code"], name="char_version_code_unique"),
            # C6: variable = unit and at least one limit, LSL < USL; attribute = none of them
            models.CheckConstraint(
                condition=(
                    Q(kind="VARIABLE", unit__isnull=False) & (Q(lsl__isnull=False) | Q(usl__isnull=False))
                    & (Q(lsl__isnull=True) | Q(usl__isnull=True) | Q(lsl__lt=F("usl")))
                ) | Q(kind="ATTRIBUTE", unit__isnull=True, lsl__isnull=True, usl__isnull=True, target__isnull=True),
                name="char_kind_limits",
            ),
        ]

    def instruction(self, locale: str) -> str:
        return self.instruction_ar if locale == "ar" and self.instruction_ar else self.instruction_fr
