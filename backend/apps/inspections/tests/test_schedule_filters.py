"""Stage 6.2 B: read-only schedule filter options for every inspection viewer, the auditor included, without
the execution context (work orders, stations, stages) and without granting inspection.execute."""

import pytest

from apps.accounts.permissions import user_can
from apps.accounts.roles import Role
from apps.inspections.tests.helpers import build_world
from apps.masterdata import models as md
from tests.factories import make_user

pytestmark = pytest.mark.django_db
URL = "/api/v1/inspections/schedule-filters"


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.mark.parametrize(
    "role, code",
    [
        (Role.QUALITY_MANAGER, 200),
        (Role.QUALITY_INSPECTOR, 200),
        (Role.PRODUCTION_SUPERVISOR, 200),
        (Role.AUDITOR, 200),
        (Role.ADMINISTRATOR, 403),
        (Role.ACTION_OWNER, 403),
    ],
)
def test_rights(api_as, world, role, code):
    assert api_as(world.users[role]).get(URL).status_code == code


def test_auditor_gets_lines_and_shifts_only(api_as, world):
    auditor = world.users[Role.AUDITOR]
    body = api_as(auditor).get(URL).json()
    assert set(body) == {"lines", "shifts"}
    assert [x["id"] for x in body["lines"]] == [str(world.line.pk)]
    assert [x["id"] for x in body["shifts"]] == [str(world.shift.pk)]
    assert not user_can(auditor, "inspection.execute")


def test_same_options_as_start_context(api_as, world):
    api = api_as(world.inspector)
    body = api.get(URL).json()
    ctx = api.get("/api/v1/inspections/start-context").json()
    assert body == {"lines": ctx["lines"], "shifts": ctx["shifts"]}


def test_auditor_still_refused_start_context(api_as, world):
    assert api_as(world.users[Role.AUDITOR]).get("/api/v1/inspections/start-context").status_code == 403


def test_site_scoped(api_as, world, other_site):
    md.Line.objects.create(site=other_site, code="L-ALG", name_fr="Ligne Alger")
    stranger = make_user("AU-999", Role.AUDITOR, sites=[other_site])
    body = api_as(stranger).get(URL).json()
    assert [x["name"] for x in body["lines"]] == ["Ligne Alger"] and body["shifts"] == []
    mine = api_as(world.users[Role.AUDITOR]).get(URL).json()
    assert "Ligne Alger" not in [x["name"] for x in mine["lines"]]
