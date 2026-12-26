"""Audit log in the Django admin: site scope (decision 20) and deployment-wide administrators (decision 21)."""

import pytest
from django.test import Client
from django.urls import reverse

from apps.accounts.models import User
from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.audit.services import record_audit
from tests.factories import make_user

pytestmark = pytest.mark.django_db

LIST = reverse("admin:audit_auditevent_changelist")


@pytest.fixture
def events(site, other_site):
    def ev(ref, s):
        return record_audit(actor=None, action="TEST", entity_type="tests.thing", entity_id=ref, entity_ref=ref, site=s)

    return {"A": ev("EV-A", site), "B": ev("EV-B", other_site), "NONE": ev("EV-NONE", None)}


def browser(user):
    c = Client()
    c.force_login(user)
    return c


def listed(user) -> set[str]:
    res = browser(user).get(LIST)
    assert res.status_code == 200
    return set(res.context["cl"].queryset.values_list("entity_ref", flat=True))


def detail(user, event):
    return browser(user).get(reverse("admin:audit_auditevent_change", args=[event.pk]))


@pytest.mark.parametrize("role", [Role.QUALITY_MANAGER, Role.AUDITOR])
def test_site_users_see_only_their_sites_events(role, site, events):
    user = make_user("U-A", role, sites=[site])
    assert listed(user) == {"EV-A"}  # neither site B nor site-less events


@pytest.mark.parametrize("role", [Role.QUALITY_MANAGER, Role.AUDITOR])
def test_direct_access_to_other_site_or_siteless_event_is_refused(role, site, events):
    user = make_user("U-A", role, sites=[site])
    assert detail(user, events["A"]).status_code == 200
    for key in ("B", "NONE"):
        res = detail(user, events[key])
        # Django admin answers a missing object with a redirect to the index; the event is not shown
        assert res.status_code == 302, key
        assert events[key].entity_ref not in browser(user).get(res.url).content.decode()


def test_user_with_both_sites_sees_both_but_not_siteless(site, other_site, events):
    user = make_user("U-AB", Role.AUDITOR, sites=[site, other_site])
    assert listed(user) == {"EV-A", "EV-B"}


def test_administrator_is_deployment_wide(site, events):
    admin = make_user("AD-1", Role.ADMINISTRATOR, sites=[site])
    assert listed(admin) == {"EV-A", "EV-B", "EV-NONE"}
    assert detail(admin, events["B"]).status_code == 200
    assert detail(admin, events["NONE"]).status_code == 200


def test_superuser_is_unrestricted(events):
    root = User.objects.create_superuser("ROOT-1", "root-password-2026", full_name="Root")
    assert listed(root) == {"EV-A", "EV-B", "EV-NONE"}


def test_inspector_has_no_audit_admin(site, events):
    user = make_user("QI-1", Role.QUALITY_INSPECTOR, sites=[site])
    res = browser(user).get(LIST)
    assert res.status_code in (302, 403)


def test_assignment_changes_in_user_admin_are_audited(site, other_site):
    admin = make_user("AD-1", Role.ADMINISTRATOR, sites=[site])
    target = make_user("QI-7", Role.QUALITY_INSPECTOR, sites=[site])
    url = reverse("admin:accounts_user_change", args=[target.pk])
    page = browser(admin).get(url)
    assert page.status_code == 200
    form = page.context["adminform"].form
    data = {k: ("" if v is None else v) for k, v in form.initial.items() if k in form.fields}
    data.update({"default_site": str(site.pk), "is_active": "on", "new_password": "", "new_pin": ""})
    for fs in page.context["inline_admin_formsets"]:
        prefix = fs.formset.prefix
        rows = list(fs.formset.queryset)
        data.update(
            {
                f"{prefix}-TOTAL_FORMS": str(len(rows) + 1),
                f"{prefix}-INITIAL_FORMS": str(len(rows)),
                f"{prefix}-MIN_NUM_FORMS": "0",
                f"{prefix}-MAX_NUM_FORMS": "1000",
            }
        )
        for i, row in enumerate(rows):
            data[f"{prefix}-{i}-id"] = str(row.pk)
            data[f"{prefix}-{i}-user"] = str(target.pk)
            if hasattr(row, "role"):
                data[f"{prefix}-{i}-role"] = row.role
            else:
                data[f"{prefix}-{i}-site"] = str(row.site_id)
        new = len(rows)
        data[f"{prefix}-{new}-user"] = str(target.pk)
        if fs.formset.model.__name__ == "UserSite":
            data[f"{prefix}-{new}-site"] = str(other_site.pk)  # grant the second site
    res = browser(admin).post(url, data)
    assert res.status_code == 302, res.content.decode()[:2000]
    ev = AuditEvent.objects.get(action="USER_ACCESS_CHANGED", entity_ref="QI-7")
    assert ev.actor == admin
    assert ev.old_values == {"roles": ["QUALITY_INSPECTOR"], "sites": ["DZ-ORN"]}
    assert ev.new_values == {"roles": ["QUALITY_INSPECTOR"], "sites": ["DZ-ALG", "DZ-ORN"]}
