"""/auth/me for every role and for multi-role users, against src/features/auth/types.ts SessionUser
(exact copy, line endings aside, in frontend_types/auth.ts). The frontend takes its rights from `allowedActions`
(decision 24), so this is the contract that decides what each role sees."""

import re
from pathlib import Path

import pytest

from apps.accounts.permissions import MATRIX, NOT_YET_AVAILABLE
from apps.accounts.roles import Role
from tests.contract.frontend import FRONTEND, content, require_frontend
from tests.contract.ts_interfaces import check, parse_interfaces
from tests.factories import make_user

pytestmark = pytest.mark.django_db

HERE = Path(__file__).parent / "frontend_types"
INTERFACES = parse_interfaces(
    "".join((HERE / n).read_text(encoding="utf-8") for n in ("api.ts", "domain.ts", "auth.ts"))
)
R = Role

# What each role may do in F2, F4, F5, F6 and F9, as the frontend asks for it (frontend Action names).
UI_ACTIONS = {
    "dashboard.view", "inspection.view", "inspection.execute", "inspection.sign", "lot.view", "lot.release",
    "defect.view", "defect.report", "defect.triage", "defect.export",
    "ncr.view", "ncr.open", "ncr.contain", "ncr.disposition", "masterdata.manage",
}  # fmt: skip
EXPECTED = {
    R.ADMINISTRATOR: {"dashboard.view", "defect.export", "masterdata.manage"},
    R.QUALITY_MANAGER: UI_ACTIONS,
    R.QUALITY_INSPECTOR: {"dashboard.view", "inspection.view", "inspection.execute", "inspection.sign", "lot.view",
                          "defect.view", "defect.report", "ncr.view", "ncr.open", "ncr.contain"},
    R.PRODUCTION_SUPERVISOR: {"dashboard.view", "inspection.view", "inspection.execute", "lot.view", "defect.view",
                              "defect.report", "defect.export", "ncr.view", "ncr.open", "ncr.contain"},
    R.ACTION_OWNER: {"dashboard.view"},  # own dashboard data (spec §5.2 "Own"); no defect view
    R.AUDITOR: {"dashboard.view", "inspection.view", "lot.view", "defect.view", "defect.export", "ncr.view"},
}  # fmt: skip


def me(api_as, user):
    res = api_as(user).get("/api/v1/auth/me")
    assert res.status_code == 200
    body = res.json()
    errors = check(body, ("ref", "SessionUser", []), INTERFACES)
    assert errors == [], "\n".join(errors)
    return body


def test_copy_matches_frontend():
    live = FRONTEND / "src/features/auth/types.ts"
    require_frontend(live)
    assert content(HERE / "auth.ts") == content(live)


def test_frontend_action_names_exist_in_the_backend_matrix():
    src = FRONTEND / "src/lib/permissions/permissions.ts"
    require_frontend(src)
    block = re.search(r"export type Action =(.*?);", src.read_text(encoding="utf-8"), re.S).group(1)
    names = set(re.findall(r"'([a-z.]+)'", block))
    assert names == UI_ACTIONS
    assert names <= set(MATRIX) - NOT_YET_AVAILABLE


@pytest.mark.parametrize("role", list(Role))
def test_each_role_gets_its_rights(api_as, site, role):
    body = me(api_as, make_user("U-1", role, sites=[site]))
    assert body["role"] == role.value and body["roles"] == [role.value]
    assert set(body["allowedActions"]) & UI_ACTIONS == EXPECTED[role]
    assert "inspection.override" not in body["allowedActions"] or role == R.QUALITY_MANAGER


def test_multi_role_user_gets_the_union(api_as, site):
    body = me(api_as, make_user("U-2", R.AUDITOR, R.PRODUCTION_SUPERVISOR, sites=[site]))
    assert body["roles"] == sorted([R.AUDITOR.value, R.PRODUCTION_SUPERVISOR.value])
    assert set(body["allowedActions"]) & UI_ACTIONS == EXPECTED[R.AUDITOR] | EXPECTED[R.PRODUCTION_SUPERVISOR]
    assert "inspection.execute" in body["allowedActions"]  # from the supervisor role, not the displayed one


def test_action_owner_with_another_role_gets_that_roles_views(api_as, site):
    body = me(api_as, make_user("U-3", R.ACTION_OWNER, R.QUALITY_INSPECTOR, sites=[site]))
    assert body["role"] == R.QUALITY_INSPECTOR.value  # displayed role order (interpretation, Phase 2)
    assert "defect.view" in body["allowedActions"] and "inspection.sign" in body["allowedActions"]


# -- fallback matrices in the frontend (Stage 6.1.1) ---------------------------------------------------------
ROW = re.compile(r"'([a-z]+\.[a-z]+)':\s*\[([^\]]*)\]")


def ts_matrix(relative: str) -> dict[str, set[str]]:
    src = FRONTEND / relative
    require_frontend(src)
    rows = ROW.findall(src.read_text(encoding="utf-8"))
    assert rows, f"no matrix rows found in {relative}"
    return {action: set(re.findall(r"'([A-Z_]+)'", roles)) for action, roles in rows}


@pytest.mark.parametrize("relative", ["src/lib/permissions/permissions.ts", "src/mocks/permissions.ts"])
def test_frontend_fallback_matrices_equal_the_backend(relative):
    """The live frontend uses allowedActions; these tables are the mock-mode fallback and the mock server's
    rules. Any row they define must give exactly the backend's roles, so mock mode cannot drift."""
    table = ts_matrix(relative)
    for action, roles in table.items():
        assert action in MATRIX, f"{relative}: {action} is not a backend action"
        assert action not in NOT_YET_AVAILABLE, f"{relative}: {action} is not available yet (decision 7)"
        assert roles == {r.value for r in MATRIX[action]}, f"{relative}: {action}"
    assert UI_ACTIONS <= set(table), f"{relative} misses {sorted(UI_ACTIONS - set(table))}"
