from .base import *  # noqa: F403
from .base import CSRF_TRUSTED_ORIGINS

DEBUG = True
CRUCIBLE_MODE = "dev"
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "[::1]"]
# The Vite dev server (decision 8) forwards /api and /accounts from port 5173.
CSRF_TRUSTED_ORIGINS = CSRF_TRUSTED_ORIGINS or ["http://localhost:5173", "http://127.0.0.1:5173"]
