from django.core.management.base import BaseCommand

from apps.inspections import tasks


class Command(BaseCommand):
    help = (
        "Create the missing every-lot inspection tasks of all complete (AWAITING) lots. Idempotent: existing "
        "tasks are never changed. Does nothing while inspections.task_due_delay_minutes is empty."
    )

    def handle(self, *args, **opts):
        if tasks.due_delay() is None:
            self.stdout.write("inspections.task_due_delay_minutes is not set: no task is created.")
            return
        created = tasks.generate_all()
        self.stdout.write(f"{created} task(s) created.")
