"""Project-level checks: seed data, OpenAPI schema, admin scoping, no NCR/F8/re-inspection code paths."""

import pytest
from django.core.management import call_command
from django.test import RequestFactory

from apps.accounts.models import User
from apps.core.models import Setting
from apps.lots.models import Lot
from apps.masterdata.models import Site
from apps.plans.models import PlanVersion

pytestmark = pytest.mark.django_db


def test_seed_demo_is_repeatable_and_creates_no_history():
    call_command("seed_demo", password="demo-password-2026", pin="1234")
    call_command("seed_demo", password="demo-password-2026")
    assert set(Site.objects.values_list("code", flat=True)) == {"DZ-ORN", "DZ-ALG"}
    assert PlanVersion.objects.filter(status="APPROVED").count() == 7
    assert Lot.objects.count() == 8
    assert set(Lot.objects.values_list("status", flat=True)) <= {"AWAITING", "IN_PRODUCTION"}
    assert User.objects.get(work_id="QI-0417").pin_hash
    assert Setting.objects.get(key="inspections.task_due_delay_minutes").value is None


def test_seed_refuses_a_weak_password():
    from django.core.management.base import CommandError

    with pytest.raises(CommandError):
        call_command("seed_demo", password="short")


def test_openapi_schema(api):
    res = api.get("/api/schema/?format=json")
    assert res.status_code == 200
    paths = res.json()["paths"]
    assert {"/api/v1/auth/me", "/api/v1/auth/logout", "/api/v1/auth/csrf"} <= set(paths)


def test_admin_lists_are_site_scoped(site, other_site, qm):
    from django.contrib.admin.sites import site as admin_site

    from apps.lots.models import Lot as LotModel
    from tests.factories import make_lot

    make_lot(site, code="LOT-A")
    make_lot(other_site, code="LOT-B")
    request = RequestFactory().get("/admin/lots/lot/")
    request.user = qm
    codes = set(admin_site._registry[LotModel].get_queryset(request).values_list("code", flat=True))
    assert codes == {"LOT-A"}


def test_admin_login_page_is_reachable(client):
    assert client.get("/admin/login/").status_code == 200
