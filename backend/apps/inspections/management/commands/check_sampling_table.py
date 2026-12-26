from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.core.settings_registry import get_setting
from apps.inspections import sampling


class Command(BaseCommand):
    help = "Check the active sampling table: checksum, structure, arrows, and whether this deployment may use it."

    def add_arguments(self, parser):
        parser.add_argument("--table", default=None, help="Table id (default: the sampling.active_table setting)")

    def handle(self, *args, table=None, **opts):
        table_id = table or get_setting("sampling.active_table")
        try:
            t = sampling.load_table(table_id)
        except sampling.SamplingError as exc:
            raise CommandError(str(exc.detail)) from exc
        problems = sampling.check_structure(t)
        self.stdout.write(f"Table      {t.id}")
        self.stdout.write(f"Standard   {t.standard}")
        self.stdout.write(f"Edition    {t.edition}")
        self.stdout.write(f"Reference  {t.table_reference}")
        self.stdout.write(f"Source     {t.source}")
        self.stdout.write(f"Verified   {t.verified}")
        self.stdout.write(f"Checksum   {t.checksum}")
        for note in t.notes:
            self.stdout.write(f"Note       {note}")
        allowed = sampling.table_permitted(t)
        self.stdout.write(
            f"Mode       {settings.CRUCIBLE_MODE}: {'may use this table' if allowed else 'REFUSES this table'}"
        )
        if problems:
            for p in problems:
                self.stderr.write(f"Problem    {p}")
            raise CommandError(f"{len(problems)} structural problem(s)")
        self.stdout.write("Structure  OK")
