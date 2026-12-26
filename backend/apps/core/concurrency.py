"""Optimistic concurrency: If-Match: "<version>" or expectedVersion in the body."""

from apps.core.errors import ApiError, VersionConflict, VersionRequired


def expected_version(request) -> int:
    header = request.headers.get("If-Match", "").strip()
    raw = header.removeprefix("W/").strip('"') if header else None
    if raw in (None, "") and hasattr(request, "data") and hasattr(request.data, "get"):
        raw = request.data.get("expected_version")
    if raw in (None, ""):
        raise VersionRequired()
    try:
        return int(raw)
    except (TypeError, ValueError):
        raise ApiError("The version must be a whole number.", code="invalid_version") from None


def assert_version(instance, expected: int) -> None:
    """Call on a row read with select_for_update(); raises 409 version_conflict on mismatch."""
    if instance.version != expected:
        raise VersionConflict(current_version=instance.version)
