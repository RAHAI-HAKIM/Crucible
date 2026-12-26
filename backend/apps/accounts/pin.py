"""Signing PIN (spec F1): separate from the password, Argon2-hashed, locked after repeated failures.

Wrong PIN -> 422 pin_invalid with attemptsRemaining; lock -> 423 pin_locked. Never 401, because the
frontend reads 401 as "session expired".

`verify_pin` commits its own counter update, so it must be called before (outside) the transaction of
the action it protects; otherwise a rollback of that action would erase the failed attempt. It opens a
durable transaction, which raises if called inside another one.
"""

import re
from datetime import timedelta

from django.contrib.auth.hashers import check_password, make_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.audit.services import record_audit
from apps.core.errors import PinInvalid, PinLocked, PinNotSet
from apps.core.settings_registry import get_setting

# The frontend keypad sends 4 digits (PinSignatureDialog PIN_LENGTH = 4, an open integration question).
PIN_PATTERN = re.compile(r"^\d{4}$")


def validate_pin_format(pin: str) -> None:
    if not PIN_PATTERN.match(pin or ""):
        raise ValidationError({"pin": ValidationError("A PIN has exactly 4 digits.", code="pin_format")})


def set_pin(user: User, pin: str, *, actor=None) -> None:
    """Set or replace a PIN (initial PINs are set by an administrator, decision 12)."""
    validate_pin_format(pin)
    with transaction.atomic():
        locked = User.objects.select_for_update().get(pk=user.pk)
        locked.pin_hash = make_password(pin)
        locked.pin_failed_attempts = 0
        locked.pin_locked_until = None
        locked.save(update_fields=["pin_hash", "pin_failed_attempts", "pin_locked_until"])
        record_audit(actor=actor, action="PIN_SET", entity=locked, entity_ref=locked.work_id)
    user.pin_hash = locked.pin_hash


def verify_pin(user: User, pin: str) -> None:
    """Return normally if the PIN is right; otherwise raise PinInvalid, PinLocked or PinNotSet."""
    max_failures = int(get_setting("auth.pin_max_failures"))
    lock_minutes = int(get_setting("auth.pin_lock_minutes"))
    outcome: Exception | None = None
    with transaction.atomic(durable=True):
        row = User.objects.select_for_update().get(pk=user.pk)
        now = timezone.now()
        if row.pin_locked(now):
            outcome = PinLocked(row.pin_locked_until)
        elif not row.pin_hash:
            outcome = PinNotSet()
        elif check_password(pin or "", row.pin_hash):
            if row.pin_failed_attempts:
                row.pin_failed_attempts = 0
                row.save(update_fields=["pin_failed_attempts"])
        else:
            row.pin_failed_attempts += 1
            if row.pin_failed_attempts >= max_failures:
                row.pin_failed_attempts = 0
                row.pin_locked_until = now + timedelta(minutes=lock_minutes)
                row.save(update_fields=["pin_failed_attempts", "pin_locked_until"])
                record_audit(actor=row, action="PIN_LOCKED", entity=row, entity_ref=row.work_id)
                outcome = PinLocked(row.pin_locked_until)
            else:
                row.save(update_fields=["pin_failed_attempts"])
                record_audit(actor=row, action="PIN_FAILED", entity=row, entity_ref=row.work_id)
                outcome = PinInvalid(attempts_remaining=max_failures - row.pin_failed_attempts)
    if outcome is not None:
        raise outcome
