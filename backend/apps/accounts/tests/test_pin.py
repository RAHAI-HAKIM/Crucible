"""Signing PIN: 422 pin_invalid with attemptsRemaining, 423 pin_locked after 3 failures; never 401."""

from datetime import timedelta

import pytest
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.pin import set_pin, verify_pin
from apps.audit.models import AuditEvent
from apps.core.errors import PinInvalid, PinLocked, PinNotSet

pytestmark = pytest.mark.django_db


@pytest.fixture
def signer(inspector):
    set_pin(inspector, "2468")
    return inspector


def test_correct_pin_passes(signer):
    verify_pin(signer, "2468")


def test_wrong_pin_counts_down_then_locks(signer):
    with pytest.raises(PinInvalid) as e1:
        verify_pin(signer, "0000")
    assert e1.value.extra["attempts_remaining"] == 2
    with pytest.raises(PinInvalid) as e2:
        verify_pin(signer, "0000")
    assert e2.value.extra["attempts_remaining"] == 1
    with pytest.raises(PinLocked):
        verify_pin(signer, "0000")
    with pytest.raises(PinLocked):
        verify_pin(signer, "2468")  # locked even with the right PIN
    assert AuditEvent.objects.filter(action="PIN_LOCKED").count() == 1


def test_lock_expires(signer):
    User.objects.filter(pk=signer.pk).update(pin_locked_until=timezone.now() - timedelta(seconds=1))
    verify_pin(signer, "2468")


def test_success_resets_the_counter(signer):
    with pytest.raises(PinInvalid):
        verify_pin(signer, "0000")
    verify_pin(signer, "2468")
    assert User.objects.get(pk=signer.pk).pin_failed_attempts == 0


def test_no_pin_set(inspector):
    with pytest.raises(PinNotSet):
        verify_pin(inspector, "1234")


def test_failed_attempt_is_committed_by_its_own_transaction(signer):
    """verify_pin must run outside the protected action's transaction, or a rollback would erase it."""
    with pytest.raises(RuntimeError):
        with transaction.atomic():
            verify_pin(signer, "0000")


@pytest.mark.parametrize("pin", ["123", "12345", "12a4", ""])
def test_pin_format(inspector, pin):
    with pytest.raises(ValidationError):
        set_pin(inspector, pin)


def test_pin_is_hashed_with_argon2_in_production_settings(inspector, settings):
    settings.PASSWORD_HASHERS = ["django.contrib.auth.hashers.Argon2PasswordHasher"]
    set_pin(inspector, "1357")
    assert User.objects.get(pk=inspector.pk).pin_hash.startswith("argon2$argon2id$")


@pytest.mark.urls("tests.support_urls")
class TestPinHttp:
    def test_wrong_pin_is_422_with_attempts(self, api_as, signer):
        res = api_as(signer).post("/api/v1/test/pin", {"pin": "0000"}, format="json")
        assert res.status_code == 422
        assert res.json() == {
            "code": "pin_invalid",
            "detail": "The PIN is not correct.",
            "attemptsRemaining": 2,
            "locked": False,
        }

    def test_lock_is_423(self, api_as, signer):
        client = api_as(signer)
        for _ in range(2):
            client.post("/api/v1/test/pin", {"pin": "0000"}, format="json")
        res = client.post("/api/v1/test/pin", {"pin": "0000"}, format="json")
        assert res.status_code == 423
        body = res.json()
        assert body["code"] == "pin_locked" and body["locked"] is True and body["attemptsRemaining"] == 0
        assert body["lockedUntil"]
