"""Automatic every-lot tasks (decision 6) and the schedule list."""

from datetime import timedelta

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.accounts.roles import Role
from apps.core.models import Setting
from apps.inspections import tasks
from apps.inspections.models import InspectionTask
from apps.lots.services import change_status
from tests.factories import make_lot

from .helpers import build_world, fill, start


def set_delay(minutes):
    Setting.objects.update_or_create(key="inspections.task_due_delay_minutes", defaults={"value": minutes})


@pytest.fixture
def world(site, users):
    return build_world(site, users, lot_status="IN_PRODUCTION")


class TestGeneration:
    def test_nothing_without_a_due_delay(self, world, django_capture_on_commit_callbacks):
        set_delay(None)
        with django_capture_on_commit_callbacks(execute=True):
            change_status(world.lot, "AWAITING")
        assert InspectionTask.objects.count() == 0
        call_command("generate_inspection_tasks")
        assert InspectionTask.objects.count() == 0

    def test_lot_completion_creates_one_task(self, world, django_capture_on_commit_callbacks):
        set_delay(90)
        before = timezone.now()
        with django_capture_on_commit_callbacks(execute=True):
            change_status(world.lot, "AWAITING")
        task = InspectionTask.objects.get()
        assert task.reference.startswith("TSK-") and task.stage == "FINAL" and task.status == "PENDING"
        assert task.lot == world.lot and task.plan_version == world.version and task.priority == "NORMAL"
        assert before + timedelta(minutes=90) <= task.due_at <= timezone.now() + timedelta(minutes=90)
        assert task.shift == world.shift

    def test_idempotent_and_existing_tasks_unchanged(self, world, django_capture_on_commit_callbacks):
        set_delay(60)
        with django_capture_on_commit_callbacks(execute=True):
            change_status(world.lot, "AWAITING")
        task = InspectionTask.objects.get()
        set_delay(5)
        call_command("generate_inspection_tasks")
        call_command("generate_inspection_tasks")
        assert InspectionTask.objects.count() == 1
        again = InspectionTask.objects.get()
        assert again.due_at == task.due_at and again.version == task.version

    def test_command_backfills(self, world):
        set_delay(30)
        change_status(world.lot, "AWAITING")  # handlers not run (no commit in this test)
        assert InspectionTask.objects.count() == 0
        call_command("generate_inspection_tasks")
        assert InspectionTask.objects.count() == 1

    def test_incoming_plans_only_for_supplier_lots(self, world):
        set_delay(30)
        world.plan.stage = "INCOMING"
        world.plan.save()
        change_status(world.lot, "AWAITING")
        assert tasks.generate_for_lot(world.lot.__class__.objects.get(pk=world.lot.pk)) == []

    def test_plan_approval_backfills_awaiting_lots(self, site, users, world, django_capture_on_commit_callbacks):
        from .helpers import approved_version

        set_delay(30)
        change_status(world.lot, "AWAITING")
        with django_capture_on_commit_callbacks(execute=True):
            approved_version(world.plan, author=users[Role.QUALITY_MANAGER], approver=users[Role.ADMINISTRATOR])
        assert InspectionTask.objects.get().plan_version.number == 2

    def test_failing_handler_does_not_break_the_change(self, world, django_capture_on_commit_callbacks, monkeypatch):
        set_delay(30)

        def boom(*a, **k):
            raise RuntimeError("down")

        monkeypatch.setattr(tasks, "generate_for_lot", boom)
        with django_capture_on_commit_callbacks(execute=True):
            change_status(world.lot, "AWAITING")
        world.lot.refresh_from_db()
        assert world.lot.status == "AWAITING"


def make_task(site, lot, version, *, ref, due, status="PENDING", priority="NORMAL", assignee=None, stage="FINAL"):
    return InspectionTask.objects.create(
        reference=ref,
        site=site,
        lot=lot,
        stage=stage,
        plan_version=version,
        trigger_type="EVERY_LOT",
        trigger_key=f"test:{ref}",
        due_at=due,
        status=status,
        priority=priority,
        assignee=assignee,
    )


class TestScheduleApi:
    @pytest.fixture
    def rows(self, site, world):
        now = timezone.now()
        lot2 = make_lot(site, code="LOT-B", status="AWAITING", work_order=world.work_order)
        lot3 = make_lot(site, code="LOT-C", status="AWAITING", work_order=world.work_order)
        lot4 = make_lot(site, code="LOT-D", status="AWAITING", work_order=world.work_order)
        return [
            make_task(
                site, world.lot, world.version, ref="TSK-2026-0001", due=now + timedelta(hours=2), priority="HIGH"
            ),
            make_task(site, lot2, world.version, ref="TSK-2026-0002", due=now - timedelta(hours=1)),  # overdue
            make_task(
                site,
                lot3,
                world.version,
                ref="TSK-2026-0003",
                due=now + timedelta(hours=1),
                assignee=world.inspector,
                status="ASSIGNED",
                priority="LOW",
            ),
            make_task(site, lot4, world.version, ref="TSK-2026-0004", due=now, status="CANCELLED"),
        ]

    def test_list_and_counts(self, api_as, world, rows):
        body = api_as(world.inspector).get("/api/v1/inspection-tasks", {"status": "all", "line": "all"}).json()
        assert body["count"] == 3 and body["page"] == 1 and body["pageSize"] == 10
        assert [t["id"] for t in body["results"]] == ["TSK-2026-0002", "TSK-2026-0003", "TSK-2026-0001"]
        assert body["counts"] == {"PENDING": 1, "ASSIGNED": 1, "IN_PROGRESS": 0, "OVERDUE": 1, "COMPLETED": 0, "ALL": 3}
        first = body["results"][0]
        assert first["status"] == "OVERDUE" and first["lotCode"] == "LOT-B" and first["workOrder"] == "WO-2026-3318"
        assert first["line"] == {"id": str(world.line.pk), "name": "Ligne 1"}

    def test_filters(self, api_as, world, rows):
        api = api_as(world.inspector)
        get = lambda **p: [t["id"] for t in api.get("/api/v1/inspection-tasks", p).json()["results"]]  # noqa: E731
        assert get(status="OVERDUE") == ["TSK-2026-0002"]
        assert get(priority="HIGH") == ["TSK-2026-0001"]
        assert get(mine="true") == ["TSK-2026-0003"]
        assert get(q="lot-c") == ["TSK-2026-0003"]
        assert get(line=str(world.line.pk)) == ["TSK-2026-0002", "TSK-2026-0003", "TSK-2026-0001"]
        assert get(ordering="priority")[0] == "TSK-2026-0001"
        assert get(ordering="-dueAt")[0] == "TSK-2026-0001"
        assert api.get("/api/v1/inspection-tasks", {"line": "L1"}).status_code == 400

    def test_cancelled_is_hidden(self, api_as, world, rows):
        assert api_as(world.inspector).get("/api/v1/inspection-tasks/TSK-2026-0004").status_code == 404

    def test_detail(self, api_as, world, rows):
        body = api_as(world.inspector).get("/api/v1/inspection-tasks/TSK-2026-0003").json()
        assert body["assignee"]["name"] == world.inspector.full_name and body["status"] == "ASSIGNED"
        assert body["shift"] == {"id": "", "name": ""}  # no shift recorded on this task

    def test_task_completes_with_signature(self, api_as, world, rows):
        change_status(world.lot, "AWAITING")
        api = api_as(world.inspector)
        ref = start(api, world, taskId="TSK-2026-0001")
        fill(api, ref, world, units=2)
        version = api.get(f"/api/v1/inspections/{ref}").json()["version"]
        api.post(
            f"/api/v1/inspections/{ref}/sign",
            {"decision": "ACCEPTED", "pin": "2468", "expectedVersion": version},
            format="json",
        )
        counts = api.get("/api/v1/inspection-tasks").json()["counts"]
        assert counts["COMPLETED"] == 1

    def test_task_mismatch(self, api_as, world, rows):
        change_status(world.lot, "AWAITING")
        res = api_as(world.inspector).post(
            "/api/v1/inspections",
            {**_payload(world), "taskId": "TSK-2026-0002"},  # task of another lot
            format="json",
        )
        assert res.status_code == 409 and res.json()["code"] == "task_mismatch"


def _payload(w):
    from .helpers import create_payload

    return create_payload(w)
