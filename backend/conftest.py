import pytest
from rest_framework.test import APIClient

from apps.accounts.roles import Role
from tests.factories import SiteFactory, make_user


@pytest.fixture
def site(db):
    return SiteFactory(code="DZ-ORN", name_fr="Usine d’Oran", name_en="Oran Plant", name_ar="مصنع وهران")


@pytest.fixture
def other_site(db):
    return SiteFactory(code="DZ-ALG", name_fr="Usine d’Alger", name_en="Algiers Plant", name_ar="مصنع الجزائر")


@pytest.fixture
def users(site):
    """One user per role, all assigned to `site` only."""
    return {
        role: make_user(f"{role.value[:2]}-{i:03d}", role, sites=[site], full_name=f"Test {role.label}")
        for i, role in enumerate(Role)
    }


@pytest.fixture
def qm(users):
    return users[Role.QUALITY_MANAGER]


@pytest.fixture
def inspector(users):
    return users[Role.QUALITY_INSPECTOR]


@pytest.fixture
def administrator(users):
    return users[Role.ADMINISTRATOR]


@pytest.fixture
def api():
    return APIClient(HTTP_ACCEPT_LANGUAGE="fr")


@pytest.fixture
def api_as(api):
    """A client logged in as `user`. The first call reuses the `api` fixture's client; each later call gets
    its own client, so two users in one test never share a session."""
    clients = []

    def _login(user):
        client = api if not clients else APIClient(HTTP_ACCEPT_LANGUAGE="fr")
        clients.append(client)
        client.force_login(user)
        return client

    return _login
