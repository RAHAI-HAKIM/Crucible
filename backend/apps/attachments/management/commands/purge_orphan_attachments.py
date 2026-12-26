from django.core.management.base import BaseCommand

from apps.attachments.services import purge_orphans


class Command(BaseCommand):
    help = "Delete uploads never linked to a record, older than uploads.orphan_purge_hours. Run it hourly (cron)."

    def handle(self, *args, **opts):
        self.stdout.write(f"{purge_orphans()} unlinked upload(s) purged.")
