"""Master data (data model §3, SRS F2). Deactivated, never deleted (BR-06)."""

from django.db import models
from django.db.models import Q

from apps.core.models import BaseModel, Bilingual


class Site(BaseModel, Bilingual):
    code = models.CharField(max_length=20, unique=True)
    active = models.BooleanField(default=True)

    def __str__(self) -> str:
        return self.code


class Line(BaseModel, Bilingual):
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="lines")
    code = models.CharField(max_length=20)
    active = models.BooleanField(default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["site", "code"], name="line_site_code_unique")]


class Station(BaseModel, Bilingual):
    line = models.ForeignKey(Line, on_delete=models.PROTECT, related_name="stations")
    code = models.CharField(max_length=20)
    active = models.BooleanField(default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["line", "code"], name="station_line_code_unique")]


class Shift(BaseModel, Bilingual):
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="shifts")
    code = models.CharField(max_length=20)
    starts_at = models.TimeField()
    ends_at = models.TimeField()  # may be earlier than starts_at: the shift passes midnight
    active = models.BooleanField(default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["site", "code"], name="shift_site_code_unique")]

    def covers(self, t) -> bool:
        if self.starts_at <= self.ends_at:
            return self.starts_at <= t < self.ends_at
        return t >= self.starts_at or t < self.ends_at


class ProductFamily(BaseModel, Bilingual):
    code = models.CharField(max_length=20, unique=True)
    active = models.BooleanField(default=True)


class Product(BaseModel, Bilingual):
    family = models.ForeignKey(ProductFamily, on_delete=models.PROTECT, null=True, blank=True, related_name="products")
    code = models.CharField(max_length=30, unique=True)
    active = models.BooleanField(default=True)


class Supplier(BaseModel):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=200)
    active = models.BooleanField(default=True)


class Unit(BaseModel, Bilingual):
    code = models.CharField(max_length=20, unique=True)
    symbol_fr = models.CharField(max_length=10)
    symbol_ar = models.CharField(max_length=10, blank=True)


class Severity(BaseModel, Bilingual):
    code = models.CharField(max_length=20, unique=True)
    rank = models.PositiveSmallIntegerField()
    is_critical = models.BooleanField(default=False)
    active = models.BooleanField(default=True)


class WorkOrder(BaseModel):
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="work_orders")
    code = models.CharField(max_length=30)
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="work_orders")
    line = models.ForeignKey(Line, on_delete=models.PROTECT, related_name="work_orders")
    quantity = models.PositiveIntegerField()
    opened_at = models.DateTimeField()
    active = models.BooleanField(default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["site", "code"], name="workorder_site_code_unique")]


class LotStatus(models.TextChoices):
    AWAITING = "AWAITING"
    IN_INSPECTION = "IN_INSPECTION"
    ACCEPTED = "ACCEPTED"
    HELD = "HELD"
    RELEASED = "RELEASED"
    DISPOSITIONED = "DISPOSITIONED"


class Lot(BaseModel):
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="lots")
    code = models.CharField(max_length=40)
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="lots")
    size = models.PositiveIntegerField()
    work_order = models.ForeignKey(WorkOrder, on_delete=models.PROTECT, null=True, blank=True, related_name="lots")
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, null=True, blank=True, related_name="lots")
    supplier_lot = models.CharField(max_length=60, blank=True)
    produced_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=LotStatus.choices, default=LotStatus.AWAITING)
    version = models.PositiveIntegerField(default=1)  # optimistic concurrency (If-Match)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["site", "code"], name="lot_site_code_unique"),
            models.CheckConstraint(condition=Q(size__gt=0), name="lot_size_positive"),
            # C8: either a work order, or a supplier with its lot number
            models.CheckConstraint(
                condition=(Q(work_order__isnull=False, supplier__isnull=True, supplier_lot="")
                           | Q(work_order__isnull=True, supplier__isnull=False) & ~Q(supplier_lot="")),
                name="lot_origin_exactly_one",
            ),
        ]


class LotEventType(models.TextChoices):
    HOLD = "HOLD"
    RELEASE = "RELEASE"
    INSPECTION_STARTED = "INSPECTION_STARTED"
    ACCEPTED = "ACCEPTED"


class LotEvent(BaseModel):
    lot = models.ForeignKey(Lot, on_delete=models.PROTECT, related_name="events")
    type = models.CharField(max_length=30, choices=LotEventType.choices)
    reason = models.TextField(blank=True)
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT, null=True, blank=True)
    occurred_at = models.DateTimeField()
    inspection = models.ForeignKey("inspections.Inspection", on_delete=models.PROTECT, null=True, blank=True)

    class Meta:
        constraints = [
            # C13: a release has a user and a reason (BR-10)
            models.CheckConstraint(condition=~Q(type="RELEASE") | (Q(user__isnull=False) & ~Q(reason="")), name="lotevent_release_user_reason"),
        ]
