"""Stage 6.2.2 verification of `apps.core.middleware.SessionMiddleware` (the Stage 6.2.1 `session_ended` answer).

A request whose session is deleted while it is processed (a logout from another tab) gets JSON 401
`session_ended` on `/api/` paths; everything else keeps Django's behaviour."""

import pytest
from django.contrib.sessions.exceptions import SessionInterrupted
from django.contrib.sessions.models import Session
from django.core.handlers.exception import response_for_exception
from django.http import HttpResponse, JsonResponse
from django.test import RequestFactory
from rest_framework.test import APIClient

from apps.core.middleware import SessionMiddleware
from apps.core.models import IdempotencyRecord
from apps.core.queue_owner import issue_token
from apps.inspections.models import Result
from apps.inspections.tests.helpers import build_world, start

from .test_queue_owner import put

pytestmark = pytest.mark.django_db


@pytest.fixture
def world(site, users):
    return build_world(site, users)


def twin(client):
    other = APIClient(HTTP_ACCEPT_LANGUAGE="fr")
    other.cookies = client.cookies  # another tab of the same browser
    return other


def sessions_of(user):
    return [s for s in Session.objects.all() if s.get_decoded().get("_auth_user_id") == str(user.pk)]


def cut_by_logout(api, monkeypatch, run):
    """Runs `run()` while a logout from another tab happens inside the view, as in production (no re-raise)."""
    from apps.inspections import services

    tab = twin(api)
    original = services.save_result

    def logout_mid_request(*args, **kwargs):
        assert tab.post("/api/v1/auth/logout").status_code == 204
        return original(*args, **kwargs)

    monkeypatch.setattr(services, "save_result", logout_mid_request)
    api.raise_request_exception = False
    try:
        return run()
    finally:
        monkeypatch.setattr(services, "save_result", original)
        api.raise_request_exception = True


class TestSessionEnded:
    def test_answer_is_json_401_with_no_operation_data(self, api_as, world, monkeypatch):
        api = api_as(world.inspector)
        ref = start(api, world)
        res = cut_by_logout(api, monkeypatch, lambda: put(api, ref, world, "v4-1", issue_token(world.inspector)))
        assert res.status_code == 401 and res["Content-Type"] == "application/json"
        body = res.json()
        assert set(body) == {"code", "detail"} and body["code"] == "session_ended"
        assert ref not in res.content.decode() and "10.0" not in res.content.decode()  # nothing of the write
        assert res["X-Request-ID"]  # outer middleware still applies

    def test_session_is_not_recreated_and_cookie_is_cleared(self, api_as, world, monkeypatch):
        api = api_as(world.inspector)
        ref = start(api, world)
        res = cut_by_logout(api, monkeypatch, lambda: put(api, ref, world, "v4-2", issue_token(world.inspector)))
        assert sessions_of(world.inspector) == []
        cookie = res.cookies["sessionid"]
        assert cookie.value == "" and cookie["max-age"] == 0 and cookie["path"] == "/"
        assert cookie["samesite"] == "Lax"
        assert api.get("/api/v1/auth/me").status_code == 401  # the browser holds no usable session

    def test_committed_operation_is_not_duplicated_on_retry(self, api_as, world, monkeypatch):
        api = api_as(world.inspector)
        ref = start(api, world)
        token = issue_token(world.inspector)
        assert cut_by_logout(api, monkeypatch, lambda: put(api, ref, world, "v4-3", token)).status_code == 401
        assert Result.objects.count() == 1  # it did commit
        again = api_as(world.inspector)
        for _ in range(2):
            res = put(again, ref, world, "v4-3", token)
            assert res.status_code == 200 and res["Idempotent-Replayed"] == "true"
        assert Result.objects.count() == 1 and IdempotencyRecord.objects.filter(key="v4-3").count() == 1

    def test_ordinary_request_without_logout_is_unchanged(self, api_as, world):
        api = api_as(world.inspector)
        ref = start(api, world)
        res = put(api, ref, world, "v4-4", issue_token(world.inspector))
        assert res.status_code == 200 and Result.objects.count() == 1
        assert res.cookies["sessionid"].value == api.cookies["sessionid"].value  # session kept and refreshed
        assert len(sessions_of(world.inspector)) == 1


class TestOnlyThatCaseIsConverted:
    def _cut_request(self, api, path):
        request = RequestFactory().get(path)
        request.COOKIES["sessionid"] = api.cookies["sessionid"].value
        mw = SessionMiddleware(lambda r: HttpResponse())
        mw.process_request(request)
        request.session["touched"] = True
        assert twin(api).post("/api/v1/auth/logout").status_code == 204
        return mw, request

    def test_non_api_paths_keep_djangos_400(self, api_as, world):
        mw, request = self._cut_request(api_as(world.inspector), "/admin/")
        with pytest.raises(SessionInterrupted) as exc:
            mw.process_response(request, HttpResponse("admin page"))
        assert response_for_exception(request, exc.value).status_code == 400  # Django's own answer

    def test_other_session_errors_are_not_converted(self, api_as, world, monkeypatch):
        api = api_as(world.inspector)
        request = RequestFactory().get("/api/v1/auth/me")
        request.COOKIES["sessionid"] = api.cookies["sessionid"].value
        mw = SessionMiddleware(lambda r: HttpResponse())
        mw.process_request(request)
        request.session["touched"] = True

        def broken_save(*a, **k):
            raise RuntimeError("database unavailable")

        monkeypatch.setattr(request.session, "save", broken_save)
        with pytest.raises(RuntimeError):
            mw.process_response(request, HttpResponse())

    def test_server_errors_are_not_converted(self, api_as, world):
        mw, request = self._cut_request(api_as(world.inspector), "/api/v1/auth/me")
        error = JsonResponse({"code": "server_error"}, status=500)
        assert mw.process_response(request, error) is error  # Django saves no session on a 5xx

    def test_api_request_with_live_session_is_passed_through(self, api_as, world):
        api = api_as(world.inspector)
        request = RequestFactory().get("/api/v1/auth/me")
        request.COOKIES["sessionid"] = api.cookies["sessionid"].value
        mw = SessionMiddleware(lambda r: HttpResponse())
        mw.process_request(request)
        request.session["touched"] = True
        original = HttpResponse("ok")
        assert mw.process_response(request, original) is original
