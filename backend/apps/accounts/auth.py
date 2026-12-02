from rest_framework.authentication import SessionAuthentication


class SessionAuth(SessionAuthentication):
    """Session cookie + CSRF. Answers 401 (not 403) when no session, so the frontend shows "session expired"."""

    def authenticate_header(self, request):
        return "Session"
