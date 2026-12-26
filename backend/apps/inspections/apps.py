from django.apps import AppConfig


class InspectionsConfig(AppConfig):
    name = "apps.inspections"
    label = "inspections"
    verbose_name = "Inspections (F4)"

    def ready(self):
        from apps.inspections import checks, tasks  # noqa: F401 - checks registers itself

        tasks.connect()
