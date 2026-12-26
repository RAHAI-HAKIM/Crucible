"""User life cycle adopted from the team backend and the architecture blueprint (decision 51):
forced password change after an administrator sets a password, and anonymisation of a departed user."""

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import Client

from apps.accounts.models import User, UserRole, UserSite
from apps.accounts.services import anonymise_user
from apps.audit.models import AuditEvent
from tests.factories import PASSWORD

pytestmark = pytest.mark.django_db

NEW = "Br1ght-Lantern-2027"


@pytest.fixture
def client():
    return Client(HTTP_ACCEPT_LANGUAGE="en")


def flag(user):
    User.objects.filter(pk=user.pk).update(must_change_password=True)


def test_admin_reset_sets_the_flag_on_another_user(client, administrator, inspector):
    from django.contrib.admin.sites import site as admin_site
    from django.test import RequestFactory

    from apps.accounts.admin import UserAdmin, UserForm

    request = RequestFactory().post("/admin/")
    request.user = administrator
    form = UserForm(
        data={
            "work_id": inspector.work_id,
            "full_name": inspector.full_name,
            "language": "fr",
            "is_active": True,
            "new_password": "Temp-Pass-4711",
        },
        instance=inspector,
    )
    assert form.is_valid(), form.errors
    UserAdmin(User, admin_site).save_model(request, form.save(commit=False), form, change=True)
    assert User.objects.get(pk=inspector.pk).must_change_password is True


def test_login_sends_a_flagged_user_to_the_password_page(client, inspector):
    flag(inspector)
    res = client.post("/accounts/login/", {"work_id": inspector.work_id, "password": PASSWORD, "next": "/inspections"})
    assert res.status_code == 302 and res["Location"].startswith("/accounts/password/?next=%2Finspections")


def test_api_and_admin_are_blocked_until_the_change(client, inspector):
    flag(inspector)
    client.force_login(inspector)
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401 and res.json()["code"] == "password_change_required"
    assert client.get("/api/v1/inspection-tasks").status_code == 401
    res = client.get("/admin/")
    assert res.status_code == 302 and res["Location"].startswith("/accounts/password/")
    assert client.get("/accounts/password/").status_code == 200
    assert client.get("/api/v1/auth/csrf").status_code == 204


def test_change_clears_the_flag_and_keeps_the_session(client, inspector):
    flag(inspector)
    client.force_login(inspector)
    body = {"current_password": PASSWORD, "new_password": NEW, "confirm_password": NEW, "next": "/inspections"}
    res = client.post("/accounts/password/", body)
    assert res.status_code == 302 and res["Location"] == "/inspections"
    user = User.objects.get(pk=inspector.pk)
    assert user.must_change_password is False and user.check_password(NEW)
    assert client.get("/api/v1/auth/me").status_code == 200  # same session still valid
    ev = AuditEvent.objects.get(action="PASSWORD_CHANGED")
    assert NEW not in str(ev.new_values) and NEW not in ev.reason


@pytest.mark.parametrize(
    ("current", "new", "confirm", "text"),
    [
        ("wrong", NEW, NEW, b"The current password is wrong."),
        (PASSWORD, NEW, NEW + "x", b"The two new passwords are not the same."),
        (PASSWORD, PASSWORD, PASSWORD, b"Choose a password different from the current one."),
    ],
)
def test_change_refusals(client, inspector, current, new, confirm, text):
    flag(inspector)
    client.force_login(inspector)
    res = client.post(
        "/accounts/password/", {"current_password": current, "new_password": new, "confirm_password": confirm}
    )
    assert res.status_code == 200 and text in res.content
    assert User.objects.get(pk=inspector.pk).must_change_password is True


def test_unflagged_users_are_not_affected(client, inspector):
    client.force_login(inspector)
    assert client.get("/api/v1/auth/me").status_code == 200


class TestAnonymise:
    def test_removes_personal_data_and_keeps_the_row(self, inspector, administrator):
        pk = inspector.pk
        User.objects.filter(pk=pk).update(email="a@b.dz", phone="0555", badge_number="B-9")
        row = anonymise_user(inspector, actor=administrator)
        assert row.pk == pk and row.anonymised_at is not None and not row.is_active
        assert row.work_id.startswith("ANON-") and row.full_name == "Anonymised user"
        assert (row.email, row.phone, row.badge_number, row.pin_hash) == ("", "", None, "")
        assert not row.has_usable_password()
        assert not UserRole.objects.filter(user_id=pk).exists() and not UserSite.objects.filter(user_id=pk).exists()
        ev = AuditEvent.objects.get(action="USER_ANONYMISED")
        assert ev.actor == administrator and inspector.work_id not in str(ev.new_values)

    def test_command_needs_confirmation(self, inspector):
        with pytest.raises(CommandError):
            call_command("anonymise_user", inspector.work_id)
        assert User.objects.get(pk=inspector.pk).anonymised_at is None
        call_command("anonymise_user", inspector.work_id, "--yes")
        assert User.objects.get(pk=inspector.pk).anonymised_at is not None

    def test_anonymised_user_cannot_sign_in(self, inspector):
        work_id = inspector.work_id
        anonymise_user(inspector)
        res = Client().post("/accounts/login/", {"work_id": work_id, "password": PASSWORD})
        assert res.status_code == 200 and "_auth_user_id" not in Client().session
