"""Login with lockout (spec F1; 5 failures lock for 15 minutes by default, decision 14)."""

from dataclasses import dataclass
from datetime import timedelta

from django.contrib.auth import authenticate
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.audit.services import record_audit
from apps.core.settings_registry import get_setting


@dataclass
class LoginResult:
    user: User | None
    error: str | None  # "invalid" | "locked" | "inactive"


def attempt_login(request, work_id: str, password: str) -> LoginResult:
    work_id = (work_id or "").strip()
    known = User.objects.filter(work_id__iexact=work_id).first() if work_id else None
    if known and known.login_locked():
        record_audit(actor=None, action="LOGIN_REFUSED_LOCKED", entity=known, entity_ref=known.work_id)
        return LoginResult(None, "locked")

    user = authenticate(request, work_id=work_id, password=password)
    if user is not None:
        with transaction.atomic():
            User.objects.filter(pk=user.pk).update(failed_logins=0, locked_until=None)
            record_audit(actor=user, action="LOGIN", entity=user, entity_ref=user.work_id)
        return LoginResult(user, None)

    if known is None:
        record_audit(
            actor=None, action="LOGIN_FAILED", entity_type="accounts.user", entity_id="", entity_ref="unknown work ID"
        )
        return LoginResult(None, "invalid")
    if not known.is_active:
        record_audit(actor=None, action="LOGIN_FAILED", entity=known, entity_ref=known.work_id, reason="inactive")
        return LoginResult(None, "invalid")

    max_failures = int(get_setting("auth.login_max_failures"))
    lock_minutes = int(get_setting("auth.login_lock_minutes"))
    with transaction.atomic():
        row = User.objects.select_for_update().get(pk=known.pk)
        row.failed_logins += 1
        if row.failed_logins >= max_failures:
            row.failed_logins = 0
            row.locked_until = timezone.now() + timedelta(minutes=lock_minutes)
            row.save(update_fields=["failed_logins", "locked_until"])
            record_audit(actor=None, action="ACCOUNT_LOCKED", entity=row, entity_ref=row.work_id)
            return LoginResult(None, "locked")
        row.save(update_fields=["failed_logins"])
        record_audit(actor=None, action="LOGIN_FAILED", entity=row, entity_ref=row.work_id)
    return LoginResult(None, "invalid")


def unlock_user(user: User, *, actor) -> None:
    with transaction.atomic():
        User.objects.filter(pk=user.pk).update(
            failed_logins=0, locked_until=None, pin_failed_attempts=0, pin_locked_until=None
        )
        record_audit(actor=actor, action="ACCOUNT_UNLOCKED", entity=user, entity_ref=user.work_id)


def change_own_password(user: User, *, current: str, new: str, confirm: str) -> str | None:
    """The user replaces a password (decision 51). Returns an error key of login_text, or None on success.
    Clears must_change_password and records PASSWORD_CHANGED; the password itself is never logged."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError

    if not user.check_password(current or ""):
        return "wrong_current"
    if (new or "") != (confirm or ""):
        return "mismatch"
    if new == current:
        return "same_password"
    try:
        validate_password(new, user)
    except ValidationError as exc:
        return " ".join(exc.messages)
    with transaction.atomic():
        row = User.objects.select_for_update().get(pk=user.pk)
        row.set_password(new)
        row.must_change_password = False
        row.save(update_fields=["password", "must_change_password"])
        record_audit(actor=row, action="PASSWORD_CHANGED", entity=row, entity_ref=row.work_id)
    user.password, user.must_change_password = row.password, False
    return None


ANONYMISED_NAME = "Anonymised user"


def anonymise_user(user: User, *, actor=None) -> User:
    """Remove the personal data of a departed user (architecture blueprint F18 `anonymise_user`, decision 51).

    Kept: the row and its id (audit events, inspections and defects keep pointing at it) and the work ID,
    replaced by a neutral token so that it no longer identifies the person. Removed: name, e-mail, phone,
    badge, PIN, usable password, roles and sites. The account is deactivated. Limitation: the append-only
    audit log keeps the actor_label written at the time (decision record); it is not rewritten."""
    if user.anonymised_at:
        return user
    from django.utils.crypto import get_random_string

    from apps.accounts.models import UserRole, UserSite

    with transaction.atomic():
        row = User.objects.select_for_update().get(pk=user.pk)
        old_ref = row.work_id
        token = f"ANON-{get_random_string(10).upper()}"
        row.work_id = token
        row.full_name = ANONYMISED_NAME
        row.email = ""
        row.phone = ""
        row.badge_number = None
        row.pin_hash = ""
        row.set_unusable_password()
        row.is_active = False
        row.is_superuser = False
        row.default_site = None
        row.must_change_password = False
        row.anonymised_at = timezone.now()
        row.save()
        UserRole.objects.filter(user=row).delete()
        UserSite.objects.filter(user=row).delete()
        record_audit(
            actor=actor,
            action="USER_ANONYMISED",
            entity=row,
            entity_ref=token,
            old_values={"had_work_id": bool(old_ref)},
        )
    return row
