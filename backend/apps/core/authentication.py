from rest_framework import authentication


class SessionAuthentication(authentication.SessionAuthentication):
    """Session auth that answers 401 (not 403) when nobody is signed in.

    The frontend treats 401 as "session expired" and opens its sign-in dialog; 403 means
    "signed in but not allowed". DRF only uses 401 when an authenticate header exists.
    """

    def authenticate_header(self, request):
        return 'Session realm="crucible"'
