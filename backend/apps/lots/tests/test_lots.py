"""Lots: origin rules, state machine, hold and release (spec F4, F6; decision 10)."""

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.audit.models import AuditEvent
from apps.core import events
from apps.core.errors import ApiError, Conflict, VersionConflict
from apps.lots import policies
from apps.lots.models import Lot, LotEvent
from apps.lots.selectors import get_lot_for_user, lots_for_user
from apps.lots.services import change_status, create_lot, hold_lot, release_lot
from tests.factories import SupplierFactory, WorkOrderFactory, make_lot

pytestmark = pytest.mark.django_db


class TestOrigin:
    def test_production_lot_takes_line_from_work_order(self, site):
        order = WorkOrderFactory(site=site)
        lot = create_lot(site=site, code="LOT-1", product=order.product, work_order=order, quantity=5)
        assert lot.line_id == order.line_id
        assert LotEvent.objects.get(lot=lot).type == "CREATED"

    def test_incoming_lot_needs_supplier_lot_number(self, site):
        order = WorkOrderFactory(site=site)
        with pytest.raises(ValidationError):
            create_lot(site=site, code="LOT-2", product=order.product, supplier=SupplierFactory(), quantity=5)
        lot = create_lot(
            site=site,
            code="LOT-3",
            product=order.product,
            supplier=SupplierFactory(),
            supplier_lot="SL-99",
            quantity=5,
            status="AWAITING",
        )
        assert lot.status == "AWAITING"

    def test_not_both_origins(self, site):
        order = WorkOrderFactory(site=site)
        with pytest.raises(ValidationError):
            create_lot(
                site=site,
                code="LOT-4",
                product=order.product,
                work_order=order,
                supplier=SupplierFactory(),
                supplier_lot="X",
                quantity=5,
            )

    def test_quantity_must_be_positive(self, site):
        order = WorkOrderFactory(site=site)
        with pytest.raises(ValidationError):
            create_lot(site=site, code="LOT-5", product=order.product, work_order=order, quantity=0)


class TestStateMachine:
    def test_valid_transition_is_recorded(self, site, qm):
        lot = change_status(make_lot(site), "AWAITING", actor=qm)
        assert lot.status == "AWAITING" and lot.version == 2
        assert lot.events.last().from_status == "IN_PRODUCTION"
        assert AuditEvent.objects.filter(action="STATUS_CHANGED", entity_id=str(lot.id)).exists()

    def test_invalid_transition_is_409(self, site):
        lot = make_lot(site)
        change_status(lot, "CLOSED")
        with pytest.raises(Conflict) as exc:
            change_status(lot, "AWAITING")
        assert exc.value.error_code == "invalid_lot_transition"

    def test_held_and_released_only_through_their_services(self, site):
        with pytest.raises(ValueError):
            change_status(make_lot(site), "HELD")

    def test_database_keeps_hold_consistent(self, site):
        lot = make_lot(site)
        with pytest.raises(IntegrityError), transaction.atomic():
            Lot.objects.filter(pk=lot.pk).update(status="HELD")


class TestHold:
    def test_hold_records_trigger_and_source(self, site, qm):
        lot = hold_lot(make_lot(site, status="AWAITING"), trigger="CRITICAL_DEFECT", source_ref="DEF-2026-0001")
        assert lot.status == "HELD"
        assert lot.current_hold.trigger == "CRITICAL_DEFECT" and lot.current_hold.source_ref == "DEF-2026-0001"

    def test_second_hold_keeps_the_first(self, site):
        lot = hold_lot(make_lot(site), trigger="INSPECTION_REJECTED", source_ref="INS-1")
        again = hold_lot(lot, trigger="CRITICAL_DEFECT", source_ref="DEF-2")
        assert again.current_hold.source_ref == "INS-1"
        assert lot.events.filter(type="HELD").count() == 1

    def test_unknown_trigger(self, site):
        with pytest.raises(ValueError):
            hold_lot(make_lot(site), trigger="BECAUSE")


class TestRelease:
    @pytest.fixture
    def held(self, site):
        return hold_lot(make_lot(site), trigger="INSPECTION_REJECTED", source_ref="INS-2026-0001")

    def test_quality_manager_releases_with_reason(self, held, qm, django_capture_on_commit_callbacks):
        seen = []
        events.subscribe("lot.released", lambda **p: seen.append(p))
        try:
            with django_capture_on_commit_callbacks(execute=True):
                lot = release_lot(held, actor=qm, reason="Sorted 100 %", expected_version=held.version)
        finally:
            events._subscribers["lot.released"].clear()
        assert lot.status == "RELEASED" and lot.current_hold is None
        event = lot.events.get(type="RELEASED")
        assert event.actor_id == qm.id and event.reason == "Sorted 100 %" and event.source_ref == "INS-2026-0001"
        assert AuditEvent.objects.get(action="RELEASED").reason == "Sorted 100 %"
        assert seen == [{"lot_id": str(lot.id)}]

    @pytest.mark.parametrize("role", ["QUALITY_INSPECTOR", "PRODUCTION_SUPERVISOR", "ADMINISTRATOR", "AUDITOR"])
    def test_only_the_quality_manager(self, held, users, role):
        with pytest.raises(ApiError) as exc:
            release_lot(held, actor=users[role], reason="x", expected_version=held.version)
        assert exc.value.error_code == "permission_denied"

    def test_reason_required(self, held, qm):
        with pytest.raises(ValidationError):
            release_lot(held, actor=qm, reason="   ", expected_version=held.version)

    def test_version_checked(self, held, qm):
        with pytest.raises(VersionConflict):
            release_lot(held, actor=qm, reason="x", expected_version=held.version - 1)

    def test_must_be_held(self, site, qm):
        lot = make_lot(site)
        with pytest.raises(Conflict) as exc:
            release_lot(lot, actor=qm, reason="x", expected_version=lot.version)
        assert exc.value.error_code == "not_held"

    def test_no_preconditions_in_v1(self):
        assert policies.RELEASE_PRECONDITIONS == []

    def test_preconditions_are_the_single_extension_point(self, held, qm, monkeypatch):
        def needs_disposition(lot, actor):
            raise Conflict("A disposition is required.", code="disposition_required")

        monkeypatch.setattr(policies, "RELEASE_PRECONDITIONS", [needs_disposition])
        with pytest.raises(Conflict) as exc:
            release_lot(held, actor=qm, reason="x", expected_version=held.version)
        assert exc.value.error_code == "disposition_required"
        assert Lot.objects.get(pk=held.pk).status == "HELD"


class TestSiteScoping:
    def test_lists_only_the_users_sites(self, site, other_site, inspector):
        mine = make_lot(site, code="LOT-MINE")
        make_lot(other_site, code="LOT-THEIRS")
        assert list(lots_for_user(inspector)) == [mine]

    def test_other_site_is_404(self, other_site, inspector):
        from django.http import Http404

        make_lot(other_site, code="LOT-THEIRS")
        with pytest.raises(Http404):
            get_lot_for_user(inspector, "LOT-THEIRS")

    @pytest.mark.urls("tests.support_urls")
    def test_other_site_is_404_over_http_without_revealing_existence(self, api_as, qm, other_site):
        lot = hold_lot(make_lot(other_site, code="LOT-THEIRS"), trigger="MANUAL")
        res = api_as(qm).post(
            "/api/v1/test/lots/LOT-THEIRS/release", {"reason": "x"}, format="json", HTTP_IF_MATCH=f'"{lot.version}"'
        )
        missing = api_as(qm).post(
            "/api/v1/test/lots/LOT-NONE/release", {"reason": "x"}, format="json", HTTP_IF_MATCH='"1"'
        )
        assert res.status_code == missing.status_code == 404
        assert res.json() == missing.json()


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("lang", "ref"),
    [("fr", "En production → En attente de contrôle"), ("en", "In production → Awaiting inspection"),
     ("ar", "قيد الإنتاج → بانتظار الفحص")],
)  # fmt: skip
def test_history_status_names_follow_the_language(api_as, site, qm, lang, ref):
    """Stage 6.1, L5: a plain status change shows status names, not codes."""
    lot = change_status(make_lot(site, code="LOT-HIST"), "AWAITING")
    res = api_as(qm).get(f"/api/v1/lots/{lot.code}", HTTP_ACCEPT_LANGUAGE=lang)
    assert res.status_code == 200
    rows = [h for h in res.json()["history"] if h["action"] == "STATUS_CHANGED"]
    assert rows and rows[0]["ref"] == ref
