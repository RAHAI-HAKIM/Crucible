"""F2 CSV import (DO-3): dry run, row-level errors, all or nothing, site scope, file checks and audit."""

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.audit.models import AuditEvent
from apps.lots.models import Lot, LotEvent, WorkOrder
from apps.masterdata.models import Product
from tests.factories import LineFactory, ProductFactory, SupplierFactory, WorkOrderFactory

BASE = "/api/v1/masterdata/import"

pytestmark = pytest.mark.django_db


@pytest.fixture
def qm_api(api_as, qm):
    return api_as(qm)


def upload(api, kind, text, *, dry_run=None, encoding="utf-8", name="data.csv"):
    path = f"{BASE}/{kind}" + ("" if dry_run is None else f"?dryRun={dry_run}")
    data = {"file": SimpleUploadedFile(name, text.encode(encoding), content_type="text/csv")}
    return api.post(path, data, format="multipart")


def problems(body):
    return [(e["row"], e["field"], e["code"]) for e in body["errors"]]


class TestProducts:
    CSV = "code,name_fr,family_code\nP-1,Pièce A,\nP-2,,\nP-3,Pièce C,NOPE\n"

    def test_dry_run_reports_rows_and_saves_nothing(self, qm_api):
        res = upload(qm_api, "products", self.CSV, dry_run="true")
        assert res.status_code == 200, res.json()
        body = res.json()
        assert (body["importedCount"], body["failedCount"], body["dryRun"]) == (1, 2, True)
        assert problems(body) == [(3, "name_fr", "blank"), (4, "family_code", "not_found")]
        assert body["errors"][0]["message"]
        assert not Product.objects.exists() and not AuditEvent.objects.exists()

    def test_any_bad_row_saves_nothing(self, qm_api):
        body = upload(qm_api, "products", self.CSV).json()
        assert (body["importedCount"], body["failedCount"], body["dryRun"]) == (0, 2, False)
        assert not Product.objects.exists()

    def test_clean_file_with_semicolons_and_bom_is_imported(self, qm_api):
        text = "\ufeffCode;Name_FR;name_ar\nP-1;Pièce A;قطعة\nP-2;Pièce B;\n"
        body = upload(qm_api, "products", text).json()
        assert (body["importedCount"], body["failedCount"], body["errors"]) == (2, 0, [])
        assert Product.objects.get(code="P-1").name_ar == "قطعة"
        assert AuditEvent.objects.filter(action="MASTERDATA_CREATED").count() == 2
        summary = AuditEvent.objects.get(action="MASTERDATA_IMPORTED")
        assert summary.site is None and summary.new_values["rows"] == 2 and summary.entity_ref == "products"

    def test_duplicate_codes_in_the_file_and_in_the_database(self, qm_api):
        ProductFactory(code="P-0")
        body = upload(qm_api, "products", "code,name_fr\nP-1,A\nP-1,B\nP-0,C\n", dry_run="true").json()
        assert problems(body) == [(3, "code", "unique"), (4, "code", "unique")]


class TestWorkOrders:
    HEADER = "site_code,code,product_code,line_code,quantity,opened_at\n"

    def test_imported_in_the_users_site(self, qm_api, site):
        LineFactory(site=site, code="L1")
        ProductFactory(code="P-1")
        body = upload(qm_api, "work-orders", self.HEADER + f"{site.code},WO-1,P-1,L1,500,2026-12-28T08:00\n").json()
        assert body["importedCount"] == 1, body
        order = WorkOrder.objects.get(code="WO-1")
        assert (order.site_id, order.quantity) == (site.id, 500)
        assert order.opened_at.isoformat() == "2026-12-28T07:00:00+00:00"  # 08:00 in Algiers
        assert AuditEvent.objects.get(action="MASTERDATA_IMPORTED").site_id == site.id

    def test_row_problems(self, qm_api, site, other_site):
        LineFactory(site=site, code="L1")
        LineFactory(site=other_site, code="LX")
        ProductFactory(code="P-1")
        rows = (
            f"{other_site.code},WO-1,P-1,LX,10,2026-12-28\n"  # a site the user does not have
            f"{site.code},WO-2,P-9,LX,0,yesterday\n"  # unknown product, line of another site, bad numbers
        )
        body = upload(qm_api, "work-orders", self.HEADER + rows, dry_run="true").json()
        assert problems(body) == [
            (2, "site_code", "not_found"),
            (3, "product_code", "not_found"),
            (3, "line_code", "not_found"),
            (3, "quantity", "min_value"),
            (3, "opened_at", "invalid"),
        ]


class TestLots:
    HEADER = "site_code,code,product_code,quantity,work_order_code,supplier_code,supplier_lot\n"

    def test_production_and_supplier_lots(self, qm_api, site):
        order = WorkOrderFactory(site=site, code="WO-1")
        SupplierFactory(code="SUP-1")
        product = order.product.code
        rows = f"{site.code},LOT-1,{product},50,WO-1,,\n{site.code},LOT-2,{product},20,,SUP-1,S-77\n"
        body = upload(qm_api, "lots", self.HEADER + rows).json()
        assert body["importedCount"] == 2, body
        assert Lot.objects.get(code="LOT-1").line_id == order.line_id
        assert Lot.objects.get(code="LOT-2").supplier_lot == "S-77"
        assert LotEvent.objects.filter(lot__code__in=["LOT-1", "LOT-2"], type="CREATED").count() == 2
        assert AuditEvent.objects.get(action="MASTERDATA_IMPORTED").new_values["rows"] == 2

    def test_row_problems(self, qm_api, site):
        order = WorkOrderFactory(site=site, code="WO-1")
        other = ProductFactory(code="P-OTHER")
        SupplierFactory(code="SUP-1")
        rows = (
            f"{site.code},LOT-1,{other.code},5,WO-1,,\n"  # the work order makes another product
            f"{site.code},LOT-2,{order.product.code},5,WO-1,SUP-1,S-1\n"  # both origins
            f"{site.code},LOT-3,{other.code},5,,SUP-1,\n"  # supplier without its lot number
            f"{site.code},LOT/4,{order.product.code},5,WO-1,,\n"  # a slash cannot be in a lot code
        )
        body = upload(qm_api, "lots", self.HEADER + rows, dry_run="true").json()
        assert problems(body) == [
            (2, "product_code", "mismatch"),
            (3, "work_order_code", "origin"),
            (4, "supplier_lot", "required"),
            (5, "code", "lot_code_slash"),
        ]
        assert not Lot.objects.exists()


class TestFile:
    def test_file_level_errors(self, qm_api):
        missing = qm_api.post(f"{BASE}/products", {}, format="multipart")
        assert missing.status_code == 400 and missing.json()["errors"] == {"file": ["required"]}
        header = upload(qm_api, "products", "code,nom\nP-1,x\n").json()
        assert header["errors"] == {"file": ["columns"]}
        assert header["missingColumns"] == ["name_fr"] and header["unknownColumns"] == ["nom"]
        latin = upload(qm_api, "products", "code,name_fr\nP-1,Pièce\n", encoding="cp1252").json()
        assert latin["errors"] == {"file": ["encoding"]}
        big = upload(qm_api, "products", "code,name_fr\n" + "P,x\n" * 600_000).json()
        assert big["errors"] == {"file": ["size"]}
        ragged = upload(qm_api, "products", "code,name_fr\nP-1\n", dry_run="true").json()
        assert problems(ragged) == [(2, "", "columns")]

    def test_rights_kind_and_dry_run_flag(self, api_as, inspector, qm):
        assert upload(api_as(inspector), "products", "code,name_fr\n").status_code == 403
        client = api_as(qm)
        assert upload(client, "suppliers", "code,name_fr\n").status_code == 404
        res = upload(client, "products", "code,name_fr\nP-1,x\n", dry_run="maybe")
        assert res.status_code == 400 and res.json()["errors"] == {"dryRun": ["invalid_choice"]}
