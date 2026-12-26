"""The role-to-action matrix: the only source of truth for rights (section 9).

Built from spec v1.2 §5.2. Rows that are not in the spec are marked with the decision that added them.
A user's rights are the union of their roles. Views check an action; selectors restrict every query to
the user's sites; services check record-level rules and return them as allowedActions.
"""

from rest_framework.permissions import BasePermission

from apps.accounts.roles import Role

A, QM, IN, SU, AO, AU = (
    Role.ADMINISTRATOR,
    Role.QUALITY_MANAGER,
    Role.QUALITY_INSPECTOR,
    Role.PRODUCTION_SUPERVISOR,
    Role.ACTION_OWNER,
    Role.AUDITOR,
)

MATRIX: dict[str, frozenset[str]] = {
    # spec "View dashboards and analysis": action owner = own data only (empty until F7)
    "dashboard.view": frozenset({A, QM, IN, SU, AO, AU}),
    # records behind "run inspections" plus the auditor's "browse records" (item 5)
    "inspection.view": frozenset({QM, IN, SU, AU}),
    "lot.view": frozenset({QM, IN, SU, AU}),
    "defect.view": frozenset({QM, IN, SU, AU}),
    # spec "Run inspections and log defects"
    "inspection.execute": frozenset({QM, IN, SU}),
    "defect.report": frozenset({QM, IN, SU}),
    # spec F4 "the inspector signs"; the quality manager too (decision 1)
    "inspection.sign": frozenset({QM, IN}),
    # deciding against the system's proposal (spec F4 "decide otherwise with a recorded reason"):
    # quality manager only, by your decision of 21 December 2026. Signing does not imply it.
    "inspection.override": frozenset({QM}),
    # not in the spec; quality manager only (decision 2)
    "defect.triage": frozenset({QM}),
    # spec "Open an NCR" - no NCR feature exists until F6 (decision 7), so nothing checks it yet
    "ncr.open": frozenset({QM, IN, SU}),
    # spec "Decide disposition and release a held lot"
    "lot.release": frozenset({QM}),
    # spec "Export reports and evidence": the defect-list export and linked evidence downloads (site-scoped)
    "defect.export": frozenset({A, QM, SU, AU}),
    # spec "Configure master data and defect catalogue"
    "masterdata.manage": frozenset({A, QM}),
    # spec "Create and edit inspection plans" / "Approve inspection plans (not the author)"
    "plan.edit": frozenset({A, QM}),
    "plan.approve": frozenset({A, QM}),
    # spec "Manage users, roles and sites" (and settings, §5.1)
    "users.manage": frozenset({A}),
    # spec "View the audit log"
    "audit.view": frozenset({A, QM, AU}),
}

# Spec §5.2 rows as printed, for the matrix test. Keys: spec capability -> (action, roles with "Yes").
SPEC_5_2 = {
    "Manage users, roles and sites": ("users.manage", {A}),
    "Configure master data and defect catalogue": ("masterdata.manage", {A, QM}),
    "Create and edit inspection plans": ("plan.edit", {A, QM}),
    "Approve inspection plans (not the author)": ("plan.approve", {A, QM}),
    "Run inspections and log defects": ("inspection.execute", {QM, IN, SU}),
    "Run inspections and log defects (defects)": ("defect.report", {QM, IN, SU}),
    "Open an NCR": ("ncr.open", {QM, IN, SU}),
    "Decide disposition and release a held lot": ("lot.release", {QM}),
    "View dashboards and analysis": ("dashboard.view", {A, QM, IN, SU, AO, AU}),
    "Export reports and evidence": ("defect.export", {A, QM, SU, AU}),
    "View the audit log": ("audit.view", {A, QM, AU}),
}


def roles_can(roles, action: str) -> bool:
    if action not in MATRIX:
        raise KeyError(f"Unknown action {action!r}")
    return bool(MATRIX[action] & set(roles))


def user_can(user, action: str) -> bool:
    if not user or not user.is_authenticated or not user.is_active:
        return False
    return roles_can(user.role_set, action)


# Actions whose feature is not built yet. They stay in the matrix (spec §5.2) but are not advertised to the
# frontend, so no client reads them as available (decision 7: no NCR until F6).
NOT_YET_AVAILABLE = frozenset({"ncr.open"})


def allowed_actions(user) -> list[str]:
    return sorted(a for a in MATRIX if a not in NOT_YET_AVAILABLE and user_can(user, a))


def HasAction(action: str):  # noqa: N802 - reads like a class in permission_classes
    if action not in MATRIX:
        raise KeyError(f"Unknown action {action!r}")

    class _HasAction(BasePermission):
        message = "Your role does not allow this action."
        code = "permission_denied"

        def has_permission(self, request, view):
            return user_can(request.user, action)

    _HasAction.__name__ = f"HasAction[{action}]"
    return _HasAction


def HasAnyAction(*actions: str):  # noqa: N802 - reads like a class in permission_classes
    """Allows the request when the user holds at least one of the actions (read-only shared data)."""
    unknown = [a for a in actions if a not in MATRIX]
    if not actions or unknown:
        raise KeyError(f"Unknown action(s) {unknown!r}")

    class _HasAnyAction(BasePermission):
        message = "Your role does not allow this action."
        code = "permission_denied"

        def has_permission(self, request, view):
            return any(user_can(request.user, a) for a in actions)

    _HasAnyAction.__name__ = f"HasAnyAction[{'|'.join(actions)}]"
    return _HasAnyAction


# --- Django admin ----------------------------------------------------------------------------
# Which matrix action opens which admin app. View-only apps refuse add/change/delete.
ADMIN_APP_ACTIONS = {
    "masterdata": "masterdata.manage",
    "lots": "masterdata.manage",  # lots and work orders are master data (F2)
    "plans": "plan.edit",
    "accounts": "users.manage",
    "core": "users.manage",  # settings: "manage users, sites, backups and settings" (§5.1)
    "audit": "audit.view",
}
VIEW_ONLY_APPS = {"audit"}
ADMIN_SITE_ACTIONS = frozenset(ADMIN_APP_ACTIONS.values())


def admin_module_allowed(user, app_label: str) -> bool:
    action = ADMIN_APP_ACTIONS.get(app_label)
    return bool(action) and user_can(user, action)


def admin_perm_allowed(user, perm: str) -> bool:
    app_label, _, codename = perm.partition(".")
    if not admin_module_allowed(user, app_label):
        return False
    if app_label in VIEW_ONLY_APPS:
        return codename.startswith("view_")
    return True
