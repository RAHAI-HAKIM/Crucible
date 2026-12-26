"""Error envelope, request ID, pagination envelope, idempotency and If-Match (section 7)."""

import pytest
from rest_framework.test import APIClient

from apps.core.models import IdempotencyRecord, ReferenceCounter
from apps.lots.services import hold_lot
from tests.factories import make_lot

pytestmark = [pytest.mark.django_db, pytest.mark.urls("tests.support_urls")]


class TestRequestId:
    def test_generated_when_absent(self, api):
        res = api.get("/api/v1/auth/me")
        assert len(res["X-Request-ID"]) == 32

    def test_safe_incoming_id_is_kept(self, api):
        res = api.get("/api/v1/auth/me", HTTP_X_REQUEST_ID="client-req-0001")
        assert res["X-Request-ID"] == "client-req-0001"

    def test_unsafe_incoming_id_is_replaced(self, api):
        res = api.get("/api/v1/auth/me", HTTP_X_REQUEST_ID="<script>alert(1)</script>")
        assert res["X-Request-ID"] != "<script>alert(1)</script>"


class TestErrorEnvelope:
    def test_anonymous_gets_401_not_403(self, api):
        res = api.get("/api/v1/auth/me")
        assert res.status_code == 401
        assert res.json() == {"code": "not_authenticated", "detail": res.json()["detail"]}
        assert "WWW-Authenticate" in res

    def test_unknown_api_path_is_json_404(self, api):
        res = api.get("/api/v1/does-not-exist")
        assert res.status_code == 404
        assert res.json()["code"] == "not_found"

    def test_validation_errors_are_codes_per_camel_case_field(self, api_as, qm):
        res = api_as(qm).post("/api/v1/test/ref", {"quantity": 0}, format="json")
        assert res.status_code == 400
        body = res.json()
        assert body["code"] == "validation_error"
        assert body["errors"] == {"label": ["required"], "quantity": ["min_value"]}

    def test_django_validation_error_from_a_service(self, api_as, qm):
        res = api_as(qm).get("/api/v1/test/django-validation")
        assert res.status_code == 400
        assert res.json()["errors"] == {"reason": ["required"]}

    def test_unexpected_error_is_500_envelope_with_request_id(self, qm):
        client = APIClient(raise_request_exception=False)
        client.force_login(qm)
        res = client.get("/api/v1/test/boom", HTTP_X_REQUEST_ID="trace-me-12345")
        assert res.status_code == 500
        assert res.json() == {
            "code": "server_error",
            "detail": "An unexpected error occurred.",
            "requestId": "trace-me-12345",
        }
        assert res["X-Request-ID"] == "trace-me-12345"

    def test_csrf_is_enforced_for_session_writes(self, qm):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(qm)
        res = client.post("/api/v1/auth/logout")
        assert res.status_code == 403
        assert res.json()["code"] == "csrf_failed"


class TestPaginationEnvelope:
    def test_frontend_list_shape(self, api_as, qm, site, other_site):
        res = api_as(qm).get("/api/v1/test/sites?pageSize=1&page=2")
        assert res.status_code == 200
        body = res.json()
        assert set(body) == {"count", "page", "pageSize", "results", "counts"}
        assert body["count"] == 2 and body["page"] == 2 and body["pageSize"] == 1
        assert body["results"][0]["nameFr"] == "Usine d’Oran"  # camelCase on the wire


class TestIdempotency:
    def post(self, client, key, body):
        return client.post("/api/v1/test/ref", body, format="json", HTTP_IDEMPOTENCY_KEY=key)

    def test_replay_returns_first_response_without_new_write(self, api_as, qm):
        client = api_as(qm)
        first = self.post(client, "k-1", {"label": "a", "quantity": 2})
        second = self.post(client, "k-1", {"label": "a", "quantity": 2})
        assert first.status_code == second.status_code == 201
        assert first.json() == second.json()
        assert second["Idempotent-Replayed"] == "true"
        assert ReferenceCounter.objects.get(prefix="TST").last_number == 1

    def test_same_key_other_body_is_409(self, api_as, qm):
        client = api_as(qm)
        self.post(client, "k-2", {"label": "a", "quantity": 2})
        res = self.post(client, "k-2", {"label": "b", "quantity": 2})
        assert res.status_code == 409
        assert res.json()["code"] == "idempotency_mismatch"

    def test_failed_request_is_not_stored(self, api_as, qm):
        client = api_as(qm)
        assert self.post(client, "k-3", {"quantity": 2}).status_code == 400
        assert not IdempotencyRecord.objects.filter(key="k-3").exists()
        assert self.post(client, "k-3", {"label": "a", "quantity": 2}).status_code == 201

    def test_key_used_by_another_user_is_refused(self, api, qm, inspector):
        """Stage 6.2: a key names one logical operation, so it has at most one committed effect, whoever sends it
        (until Stage 6.1.1 keys were per user and a second user's request wrote a second record)."""
        api.force_login(qm)
        assert self.post(api, "shared", {"label": "a", "quantity": 1}).status_code == 201
        api.force_login(inspector)
        res = self.post(api, "shared", {"label": "a", "quantity": 1})
        assert res.status_code == 409 and res.json()["code"] == "queue_owner_mismatch"
        assert ReferenceCounter.objects.get(prefix="TST").last_number == 1

    def test_without_key_every_request_writes(self, api_as, qm):
        client = api_as(qm)
        client.post("/api/v1/test/ref", {"label": "a", "quantity": 1}, format="json")
        client.post("/api/v1/test/ref", {"label": "a", "quantity": 1}, format="json")
        assert ReferenceCounter.objects.get(prefix="TST").last_number == 2


class TestIfMatch:
    @pytest.fixture
    def held(self, site, qm):
        lot = make_lot(site, code="LOT-HELD-1")
        return hold_lot(lot, trigger="MANUAL", actor=qm, reason="test")

    @pytest.mark.parametrize("header", ['"{v}"', 'W/"{v}"', "{v}"])
    def test_if_match_forms(self, api_as, qm, held, header):
        res = api_as(qm).post(
            f"/api/v1/test/lots/{held.code}/release",
            {"reason": "checked"},
            format="json",
            HTTP_IF_MATCH=header.format(v=held.version),
        )
        assert res.status_code == 200, res.json()
        assert res.json() == {"status": "RELEASED", "version": held.version + 1}

    def test_expected_version_in_body(self, api_as, qm, held):
        res = api_as(qm).post(
            f"/api/v1/test/lots/{held.code}/release", {"reason": "ok", "expectedVersion": held.version}, format="json"
        )
        assert res.status_code == 200

    def test_stale_version_is_409_with_current_version(self, api_as, qm, held):
        res = api_as(qm).post(
            f"/api/v1/test/lots/{held.code}/release",
            {"reason": "ok"},
            format="json",
            HTTP_IF_MATCH=f'"{held.version - 1}"',
        )
        assert res.status_code == 409
        assert res.json() == {
            "code": "version_conflict",
            "detail": res.json()["detail"],
            "currentVersion": held.version,
        }

    def test_missing_version_is_428(self, api_as, qm, held):
        res = api_as(qm).post(f"/api/v1/test/lots/{held.code}/release", {"reason": "ok"}, format="json")
        assert res.status_code == 428
        assert res.json()["code"] == "version_required"
