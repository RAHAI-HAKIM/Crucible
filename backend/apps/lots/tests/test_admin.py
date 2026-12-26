"""The lot administration: creating a lot, marking it ready for inspection, refused lot codes (decision 54)."""

import pytest

from apps.accounts.roles import Role
from apps.audit.models import AuditEvent
from apps.core.errors import Conflict
from apps.inspections.tests.helpers import build_world, create_payload
from apps.lots.models import Lot, LotEvent
from apps.lots.services import mark_ready_for_inspection
from tests.factories import WorkOrderFactory, make_lot

pytestmark = pytest.mark.django_db

LIST = "/admin/lots/lot/"


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def admin_client(client, users):
    client.force_login(users[Role.ADMINISTRATOR])
    return client


def lot_form(world, **over):
    return {
        "site": str(world.site.pk),
        "code": "166-26",
        "product": str(world.product.pk),
        "line": "",
        "work_order": str(world.work_order.pk),
        "supplier": "",
        "supplier_lot": "",
        "quantity": 5,
        "produced_at_0": "",
        "produced_at_1": "",
        "status": "IN_PRODUCTION",
        "events-TOTAL_FORMS": 0,
        "events-INITIAL_FORMS": 0,
        **over,
    }


def mark_ready(client, *lots):
    return client.post(LIST, {"action": "mark_ready", "_selected_action": [str(lot.pk) for lot in lots]}, follow=True)


class TestMarkReady:
    def test_lot_created_in_the_admin_can_then_be_inspected(self, admin_client, api_as, world):
        assert admin_client.post(f"{LIST}add/", lot_form(world)).status_code == 302
        lot = Lot.objects.get(code="166-26")
        assert lot.status == "IN_PRODUCTION"
        assert "is ready for inspection" in mark_ready(admin_client, lot).content.decode()
        lot.refresh_from_db()
        assert lot.status == "AWAITING"
        event = LotEvent.objects.get(lot=lot, type="STATUS_CHANGED")
        assert (event.from_status, event.to_status, event.trigger) == (
            "IN_PRODUCTION",
            "AWAITING",
            "PRODUCTION_COMPLETE",
        )
        assert event.actor == world.users[Role.ADMINISTRATOR]
        assert AuditEvent.objects.filter(entity_ref="166-26", action="STATUS_CHANGED").count() == 1
        res = api_as(world.inspector).post(
            "/api/v1/inspections", create_payload(world, lotCode="166-26"), format="json"
        )
        assert res.status_code == 201, res.json()

    @pytest.mark.parametrize("status", ["AWAITING", "IN_INSPECTION", "ACCEPTED", "HELD", "RELEASED", "CLOSED"])
    def test_only_from_in_production(self, site, users, status):
        lot = make_lot(site)
        if status == "HELD":
            from apps.lots.services import hold_lot

            hold_lot(lot, trigger="MANUAL", reason="check")
        else:
            Lot.objects.filter(pk=lot.pk).update(status=status)
        with pytest.raises(Conflict):
            mark_ready_for_inspection(lot, actor=users[Role.ADMINISTRATOR])
        lot.refresh_from_db()
        assert lot.status == status
        assert not LotEvent.objects.filter(lot=lot, trigger="PRODUCTION_COMPLETE").exists()

    def test_one_refused_lot_does_not_stop_the_others(self, admin_client, site, world):
        ready = make_lot(site, code="NEW-1", work_order=world.work_order)
        content = mark_ready(admin_client, world.lot, ready).content.decode()
        assert "NEW-1 is ready for inspection" in content and "Only a lot in production" in content
        ready.refresh_from_db()
        assert ready.status == "AWAITING"

    @pytest.mark.parametrize("role", [r for r in Role if r != Role.ADMINISTRATOR])
    def test_needs_the_right_to_change_lots(self, client, site, users, role):
        lot = make_lot(site)
        client.force_login(users[role])
        mark_ready(client, lot)
        lot.refresh_from_db()
        from apps.accounts.permissions import user_can

        assert lot.status == ("AWAITING" if user_can(users[role], "masterdata.manage") else "IN_PRODUCTION")

    def test_other_site_is_out_of_reach(self, admin_client, world, other_site):
        lot = make_lot(other_site)
        mark_ready(admin_client, lot)
        lot.refresh_from_db()
        assert lot.status == "IN_PRODUCTION"


class TestLotCode:
    def test_slash_is_refused_on_the_form(self, admin_client, world):
        res = admin_client.post(f"{LIST}add/", lot_form(world, code="166/26"))
        assert res.status_code == 200 and "cannot contain" in res.content.decode()
        assert not Lot.objects.filter(code="166/26").exists()

    def test_existing_lot_with_a_slash_stays_editable(self, admin_client, site, world):
        lot = make_lot(site, code="TEMP", work_order=world.work_order)
        Lot.objects.filter(pk=lot.pk).update(code="166/26")
        form = lot_form(world, code="166/26", quantity=7)
        form.pop("status")
        res = admin_client.post(f"{LIST}{lot.pk}/change/", form)
        assert res.status_code == 302, res.content.decode()[:2000]
        lot.refresh_from_db()
        assert lot.quantity == 7

    @pytest.mark.parametrize(
        ("old", "new", "accepted"),
        [("166-26", "166/26", False), ("166/26", "167/26", False), ("166/26", "166-26", True), ("A-1", "A-2", True)],
    )
    def test_renaming_a_lot(self, admin_client, site, world, old, new, accepted):
        lot = make_lot(site, code="TEMP", work_order=world.work_order)
        Lot.objects.filter(pk=lot.pk).update(code=old)
        form = lot_form(world, code=new)
        form.pop("status")
        res = admin_client.post(f"{LIST}{lot.pk}/change/", form)
        assert res.status_code == (302 if accepted else 200)
        assert accepted or "cannot contain" in res.content.decode()
        lot.refresh_from_db()
        assert lot.code == (new if accepted else old)

    def test_work_order_keeps_the_slash(self, site, world):
        order = WorkOrderFactory(site=site, product=world.product, line=world.line, code="166/26")
        order.full_clean()
        assert make_lot(site, code="166-26", work_order=order).work_order.code == "166/26"
