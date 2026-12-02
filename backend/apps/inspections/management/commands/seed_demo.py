"""
Synthetic demonstration data (DAT-06: fictitious people only). Machined-part example; every term
is data, not code. Runs once on an empty database:

    python manage.py migrate && python manage.py seed_demo

Test credentials (development only): every user's password is DEMO_PASSWORD (default
"crucible-demo"), every PIN is 2468.
"""

import os
from datetime import time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Role, User, UserRole, UserSite
from apps.inspections import services
from apps.masterdata.models import Line, Lot, Product, ProductFamily, Severity, Shift, Site, Station, Unit, WorkOrder
from apps.plans.models import Characteristic, InspectionPlan, Kind, PlanVersion, Stage, VersionStatus

PIN = "2468"


class Command(BaseCommand):
    help = "Load synthetic demonstration data for the F4 demo (empty database only)."

    def handle(self, *args, **options):
        if Site.objects.exists():
            raise CommandError("Database is not empty. To start over: delete db.sqlite3, then migrate and seed_demo again.")
        password = os.environ.get("DEMO_PASSWORD", "crucible-demo")
        now = timezone.now()
        with transaction.atomic():
            site = Site.objects.create(code="DEMO", name_fr="Usine de démonstration", name_ar="مصنع العرض")
            l1 = Line.objects.create(site=site, code="L1", name_fr="Ligne 1 · Usinage", name_ar="الخط 1 · التشغيل")
            l2 = Line.objects.create(site=site, code="L2", name_fr="Ligne 2 · Assemblage", name_ar="الخط 2 · التجميع")
            for line, codes in ((l1, ["ST-05", "ST-06", "ST-07"]), (l2, ["AS-11", "AS-12"])):
                for c in codes:
                    Station.objects.create(line=line, code=c, name_fr=c)
            Shift.objects.create(site=site, code="A", name_fr="Équipe A · 06–14", name_ar="الوردية A · 06–14", starts_at=time(6), ends_at=time(14))
            Shift.objects.create(site=site, code="B", name_fr="Équipe B · 14–22", name_ar="الوردية B · 14–22", starts_at=time(14), ends_at=time(22))
            Shift.objects.create(site=site, code="C", name_fr="Équipe C · 22–06", name_ar="الوردية C · 22–06", starts_at=time(22), ends_at=time(6))
            fam = ProductFamily.objects.create(code="MACH", name_fr="Pièces usinées", name_ar="قطع مشغولة")
            shaft = Product.objects.create(family=fam, code="DS-20", name_fr="Arbre de transmission Ø20", name_ar="عمود إدارة Ø20")
            bracket = Product.objects.create(family=fam, code="BRK-40", name_fr="Support de fixation 40", name_ar="حامل تثبيت 40")
            mm = Unit.objects.create(code="mm", name_fr="millimètre", name_ar="مليمتر", symbol_fr="mm", symbol_ar="مم")
            major = Severity.objects.create(code="MAJOR", name_fr="Majeur", name_ar="رئيسي", rank=2)
            minor = Severity.objects.create(code="MINOR", name_fr="Mineur", name_ar="ثانوي", rank=3)
            Severity.objects.create(code="CRITICAL", name_fr="Critique", name_ar="حرج", rank=1, is_critical=True)

            def user(work_id, name, *roles):
                u = User.objects.create_user(work_id, password, full_name=name, language="fr")
                u.set_pin(PIN)
                u.save()
                for r in roles:
                    UserRole.objects.create(user=u, role=r)
                UserSite.objects.create(user=u, site=site)
                return u

            qm = user("QM-0001", "Responsable qualité 1", Role.QUALITY_MANAGER)
            inspector = user("QI-0001", "Inspecteur 1", Role.QUALITY_INSPECTOR)
            user("PS-0001", "Superviseur 1", Role.PRODUCTION_SUPERVISOR)
            user("AU-0001", "Auditeur 1", Role.AUDITOR)
            admin = user("AD-0001", "Administrateur 1", Role.ADMINISTRATOR)
            admin.is_staff = admin.is_superuser = True
            admin.save()

            def plan(product, chars):
                p = InspectionPlan.objects.create(site=site, product=product, stage=Stage.FINAL, name_fr=f"Contrôle final {product.code}", name_ar=f"الفحص النهائي {product.code}")
                v = PlanVersion.objects.create(plan=p, number=1, status=VersionStatus.APPROVED, author=qm, approver=admin, approved_at=now - timedelta(days=10),
                                               submitted_at=now - timedelta(days=11), inspection_level="II", aql="2.5")
                for i, c in enumerate(chars, start=1):
                    Characteristic.objects.create(plan_version=v, position=i, code=f"C-{i:02d}", **c)
                return v

            plan(shaft, [
                dict(kind=Kind.VARIABLE, name_fr="Diamètre de l'arbre", name_ar="قطر العمود", severity=major, unit=mm, lsl=Decimal("19.80"), usl=Decimal("20.20"), target=Decimal("20.00"), decimals=2),
                dict(kind=Kind.VARIABLE, name_fr="Longueur totale", name_ar="الطول الكلي", severity=major, unit=mm, lsl=Decimal("249.50"), usl=Decimal("250.50"), target=Decimal("250.00"), decimals=2),
                dict(kind=Kind.ATTRIBUTE, name_fr="État de surface", name_ar="حالة السطح", severity=minor, instruction_fr="Aucune rayure, bosse ou trace d'outil visible à 30 cm.", instruction_ar="لا خدش ولا انبعاج ولا أثر أداة مرئي على بعد 30 سم.", photo_on_fail=True),
            ])
            plan(bracket, [
                dict(kind=Kind.VARIABLE, name_fr="Entraxe des trous", name_ar="المسافة بين الثقوب", severity=major, unit=mm, lsl=Decimal("79.80"), usl=Decimal("80.20"), target=Decimal("80.00"), decimals=2),
                dict(kind=Kind.ATTRIBUTE, name_fr="Aspect général", name_ar="المظهر العام", severity=minor, instruction_fr="Pas de bavure ni de marque de choc.", instruction_ar="لا نتوءات ولا آثار صدمات."),
            ])

            wo1 = WorkOrder.objects.create(site=site, code="WO-2026-0101", product=shaft, line=l1, quantity=600, opened_at=now - timedelta(days=2))
            wo2 = WorkOrder.objects.create(site=site, code="WO-2026-0102", product=bracket, line=l2, quantity=400, opened_at=now - timedelta(days=1))
            # Lot sizes 91 to 500 give letters F to H at level II: values agreed by all sources (see data/iso2859_1.json).
            lots = {}
            for code, wo, size, hours in [("LOT-2026-0411", wo1, 120, 30), ("LOT-2026-0412", wo1, 140, 20), ("LOT-2026-0413", wo1, 300, 8),
                                          ("LOT-2026-0414", wo1, 100, 4), ("LOT-2026-0421", wo2, 130, 6), ("LOT-2026-0422", wo2, 260, 2)]:
                lots[code] = Lot.objects.create(site=site, code=code, product=wo.product, size=size, work_order=wo, produced_at=now - timedelta(hours=hours))

        # History through the real services, so the audit log and lot events are genuine.
        def fill(ins, upto, fail_units=()):
            for u in range(1, upto + 1):
                for c in ins.plan_version.characteristics.all():
                    if c.kind == Kind.VARIABLE:
                        value = (c.usl + Decimal("0.05")) if (u in fail_units and c.position == 1) else c.target
                        services.save_result(inspector, ins, {"unit": u, "characteristicId": str(c.id), "value": str(value)})
                    else:
                        services.save_result(inspector, ins, {"unit": u, "characteristicId": str(c.id), "attribute": "PASS"})

        st = {"lotCode": "LOT-2026-0411", "stage": Stage.FINAL, "station": "ST-06"}
        rejected = services.start_inspection(inspector, st)
        fill(rejected, rejected.sample_size, fail_units=(4, 11))
        services.sign(inspector, rejected, {"decision": "REJECTED", "pin": PIN})

        accepted = services.start_inspection(inspector, {**st, "lotCode": "LOT-2026-0412"})
        fill(accepted, accepted.sample_size)
        services.sign(inspector, accepted, {"decision": "ACCEPTED", "pin": PIN})

        in_progress = services.start_inspection(inspector, {**st, "lotCode": "LOT-2026-0414", "station": "ST-07"})
        fill(in_progress, in_progress.sample_size - 3, fail_units=(5,))

        self.stdout.write(self.style.SUCCESS(
            f"Demo data loaded. Users QM-0001, QI-0001, PS-0001, AU-0001, AD-0001 · password from DEMO_PASSWORD · PIN {PIN}.\n"
            f"Held: LOT-2026-0411 ({rejected.reference}) · accepted: LOT-2026-0412 · in progress: {in_progress.reference} · to inspect: LOT-2026-0413, 0421, 0422."))
