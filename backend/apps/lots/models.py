"""Lots are the hub of F4, F5, F6 and F12 (item 26): plans, inspections and defects point to them."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import VersionedModel


class WorkOrder(VersionedModel):
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="work_orders")
    code = models.CharField(max_length=40)
    product = models.ForeignKey("masterdata.Product", on_delete=models.PROTECT, related_name="work_orders")
    line = models.ForeignKey("masterdata.Line", on_delete=models.PROTECT, related_name="work_orders")
    quantity = models.PositiveIntegerField()
    opened_at = models.DateTimeField()
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-opened_at"]
        constraints = [
            models.UniqueConstraint(fields=["site", "code"], name="workorder_site_code_uniq"),
            models.CheckConstraint(condition=Q(quantity__gt=0), name="workorder_quantity_positive"),
        ]

    def __str__(self) -> str:
        return self.code


class LotStatus(models.TextChoices):
    IN_PRODUCTION = "IN_PRODUCTION"
    AWAITING = "AWAITING"
    IN_INSPECTION = "IN_INSPECTION"
    ACCEPTED = "ACCEPTED"
    HELD = "HELD"
    RELEASED = "RELEASED"
    CLOSED = "CLOSED"


class Lot(VersionedModel):
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="lots")
    code = models.CharField(max_length=60, unique=True, help_text="Unique in the deployment; the frontend uses it")
    product = models.ForeignKey("masterdata.Product", on_delete=models.PROTECT, related_name="lots")
    line = models.ForeignKey("masterdata.Line", null=True, blank=True, on_delete=models.PROTECT, related_name="lots")
    work_order = models.ForeignKey(WorkOrder, null=True, blank=True, on_delete=models.PROTECT, related_name="lots")
    supplier = models.ForeignKey(
        "masterdata.Supplier", null=True, blank=True, on_delete=models.PROTECT, related_name="lots"
    )
    supplier_lot = models.CharField(max_length=60, blank=True)
    quantity = models.PositiveIntegerField()
    produced_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=LotStatus.choices, default=LotStatus.IN_PRODUCTION)
    current_hold = models.ForeignKey(
        "LotEvent", null=True, blank=True, on_delete=models.PROTECT, related_name="+", editable=False
    )

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0), name="lot_quantity_positive"),
            # either a work order (production lot) or a supplier with its lot number (incoming lot)
            models.CheckConstraint(
                condition=(Q(work_order__isnull=False) & Q(supplier__isnull=True))
                | (Q(work_order__isnull=True) & Q(supplier__isnull=False) & ~Q(supplier_lot="")),
                name="lot_origin_exclusive",
            ),
            models.CheckConstraint(
                condition=Q(status="HELD", current_hold__isnull=False)
                | (~Q(status="HELD") & Q(current_hold__isnull=True)),
                name="lot_hold_consistent",
            ),
        ]

    def clean(self):
        """A lot code is one path segment of the API and frontend addresses, so a "/" makes the lot
        unreachable. Checked when the code is new or changed, so a lot that already has one stays editable.
        Work-order codes may keep it."""
        super().clean()
        if "/" in (self.code or "") and not Lot.objects.filter(pk=self.pk, code=self.code).exists():
            raise ValidationError(
                {"code": ValidationError('A lot code cannot contain "/". Use "-" instead.', code="lot_code_slash")}
            )

    def __str__(self) -> str:
        return self.code


class LotEvent(models.Model):
    """The lot's own history; never rewritten. Feeds the lot history and the chain on the lot page."""

    class Type(models.TextChoices):
        CREATED = "CREATED"
        STATUS_CHANGED = "STATUS_CHANGED"
        HELD = "HELD"
        RELEASED = "RELEASED"

    lot = models.ForeignKey(Lot, on_delete=models.PROTECT, related_name="events")
    type = models.CharField(max_length=20, choices=Type.choices)
    trigger = models.CharField(max_length=40, blank=True, help_text="Why: e.g. INSPECTION_REJECTED, CRITICAL_DEFECT")
    source_ref = models.CharField(max_length=80, blank=True, help_text="Reference of the record that caused it")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20, blank=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    reason = models.TextField(blank=True)
    details = models.JSONField(
        default=dict, blank=True, help_text="Structured facts (counts, numbers) rendered in the reader's language"
    )
    occurred_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["occurred_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(type="RELEASED") | (Q(actor__isnull=False) & ~Q(reason="")),
                name="lotevent_release_actor_reason",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.lot_id} {self.type}"
