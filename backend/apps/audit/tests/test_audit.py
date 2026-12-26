"""The audit trail is append-only in the model and in the database (spec F13, §7.5)."""

import pytest
from django.db import DatabaseError, connection, transaction

from apps.audit.models import AppendOnlyError, AuditEvent
from apps.audit.services import record_audit

pytestmark = pytest.mark.django_db


@pytest.fixture
def event(qm):
    return record_audit(actor=qm, action="TEST", entity=qm, entity_ref=qm.work_id, new_values={"a": 1})


def test_event_records_actor_and_values(event, qm):
    assert event.actor_label == f"{qm.full_name} ({qm.work_id})"
    assert event.entity_type == "accounts.user" and event.entity_id == str(qm.id)
    assert event.new_values == {"a": 1}


def test_model_refuses_update_and_delete(event):
    event.reason = "changed"
    with pytest.raises(AppendOnlyError):
        event.save()
    with pytest.raises(AppendOnlyError):
        event.delete()
    with pytest.raises(AppendOnlyError):
        AuditEvent.objects.filter(pk=event.pk).update(reason="x")
    with pytest.raises(AppendOnlyError):
        AuditEvent.objects.filter(pk=event.pk).delete()


@pytest.mark.parametrize(
    "sql", ["UPDATE audit_auditevent SET reason = 'x' WHERE id = %s", "DELETE FROM audit_auditevent WHERE id = %s"]
)
def test_database_trigger_refuses_raw_sql(event, sql):
    with pytest.raises(DatabaseError, match="append-only"):
        with transaction.atomic(), connection.cursor() as cur:
            cur.execute(sql, [event.pk])
    assert AuditEvent.objects.filter(pk=event.pk, reason="").exists()
