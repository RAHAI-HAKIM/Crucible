"""Replacement candidate (25 Dec 2026): multi-stage lot life cycle (decision 48), one task per tracking
operation and the fresh-install schedule check (decision 47)."""

from decimal import Decimal

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.core.models import Setting
from apps.inspections import checks
from apps.inspections.models import InspectionTask
from apps.lots.models import Lot
from apps.plans.models import InspectionPlan
from tests.factories import iso_version_fields

from .helpers import PIN, approved_version, build_world, fill, start

pytestmark = pytest.mark.django_db

DELAY = "inspections.task_due_delay_minutes"


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def ins_api(api_as, world):
    return api_as(world.inspector)


def sign(api, ref, decision, version, pin=PIN):
    return api.post(
        f"/api/v1/inspections/{ref}/sign", {"decision": decision, "pin": pin, "expectedVersion": version}, format="json"
    )


def detail(api, ref):
    res = api.get(f"/api/v1/inspections/{ref}")
    assert res.status_code == 200, res.json()
    return res.json()


@pytest.fixture
def in_process(site, world):
    plan = InspectionPlan.objects.create(
        site=site, product=world.product, stage="IN_PROCESS", code="IP-DS20-INPR", name_fr="En cours"
    )
    return approved_version(
        plan, author=world.qm, approver=world.users[Role.ADMINISTRATOR], **iso_version_fields(aql=Decimal("6.5"))
    )


def _accept(api, world, stage, plan_code, version):
    ref = start(api, world, stage=stage, planId=plan_code)
    fill(api, ref, world, units=2, version=version)
    res = sign(api, ref, "ACCEPTED", detail(api, ref)["version"])
    assert res.status_code == 200, res.json()
    return ref, res.json()


class TestMultiStageLifeCycle:
    def test_lot_is_not_accepted_while_a_later_stage_remains(self, api_as, world, in_process):
        api = api_as(world.inspector)
        ref, body = _accept(api, world, "IN_PROCESS", "IP-DS20-INPR", in_process)
        assert body["outcome"] == "ACCEPTED" and body["lotStatus"] == "AWAITING" and body["lotHeld"] is False
        assert Lot.objects.get(pk=world.lot.pk).status == "AWAITING"
        ev = AuditEvent.objects.get(entity_ref=ref, action="STATUS_CHANGED")
        assert ev.new_values["remaining_stages"] == ["FINAL"]
        assert not AuditEvent.objects.filter(entity_ref=ref, action="LOT_ACCEPTED").exists()
        # the final stage then accepts the lot
        _, body = _accept(api, world, "FINAL", world.plan.code, world.version)
        assert body["lotStatus"] == "ACCEPTED"

    def test_stage_order_does_not_matter(self, api_as, world, in_process):
        api = api_as(world.inspector)
        _, body = _accept(api, world, "FINAL", world.plan.code, world.version)
        assert body["lotStatus"] == "AWAITING"  # the in-process plan is still owed
        _, body = _accept(api, world, "IN_PROCESS", "IP-DS20-INPR", in_process)
        assert body["lotStatus"] == "ACCEPTED"

    def test_single_stage_lot_is_accepted_at_once(self, ins_api, world):
        _, body = _accept(ins_api, world, "FINAL", world.plan.code, world.version)
        assert body["lotStatus"] == "ACCEPTED"

    def test_rejection_still_holds_at_any_stage(self, api_as, world, in_process):
        api = api_as(world.inspector)
        ref = start(api, world, stage="IN_PROCESS", planId="IP-DS20-INPR")
        fill(api, ref, world, units=2, fail_units=(1, 2), version=in_process)
        res = sign(api, ref, "REJECTED", detail(api, ref)["version"])
        assert res.json()["lotStatus"] == "HELD"

    def _reject_and_release(self, api, qm_api, world, stage, plan_code, version):
        ref = start(api, world, stage=stage, planId=plan_code)
        fill(api, ref, world, units=2, fail_units=(1, 2), version=version)
        assert sign(api, ref, "REJECTED", detail(api, ref)["version"]).json()["lotStatus"] == "HELD"
        lot = Lot.objects.get(pk=world.lot.pk)
        res = qm_api.post(
            f"/api/v1/lots/{lot.code}/release", {"reason": "concession", "expectedVersion": lot.version}, format="json"
        )
        assert res.status_code == 200, res.json()

    def test_released_rejection_does_not_block_the_last_stage(self, api_as, world, in_process):
        """Decision 54: a released rejection does not keep the lot AWAITING if the team proceeds to the next stage."""
        api = api_as(world.inspector)
        self._reject_and_release(api, api_as(world.qm), world, "IN_PROCESS", "IP-DS20-INPR", in_process)
        ref, body = _accept(api, world, "FINAL", world.plan.code, world.version)
        assert body["lotStatus"] == "ACCEPTED"
        assert AuditEvent.objects.filter(entity_ref=ref, action="LOT_ACCEPTED").exists()

    def test_released_final_rejection_still_owes_nothing_twice(self, api_as, world, in_process):
        api = api_as(world.inspector)
        self._reject_and_release(api, api_as(world.qm), world, "FINAL", world.plan.code, world.version)
        _, body = _accept(api, world, "IN_PROCESS", "IP-DS20-INPR", in_process)
        assert body["lotStatus"] == "ACCEPTED"


class TestReinspection:
    def test_rejected_stage_can_be_reinspected_after_release(self, api_as, world):
        from apps.inspections.models import Inspection

        api = api_as(world.inspector)
        qm_api = api_as(world.qm)
        ref1 = start(api, world, stage="FINAL", planId=world.plan.code)
        fill(api, ref1, world, units=2, fail_units=(1, 2), version=world.version)
        assert sign(api, ref1, "REJECTED", detail(api, ref1)["version"]).json()["lotStatus"] == "HELD"
        # Still refused while held
        assert api.get(f"/api/v1/lots/{world.lot.code}/eligibility", {"stage": "FINAL"}).json()["reason"] == "LOT_HELD"
        # Release by QM enables re-inspection at the same stage
        lot = Lot.objects.get(pk=world.lot.pk)
        res = qm_api.post(
            f"/api/v1/lots/{lot.code}/release", {"reason": "rework complete", "expectedVersion": lot.version}, format="json"
        )
        assert res.status_code == 200
        elig = api.get(f"/api/v1/lots/{world.lot.code}/eligibility", {"stage": "FINAL"}).json()
        assert elig["eligible"] is True
        # Second attempt starts cleanly with attempt=2 and leaves attempt=1 untouched
        ref2 = start(api, world, stage="FINAL", planId=world.plan.code)
        assert ref2 != ref1
        ins1 = Inspection.objects.get(reference=ref1)
        ins2 = Inspection.objects.get(reference=ref2)
        assert ins1.attempt == 1 and ins1.outcome == "REJECTED"
        assert ins2.attempt == 2 and ins2.task_id is None
        ev = AuditEvent.objects.get(entity_ref=ref2, action="INSPECTION_CREATED")
        assert "attempt 2" in ev.new_values["detail"]
        # Accepting the re-inspection accepts the lot; further attempts are refused as ALREADY_INSPECTED
        fill(api, ref2, world, units=2, version=world.version)
        accepted = sign(api, ref2, "ACCEPTED", detail(api, ref2)["version"])
        assert accepted.status_code == 200 and accepted.json()["lotStatus"] == "ACCEPTED"
        assert (
            api.get(f"/api/v1/lots/{world.lot.code}/eligibility", {"stage": "FINAL"}).json()["reason"]
            == "ALREADY_INSPECTED"
        )

    def test_reinspection_rejected_again_holds_the_lot(self, api_as, world):
        api = api_as(world.inspector)
        qm_api = api_as(world.qm)
        ref1 = start(api, world, stage="FINAL", planId=world.plan.code)
        fill(api, ref1, world, units=2, fail_units=(1, 2), version=world.version)
        assert sign(api, ref1, "REJECTED", detail(api, ref1)["version"]).json()["lotStatus"] == "HELD"
        lot = Lot.objects.get(pk=world.lot.pk)
        assert (
            qm_api.post(
                f"/api/v1/lots/{lot.code}/release", {"reason": "re-check", "expectedVersion": lot.version}, format="json"
            ).status_code
            == 200
        )
        ref2 = start(api, world, stage="FINAL", planId=world.plan.code)
        fill(api, ref2, world, units=2, fail_units=(1, 2), version=world.version)
        assert sign(api, ref2, "REJECTED", detail(api, ref2)["version"]).json()["lotStatus"] == "HELD"


class TestOneTaskPerTrackingOperation:
    def _task(self, world, site, key="EVERY_LOT:manual:FINAL"):
        from datetime import timedelta

        from django.utils import timezone

        return InspectionTask.objects.create(
            reference="TSK-2026-0101",
            site=site,
            lot=world.lot,
            stage="FINAL",
            plan_version=world.version,
            trigger_type="EVERY_LOT",
            trigger_key=key,
            due_at=timezone.now() + timedelta(hours=1),
        )

    def test_start_without_task_takes_over_the_open_task(self, ins_api, world, site):
        task = self._task(world, site)
        ref = start(ins_api, world)  # start page: no taskId
        task.refresh_from_db()
        assert task.status == "IN_PROGRESS" and task.inspection.reference == ref
        listing = ins_api.get("/api/v1/inspection-tasks").json()
        assert listing["count"] == 1 and listing["results"][0]["inspectionId"] == ref

    def test_no_task_for_an_operation_already_inspected(self, ins_api, world, django_capture_on_commit_callbacks):
        ref = start(ins_api, world)  # inspected before any delay was configured
        Setting.objects.update_or_create(key=DELAY, defaults={"value": 30})
        call_command("generate_inspection_tasks")
        assert not InspectionTask.objects.filter(lot=world.lot, stage="FINAL").exists()
        assert ref


class TestFreshInstallSchedule:
    def test_check_warns_while_the_delay_is_empty(self, db):
        Setting.objects.update_or_create(key=DELAY, defaults={"value": None})
        warnings = checks.task_schedule_configured()
        assert [w.id for w in warnings] == ["crucible.W001"]
        Setting.objects.update_or_create(key=DELAY, defaults={"value": 45})
        assert checks.task_schedule_configured() == []

    def test_configure_command_sets_audits_and_generates(self, world, capsys):
        Setting.objects.update_or_create(key=DELAY, defaults={"value": None})
        call_command("configure_task_schedule", "--due-delay-minutes", "120")
        assert Setting.objects.get(key=DELAY).value == 120
        assert AuditEvent.objects.filter(action="SETTING_CHANGED", entity_ref=DELAY).exists()
        assert InspectionTask.objects.filter(lot=world.lot, stage="FINAL").count() == 1
        call_command("configure_task_schedule", "--due-delay-minutes", "60")
        assert InspectionTask.objects.filter(lot=world.lot, stage="FINAL").count() == 1  # never duplicated

    def test_configure_command_refuses_nonsense(self, db):
        with pytest.raises(CommandError):
            call_command("configure_task_schedule", "--due-delay-minutes", "0")
