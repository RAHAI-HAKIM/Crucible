"""F1: login by work ID and password, lockout after repeated failures (5 / 15 min, decision 14)."""

from datetime import timedelta

import pytest
from django.test import Client
from django.utils import timezone

from apps.accounts.models import User
from apps.audit.models import AuditEvent
from apps.core.models import Setting
from tests.factories import PASSWORD

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return Client(HTTP_ACCEPT_LANGUAGE="en")


def login(client, work_id, password=PASSWORD, next_url="/inspections"):
    return client.post("/accounts/login/", {"work_id": work_id, "password": password, "next": next_url})


def test_page_renders_and_sets_csrf_cookie(client):
    res = client.get("/accounts/login/?next=/defects")
    assert res.status_code == 200
    assert "csrftoken" in res.cookies
    assert b'name="next" value="/defects"' in res.content
    assert b"Work ID" in res.content


def test_page_language_follows_accept_language():
    res = Client(HTTP_ACCEPT_LANGUAGE="ar").get("/accounts/login/")
    assert 'dir="rtl"' in res.content.decode()
    assert "رقم العمل" in res.content.decode()


def test_success_redirects_to_next_and_opens_a_session(client, inspector):
    res = login(client, inspector.work_id)
    assert res.status_code == 302 and res["Location"] == "/inspections"
    assert client.get("/api/v1/auth/me").status_code == 200
    assert AuditEvent.objects.filter(action="LOGIN", entity_id=str(inspector.id)).exists()


def test_work_id_is_case_insensitive(client, inspector):
    assert login(client, inspector.work_id.lower()).status_code == 302


@pytest.mark.parametrize("bad_next", ["//evil.example/x", "https://evil.example/", "javascript:alert(1)", ""])
def test_next_must_be_a_local_path(client, inspector, bad_next):
    res = login(client, inspector.work_id, next_url=bad_next)
    assert res["Location"] == "/"


def test_wrong_password_shows_generic_error(client, inspector):
    res = login(client, inspector.work_id, password="wrong-password")
    assert res.status_code == 200
    assert b"Wrong work ID or password." in res.content
    assert User.objects.get(pk=inspector.pk).failed_logins == 1


def test_unknown_work_id_gets_the_same_message(client):
    res = login(client, "NOBODY-1")
    assert b"Wrong work ID or password." in res.content


def test_lockout_after_five_failures_even_with_the_right_password(client, inspector):
    for _ in range(4):
        login(client, inspector.work_id, password="nope-nope")
    res = login(client, inspector.work_id, password="nope-nope")
    assert b"locked" in res.content
    user = User.objects.get(pk=inspector.pk)
    assert user.locked_until > timezone.now() + timedelta(minutes=14)
    res = login(client, inspector.work_id)
    assert res.status_code == 200 and b"locked" in res.content
    assert AuditEvent.objects.filter(action="ACCOUNT_LOCKED", entity_id=str(inspector.id)).count() == 1


def test_lock_expires(client, inspector):
    User.objects.filter(pk=inspector.pk).update(locked_until=timezone.now() - timedelta(seconds=1))
    assert login(client, inspector.work_id).status_code == 302


def test_success_resets_the_failure_counter(client, inspector):
    login(client, inspector.work_id, password="nope-nope")
    login(client, inspector.work_id)
    assert User.objects.get(pk=inspector.pk).failed_logins == 0


def test_thresholds_come_from_settings(client, inspector):
    Setting.objects.filter(key="auth.login_max_failures").update(value=2)
    login(client, inspector.work_id, password="nope-nope")
    res = login(client, inspector.work_id, password="nope-nope")
    assert b"locked" in res.content


def test_inactive_user_cannot_log_in(client, inspector):
    User.objects.filter(pk=inspector.pk).update(is_active=False)
    assert login(client, inspector.work_id).status_code == 200


def test_signed_in_user_is_sent_on(client, inspector):
    client.force_login(inspector)
    assert client.get("/accounts/login/?next=/lots").headers["Location"] == "/lots"
