"""F3 plan rules: sampling and characteristic constraints, versioning and approval."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.core.errors import ApiError, Conflict
from apps.plans.models import Characteristic, PlanReview, PlanVersion
from apps.plans.services import (
    add_characteristic,
    approve_version,
    approved_version,
    create_version,
    reject_version,
    submit_version,
)
from tests.factories import PlanFactory, UnitFactory, iso_version_fields, make_user, severity

pytestmark = pytest.mark.django_db


def variable(**over):
    base = {
        "stable_key": "C-01",
        "code": "C-01",
        "position": 1,
        "kind": "VARIABLE",
        "name_fr": "Diamètre",
        "unit": UnitFactory(),
        "lsl": Decimal("19.8"),
        "usl": Decimal("20.2"),
        "decimals": 2,
        "severity": severity("MAJOR"),
    }
    base.update(over)
    return base


@pytest.fixture
def plan(site):
    return PlanFactory(site=site)


@pytest.fixture
def submitted(plan, qm):
    version = create_version(plan, author=qm, **iso_version_fields())
    add_characteristic(version, actor=qm, **variable())
    return submit_version(version, actor=qm)


class TestSamplingRules:
    def test_iso_needs_level_and_preferred_aql(self, plan, qm):
        with pytest.raises(ValidationError) as exc:
            create_version(plan, author=qm, **iso_version_fields(inspection_level="", aql=None))
        assert set(exc.value.message_dict) == {"inspection_level", "aql"}
        with pytest.raises(ValidationError):
            create_version(plan, author=qm, **iso_version_fields(aql=Decimal("1.2")))

    def test_fixed_needs_size_and_ac_below_n(self, plan, qm):
        with pytest.raises(ValidationError):
            create_version(plan, author=qm, sampling_rule="FIXED")
        with pytest.raises(ValidationError):
            create_version(plan, author=qm, sampling_rule="FIXED", fixed_sample_size=5, fixed_acceptance_number=5)
        assert create_version(plan, author=qm, sampling_rule="FIXED", fixed_sample_size=5).number == 1

    def test_every_n_units_needs_n(self, plan, qm):
        with pytest.raises(ValidationError):
            create_version(plan, author=qm, **iso_version_fields(frequency="EVERY_N_UNITS"))

    def test_database_constraint_backs_the_iso_rule(self, plan, qm):
        with pytest.raises(IntegrityError), transaction.atomic():
            PlanVersion.objects.create(plan=plan, number=9, author=qm, sampling_rule="ISO_2859_1")

    def test_only_editors_create_versions(self, plan, inspector):
        with pytest.raises(ApiError):
            create_version(plan, author=inspector, **iso_version_fields())


class TestCharacteristics:
    @pytest.fixture
    def draft(self, plan, qm):
        return create_version(plan, author=qm, **iso_version_fields())

    def test_variable_needs_unit_and_a_limit(self, draft, qm):
        with pytest.raises(ValidationError):
            add_characteristic(draft, actor=qm, **variable(unit=None))
        with pytest.raises(ValidationError):
            add_characteristic(draft, actor=qm, **variable(lsl=None, usl=None))

    def test_one_sided_limit_is_allowed(self, draft, qm):
        add_characteristic(draft, actor=qm, **variable(lsl=None, usl=Decimal("0.1")))

    def test_lsl_below_usl(self, draft, qm):
        with pytest.raises(ValidationError):
            add_characteristic(draft, actor=qm, **variable(lsl=Decimal("2"), usl=Decimal("1")))

    def test_attribute_has_no_unit_or_limits(self, draft, qm):
        with pytest.raises(ValidationError):
            add_characteristic(draft, actor=qm, **variable(kind="ATTRIBUTE"))
        add_characteristic(
            draft, actor=qm, **variable(kind="ATTRIBUTE", unit=None, lsl=None, usl=None, criterion="No scratch")
        )

    def test_unique_code_per_version(self, draft, qm):
        """Adopted from the team backend (decision 50)."""
        add_characteristic(draft, actor=qm, **variable())
        with pytest.raises((ValidationError, IntegrityError)), transaction.atomic():
            add_characteristic(draft, actor=qm, **variable(stable_key="C-99", position=9))

    def test_unique_key_and_position(self, draft, qm):
        add_characteristic(draft, actor=qm, **variable())
        with pytest.raises(ValidationError):
            add_characteristic(draft, actor=qm, **variable(code="C-02"))


class TestApproval:
    def test_submit_needs_characteristics(self, plan, qm):
        version = create_version(plan, author=qm, **iso_version_fields())
        with pytest.raises(ValidationError):
            submit_version(version, actor=qm)

    def test_second_user_approves(self, submitted, administrator):
        version = approve_version(submitted, approver=administrator)
        assert version.status == "APPROVED" and version.approved_by_id == administrator.id
        assert approved_version(submitted.plan) == version

    def test_author_with_the_right_may_approve_own_version_with_a_reason(self, submitted, qm, administrator):
        """Decision 49 (team leader, 25 Dec 2026): approval is role-based; the author may review their own
        work if the role permits it, even when another approver exists. It supersedes the earlier
        "second user when one exists" interpretation. A recorded reason is still required."""
        with pytest.raises(ValidationError):
            approve_version(submitted, approver=qm)
        version = approve_version(submitted, approver=qm, reason="Reviewed my own change; second QM absent")
        assert version.status == "APPROVED" and version.approved_by_id == qm.id
        review = PlanReview.objects.get(plan_version=version)
        assert review.outcome == "APPROVED" and review.self_review and review.reviewer == qm
        assert review.comment == "Reviewed my own change; second QM absent"
        ev = AuditEvent.objects.get(action="PLAN_VERSION_APPROVED", entity_id=str(version.pk))
        assert ev.new_values == {"self_review": True} and ev.reason == review.comment

    def test_second_user_review_is_recorded(self, submitted, administrator):
        version = approve_version(submitted, approver=administrator)
        review = PlanReview.objects.get(plan_version=version)
        assert not review.self_review and review.comment == "" and review.reviewer == administrator

    def test_return_to_draft_needs_a_comment_and_is_kept(self, submitted, qm, administrator):
        with pytest.raises(ValidationError):
            reject_version(submitted, reviewer=administrator, comment="  ")
        version = reject_version(submitted, reviewer=administrator, comment="Limits of C-01 are too wide")
        assert version.status == "DRAFT" and version.submitted_at is None and version.override_reason == ""
        submit_version(version, actor=qm)
        approve_version(version, approver=administrator)
        outcomes = list(PlanReview.objects.filter(plan_version=version).values_list("outcome", "comment"))
        assert outcomes == [("REJECTED", "Limits of C-01 are too wide"), ("APPROVED", "")]
        assert AuditEvent.objects.filter(action="PLAN_VERSION_REJECTED", reason="Limits of C-01 are too wide").exists()

    def test_only_reviewers_of_the_site_return_a_version(self, submitted, inspector, other_site):
        with pytest.raises(ApiError):
            reject_version(submitted, reviewer=inspector, comment="no")
        outsider = make_user("OUT-QM2", Role.QUALITY_MANAGER, sites=[other_site])
        with pytest.raises(ApiError):
            reject_version(submitted, reviewer=outsider, comment="no")

    def test_review_history_is_append_only(self, submitted, administrator):
        approve_version(submitted, approver=administrator)
        review = PlanReview.objects.get()
        review.comment = "edited"
        with pytest.raises(ValueError):
            review.save()
        with pytest.raises(ValueError):
            review.delete()

    def test_reviews_need_comments_in_the_database(self, submitted, administrator):
        from django.utils import timezone

        with pytest.raises(IntegrityError), transaction.atomic():
            PlanReview.objects.create(
                plan_version=submitted, reviewer=administrator, outcome="REJECTED", reviewed_at=timezone.now()
            )

    def test_single_approver_site_needs_a_recorded_reason(self, other_site):
        lone = make_user("LONE-QM", Role.QUALITY_MANAGER, sites=[other_site])
        plan = PlanFactory(site=other_site)
        version = create_version(plan, author=lone, **iso_version_fields())
        add_characteristic(version, actor=lone, **variable())
        submit_version(version, actor=lone)
        with pytest.raises(ValidationError):
            approve_version(version, approver=lone)
        version = approve_version(version, approver=lone, reason="Only authorised person at this plant")
        assert version.override_reason == "Only authorised person at this plant"

    def test_inspector_cannot_approve(self, submitted, inspector):
        with pytest.raises(ApiError):
            approve_version(submitted, approver=inspector)

    def test_approver_must_see_the_site(self, submitted, other_site):
        outsider = make_user("OUT-QM", Role.QUALITY_MANAGER, sites=[other_site])
        with pytest.raises(ApiError):
            approve_version(submitted, approver=outsider)

    def test_new_approval_retires_the_previous_version(self, submitted, qm, administrator):
        first = approve_version(submitted, approver=administrator)
        second = create_version(first.plan, author=qm, copy_from=first)
        assert second.number == 2 and second.characteristics.count() == 1
        submit_version(second, actor=qm)
        approve_version(second, approver=administrator)
        first.refresh_from_db()
        assert first.status == "RETIRED" and approved_version(first.plan).number == 2

    def test_approved_version_is_locked(self, submitted, qm, administrator):
        version = approve_version(submitted, approver=administrator)
        with pytest.raises(Conflict):
            add_characteristic(version, actor=qm, **variable(stable_key="C-09", position=9))
        with pytest.raises(Conflict):
            approve_version(version, approver=administrator)

    def test_one_approved_version_per_plan_in_the_database(self, submitted, administrator, qm):
        approve_version(submitted, approver=administrator)
        with pytest.raises(IntegrityError), transaction.atomic():
            PlanVersion.objects.create(
                plan=submitted.plan,
                number=5,
                author=qm,
                sampling_rule="FIXED",
                fixed_sample_size=3,
                status="APPROVED",
                approved_by=administrator,
                approved_at=submitted.created_at,
            )

    def test_one_active_plan_per_product_and_stage(self, plan):
        with pytest.raises(IntegrityError), transaction.atomic():
            PlanFactory(site=plan.site, product=plan.product, stage=plan.stage)

    def test_copy_keeps_stable_keys(self, submitted, qm, administrator):
        first = approve_version(submitted, approver=administrator)
        second = create_version(first.plan, author=qm, copy_from=first)
        keys = list(Characteristic.objects.filter(plan_version=second).values_list("stable_key", flat=True))
        assert keys == ["C-01"]
