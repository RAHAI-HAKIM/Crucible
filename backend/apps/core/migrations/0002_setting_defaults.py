"""Copies the setting defaults of apps/core/settings_registry.py (frozen here) into the Setting table.

inspections.task_due_delay_minutes is stored as null on purpose: no default exists (decisions 6 and 14),
so automatic inspection tasks stay off until the team sets a value.
"""
from django.db import migrations

DEFAULTS = {
    "auth.login_max_failures": 5,
    "auth.login_lock_minutes": 15,
    "auth.pin_max_failures": 3,
    "auth.pin_lock_minutes": 15,
    "defects.recurrence_threshold": 3,
    "defects.recurrence_window_days": 30,
    "defects.allow_future_detected_at": False,
    "uploads.max_photo_bytes": 10 * 1024 * 1024,
    "uploads.photo_types": ["image/jpeg", "image/png", "image/webp"],
    "uploads.orphan_purge_hours": 24,
    "inspections.task_due_delay_minutes": None,
    "analytics.insufficient_data_min_units": 30,
    "analytics.pareto_reference_line": None,
    "sampling.active_table": "interim-mil-std-105e-v1",
}


def forwards(apps, schema_editor):
    Setting = apps.get_model("core", "Setting")
    for key, value in DEFAULTS.items():
        Setting.objects.get_or_create(key=key, defaults={"value": value})


def backwards(apps, schema_editor):
    apps.get_model("core", "Setting").objects.filter(key__in=DEFAULTS).delete()


class Migration(migrations.Migration):
    dependencies = [("core", "0001_initial")]
    operations = [migrations.RunPython(forwards, backwards)]
