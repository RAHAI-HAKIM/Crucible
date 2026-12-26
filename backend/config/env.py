"""Tiny environment reader: values come from the process environment, then from a local .env file."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv() -> None:
    path = BASE_DIR / ".env"
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


_load_dotenv()


def env(key: str, default: str | None = None) -> str | None:
    value = os.environ.get(key)
    return value if value not in (None, "") else default


def env_int(key: str, default: int) -> int:
    value = env(key)
    return int(value) if value is not None else default


def env_list(key: str, default: str = "") -> list[str]:
    return [v.strip() for v in (env(key, default) or "").split(",") if v.strip()]
