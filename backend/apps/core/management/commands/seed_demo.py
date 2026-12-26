"""Load the demo configurations (decision 11): master data, users, approved plans, work orders, lots.

It creates configuration and starting stock only. It never creates inspections, defects or KPI history,
so the dashboard shows only what is really recorded afterwards (no fabricated analytics).

    python manage.py seed_demo --password '<demo password>' [--pin 1234] [--config machining|electronics]

Running it again is safe: existing records (matched by code) are left as they are.
"""

from datetime import time
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User, UserRole, UserSite
from apps.accounts.pin import set_pin
from apps.lots.models import Lot, LotStatus, WorkOrder
from apps.lots.services import change_status, create_lot
from apps.masterdata import models as md
from apps.plans.models import InspectionPlan, SamplingRule
from apps.plans.services import add_characteristic, approve_version, create_version, submit_version
from seed import common, electronics, machining

CONFIGS = {"machining": machining, "electronics": electronics}


def _names(fr, ar, en):
    return {"name_fr": fr, "name_ar": ar or "", "name_en": en or ""}


class Command(BaseCommand):
    help = "Load the demo configurations (machining and electronics assembly)."

    def add_arguments(self, parser):
        parser.add_argument("--config", choices=[*CONFIGS, "all"], default="all")
        parser.add_argument("--password", required=True, help="Password given to every demo user")
        parser.add_argument("--pin", help="Optional 4-digit signing PIN for demo users (decision 12)")

    def handle(self, *args, **opts):
        if len(opts["password"]) < 10:
            raise CommandError("Use a demo password of at least 10 characters.")
        names = list(CONFIGS) if opts["config"] == "all" else [opts["config"]]
        with transaction.atomic():
            self._common()
            for name in names:
                self._config(CONFIGS[name], opts["password"])
        if opts.get("pin"):
            for user in User.objects.filter(work_id__in=[u[0] for n in names for u in CONFIGS[n].USERS]):
                set_pin(user, opts["pin"])
        self.stdout.write(self.style.SUCCESS(f"Demo data loaded: {', '.join(names)}."))
        self.stdout.write("No inspection tasks are generated until the team sets inspections.task_due_delay_minutes.")

    # --------------------------------------------------------------------------------------------
    def _common(self):
        for code, rank, critical, fr, ar, en in common.SEVERITIES:
            md.Severity.objects.get_or_create(
                code=code, defaults={"rank": rank, "is_critical": critical, **_names(fr, ar, en)}
            )
        for code, symbol, fr, ar, en in common.UNITS:
            md.Unit.objects.get_or_create(code=code, defaults={"symbol": symbol, **_names(fr, ar, en)})

    def _config(self, cfg, password):
        code, fr, ar, en = cfg.SITE
        site, _ = md.Site.objects.get_or_create(code=code, defaults=_names(fr, ar, en))
        lines = {}
        for lcode, fr, ar, en, stations in cfg.LINES:
            line, _ = md.Line.objects.get_or_create(site=site, code=lcode, defaults=_names(fr, ar, en))
            lines[lcode] = line
            for s in stations:
                md.Station.objects.get_or_create(line=line, code=s, defaults=_names(s, s, s))
        for scode, fr, ar, en, start, end in cfg.SHIFTS:
            md.Shift.objects.get_or_create(
                site=site,
                code=scode,
                defaults={
                    "starts_at": time.fromisoformat(start),
                    "ends_at": time.fromisoformat(end),
                    **_names(fr, ar, en),
                },
            )
        fcode, fr, ar, en = cfg.FAMILY
        family, _ = md.ProductFamily.objects.get_or_create(code=fcode, defaults=_names(fr, ar, en))
        products = {}
        for pcode, fr, ar, en in cfg.PRODUCTS:
            products[pcode], _ = md.Product.objects.get_or_create(
                code=pcode, defaults={"family": family, **_names(fr, ar, en)}
            )
        for scode, fr, ar, en in cfg.SUPPLIERS:
            md.Supplier.objects.get_or_create(code=scode, defaults=_names(fr, ar, en))
        cats = {}
        for ccode, fr, ar, en, other in cfg.CATEGORIES:
            cats[ccode], _ = md.DefectCategory.objects.get_or_create(
                code=ccode, defaults={"is_other": other, **_names(fr, ar, en)}
            )
        sev = {s.code: s for s in md.Severity.objects.all()}
        for dcode, fr, ar, en, cat, severity in cfg.DEFECT_CODES:
            md.DefectCode.objects.get_or_create(
                code=dcode, defaults={"category": cats[cat], "default_severity": sev[severity], **_names(fr, ar, en)}
            )
        for pos, (zcode, fr, ar, en) in enumerate(cfg.PART_ZONES, start=1):
            md.PartZone.objects.get_or_create(
                code=zcode, defaults={"position": pos, "product_family": family, **_names(fr, ar, en)}
            )

        users = {}
        for work_id, full_name, role in cfg.USERS:
            user = User.objects.filter(work_id=work_id).first()
            if user is None:
                user = User.objects.create_user(work_id, password, full_name=full_name, default_site=site)
            UserRole.objects.get_or_create(user=user, role=role)
            UserSite.objects.get_or_create(user=user, site=site)
            users[role] = user
        admin = User.objects.filter(role_links__role="ADMINISTRATOR").order_by("work_id").first()
        if admin:
            UserSite.objects.get_or_create(user=admin, site=site)
        author = users["QUALITY_MANAGER"]
        approver = admin if admin and admin.pk != author.pk else author

        self._plans(cfg, site, products, author, approver)
        self._lots(cfg, site, products, lines, author)

    def _plans(self, cfg, site, products, author, approver):
        units = {u.code: u for u in md.Unit.objects.all()}
        sev = {s.code: s for s in md.Severity.objects.all()}
        codes = {d.code: d for d in md.DefectCode.objects.all()}
        for code, product, stage, name_fr, aql, level, chars in cfg.PLANS:
            if InspectionPlan.objects.filter(site=site, code=code).exists():
                continue
            plan = InspectionPlan.objects.create(
                site=site, product=products[product], stage=stage, code=code, name_fr=name_fr
            )
            version = create_version(
                plan,
                author=author,
                sampling_rule=SamplingRule.ISO_2859_1,
                inspection_level=level,
                aql=Decimal(aql),
                frequency="EVERY_LOT",
            )
            for pos, row in enumerate(chars, start=1):
                key, ccode, kind, fr, ar, en, unit, lsl, usl, nominal, decimals, criterion, photo, dcode = row
                add_characteristic(
                    version,
                    actor=author,
                    stable_key=key,
                    code=ccode,
                    position=pos,
                    kind=kind,
                    **_names(fr, ar, en),
                    unit=units.get(unit) if unit else None,
                    lsl=Decimal(lsl) if lsl else None,
                    usl=Decimal(usl) if usl else None,
                    nominal=Decimal(nominal) if nominal else None,
                    decimals=decimals,
                    criterion=criterion,
                    severity=codes[dcode].default_severity
                    if dcode
                    else sev["MAJOR"],  # follows the default defect code
                    photo_on_fail=photo,
                    default_defect_code=codes.get(dcode) if dcode else None,
                )
            submit_version(version, actor=author)
            reason = "" if approver.pk != author.pk else "Demo site with a single authorised approver"
            approve_version(version, approver=approver, reason=reason)

    def _lots(self, cfg, site, products, lines, actor):
        orders = {}
        for code, product, line, qty in cfg.WORK_ORDERS:
            orders[code], _ = WorkOrder.objects.get_or_create(
                site=site,
                code=code,
                defaults={
                    "product": products[product],
                    "line": lines[line],
                    "quantity": qty,
                    "opened_at": timezone.now(),
                },
            )
        for code, wo, qty, status in cfg.LOTS:
            if Lot.objects.filter(code=code).exists():
                continue
            order = orders[wo]
            lot = create_lot(
                actor=actor,
                site=site,
                code=code,
                product=order.product,
                line=order.line,
                work_order=order,
                quantity=qty,
                status=LotStatus.IN_PRODUCTION,
            )
            if status == LotStatus.AWAITING:
                change_status(lot, LotStatus.AWAITING, actor=actor, trigger="SEED")
