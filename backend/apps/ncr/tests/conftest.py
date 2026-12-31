import pytest

from apps.inspections.tests.helpers import build_world


@pytest.fixture
def world(site, users):
    return build_world(site, users)
