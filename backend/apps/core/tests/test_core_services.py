import logging

import pytest
from django.db import transaction

from apps.core import events
from apps.core.migrations import __path__ as _mig  # noqa: F401
from apps.core.models import Setting
from apps.core.references import next_reference
from apps.core.settings_registry import REGISTRY, get_setting

pytestmark = pytest.mark.django_db


class TestReferences:
    def test_sequential_per_prefix_and_year(self):
        assert next_reference("DEF", year=2026) == "DEF-2026-0001"
        assert next_reference("DEF", year=2026) == "DEF-2026-0002"
        assert next_reference("INS", year=2026) == "INS-2026-0001"
        assert next_reference("DEF", year=2027) == "DEF-2027-0001"


class TestSettings:
    def test_migration_defaults_match_registry(self):
        import importlib

        migration = importlib.import_module("apps.core.migrations.0002_setting_defaults")
        assert migration.DEFAULTS == {key: d.default for key, d in REGISTRY.items()}
        assert set(Setting.objects.values_list("key", flat=True)) == set(REGISTRY)

    def test_no_hidden_task_due_delay(self):
        """Decision 6 and 14: no default; automatic task generation stays off until the team sets it."""
        assert REGISTRY["inspections.task_due_delay_minutes"].default is None
        assert Setting.objects.get(key="inspections.task_due_delay_minutes").value is None
        assert get_setting("inspections.task_due_delay_minutes") is None

    def test_no_pareto_reference_line_by_default(self):
        assert get_setting("analytics.pareto_reference_line") is None

    def test_stored_value_wins(self):
        Setting.objects.filter(key="auth.pin_max_failures").update(value=5)
        assert get_setting("auth.pin_max_failures") == 5

    def test_unknown_key_is_an_error(self):
        with pytest.raises(KeyError):
            get_setting("nope.unknown")


class TestEvents:
    @pytest.fixture(autouse=True)
    def clean(self):
        saved = {k: list(v) for k, v in events._subscribers.items()}
        events._subscribers.clear()
        yield
        events._subscribers.clear()
        events._subscribers.update(saved)

    def test_runs_after_commit_only(self, django_capture_on_commit_callbacks):
        seen = []
        events.subscribe("lot.created", lambda **p: seen.append(p))
        with django_capture_on_commit_callbacks(execute=True) as callbacks:
            events.emit("lot.created", lot_id="1", status="AWAITING")
            assert seen == []  # not before the commit
        assert len(callbacks) == 1
        assert seen == [{"lot_id": "1", "status": "AWAITING"}]

    def test_not_run_on_rollback(self, django_capture_on_commit_callbacks):
        seen = []
        events.subscribe("lot.created", lambda **p: seen.append(p))
        with django_capture_on_commit_callbacks(execute=True):
            try:
                with transaction.atomic():
                    events.emit("lot.created", lot_id="1", status="AWAITING")
                    raise RuntimeError("rollback")
            except RuntimeError:
                pass
        assert seen == []

    def test_failing_subscriber_is_isolated_and_logged(self, django_capture_on_commit_callbacks, caplog, site):
        """16.3: a failing callback cannot undo the committed change, and other subscribers still run."""
        from apps.lots.models import Lot
        from tests.factories import make_lot

        seen = []

        def broken(**payload):
            raise ValueError("subscriber bug")

        events.subscribe("lot.created", broken)
        events.subscribe("lot.created", lambda **p: seen.append(p["lot_id"]))
        with caplog.at_level(logging.ERROR, logger="crucible.events"):
            with django_capture_on_commit_callbacks(execute=True):
                lot = make_lot(site, code="LOT-EV-1")
        assert Lot.objects.filter(pk=lot.pk).exists()
        assert seen == [str(lot.id)]
        assert "Event subscriber failed" in caplog.text

    def test_payload_must_be_json(self):
        with pytest.raises(TypeError):
            events.emit("lot.created", lot_id=object())

    def test_unknown_event_names_are_refused(self):
        with pytest.raises(ValueError):
            events.emit("lot.exploded")
        with pytest.raises(ValueError):
            events.subscribe("lot.exploded", print)
