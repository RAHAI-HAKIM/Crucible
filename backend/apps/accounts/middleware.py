"""Forced password change (decision 51).

A signed-in user whose password was set by an administrator (`must_change_password`) can only reach the
password page, the login page, logout and the CSRF endpoint. API calls answer 401 `password_change_required`,
which the frontend already treats as "session expired": its dialog sends the user to /accounts/login/, which
forwards a signed-in user to /accounts/password/. Other pages (the admin) redirect there directly.
"""

from urllib.parse import urlencode

from django.http import JsonResponse
from django.shortcuts import redirect

ALLOWED_PREFIXES = (
    "/accounts/password/",
    "/accounts/login/",
    "/api/v1/auth/logout",
    "/api/v1/auth/csrf",
    "/static/",
    "/favicon",
)


class PasswordChangeRequiredMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        if (
            user is not None
            and user.is_authenticated
            and getattr(user, "must_change_password", False)
            and not request.path.startswith(ALLOWED_PREFIXES)
        ):
            if request.path.startswith("/api/"):
                return JsonResponse(
                    {
                        "code": "password_change_required",
                        "detail": "Choose a new password at /accounts/password/ before continuing.",
                    },
                    status=401,
                )
            return redirect(f"/accounts/password/?{urlencode({'next': request.get_full_path()})}")
        return self.get_response(request)
