"""Plan versioning and approval (spec F3).

Approval rules (decision 49, superseding the "second user when one exists" interpretation): a SUBMITTED
version is approved, or returned to draft with a comment, by a user whose role holds plan.approve on the
plan's site. The author may approve their own version when their role permits it, with a recorded reason.
Every review is kept in PlanReview. An approved version cannot be
edited; approving it retires the previously approved version of the same plan. A started inspection
stays pinned to the version it used (F4, Phase 3).
"""

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.permissions import MATRIX, user_can
from apps.audit.services import record_audit
from apps.core import events
from apps.core.errors import ApiError, Conflict
from apps.plans.models import Characteristic, InspectionPlan, PlanReview, PlanVersion, ReviewOutcome, VersionStatus


def _require(actor, action: str):
    if not user_can(actor, action):
        raise ApiError("Your role does not allow this action.", code="permission_denied")


def authorised_approvers(site) -> "list[User]":
    roles = MATRIX["plan.approve"]
    return list(User.objects.filter(is_active=True, role_links__role__in=roles, site_links__site=site).distinct())


def create_version(plan: InspectionPlan, *, author, copy_from: PlanVersion | None = None, **fields) -> PlanVersion:
    _require(author, "plan.edit")
    with transaction.atomic():
        InspectionPlan.objects.select_for_update().get(pk=plan.pk)
        number = (plan.versions.aggregate(m=Max("number"))["m"] or 0) + 1
        if copy_from is not None:
            base = {
                f: getattr(copy_from, f)
                for f in (
                    "sampling_rule",
                    "inspection_level",
                    "aql",
                    "fixed_sample_size",
                    "fixed_acceptance_number",
                    "frequency",
                    "frequency_value",
                )
            }
            base.update(fields)
            fields = base
        version = PlanVersion(plan=plan, number=number, author=author, **fields)
        version.full_clean()
        version.save()
        if copy_from is not None:
            for ch in copy_from.characteristics.all():
                ch.pk = ch.id = None
                ch._state.adding = True
                ch.version = 1
                ch.plan_version = version
                ch.save()
        record_audit(
            actor=author,
            action="PLAN_VERSION_CREATED",
            entity=version,
            entity_ref=f"{plan.code} v{number}",
            site=plan.site,
        )
    return version


def submit_version(version: PlanVersion, *, actor) -> PlanVersion:
    _require(actor, "plan.edit")
    with transaction.atomic():
        row = PlanVersion.objects.select_for_update().get(pk=version.pk)
        if row.status != VersionStatus.DRAFT:
            raise Conflict("Only a draft can be submitted.", code="invalid_plan_status", status=row.status)
        if not row.characteristics.exists():
            raise ValidationError(
                {"characteristics": ValidationError("Add at least one characteristic.", code="required")}
            )
        row.full_clean()
        row.status = VersionStatus.SUBMITTED
        row.submitted_at = timezone.now()
        row.save(update_fields=["status", "submitted_at"])
        record_audit(
            actor=actor,
            action="PLAN_VERSION_SUBMITTED",
            entity=row,
            entity_ref=f"{row.plan.code} v{row.number}",
            site=row.plan.site,
        )
    return row


def _check_reviewable(row: PlanVersion, reviewer) -> None:
    if row.status != VersionStatus.SUBMITTED:
        raise Conflict("Only a submitted version can be reviewed.", code="invalid_plan_status", status=row.status)
    if row.plan.site_id not in set(reviewer.site_links.values_list("site_id", flat=True)):
        raise ApiError("This plan belongs to a site you cannot see.", code="permission_denied")


def approve_version(version: PlanVersion, *, approver, reason: str = "") -> PlanVersion:
    """Role-based approval (decision 49, team leader 25 Dec 2026): any user whose role holds plan.approve
    on the plan's site may approve, including the version's author. Self-approval needs a recorded reason
    (spec F3 and section 5.2: the single-approver override is recorded), stored on the version, in the
    PlanReview row and in the audit event. Inspection signing is a separate right and is not affected."""
    _require(approver, "plan.approve")
    reason = (reason or "").strip()
    with transaction.atomic():
        row = PlanVersion.objects.select_for_update().select_related("plan__site").get(pk=version.pk)
        _check_reviewable(row, approver)
        self_review = row.author_id == approver.pk
        if self_review:
            if not reason:
                raise ValidationError(
                    {"reason": ValidationError("Approving your own version needs a recorded reason.", code="required")}
                )
            row.override_reason = reason
        previous = PlanVersion.objects.select_for_update().filter(plan=row.plan, status=VersionStatus.APPROVED)
        for old in previous:
            old.status = VersionStatus.RETIRED
            old.save(update_fields=["status"])
        now = timezone.now()
        row.status = VersionStatus.APPROVED
        row.approved_by = approver
        row.approved_at = now
        row.save(update_fields=["status", "approved_by", "approved_at", "override_reason"])
        PlanReview.objects.create(
            plan_version=row,
            reviewer=approver,
            outcome=ReviewOutcome.APPROVED,
            comment=reason,
            self_review=self_review,
            reviewed_at=now,
        )
        record_audit(
            actor=approver,
            action="PLAN_VERSION_APPROVED",
            entity=row,
            reason=row.override_reason,
            entity_ref=f"{row.plan.code} v{row.number}",
            site=row.plan.site,
            new_values={"self_review": self_review},
        )
        events.emit("plan.version_approved", plan_version_id=str(row.id), plan_id=str(row.plan_id))
    return row


def reject_version(version: PlanVersion, *, reviewer, comment: str) -> PlanVersion:
    """Return a submitted version to DRAFT with a required comment (decision 49; team life cycle
    "back to Draft (comment required)"). The review is kept in PlanReview and in the audit log."""
    _require(reviewer, "plan.approve")
    comment = (comment or "").strip()
    if not comment:
        raise ValidationError({"comment": ValidationError("Returning a version needs a comment.", code="required")})
    with transaction.atomic():
        row = PlanVersion.objects.select_for_update().select_related("plan__site").get(pk=version.pk)
        _check_reviewable(row, reviewer)
        now = timezone.now()
        row.status = VersionStatus.DRAFT
        row.submitted_at = None
        row.override_reason = ""  # the comment lives in PlanReview; a stale text must not become a later reason
        row.save(update_fields=["status", "submitted_at", "override_reason"])
        PlanReview.objects.create(
            plan_version=row,
            reviewer=reviewer,
            outcome=ReviewOutcome.REJECTED,
            comment=comment,
            self_review=row.author_id == reviewer.pk,
            reviewed_at=now,
        )
        record_audit(
            actor=reviewer,
            action="PLAN_VERSION_REJECTED",
            entity=row,
            reason=comment,
            entity_ref=f"{row.plan.code} v{row.number}",
            site=row.plan.site,
        )
    return row


def approved_version(plan: InspectionPlan) -> PlanVersion | None:
    return plan.versions.filter(status=VersionStatus.APPROVED).first()


def assert_editable(version: PlanVersion) -> None:
    if version.status != VersionStatus.DRAFT:
        raise Conflict("Only a draft version can be edited.", code="plan_version_locked", status=version.status)


def add_characteristic(version: PlanVersion, *, actor, **fields) -> Characteristic:
    _require(actor, "plan.edit")
    with transaction.atomic():
        row = PlanVersion.objects.select_for_update().get(pk=version.pk)
        assert_editable(row)
        ch = Characteristic(plan_version=row, **fields)
        ch.full_clean()
        ch.save()
    return ch
