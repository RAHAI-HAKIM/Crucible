from django.db.models import Case, CharField, Q, Value, When
from django.http import Http404
from django.utils import timezone

from apps.core.scoping import scope_to_sites
from apps.inspections.models import Inspection, InspectionTask, TaskStatus


def inspections_for_user(user):
    qs = Inspection.objects.select_related(
        "site",
        "lot__product",
        "lot__work_order",
        "line",
        "station",
        "shift",
        "inspector",
        "signed_by",
        "task",
        "plan_version__plan",
        "plan_version__approved_by",
    )
    return scope_to_sites(qs, user)


def get_inspection_for_user(user, reference: str) -> Inspection:
    ins = inspections_for_user(user).filter(reference=reference).first()
    if ins is None:
        raise Http404
    return ins


def tasks_for_user(user, now=None):
    """Tasks of the user's sites, with the API status (OVERDUE computed). CANCELLED is never listed."""
    now = now or timezone.now()
    qs = InspectionTask.objects.exclude(status=TaskStatus.CANCELLED).select_related(
        "site",
        "lot__product",
        "lot__line",
        "lot__work_order__line",
        "assignee",
        "shift",
        "plan_version__plan__product",
        "inspection",
    )
    qs = qs.annotate(
        api_status=Case(
            When(Q(status__in=[TaskStatus.PENDING, TaskStatus.ASSIGNED]) & Q(due_at__lt=now), then=Value("OVERDUE")),
            default="status",
            output_field=CharField(),
        )
    )
    return scope_to_sites(qs, user)


def get_task_for_user(user, reference: str) -> InspectionTask:
    task = tasks_for_user(user).filter(reference=reference).first()
    if task is None:
        raise Http404
    return task
