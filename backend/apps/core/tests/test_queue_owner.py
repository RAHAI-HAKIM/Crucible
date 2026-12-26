"""Stage 6.2 A (decision 30): operations queued offline are written only under the user who captured them.

The owner is a token signed by the server (/auth/me queueOwnerToken), checked before any domain write or
idempotency record; and an idempotency key has at most one committed effect, whoever sends it."""

import pytest

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.core.models import IdempotencyRecord
from apps.core.queue_owner import HEADER, issue_token, owner_of
from apps.defects.models import Defect
from apps.defects.tests.helpers import catalogue, routine_payload
from apps.inspections.models import Result
from apps.inspections.tests.helpers import build_world, start

pytestmark = pytest.mark.django_db
OWNER = "HTTP_" + HEADER.upper().replace("-", "_")


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def cat(db):
    return catalogue()


@pytest.fixture
def inspector(world):
    return world.inspector


@pytest.fixture
def supervisor(world):
    return world.users[Role.PRODUCTION_SUPERVISOR]


def put(api, ref, world, key, token=None, value=10.0, version=0):
    headers = {"HTTP_IDEMPOTENCY_KEY": key}
    if token is not None:
        headers[OWNER] = token
    body = {"unit": 1, "characteristicId": str(world.variable.pk), "expectedVersion": version, "value": value}
    return api.put(f"/api/v1/inspections/{ref}/results", body, format="json", **headers)


def post_defect(api, world, cat, key, token=None):
    headers = {"HTTP_IDEMPOTENCY_KEY": key}
    if token is not None:
        headers[OWNER] = token
    return api.post("/api/v1/defects", routine_payload(world, cat), format="json", **headers)


def refusals():
    return list(AuditEvent.objects.filter(action="QUEUE_OWNER_MISMATCH"))


class TestToken:
    def test_token_names_its_user_and_cannot_be_edited(self, inspector, supervisor):
        token = issue_token(inspector)
        assert owner_of(token) == str(inspector.pk)
        assert owner_of(token[:-2] + ("AA" if not token.endswith("AA") else "BB")) is None
        assert owner_of(issue_token(supervisor)) == str(supervisor.pk)

    def test_token_signed_for_another_purpose_is_refused(self, inspector):
        from django.core import signing

        forged = signing.dumps({"u": str(inspector.pk)}, salt="something-else", compress=True)
        assert owner_of(forged) is None


class TestReplay:
    def test_owner_replays_once(self, api_as, world, inspector):
        api = api_as(inspector)
        ref = start(api, world)
        token = issue_token(inspector)
        first = put(api, ref, world, "op-1", token)
        again = put(api, ref, world, "op-1", token)  # network retry of the same operation
        assert first.status_code == again.status_code == 200 and again["Idempotent-Replayed"] == "true"
        row = Result.objects.get(characteristic=world.variable, unit__number=1)
        assert row.recorded_by == inspector
        assert IdempotencyRecord.objects.filter(key="op-1").count() == 1

    def test_other_users_session_with_owner_token_is_refused_before_any_write(
        self, api_as, world, inspector, supervisor
    ):
        ref = start(api_as(inspector), world)
        res = put(api_as(supervisor), ref, world, "op-2", issue_token(inspector))
        assert res.status_code == 409 and res.json()["code"] == "queue_owner_mismatch"
        assert not Result.objects.filter(characteristic=world.variable).exists()
        assert not IdempotencyRecord.objects.filter(key="op-2").exists()
        [event] = refusals()
        assert event.actor == supervisor and event.site_id is None  # administrators only (decision 20)
        assert event.new_values["reason"] == "other_user" and event.new_values["claimedOwner"] == str(inspector.pk)

    def test_edited_or_forged_token_is_refused(self, api_as, world, inspector, supervisor):
        ref = start(api_as(inspector), world)
        res = put(api_as(supervisor), ref, world, "op-3", "not-a-signed-token")
        assert res.status_code == 409 and res.json()["code"] == "queue_owner_invalid"
        assert not Result.objects.exists() and refusals()[0].new_values["reason"] == "invalid_token"

    def test_key_committed_by_owner_cannot_take_effect_again_under_another_user(
        self, api_as, world, cat, inspector, supervisor
    ):
        """Network cut after the owner's commit: a later replay by anyone else, even with the header removed,
        has no second effect."""
        owner_api = api_as(inspector)
        assert post_defect(owner_api, world, cat, "op-4", issue_token(inspector)).status_code == 201
        other = api_as(supervisor)
        res = post_defect(other, world, cat, "op-4")  # header stripped
        assert res.status_code == 409 and res.json()["code"] == "queue_owner_mismatch"
        res = post_defect(other, world, cat, "op-4", issue_token(supervisor))  # header replaced by own token
        assert res.status_code == 409
        assert Defect.objects.count() == 1 and Defect.objects.get().reported_by == inspector
        assert [e.new_values["reason"] for e in refusals()] == ["key_used_by_other_user"] * 2

    def test_owner_can_still_replay_after_a_refused_attempt(self, api_as, world, inspector, supervisor):
        ref = start(api_as(inspector), world)
        token = issue_token(inspector)
        assert put(api_as(supervisor), ref, world, "op-5", token).status_code == 409
        assert put(api_as(inspector), ref, world, "op-5", token).status_code == 200
        assert Result.objects.get(characteristic=world.variable).recorded_by == inspector

    def test_request_without_a_session_writes_nothing(self, world, inspector, api_as):
        """A replay sent with no session at all (cookie gone): 401, no write."""
        from rest_framework.test import APIClient

        ref = start(api_as(inspector), world)
        res = put(APIClient(), ref, world, "op-6", issue_token(inspector))
        assert res.status_code == 401
        assert not Result.objects.exists() and not IdempotencyRecord.objects.filter(key="op-6").exists()

    def test_live_requests_without_header_are_unchanged(self, api_as, world, inspector):
        api = api_as(inspector)
        ref = start(api, world)
        assert put(api, ref, world, "live-1").status_code == 200
        assert put(api, ref, world, "live-1").status_code == 200  # same user, same key: replayed
        assert refusals() == []

    def test_defect_reporter_is_the_owner(self, api_as, world, cat, inspector):
        res = post_defect(api_as(inspector), world, cat, "op-7", issue_token(inspector))
        assert res.status_code == 201 and Defect.objects.get().reported_by == inspector


class TestSignOutDuringReplay:
    """Stage 6.2.1: a replay and the owner's logout reach the server at about the same time, with the same
    session cookie. The session is checked once, when a request starts. So the accepted behaviour is exact:

    - a request that started before the logout was authenticated as its owner and commits once, as the owner;
    - a request that starts after the logout carries a dead session: 401, nothing written;
    - either way a resend of the same operation has no second effect.

    A request never runs under another user's identity: its cookie names one session, and the owner check
    (decision 30) still applies to it."""

    @staticmethod
    def same_session(client):
        from rest_framework.test import APIClient

        twin = APIClient(HTTP_ACCEPT_LANGUAGE="fr")
        twin.cookies = client.cookies  # a second tab of the same browser: the same session cookie
        return twin

    def test_logout_while_request_is_being_processed_commits_once_as_owner(self, api_as, world, inspector, monkeypatch):
        from apps.inspections import services

        api = api_as(inspector)
        ref = start(api, world)
        token = issue_token(inspector)
        tab = self.same_session(api)
        original = services.save_result

        def logout_mid_request(*args, **kwargs):
            assert tab.post("/api/v1/auth/logout").status_code == 204  # the session ends now
            return original(*args, **kwargs)

        monkeypatch.setattr(services, "save_result", logout_mid_request)
        api.raise_request_exception = False  # as in production: the response the client really gets
        res = put(api, ref, world, "op-so-1", token)
        monkeypatch.setattr(services, "save_result", original)
        # the write committed before the session ended; the answer says the session ended, not "bad request"
        assert res.status_code == 401 and res.json()["code"] == "session_ended"
        assert res.cookies["sessionid"].value == ""  # the dead session is not recreated
        assert Result.objects.get(characteristic=world.variable).recorded_by == inspector
        assert IdempotencyRecord.objects.get(key="op-so-1").user == inspector
        assert put(api, ref, world, "op-so-1", token).status_code == 401  # same cookie, session gone
        assert Result.objects.count() == 1

    def test_request_starting_after_logout_writes_nothing(self, api_as, world, inspector):
        api = api_as(inspector)
        ref = start(api, world)
        token = issue_token(inspector)
        assert self.same_session(api).post("/api/v1/auth/logout").status_code == 204
        res = put(api, ref, world, "op-so-2", token)  # the request still carries the old cookie
        assert res.status_code == 401
        assert not Result.objects.exists() and not IdempotencyRecord.objects.filter(key="op-so-2").exists()

    def test_other_pages_keep_djangos_behaviour(self, api_as, world, inspector):
        from django.contrib.sessions.exceptions import SessionInterrupted
        from django.http import HttpResponse
        from django.test import RequestFactory

        from apps.core.middleware import SessionMiddleware

        for path, expected in (("/admin/", SessionInterrupted), ("/api/v1/auth/me", None)):
            api = api_as(inspector)
            request = RequestFactory().get(path)
            request.COOKIES["sessionid"] = api.cookies["sessionid"].value
            mw = SessionMiddleware(lambda r: HttpResponse())
            mw.process_request(request)
            request.session["touched"] = True  # loaded and changed, as on every request here
            assert self.same_session(api).post("/api/v1/auth/logout").status_code == 204  # meanwhile: logout
            if expected:
                with pytest.raises(expected):
                    mw.process_response(request, HttpResponse())
            else:
                assert mw.process_response(request, HttpResponse()).status_code == 401

    def test_resend_after_signing_in_again_has_no_second_effect(self, api_as, world, inspector, monkeypatch):
        """The response of the committed request was lost in the sign-out; the owner signs in again and the queue
        resends the same operation: answered from the idempotency record."""
        from apps.inspections import services

        api = api_as(inspector)
        ref = start(api, world)
        token = issue_token(inspector)
        tab = self.same_session(api)
        original = services.save_result

        def logout_mid_request(*args, **kwargs):
            tab.post("/api/v1/auth/logout")
            return original(*args, **kwargs)

        monkeypatch.setattr(services, "save_result", logout_mid_request)
        assert put(api, ref, world, "op-so-3", token).status_code == 401  # committed, but the answer is lost
        monkeypatch.setattr(services, "save_result", original)
        again = api_as(inspector)  # signed in again
        res = put(again, ref, world, "op-so-3", token)
        assert res.status_code == 200 and res["Idempotent-Replayed"] == "true"
        assert Result.objects.count() == 1 and IdempotencyRecord.objects.filter(key="op-so-3").count() == 1
