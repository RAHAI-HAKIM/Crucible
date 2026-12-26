from django.db import models


class Role(models.TextChoices):
    ADMINISTRATOR = "ADMINISTRATOR", "Administrator"
    QUALITY_MANAGER = "QUALITY_MANAGER", "Quality manager"
    QUALITY_INSPECTOR = "QUALITY_INSPECTOR", "Quality inspector"
    PRODUCTION_SUPERVISOR = "PRODUCTION_SUPERVISOR", "Production supervisor"
    ACTION_OWNER = "ACTION_OWNER", "Action owner"
    AUDITOR = "AUDITOR", "Auditor"


# The frontend reads one `role`. A user with several roles is shown under the first of this order;
# permissions are always checked against all of the user's roles (item 3).
DISPLAY_ORDER = [
    Role.QUALITY_MANAGER,
    Role.QUALITY_INSPECTOR,
    Role.PRODUCTION_SUPERVISOR,
    Role.AUDITOR,
    Role.ADMINISTRATOR,
    Role.ACTION_OWNER,
]
