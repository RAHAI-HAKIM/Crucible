from django.contrib.auth import login, logout, update_session_auth_hash
from django.shortcuts import redirect, render
from django.utils.decorators import method_decorator
from django.utils.http import url_has_allowed_host_and_scheme
from django.views import View
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.login_text import texts_for
from apps.accounts.serializers import SessionUserSerializer
from apps.accounts.services import attempt_login, change_own_password
from apps.audit.services import record_audit
from apps.core.errors import ApiError
from apps.core.scoping import user_site_ids


def _safe_next(request, candidate: str | None) -> str:
    """Only relative paths on this host; anything else goes to the frontend root."""
    if (
        candidate
        and candidate.startswith("/")
        and not candidate.startswith("//")
        and url_has_allowed_host_and_scheme(
            candidate, allowed_hosts={request.get_host()}, require_https=request.is_secure()
        )
    ):
        return candidate
    return "/"


@method_decorator([never_cache, csrf_protect, ensure_csrf_cookie], name="dispatch")
class LoginView(View):
    """Server-rendered login page at /accounts/login/ (the frontend redirects here, item 22)."""

    template_name = "accounts/login.html"

    def _render(self, request, *, error=None, work_id="", status_code=200):
        lang = (request.LANGUAGE_CODE or "fr")[:2]
        context = {
            "t": texts_for(lang),
            "lang": lang,
            "dir": "rtl" if lang == "ar" else "ltr",
            "error": error,
            "work_id": work_id,
            "next": _safe_next(request, request.POST.get("next") or request.GET.get("next")),
        }
        return render(request, self.template_name, context, status=status_code)

    def get(self, request):
        if request.user.is_authenticated:
            return _after_login(request, request.GET.get("next"))
        return self._render(request)

    def post(self, request):
        work_id = request.POST.get("work_id", "")
        result = attempt_login(request, work_id, request.POST.get("password", ""))
        if result.user is None:
            return self._render(request, error=result.error, work_id=work_id, status_code=200)
        login(request, result.user)
        return _after_login(request, request.POST.get("next"))


def _after_login(request, next_url):
    target = _safe_next(request, next_url)
    if request.user.must_change_password:
        from urllib.parse import urlencode

        return redirect(f"/accounts/password/?{urlencode({'next': target})}")
    return redirect(target)


@method_decorator([never_cache, csrf_protect, ensure_csrf_cookie], name="dispatch")
class PasswordChangeView(View):
    """Server-rendered password change at /accounts/password/ (decision 51). Required after an administrator
    set the password (must_change_password); also usable by any signed-in user."""

    template_name = "accounts/password_change.html"

    def _render(self, request, *, error=None, status_code=200):
        lang = (request.LANGUAGE_CODE or "fr")[:2]
        t = texts_for(lang)
        context = {
            "t": t,
            "lang": lang,
            "dir": "rtl" if lang == "ar" else "ltr",
            "error": t.get(error, error) if error else None,
            "next": _safe_next(request, request.POST.get("next") or request.GET.get("next")),
        }
        return render(request, self.template_name, context, status=status_code)

    def get(self, request):
        if not request.user.is_authenticated:
            return redirect("/accounts/login/")
        return self._render(request)

    def post(self, request):
        if not request.user.is_authenticated:
            return redirect("/accounts/login/")
        error = change_own_password(
            request.user,
            current=request.POST.get("current_password", ""),
            new=request.POST.get("new_password", ""),
            confirm=request.POST.get("confirm_password", ""),
        )
        if error:
            return self._render(request, error=error)
        update_session_auth_hash(request, request.user)
        return redirect(_safe_next(request, request.POST.get("next")))


class CsrfView(APIView):
    """Sets the csrftoken cookie for a client that has none yet."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={204: None})
    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response(status=status.HTTP_204_NO_CONTENT)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        user = request.user
        record_audit(actor=user, action="LOGOUT", entity=user, entity_ref=user.work_id)
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=SessionUserSerializer)
    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        user = request.user
        if not user_site_ids(user):
            raise ApiError("No site is assigned to this user. Ask an administrator.", code="no_site_assigned")
        if not user.role_set:
            raise ApiError("No role is assigned to this user. Ask an administrator.", code="no_role_assigned")
        return Response(SessionUserSerializer(user).data)
