"""Error contract expected by the frontend (lib/api/errors.ts): {detail, code, errors{field:[...]}}."""

from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler


class ApiFailure(Exception):
    """Raised by services; becomes a JSON error response with the given HTTP status."""

    def __init__(self, status_code: int, code: str, detail: str = "", **extra):
        super().__init__(detail or code)
        self.status_code = status_code
        self.body = {"code": code, "detail": detail or code, **extra}


def field_error(field: str, message: str) -> ApiFailure:
    return ApiFailure(400, "validation", message, errors={field: [message]})


def exception_handler(exc, context):
    if isinstance(exc, ApiFailure):
        return Response(exc.body, status=exc.status_code)
    if isinstance(exc, exceptions.NotAuthenticated | exceptions.AuthenticationFailed):
        return Response({"code": "unauthorised", "detail": "Session expired or missing."}, status=status.HTTP_401_UNAUTHORIZED)
    response = drf_handler(exc, context)
    if response is not None and isinstance(response.data, dict) and "code" not in response.data:
        response.data.setdefault("code", getattr(exc, "default_code", "error"))
    return response
