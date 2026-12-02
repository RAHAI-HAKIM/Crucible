"""Role matrix (SRS §2.4), same action names as the frontend (lib/permissions). The server decides."""

from apps.core.errors import ApiFailure

from .models import Role

R = Role
MATRIX: dict[str, set[str]] = {
    "inspection.view": {R.QUALITY_MANAGER, R.QUALITY_INSPECTOR, R.PRODUCTION_SUPERVISOR, R.AUDITOR},
    "inspection.execute": {R.QUALITY_MANAGER, R.QUALITY_INSPECTOR, R.PRODUCTION_SUPERVISOR},
    "inspection.sign": {R.QUALITY_MANAGER, R.QUALITY_INSPECTOR},
    "inspection.handover": {R.QUALITY_MANAGER},
    "lot.view": {R.QUALITY_MANAGER, R.QUALITY_INSPECTOR, R.PRODUCTION_SUPERVISOR, R.AUDITOR},
    "lot.release": {R.QUALITY_MANAGER},
}


def can(user, action: str) -> bool:
    return bool(user and user.is_authenticated and user.role_codes & MATRIX[action])


def require(user, action: str) -> None:
    if not can(user, action):
        raise ApiFailure(403, "forbidden", "Not allowed for your role.")


def require_site(user, site_id) -> None:
    """Site scope (AUTH-06, SEC-04). Records of other sites are reported as not found."""
    if site_id not in user.site_ids:
        raise ApiFailure(404, "not_found", "Not found.")
