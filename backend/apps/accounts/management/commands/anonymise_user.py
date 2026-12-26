from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User
from apps.accounts.services import anonymise_user


class Command(BaseCommand):
    help = (
        "Remove the personal data of a departed user (decision 51; architecture blueprint F18). "
        "Irreversible: name, e-mail, phone, badge, PIN, password, roles and sites are cleared and the work ID "
        "is replaced by a neutral token. Records that reference the user stay valid."
    )

    def add_arguments(self, parser):
        parser.add_argument("work_id")
        parser.add_argument("--yes", action="store_true", help="Confirm the irreversible change")

    def handle(self, *args, work_id, yes, **opts):
        user = User.objects.filter(work_id=work_id).first()
        if user is None:
            raise CommandError(f"No user with work ID {work_id!r}.")
        if not yes:
            raise CommandError("This cannot be undone. Repeat with --yes to confirm.")
        row = anonymise_user(user)
        self.stdout.write(f"User anonymised as {row.work_id} at {row.anonymised_at.isoformat()}.")
