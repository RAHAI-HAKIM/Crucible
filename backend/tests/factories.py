"""Test data builders (factory-boy)."""

from datetime import time
from decimal import Decimal

import factory
from django.utils import timezone

from apps.accounts.models import User, UserRole, UserSite
from apps.lots.models import Lot, WorkOrder
from apps.masterdata import models as md
from apps.plans.models import InspectionPlan

PASSWORD = "correct-horse-battery"


class SiteFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = md.Site

    code = factory.Sequence(lambda n: f"S{n:02d}")
    name_fr = factory.LazyAttribute(lambda o: f"Usine {o.code}")
    name_en = factory.LazyAttribute(lambda o: f"Plant {o.code}")
    name_ar = factory.LazyAttribute(lambda o: f"مصنع {o.code}")


class LineFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = md.Line

    site = factory.SubFactory(SiteFactory)
    code = factory.Sequence(lambda n: f"L{n}")
    name_fr = factory.LazyAttribute(lambda o: f"Ligne {o.code}")


class ShiftFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = md.Shift

    site = factory.SubFactory(SiteFactory)
    code = factory.Sequence(lambda n: f"SH{n}")
    name_fr = "Équipe"
    starts_at = time(6)
    ends_at = time(14)


class ProductFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = md.Product

    code = factory.Sequence(lambda n: f"P-{n}")
    name_fr = factory.LazyAttribute(lambda o: f"Produit {o.code}")


class SupplierFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = md.Supplier

    code = factory.Sequence(lambda n: f"SUP-{n}")
    name_fr = "Fournisseur"


class UnitFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = md.Unit
        django_get_or_create = ("code",)

    code = "MM"
    symbol = "mm"
    name_fr = "millimètre"


def severity(code="MAJOR"):
    rank = {"CRITICAL": 1, "MAJOR": 2, "MINOR": 3}[code]
    obj, _ = md.Severity.objects.get_or_create(
        code=code, defaults={"rank": rank, "is_critical": code == "CRITICAL", "name_fr": code.title()}
    )
    return obj


class WorkOrderFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = WorkOrder

    site = factory.SubFactory(SiteFactory)
    code = factory.Sequence(lambda n: f"WO-{n:04d}")
    product = factory.SubFactory(ProductFactory)
    line = factory.LazyAttribute(lambda o: LineFactory(site=o.site))
    quantity = 1000
    opened_at = factory.LazyFunction(timezone.now)


class PlanFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = InspectionPlan

    site = factory.SubFactory(SiteFactory)
    product = factory.SubFactory(ProductFactory)
    stage = "FINAL"
    code = factory.Sequence(lambda n: f"IP-{n}")
    name_fr = "Plan"


def make_user(work_id, *roles, sites=(), password=PASSWORD, **extra):
    user = User.objects.create_user(work_id, password, full_name=extra.pop("full_name", f"User {work_id}"), **extra)
    for role in roles:
        UserRole.objects.create(user=user, role=role)
    for site in sites:
        UserSite.objects.create(user=user, site=site)
    if sites and not user.default_site_id:
        user.default_site = sites[0]
        user.save(update_fields=["default_site"])
    return User.objects.get(pk=user.pk)


def make_lot(site, *, code=None, status="IN_PRODUCTION", actor=None, **extra):
    from apps.lots.services import create_lot

    order = extra.pop("work_order", None) or WorkOrderFactory(site=site)
    return create_lot(
        actor=actor,
        site=site,
        code=code or f"LOT-{Lot.objects.count() + 1:05d}",
        product=order.product,
        work_order=order,
        quantity=extra.pop("quantity", 100),
        status=status,
        **extra,
    )


def iso_version_fields(**over):
    base = {"sampling_rule": "ISO_2859_1", "inspection_level": "II", "aql": Decimal("1.0"), "frequency": "EVERY_LOT"}
    base.update(over)
    return base
