"""One error envelope for the whole API: {code, detail, errors?, ...extra} + X-Request-ID.

`errors` maps a field to a list of short codes (required, invalid, max_length, ...), which the
frontend translates. Codes and field names never change with the language.
"""

import logging

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404, JsonResponse
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import set_rollback

logger = logging.getLogger("crucible.errors")


class ApiError(exceptions.APIException):
    """Base for business errors. `extra` keys are added to the body (camelCased on the wire)."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "error"
    default_detail = "The request could not be completed."

    def __init__(self, detail: str | None = None, code: str | None = None, **extra):
        super().__init__(detail or self.default_detail, code or self.default_code)
        self.error_code = code or self.default_code
        self.extra = extra


class Conflict(ApiError):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"
    default_detail = "The request conflicts with the current state of the record."


class VersionConflict(Conflict):
    default_code = "version_conflict"
    default_detail = "This record was changed by someone else. Reload it and try again."

    def __init__(self, current_version: int):
        super().__init__(current_version=current_version)


class VersionRequired(ApiError):
    status_code = status.HTTP_428_PRECONDITION_REQUIRED
    default_code = "version_required"
    default_detail = "Send the version you last saw, as If-Match or expectedVersion."


class IdempotencyMismatch(Conflict):
    default_code = "idempotency_mismatch"
    default_detail = "This Idempotency-Key was already used with a different request."


class QueueOwnerMismatch(Conflict):
    default_code = "queue_owner_mismatch"
    default_detail = "This operation was captured by another user. Only that user can send it."


class QueueOwnerInvalid(Conflict):
    default_code = "queue_owner_invalid"
    default_detail = "The owner of this queued operation cannot be verified."


class PinInvalid(ApiError):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    default_code = "pin_invalid"
    default_detail = "The PIN is not correct."

    def __init__(self, attempts_remaining: int):
        super().__init__(attempts_remaining=attempts_remaining, locked=False)


class PinLocked(ApiError):
    status_code = status.HTTP_423_LOCKED
    default_code = "pin_locked"
    default_detail = "Signing is locked after too many wrong PINs. Try again later."

    def __init__(self, locked_until=None):
        super().__init__(
            attempts_remaining=0, locked=True, locked_until=locked_until.isoformat() if locked_until else None
        )


class PinNotSet(ApiError):
    status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    default_code = "pin_not_set"
    default_detail = "No signing PIN has been set for this user. Ask an administrator."


def _codes(detail) -> object:
    """Turn DRF ErrorDetail structures into lists of codes."""
    if isinstance(detail, dict):
        return {key: _codes(value) for key, value in detail.items()}
    if isinstance(detail, list):
        flat = []
        for item in detail:
            value = _codes(item)
            if isinstance(value, list):
                flat.extend(value)
            elif isinstance(value, dict):
                return [_codes(i) for i in detail]
            else:
                flat.append(value)
        return flat
    return getattr(detail, "code", None) or str(detail)


def _django_validation_errors(exc: DjangoValidationError) -> dict:
    if hasattr(exc, "error_dict"):
        return {
            ("non_field_errors" if field == "__all__" else field): [e.code or "invalid" for e in errs]
            for field, errs in exc.error_dict.items()
        }
    return {"non_field_errors": [e.code or "invalid" for e in exc.error_list]}


def _body(code: str, detail: str, errors: dict | None = None, **extra) -> dict:
    body = {"code": code, "detail": str(detail)}
    if errors:
        body["errors"] = errors
    body.update(extra)
    return body


def exception_handler(exc, context):
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()
    elif isinstance(exc, DjangoValidationError):
        set_rollback()
        return Response(
            _body("validation_error", "Some fields are not valid.", _django_validation_errors(exc)),
            status=status.HTTP_400_BAD_REQUEST,
        )

    if isinstance(exc, ApiError):
        set_rollback()
        return Response(_body(exc.error_code, exc.detail, **exc.extra), status=exc.status_code)

    if isinstance(exc, exceptions.ValidationError):
        set_rollback()
        detail = exc.detail if isinstance(exc.detail, dict) else {"non_field_errors": exc.detail}
        return Response(
            _body("validation_error", "Some fields are not valid.", _codes(detail)),
            status=status.HTTP_400_BAD_REQUEST,
        )

    if isinstance(exc, exceptions.APIException):
        set_rollback()
        code = exc.get_codes() if not isinstance(exc.detail, dict | list) else "error"
        if isinstance(exc, exceptions.NotAuthenticated | exceptions.AuthenticationFailed):
            code = "not_authenticated"
        elif isinstance(exc, exceptions.PermissionDenied):
            code = "csrf_failed" if "CSRF" in str(exc.detail) else "permission_denied"
        headers = {}
        if getattr(exc, "auth_header", None):
            headers["WWW-Authenticate"] = exc.auth_header
        if getattr(exc, "wait", None):
            headers["Retry-After"] = str(int(exc.wait))
        return Response(_body(str(code), exc.detail), status=exc.status_code, headers=headers)

    return None  # unexpected: Django's handler500 answers with the envelope and the request ID


def _wants_json(request) -> bool:
    return request.path.startswith("/api/")


def not_found_view(request, exception=None):
    if _wants_json(request):
        return JsonResponse(_body("not_found", "Not found."), status=404)
    from django.views.defaults import page_not_found

    return page_not_found(request, exception)


def server_error_view(request):
    rid = getattr(request, "request_id", None)
    logger.error("Unhandled server error", extra={"path": request.path})
    if _wants_json(request):
        return JsonResponse(_body("server_error", "An unexpected error occurred.", requestId=rid), status=500)
    from django.views.defaults import server_error

    return server_error(request)
