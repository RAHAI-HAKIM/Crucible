"""Where the contract tests find the real frontend, and what happens when it is missing (Stage 6.1.1).

CRUCIBLE_FRONTEND_DIR    frontend checkout (default /mnt/project-files/crucible/frontend).
CRUCIBLE_REQUIRE_FRONTEND=1  a missing frontend fails the comparison tests instead of skipping them; use it
                         wherever the frontend is present (release checks), so a wrong path cannot pass silently.
"""

import os
from pathlib import Path

import pytest

FRONTEND = Path(os.environ.get("CRUCIBLE_FRONTEND_DIR", "/mnt/project-files/crucible/frontend"))
REQUIRED = os.environ.get("CRUCIBLE_REQUIRE_FRONTEND", "") == "1"


def require_frontend(path: Path | None = None) -> Path:
    """Returns `path` (default: the frontend folder) when it exists; otherwise skips, or fails if required."""
    target = path or FRONTEND
    if not (target.is_dir() if path is None else target.exists()):
        message = f"frontend not found at {target} (CRUCIBLE_FRONTEND_DIR)"
        if REQUIRED:
            pytest.fail(message + " and CRUCIBLE_REQUIRE_FRONTEND=1", pytrace=False)
        pytest.skip(message)
    return target


def content(path: Path) -> bytes:
    """The file's bytes with CRLF read as LF. Git for Windows (core.autocrlf) checks text files out with CRLF, so the
    copies and the frontend can differ in line endings alone. Every other byte still counts in the comparison."""
    return path.read_bytes().replace(b"\r\n", b"\n")
