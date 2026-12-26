from .base import *  # noqa: F403
from .base import DATABASES

CRUCIBLE_MODE = "test"
DEBUG = False
SECRET_KEY = "test-only-key"
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # fast in tests only
DATABASES["default"]["CONN_MAX_AGE"] = 0
MEDIA_ROOT = "/tmp/crucible-test-media"
LOGGING = {"version": 1, "disable_existing_loggers": False}
ALLOWED_HOSTS = ["testserver", "localhost"]
