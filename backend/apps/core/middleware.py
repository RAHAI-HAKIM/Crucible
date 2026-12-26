"""Request ID: taken from X-Request-ID when the client sends a safe value, otherwise generated.

Returned on every response and attached to every log line and audit event of the request.
"""

import logging
import re
import uuid
from contextvars import ContextVar

from django.conf import settings
from django.contrib.sessions.exceptions import SessionInterrupted
from django.contrib.sessions.middleware import SessionMiddleware as DjangoSessionMiddleware
from django.http import JsonResponse

_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)
_SAFE = re.compile(r"^[A-Za-z0-9._:-]{8,64}$")


def current_request_id() -> str | None:
    return _request_id.get()


class RequestIdMiddleware:
    header = "HTTP_X_REQUEST_ID"

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        incoming = request.META.get(self.header, "")
        rid = incoming if _SAFE.match(incoming) else uuid.uuid4().hex
        request.request_id = rid
        token = _request_id.set(rid)
        try:
            response = self.get_response(request)
        finally:
            _request_id.reset(token)
        response["X-Request-ID"] = rid
        return response


class RequestIdLogFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = current_request_id() or "-"
        return True


class SessionMiddleware(DjangoSessionMiddleware):
    """Django's session middleware, with one API-only difference (Stage 6.2.1).

    When the session is deleted while a request is being processed (a logout from another tab of the same browser),
    Django answers that request with a plain HTML 400, after the view may already have committed its write. An API
    client then cannot tell what happened, and the offline queue would mark a saved operation as failed. For
    `/api/` paths the answer is a JSON 401 `session_ended` instead: the session is not recreated and no data is
    returned, like any request without a session, and the queue keeps the item for its owner. Its resend after
    signing in again, with the same idempotency key, is answered from the stored result, so there is no second
    effect. Other paths keep Django's behaviour."""

    def process_response(self, request, response):
        try:
            return super().process_response(request, response)
        except SessionInterrupted:
            if not request.path.startswith("/api/"):
                raise
            ended = JsonResponse(
                {
                    "code": "session_ended",
                    "detail": "The session ended while this request was processed. Sign in again and resend it "
                    "with the same Idempotency-Key to get its result.",
                },
                status=401,
            )
            ended.delete_cookie(
                settings.SESSION_COOKIE_NAME,
                path=settings.SESSION_COOKIE_PATH,
                domain=settings.SESSION_COOKIE_DOMAIN,
                samesite=settings.SESSION_COOKIE_SAMESITE,
            )
            return ended
