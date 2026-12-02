"""Shared building blocks (data model §1): UUID keys, timestamps, references, settings."""

import uuid

from django.db import models, transaction
from django.utils import timezone


class BaseModel(models.Model):
    """UUID v4 key (a tablet can create records offline, F15) and UTC timestamps."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Bilingual(models.Model):
    """French name required, Arabic optional; screens fall back to French (data model §1)."""

    name_fr = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200, blank=True)

    class Meta:
        abstract = True

    def name(self, locale: str) -> str:
        return self.name_ar if locale == "ar" and self.name_ar else self.name_fr


class ReferenceCounter(models.Model):
    """Sequence per record type and year, taken under a row lock (BR-14)."""

    type = models.CharField(max_length=8)
    year = models.PositiveIntegerField()
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["type", "year"], name="refcounter_type_year_unique")]

    @classmethod
    def next(cls, type_: str) -> str:
        year = timezone.localdate().year
        with transaction.atomic():
            counter, _ = cls.objects.select_for_update().get_or_create(type=type_, year=year)
            counter.last_number += 1
            counter.save(update_fields=["last_number"])
        return f"{type_}-{year}-{counter.last_number:04d}"


class Setting(models.Model):
    key = models.CharField(max_length=80, primary_key=True)
    value = models.JSONField()

    @classmethod
    def get(cls, key: str, default):
        row = cls.objects.filter(key=key).first()
        return row.value if row else default
