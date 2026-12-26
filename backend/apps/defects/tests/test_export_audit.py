"""D6 (Stage 6.1.1, decision 25): the defect export writes one EXPORT audit event per site it covered, linked by a
shared export_id, each with only that site's row count, and visible in each site's audit log."""

import pytest
from django.test import Client
from django.urls import reverse

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.defects.models import Defect
from apps.inspections.tests.helpers import build_world
from apps.masterdata import models as md
from tests.factories import make_user

from .helpers import catalogue, report

LIST = reverse("admin:audit_auditevent_changelist")


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def cat(db):
    return catalogue()


@pytest.fixture
def two_sites(api_as, world, cat, other_site):
    """Two defects on site A (Oran) and one on site B (Alger)."""
    ins = api_as(world.inspector)
    for _ in range(2):
        assert report(ins, world, cat).status_code == 201
    copy = Defect.objects.order_by("reference").first()
    copy.pk = None
    copy.reference = "DEF-B-0001"
    copy.site = other_site
    copy.save()
    return world


def exports(user=None):
    qs = AuditEvent.objects.filter(action="EXPORT")
    return list(qs.filter(actor=user) if user else qs)


def audit_log(user) -> list[AuditEvent]:
    c = Client()
    c.force_login(user)
    res = c.get(LIST, {"action__exact": "EXPORT"})
    assert res.status_code == 200
    return list(res.context["cl"].queryset)


def test_single_site_export(api_as, two_sites, site):
    qm = two_sites.users[Role.QUALITY_MANAGER]
    body = api_as(qm).get("/api/v1/defects/export").json()
    assert body["content"].count("\n") == 3  # header + the two site-A defects
    [event] = exports(qm)
    assert event.site_id == site.pk and event.new_values["rows"] == 2
    assert event.entity_id == event.new_values["export_id"] and event.new_values["filters"] == {}


def test_multi_site_export_writes_one_event_per_site(api_as, two_sites, site, other_site):
    user = make_user("AU-AB", Role.AUDITOR, sites=[site, other_site])
    body = api_as(user).get("/api/v1/defects/export", {"severity": "MAJOR"}).json()
    assert body["content"].count("\n") == 4  # header + 2 + 1
    events = {e.site_id: e for e in exports(user)}
    assert set(events) == {site.pk, other_site.pk}
    assert events[site.pk].new_values["rows"] == 2 and events[other_site.pk].new_values["rows"] == 1
    assert len({e.new_values["export_id"] for e in events.values()}) == 1  # one export, one id
    assert all(e.new_values["filters"] == {"severity": "MAJOR"} for e in events.values())
    assert all(set(e.new_values) == {"export_id", "filters", "rows"} for e in events.values())


def test_site_with_no_rows_still_records_its_part(api_as, two_sites, site, other_site):
    """The export covered the site even when the filters matched nothing there."""
    Defect.objects.filter(site=other_site).update(severity=md.Severity.objects.get(code="MINOR"))
    user = make_user("AU-AB", Role.AUDITOR, sites=[site, other_site])
    api_as(user).get("/api/v1/defects/export", {"severity": "MAJOR"})
    assert {e.site_id: e.new_values["rows"] for e in exports(user)} == {site.pk: 2, other_site.pk: 0}


def test_administrator_export_is_audited_per_site(api_as, two_sites, site, other_site):
    admin = two_sites.users[Role.ADMINISTRATOR]
    admin.site_links.create(site=other_site)
    body = api_as(admin).get("/api/v1/defects/export").json()
    assert body["content"].count("\n") == 4
    assert {e.site_id: e.new_values["rows"] for e in exports(admin)} == {site.pk: 2, other_site.pk: 1}


def test_user_without_site_gets_one_siteless_event(api_as, db):
    admin = make_user("AD-0", Role.ADMINISTRATOR, sites=[])
    assert api_as(admin).get("/api/v1/defects/export").json()["content"].count("\n") == 1
    [event] = exports(admin)
    assert event.site_id is None and event.new_values["rows"] == 0


@pytest.mark.parametrize("role", [Role.QUALITY_MANAGER, Role.AUDITOR])
def test_each_site_sees_only_its_part(api_as, two_sites, site, other_site, role):
    exporter = make_user("AU-AB", Role.AUDITOR, sites=[site, other_site])
    api_as(exporter).get("/api/v1/defects/export")
    reader_a = make_user("R-A", role, sites=[site])
    reader_b = make_user("R-B", role, sites=[other_site])
    [seen_a] = audit_log(reader_a)
    [seen_b] = audit_log(reader_b)
    assert seen_a.site_id == site.pk and seen_a.new_values["rows"] == 2
    assert seen_b.site_id == other_site.pk and seen_b.new_values["rows"] == 1
    assert seen_a.new_values["export_id"] == seen_b.new_values["export_id"]


def test_administrator_audit_log_sees_every_part(api_as, two_sites, site, other_site):
    exporter = make_user("AU-AB", Role.AUDITOR, sites=[site, other_site])
    api_as(exporter).get("/api/v1/defects/export")
    assert {e.site_id for e in audit_log(two_sites.users[Role.ADMINISTRATOR])} == {site.pk, other_site.pk}


class _AuditFailure(Exception):
    pass


def test_failed_site_event_rolls_back_the_whole_export_audit(api_as, two_sites, site, other_site, monkeypatch):
    """Stage 6.2 C: the per-site events of one export are atomic. If one fails, none stays and no CSV is sent."""
    from apps.audit import services as audit_services
    from apps.defects import views

    real = audit_services.record_audit
    calls = []

    def failing(**kw):
        calls.append(kw["site"])
        if len(calls) == 2:
            raise _AuditFailure("audit store unavailable")
        return real(**kw)

    monkeypatch.setattr(views, "record_audit", failing)
    user = make_user("AU-AB", Role.AUDITOR, sites=[site, other_site])
    with pytest.raises(_AuditFailure):
        api_as(user).get("/api/v1/defects/export")
    assert len(calls) == 2  # the first event was written, then rolled back
    assert exports(user) == []


def test_successful_multi_site_export_commits_every_part(api_as, two_sites, site, other_site):
    user = make_user("AU-AB", Role.AUDITOR, sites=[site, other_site])
    assert api_as(user).get("/api/v1/defects/export").status_code == 200
    events = exports(user)
    assert len(events) == 2 and len({e.new_values["export_id"] for e in events}) == 1
