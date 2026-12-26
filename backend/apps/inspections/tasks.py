"""Automatic inspection tasks (decision 6, clarified 16.2).

Rule: every lot that becomes complete (status AWAITING) gets one task per stage that has an active plan
with an approved EVERY_LOT version for the lot's product and site. Incoming plans apply to supplier lots,
in-process and final plans to work-order lots (interpretation, docs/decisions.md).

The due time is the trigger time plus `inspections.task_due_delay_minutes`. That setting has no default:
while it is empty, no task is created at all (no hidden delay is invented).

Generation is idempotent: `trigger_key` is unique and rows are inserted with ON CONFLICT DO NOTHING, so
the after-commit event handlers and the `generate_inspection_tasks` command can both run any number of
times; an existing task is never changed.
"""

import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.core import events
from apps.core.references import next_reference
from apps.core.settings_registry import get_setting
from apps.inspections.models import InspectionTask, TriggerType
from apps.lots.models import Lot, LotStatus
from apps.masterdata.models import shifts_at
from apps.plans.models import Frequency, VersionStatus

logger = logging.getLogger("crucible.tasks")


def due_delay() -> timedelta | None:
    minutes = get_setting("inspections.task_due_delay_minutes")
    if minutes is None or minutes == "":
        return None
    return timedelta(minutes=int(minutes))


def trigger_key(lot, stage: str) -> str:
    return f"EVERY_LOT:{lot.pk}:{stage}"


def _stages_for(lot) -> list[str]:
    from apps.inspections.services import applicable_stages

    return applicable_stages(lot)


def _shift_at(site_id, moment):
    shifts = shifts_at(site_id, moment)
    return shifts[0] if shifts else None


def _approved_every_lot_versions(lot):
    from apps.plans.models import PlanVersion

    return (
        PlanVersion.objects.filter(
            status=VersionStatus.APPROVED,
            frequency=Frequency.EVERY_LOT,
            plan__active=True,
            plan__site_id=lot.site_id,
            plan__product_id=lot.product_id,
            plan__stage__in=_stages_for(lot),
        )
        .select_related("plan")
        .order_by("plan__stage")
    )


def generate_for_lot(lot: Lot, *, now=None) -> list[InspectionTask]:
    """Create the missing tasks of one lot. Returns the tasks created by this call."""
    delay = due_delay()
    if delay is None or lot.status != LotStatus.AWAITING:
        return []
    now = now or timezone.now()
    created = []
    for version in _approved_every_lot_versions(lot):
        key = trigger_key(lot, version.plan.stage)
        if InspectionTask.objects.filter(trigger_key=key).exists():
            continue
        # one task per tracking operation (decision 47): a stage already inspected, or being inspected,
        # gets no task afterwards (e.g. the delay was configured after an ad-hoc inspection started)
        if lot.inspections.filter(stage=version.plan.stage).exclude(status="CANCELLED").exists():
            continue
        due = now + delay
        with transaction.atomic():
            task = InspectionTask(
                reference=next_reference("TSK"),
                site_id=lot.site_id,
                lot=lot,
                stage=version.plan.stage,
                plan_version=version,
                trigger_type=TriggerType.EVERY_LOT,
                trigger_key=key,
                due_at=due,
                shift=_shift_at(lot.site_id, due),
            )
            rows = InspectionTask.objects.bulk_create([task], ignore_conflicts=True)
        # with ignore_conflicts the row may or may not exist; re-read by key
        if rows and InspectionTask.objects.filter(trigger_key=key, reference=task.reference).exists():
            created.append(task)
    return created


def generate_all(*, now=None) -> int:
    count = 0
    for lot in Lot.objects.filter(status=LotStatus.AWAITING).iterator():
        try:
            count += len(generate_for_lot(lot, now=now))
        except Exception:  # noqa: BLE001 - one bad lot must not stop the others; logged with its id
            logger.exception("Task generation failed", extra={"lot": str(lot.pk)})
    return count


# --- after-commit event handlers -----------------------------------------------------------------


def on_lot_created(lot_id: str, status: str, **_):
    if status == LotStatus.AWAITING:
        generate_for_lot(Lot.objects.get(pk=lot_id))


def on_lot_status_changed(lot_id: str, to_status: str, **_):
    if to_status == LotStatus.AWAITING:
        generate_for_lot(Lot.objects.get(pk=lot_id))


def on_plan_version_approved(plan_id: str, **_):
    from apps.plans.models import InspectionPlan

    plan = InspectionPlan.objects.get(pk=plan_id)
    for lot in Lot.objects.filter(site_id=plan.site_id, product_id=plan.product_id, status=LotStatus.AWAITING):
        generate_for_lot(lot)


def connect():
    events.subscribe("lot.created", on_lot_created)
    events.subscribe("lot.status_changed", on_lot_status_changed)
    events.subscribe("plan.version_approved", on_plan_version_approved)
