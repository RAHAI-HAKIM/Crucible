from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.audit.services import record_audit
from apps.core.models import Setting
from apps.inspections import tasks

KEY = "inspections.task_due_delay_minutes"


class Command(BaseCommand):
    help = (
        "Set the delay, in minutes, from a lot becoming complete to the due time of its automatic inspection "
        "tasks (inspections.task_due_delay_minutes; decisions 6, 14 and 47). The value is the plant's choice; "
        "Crucible has no default. Then creates the missing tasks of complete lots unless --no-generate."
    )

    def add_arguments(self, parser):
        parser.add_argument("--due-delay-minutes", type=int, required=True)
        parser.add_argument("--no-generate", action="store_true")

    def handle(self, *args, due_delay_minutes, no_generate, **opts):
        if due_delay_minutes < 1 or due_delay_minutes > 60 * 24 * 30:
            raise CommandError("The delay must be between 1 minute and 30 days (43200 minutes).")
        with transaction.atomic():
            row, _ = Setting.objects.select_for_update().get_or_create(key=KEY, defaults={"value": None})
            old = row.value
            row.value = due_delay_minutes
            row.save()
            record_audit(
                actor=None,
                action="SETTING_CHANGED",
                entity=row,
                entity_ref=KEY,
                old_values={"value": old},
                new_values={"value": due_delay_minutes, "via": "configure_task_schedule"},
            )
        self.stdout.write(f"{KEY} = {due_delay_minutes} (was {old!r}).")
        if not no_generate:
            self.stdout.write(f"{tasks.generate_all()} task(s) created.")
