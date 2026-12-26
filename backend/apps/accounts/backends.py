from django.contrib.auth.backends import BaseBackend

from apps.accounts.models import User


class WorkIdBackend(BaseBackend):
    """Login by work ID and password (spec F1). Locked or inactive accounts never authenticate."""

    def authenticate(self, request, username=None, password=None, work_id=None, **kwargs):
        work_id = (work_id or username or "").strip()
        if not work_id or not password:
            return None
        try:
            user = User.objects.get(work_id__iexact=work_id)
        except User.DoesNotExist:
            User().set_password(password)  # same work for unknown IDs (timing)
            return None
        if not user.is_active or user.login_locked():
            return None
        return user if user.check_password(password) else None

    def get_user(self, user_id):
        try:
            user = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return None
        return user if user.is_active else None
