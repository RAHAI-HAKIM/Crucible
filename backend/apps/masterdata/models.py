"""Master data (spec F2). Every list is configurable; records are deactivated, never deleted."""

from django.core.exceptions import ValidationError
from django.db import models

from apps.core.i18n import label
from apps.core.models import VersionedModel


class Named(VersionedModel):
    code = models.CharField(max_length=40)
    name_fr = models.CharField("name (French)", max_length=200)
    name_ar = models.CharField("name (Arabic)", max_length=200, blank=True)
    name_en = models.CharField("name (English)", max_length=200, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        abstract = True
        ordering = ["code"]

    def __str__(self) -> str:
        return f"{self.code} · {self.name_fr}"

    @property
    def name(self) -> str:
        return label(self)


class Site(Named):
    class Meta(Named.Meta):
        constraints = [models.UniqueConstraint(fields=["code"], name="site_code_uniq")]


class Line(Named):
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="lines")

    class Meta(Named.Meta):
        constraints = [models.UniqueConstraint(fields=["site", "code"], name="line_site_code_uniq")]


class Station(Named):
    line = models.ForeignKey(Line, on_delete=models.PROTECT, related_name="stations")

    class Meta(Named.Meta):
        constraints = [models.UniqueConstraint(fields=["line", "code"], name="station_line_code_uniq")]


class Shift(Named):
    """A shift may cross midnight (ends_at earlier than starts_at)."""

    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="shifts")
    starts_at = models.TimeField()
    ends_at = models.TimeField()

    class Meta(Named.Meta):
        constraints = [
            models.UniqueConstraint(fields=["site", "code"], name="shift_site_code_uniq"),
            models.CheckConstraint(condition=~models.Q(starts_at=models.F("ends_at")), name="shift_not_empty"),
        ]

    def contains(self, t) -> bool:
        if self.starts_at < self.ends_at:
            return self.starts_at <= t < self.ends_at
        return t >= self.starts_at or t < self.ends_at


def shifts_at(site_id, moment) -> list["Shift"]:
    """The active shifts of a site that contain a moment (site-local time), earliest start first. The one rule
    for "the shift at a time": F4 task scheduling takes the first; the F5 report default (decision 35) needs exactly
    one."""
    from django.utils import timezone

    local = timezone.localtime(moment).time()
    return [s for s in Shift.objects.filter(site_id=site_id, active=True).order_by("starts_at") if s.contains(local)]


class ProductFamily(Named):
    class Meta(Named.Meta):
        verbose_name_plural = "product families"
        constraints = [models.UniqueConstraint(fields=["code"], name="family_code_uniq")]


class Product(Named):
    family = models.ForeignKey(ProductFamily, null=True, blank=True, on_delete=models.PROTECT, related_name="products")

    class Meta(Named.Meta):
        constraints = [models.UniqueConstraint(fields=["code"], name="product_code_uniq")]


class Supplier(Named):
    class Meta(Named.Meta):
        constraints = [models.UniqueConstraint(fields=["code"], name="supplier_code_uniq")]


class Unit(Named):
    symbol = models.CharField(max_length=20)

    class Meta(Named.Meta):
        constraints = [models.UniqueConstraint(fields=["code"], name="unit_code_uniq")]


class Severity(Named):
    """Labels, rank and the critical flag are configurable; codes are fixed in v1 (item 7)."""

    class Code(models.TextChoices):
        CRITICAL = "CRITICAL"
        MAJOR = "MAJOR"
        MINOR = "MINOR"

    rank = models.PositiveSmallIntegerField(help_text="1 = most severe")
    is_critical = models.BooleanField(default=False, help_text="A critical defect holds the lot automatically")

    class Meta(Named.Meta):
        verbose_name_plural = "severities"
        ordering = ["rank"]
        constraints = [
            models.UniqueConstraint(fields=["code"], name="severity_code_uniq"),
            models.CheckConstraint(
                condition=models.Q(code__in=["CRITICAL", "MAJOR", "MINOR"]), name="severity_code_v1"
            ),
        ]


class DefectCategory(Named):
    is_other = models.BooleanField(default=False, help_text="Shown last in the Pareto (the 'Other' bar)")

    class Meta(Named.Meta):
        verbose_name_plural = "defect categories"
        constraints = [models.UniqueConstraint(fields=["code"], name="defectcategory_code_uniq")]


class DefectCode(Named):
    category = models.ForeignKey(DefectCategory, on_delete=models.PROTECT, related_name="codes")
    default_severity = models.ForeignKey(Severity, on_delete=models.PROTECT, related_name="+")

    class Meta(Named.Meta):
        constraints = [models.UniqueConstraint(fields=["code"], name="defectcode_code_uniq")]


class PartZone(Named):
    """Values of the 'location on the part' picker: configuration, not a drawing."""

    product_family = models.ForeignKey(ProductFamily, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta(Named.Meta):
        ordering = ["position", "code"]
        constraints = [models.UniqueConstraint(fields=["code"], name="partzone_code_uniq")]

    def clean(self):
        if self.position > 999:
            raise ValidationError({"position": ValidationError("Too large", code="max_value")})
