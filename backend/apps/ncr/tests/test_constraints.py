import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.ncr.models import Ncr, NcrStatus


def ncr_fields(world, reference, **overrides):
    fields = {
        "reference": reference,
        "site": world.site,
        "lot": world.lot,
        "title": "Constraint test",
        "description": "Constraint test description",
        "affected_quantity": 1,
        "opened_by": world.qm,
    }
    fields.update(overrides)
    return fields


def test_database_rejects_incomplete_dispositioned_ncr(world):
    with pytest.raises(IntegrityError) as error, transaction.atomic():
        Ncr.objects.create(**ncr_fields(world, "NCR-BAD-DISP", status=NcrStatus.DISPOSITIONED))
    assert error.value.__cause__.diag.constraint_name == "ncr_disposition_complete"


def test_database_rejects_closed_ncr_without_closure_metadata(world):
    with pytest.raises(IntegrityError) as error, transaction.atomic():
        Ncr.objects.create(
            **ncr_fields(
                world,
                "NCR-BAD-CLOSE",
                status=NcrStatus.CLOSED,
                disposition="REWORK",
                justification="Decision recorded",
                decided_by=world.qm,
                decided_at=timezone.now(),
            )
        )
    assert error.value.__cause__.diag.constraint_name == "ncr_closed_complete"
