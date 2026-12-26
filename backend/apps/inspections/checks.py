"""Start-up checks for the inspection schedule (decision 47, fresh installation).

Decisions 6 and 14 give `inspections.task_due_delay_minutes` no default, because the delay is a plant's
business value. A fresh installation therefore has an empty inspection schedule until someone sets it.
This check makes that state visible on every `runserver`, `migrate` and `check` instead of leaving it
silent. It never sets a value itself.
"""

from django.core.checks import Warning, register
from django.db import DatabaseError


@register("crucible")
def task_schedule_configured(app_configs=None, **kwargs):
    try:
        from apps.inspections.tasks import due_delay

        configured = due_delay() is not None
    except DatabaseError:  # tables not migrated yet: nothing to report
        return []
    except (TypeError, ValueError):
        return [
            Warning(
                "inspections.task_due_delay_minutes is not a whole number; no inspection task is created.",
                hint="Run: python manage.py configure_task_schedule --due-delay-minutes <minutes>",
                id="crucible.W001",
            )
        ]
    if configured:
        return []
    return [
        Warning(
            "inspections.task_due_delay_minutes is empty, so no automatic inspection task is created and the "
            "inspection schedule stays empty (decisions 6, 14 and 47).",
            hint="Run: python manage.py configure_task_schedule --due-delay-minutes <minutes>",
            id="crucible.W001",
        )
    ]
