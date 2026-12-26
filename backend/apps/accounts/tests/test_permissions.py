"""The role matrix against spec v1.2 §5.2, for each role (section 9)."""

import pytest

from apps.accounts.permissions import MATRIX, SPEC_5_2, HasAnyAction, admin_perm_allowed, roles_can, user_can
from apps.accounts.roles import Role
from tests.factories import make_user

R = Role


@pytest.mark.parametrize("capability", list(SPEC_5_2))
@pytest.mark.parametrize("role", list(Role))
def test_matrix_matches_spec_5_2(capability, role):
    action, spec_roles = SPEC_5_2[capability]
    assert roles_can({role}, action) is (role in spec_roles), f"{capability} / {role}"


def test_rows_not_in_the_spec_are_the_approved_decisions():
    assert MATRIX["inspection.sign"] == {R.QUALITY_MANAGER, R.QUALITY_INSPECTOR}  # decision 1
    assert MATRIX["defect.triage"] == {R.QUALITY_MANAGER}  # decision 2
    for action in ("inspection.view", "lot.view", "defect.view"):  # item 5: auditor browses records
        assert MATRIX[action] == {R.QUALITY_MANAGER, R.QUALITY_INSPECTOR, R.PRODUCTION_SUPERVISOR, R.AUDITOR}


def test_supervisor_records_but_cannot_sign():
    assert roles_can({R.PRODUCTION_SUPERVISOR}, "inspection.execute")
    assert not roles_can({R.PRODUCTION_SUPERVISOR}, "inspection.sign")


def test_defect_export_is_checked_on_its_own():
    """Spec §5.2 "Export reports and evidence" (chosen 20 Dec 2026): the export endpoint checks defect.export only,
    so the administrator exports without defect.view. The endpoint test is in apps/defects/tests."""
    exporters = {r for r in Role if roles_can({r}, "defect.export")}
    assert exporters == {R.ADMINISTRATOR, R.QUALITY_MANAGER, R.PRODUCTION_SUPERVISOR, R.AUDITOR}
    assert not roles_can({R.ADMINISTRATOR}, "defect.view")


def test_any_action_permission_rejects_unknown_actions():
    with pytest.raises(KeyError):
        HasAnyAction("defect.view", "nope.nothing")
    with pytest.raises(KeyError):
        HasAnyAction()


def test_unknown_action_is_an_error():
    with pytest.raises(KeyError):
        roles_can({R.QUALITY_MANAGER}, "nope.nothing")


@pytest.mark.django_db
class TestUsers:
    def test_rights_are_the_union_of_roles(self, site):
        user = make_user("U-1", R.AUDITOR, R.PRODUCTION_SUPERVISOR, sites=[site])
        assert user_can(user, "defect.report") and user_can(user, "audit.view")
        assert not user_can(user, "lot.release")

    def test_inactive_user_has_no_rights(self, qm):
        qm.is_active = False
        assert not user_can(qm, "lot.release")

    def test_admin_site_access(self, users):
        staff = {role for role, u in users.items() if u.is_staff}
        assert staff == {R.ADMINISTRATOR, R.QUALITY_MANAGER, R.AUDITOR}

    def test_admin_app_rights(self, users):
        qm, admin, auditor = users[R.QUALITY_MANAGER], users[R.ADMINISTRATOR], users[R.AUDITOR]
        assert admin_perm_allowed(qm, "plans.change_planversion")
        assert admin_perm_allowed(qm, "masterdata.add_site")
        assert not admin_perm_allowed(qm, "accounts.change_user")
        assert admin_perm_allowed(admin, "accounts.change_user")
        assert admin_perm_allowed(auditor, "audit.view_auditevent")
        assert not admin_perm_allowed(auditor, "audit.delete_auditevent")
        assert not admin_perm_allowed(auditor, "masterdata.view_site")
