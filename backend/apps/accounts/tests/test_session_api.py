"""/auth/me, /auth/csrf and /auth/logout against the frontend's SessionUser contract."""

import pytest

from apps.accounts.models import UserRole, UserSite
from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.core.queue_owner import owner_of
from tests.factories import make_user

pytestmark = pytest.mark.django_db

# frontend: src/features/auth/types.ts SessionUser (+ roles and allowedActions, additive)
SESSION_USER_KEYS = {"id", "name", "workId", "role", "initials", "site", "siteScope"}


def test_me_matches_session_user_contract(api_as, inspector, site):
    res = api_as(inspector).get("/api/v1/auth/me")
    assert res.status_code == 200
    body = res.json()
    assert SESSION_USER_KEYS <= set(body) and set(body) - SESSION_USER_KEYS == {
        "roles",
        "allowedActions",
        "queueOwnerToken",
    }
    assert body["role"] == "QUALITY_INSPECTOR"
    assert body["workId"] == inspector.work_id
    assert body["site"] == {"id": str(site.id), "name": "Usine d’Oran"}
    assert body["siteScope"] == [{"id": str(site.id), "name": "Usine d’Oran"}]
    assert "inspection.sign" in body["allowedActions"] and "lot.release" not in body["allowedActions"]
    assert "ncr.open" not in body["allowedActions"]  # no NCR feature until F6 (decision 7)
    assert res.cookies.get("csrftoken")
    assert owner_of(body["queueOwnerToken"]) == str(inspector.pk)  # signed owner stamp (decision 30)


def test_site_names_follow_accept_language(api, inspector):
    api.force_login(inspector)
    assert api.get("/api/v1/auth/me", HTTP_ACCEPT_LANGUAGE="ar").json()["site"]["name"] == "مصنع وهران"
    assert api.get("/api/v1/auth/me", HTTP_ACCEPT_LANGUAGE="en").json()["site"]["name"] == "Oran Plant"


def test_several_roles_show_the_first_by_display_order(api_as, site):
    user = make_user("MULTI-1", Role.PRODUCTION_SUPERVISOR, Role.QUALITY_INSPECTOR, sites=[site])
    body = api_as(user).get("/api/v1/auth/me").json()
    assert body["role"] == "QUALITY_INSPECTOR"
    assert body["roles"] == ["PRODUCTION_SUPERVISOR", "QUALITY_INSPECTOR"]


def test_site_scope_lists_only_assigned_sites(api_as, inspector, site, other_site):
    body = api_as(inspector).get("/api/v1/auth/me").json()
    assert [s["id"] for s in body["siteScope"]] == [str(site.id)]
    UserSite.objects.create(user=inspector, site=other_site)
    body = api_as(inspector).get("/api/v1/auth/me").json()
    assert {s["id"] for s in body["siteScope"]} == {str(site.id), str(other_site.id)}


def test_default_site_outside_scope_is_not_used(api_as, inspector, other_site, site):
    inspector.default_site = other_site
    inspector.save(update_fields=["default_site"])
    assert api_as(inspector).get("/api/v1/auth/me").json()["site"]["id"] == str(site.id)


def test_user_without_site_or_role_gets_a_clear_error(api_as, site):
    nosite = make_user("NOSITE-1", Role.QUALITY_INSPECTOR)
    res = api_as(nosite).get("/api/v1/auth/me")
    assert res.status_code == 400 and res.json()["code"] == "no_site_assigned"
    norole = make_user("NOROLE-1", sites=[site])
    assert api_as(norole).get("/api/v1/auth/me").json()["code"] == "no_role_assigned"


def test_csrf_endpoint_sets_cookie(api):
    res = api.get("/api/v1/auth/csrf")
    assert res.status_code == 204 and res.cookies.get("csrftoken")


def test_logout_ends_the_session_and_is_audited(api_as, inspector):
    client = api_as(inspector)
    res = client.post("/api/v1/auth/logout", HTTP_X_REQUEST_ID="logout-request-1")
    assert res.status_code == 204
    assert client.get("/api/v1/auth/me").status_code == 401
    event = AuditEvent.objects.get(action="LOGOUT")
    assert event.request_id == "logout-request-1" and event.actor_id == inspector.id


def test_deactivated_user_loses_the_session(api_as, inspector):
    client = api_as(inspector)
    type(inspector).objects.filter(pk=inspector.pk).update(is_active=False)
    assert client.get("/api/v1/auth/me").status_code == 401


def test_role_removal_takes_effect_immediately(api_as, inspector):
    client = api_as(inspector)
    UserRole.objects.filter(user=inspector).delete()
    assert client.get("/api/v1/auth/me").json()["code"] == "no_role_assigned"
