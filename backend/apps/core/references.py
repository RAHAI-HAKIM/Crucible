"""Human references such as DEF-2026-0891, numbered per prefix and year under a row lock."""

from django.db import connection, transaction
from django.utils import timezone

from apps.core.models import ReferenceCounter


def next_reference(prefix: str, *, width: int = 4, year: int | None = None) -> str:
    year = year or timezone.localdate().year  # Africa/Algiers calendar year
    with transaction.atomic():
        with connection.cursor() as cur:
            cur.execute(
                "INSERT INTO core_referencecounter (prefix, year, last_number) VALUES (%s, %s, 0) "
                "ON CONFLICT (prefix, year) DO NOTHING",
                [prefix, year],
            )
        counter = ReferenceCounter.objects.select_for_update().get(prefix=prefix, year=year)
        counter.last_number += 1
        counter.save(update_fields=["last_number"])
        return f"{prefix}-{year}-{counter.last_number:0{width}d}"
