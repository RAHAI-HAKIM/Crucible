"""Every configurable business value, its default and where it comes from.

Source tags: "spec" (value given by spec v1.2), "decision 14" (provisional default approved on
20 December 2026, subject to team review), "none" (no value exists; the team must set it).
The data migration core/0002 copies these defaults into the Setting table once; later changes are
made in the Django admin and are audited.
"""

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class SettingDef:
    default: Any
    source: str
    description: str


REGISTRY: dict[str, SettingDef] = {
    "auth.login_max_failures": SettingDef(5, "decision 14", "Failed logins before the account is locked"),
    "auth.login_lock_minutes": SettingDef(15, "decision 14", "Login lock duration"),
    "auth.pin_max_failures": SettingDef(3, "decision 14", "Wrong PINs before signing is locked"),
    "auth.pin_lock_minutes": SettingDef(15, "decision 14", "PIN lock duration"),
    "defects.recurrence_threshold": SettingDef(3, "spec F9", "Occurrences of a code at a station"),
    "defects.recurrence_window_days": SettingDef(30, "spec F9", "Window for the recurrence rule"),
    "defects.allow_future_detected_at": SettingDef(False, "decision 14", "Accept detection times in the future"),
    "uploads.max_photo_bytes": SettingDef(10 * 1024 * 1024, "decision 14", "Largest accepted photo"),
    "uploads.photo_types": SettingDef(["image/jpeg", "image/png", "image/webp"], "decision 14", "Photo types"),
    "uploads.orphan_purge_hours": SettingDef(24, "decision 14", "Age at which unlinked uploads are purged"),
    "inspections.task_due_delay_minutes": SettingDef(
        None, "none", "Delay from trigger to due time of automatic tasks. Empty: no automatic tasks"
    ),
    "analytics.insufficient_data_min_units": SettingDef(
        30, "decision 14", "Units below which a KPI is INSUFFICIENT_DATA"
    ),
    "analytics.pareto_reference_line": SettingDef(None, "decision 14", "Pareto reference line in %; empty: none"),
    "sampling.active_table": SettingDef(
        "interim-mil-std-105e-v1", "decision 4", "Sampling table used for new inspections"
    ),
}


def get_setting(key: str) -> Any:
    """Current value of a setting: the stored row, or the registry default when no row exists."""
    from apps.core.models import Setting

    if key not in REGISTRY:
        raise KeyError(f"Unknown setting {key!r}; add it to apps/core/settings_registry.py")
    row = Setting.objects.filter(key=key).only("value").first()
    return REGISTRY[key].default if row is None else row.value
