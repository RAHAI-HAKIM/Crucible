"""Builders for F4 tests: one site with a line, station, shift, an approved plan and an AWAITING lot."""

from dataclasses import dataclass
from datetime import time
from decimal import Decimal

from apps.accounts.pin import set_pin
from apps.accounts.roles import Role
from apps.masterdata import models as md
from apps.plans.services import add_characteristic, approve_version, create_version, submit_version
from tests.factories import (
    LineFactory,
    PlanFactory,
    ProductFactory,
    ShiftFactory,
    UnitFactory,
    WorkOrderFactory,
    iso_version_fields,
    make_lot,
    severity,
)

PIN = "2468"


@dataclass
class World:
    site: object
    line: object
    station: object
    shift: object
    product: object
    plan: object
    version: object
    work_order: object
    lot: object
    users: dict
    variable: object
    attribute: object

    @property
    def inspector(self):
        return self.users[Role.QUALITY_INSPECTOR]

    @property
    def qm(self):
        return self.users[Role.QUALITY_MANAGER]


def approved_version(plan, *, author, approver, characteristics=True, **fields):
    v = create_version(plan, author=author, **(fields or iso_version_fields(aql=Decimal("6.5"))))
    if characteristics:
        add_characteristic(
            v,
            actor=author,
            stable_key="D1",
            code="C-01",
            position=1,
            kind="VARIABLE",
            name_fr="Diamètre",
            name_en="Diameter",
            unit=UnitFactory(),
            lsl=Decimal("9.95"),
            usl=Decimal("10.05"),
            nominal=Decimal("10.00"),
            decimals=2,
            severity=severity("MAJOR"),
        )
        add_characteristic(
            v,
            actor=author,
            stable_key="V1",
            code="C-02",
            position=2,
            kind="ATTRIBUTE",
            name_fr="Aspect",
            name_en="Appearance",
            criterion="No scratches",
            severity=severity("MINOR"),
        )
    submit_version(v, actor=author)
    return approve_version(v, approver=approver)


def build_world(site, users, *, lot_quantity=10, lot_status="AWAITING", stage="FINAL", **version_fields) -> World:
    line = LineFactory(site=site, code="L1", name_fr="Ligne 1")
    station = md.Station.objects.create(line=line, code="ST-07", name_fr="Poste 07")
    shift = ShiftFactory(site=site, code="A", name_fr="Équipe A", starts_at=time(0), ends_at=time(23, 59))
    product = ProductFactory(code="DS-20", name_fr="Arbre DS-20")
    plan = PlanFactory(site=site, product=product, stage=stage, code="IP-DS20-FINAL")
    qm, admin = users[Role.QUALITY_MANAGER], users[Role.ADMINISTRATOR]
    version = approved_version(plan, author=qm, approver=admin, **version_fields)
    order = WorkOrderFactory(site=site, product=product, line=line, code="WO-2026-3318")
    lot = make_lot(site, code="LOT-24-1188", status=lot_status, work_order=order, quantity=lot_quantity)
    for role in (Role.QUALITY_INSPECTOR, Role.QUALITY_MANAGER):
        set_pin(users[role], PIN)
    chars = list(version.characteristics.order_by("position"))
    return World(
        site,
        line,
        station,
        shift,
        product,
        plan,
        version,
        order,
        lot,
        users,
        chars[0] if chars else None,
        chars[1] if len(chars) > 1 else None,
    )


def create_payload(w: World, **over) -> dict:
    body = {
        "taskId": None,
        "lotCode": w.lot.code,
        "stage": "FINAL",
        "planId": w.plan.code,
        "planVersion": w.version.number,
        "shiftId": str(w.shift.pk),
        "station": w.station.code,
    }
    body.update(over)
    return body


def start(api, w: World, **over) -> str:
    res = api.post("/api/v1/inspections", create_payload(w, **over), format="json")
    assert res.status_code == 201, res.json()
    return res.json()["id"]


def put_result(api, ref, unit, char, version=0, **body):
    payload = {"unit": unit, "characteristicId": str(char.pk), "expectedVersion": version, **body}
    return api.put(f"/api/v1/inspections/{ref}/results", payload, format="json")


def fill(api, ref, w: World, *, units, fail_units=(), version=None):
    variable, attribute = (
        list(version.characteristics.order_by("position")) if version is not None else (w.variable, w.attribute)
    )
    for n in range(1, units + 1):
        value = 10.2 if n in fail_units else 10.0
        assert put_result(api, ref, n, variable, value=value).status_code == 200
        assert put_result(api, ref, n, attribute, attribute="PASS").status_code == 200
