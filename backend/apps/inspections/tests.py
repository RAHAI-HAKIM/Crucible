from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import Role, User, UserRole, UserSite
from apps.audit.models import AuditEvent
from apps.masterdata.models import Lot, Site
from apps.plans.models import Kind

from .sampling import SamplingUnavailable, sampling_plan


class SamplingTests(TestCase):
    def test_boundaries_level_ii_aql_2_5(self):
        for size, expected in [(91, ("F", 20, 1, 2)), (150, ("F", 20, 1, 2)), (151, ("G", 32, 2, 3)), (280, ("G", 32, 2, 3)),
                               (281, ("H", 50, 3, 4)), (500, ("H", 50, 3, 4)), (501, ("J", 80, 5, 6)), (3200, ("K", 125, 7, 8))]:
            with self.subTest(size=size):
                p = sampling_plan(size, "II", "2.5")
                self.assertEqual((p.code_letter, p.sample_size, p.ac, p.re), expected)

    def test_unverified_cells_are_refused_not_guessed(self):
        for size in (10, 60, 600000):  # letters B, E, Q at AQL 2.5: sources disagree
            with self.subTest(size=size), self.assertRaises(SamplingUnavailable):
                sampling_plan(size, "II", "2.5")
        with self.assertRaises(SamplingUnavailable):
            sampling_plan(120, "II", "1.0")


class F4ApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)

    def client_for(self, work_id):
        c = APIClient()
        c.force_authenticate(User.objects.get(work_id=work_id))
        return c

    def test_unauthenticated_is_401(self):
        self.assertEqual(APIClient().get("/api/v1/auth/me").status_code, 401)

    def test_full_flow_reject_holds_lot(self):
        c = self.client_for("QI-0001")
        e = c.get("/api/v1/lots/LOT-2026-0413/eligibility", {"stage": "FINAL"}).json()
        self.assertTrue(e["eligible"])
        r = c.post("/api/v1/inspections", {"lotCode": "LOT-2026-0413", "stage": "FINAL", "station": "ST-05", "planId": e["plan"]["id"]}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        ref = r.json()["id"]
        ins = c.get(f"/api/v1/inspections/{ref}").json()
        self.assertEqual((ins["sampling"]["sampleSize"], ins["sampling"]["acceptanceNumber"], ins["sampling"]["rejectionNumber"]), (50, 3, 4))
        chars = ins["characteristics"]
        for u in range(1, 51):
            for ch in chars:
                body = {"unit": u, "characteristicId": ch["id"], "expectedVersion": 0}
                if ch["type"] == "VARIABLE":
                    body["value"] = ch["usl"] + 0.1 if u <= 4 and ch["code"] == "C-01" else ch["nominal"]
                else:
                    body["attribute"] = "PASS"
                self.assertEqual(c.put(f"/api/v1/inspections/{ref}/results", body, format="json").status_code, 200)
        reco = c.get(f"/api/v1/inspections/{ref}/recommendation").json()
        self.assertEqual((reco["status"], reco["nonconformingUnits"]), ("REJECT", 4))
        version = c.get(f"/api/v1/inspections/{ref}").json()["version"]
        bad = c.post(f"/api/v1/inspections/{ref}/sign", {"decision": "REJECTED", "pin": "0000", "expectedVersion": version}, format="json")
        self.assertEqual((bad.status_code, bad.json()["attemptsRemaining"]), (422, 2))
        ok = c.post(f"/api/v1/inspections/{ref}/sign", {"decision": "REJECTED", "pin": "2468", "expectedVersion": version}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertEqual(ok.json()["lotStatus"], "HELD")
        self.assertEqual(Lot.objects.get(code="LOT-2026-0413").status, "HELD")
        # signed: no more changes (S7)
        again = c.put(f"/api/v1/inspections/{ref}/results", {"unit": 1, "characteristicId": chars[0]["id"], "value": 20, "correctionReason": "x"}, format="json")
        self.assertEqual(again.status_code, 409)
        self.assertTrue(AuditEvent.objects.filter(entity="Inspection", entity_id=ref, action="SIGNED").exists())

    def test_server_decides_pass_or_fail(self):
        c = self.client_for("QI-0001")
        ins = c.get("/api/v1/inspections/INS-2026-0003").json()
        var = next(ch for ch in ins["characteristics"] if ch["type"] == "VARIABLE")
        unit = ins["resumeAt"]["unit"]
        r = c.put("/api/v1/inspections/INS-2026-0003/results", {"unit": unit, "characteristicId": var["id"], "value": var["usl"] + 1}, format="json")
        self.assertEqual(r.json()["entry"]["result"], "FAIL")

    def test_decision_against_proposal_needs_reason(self):
        c = self.client_for("QI-0001")
        ref = "INS-2026-0003"
        ins = c.get(f"/api/v1/inspections/{ref}").json()
        for u in range(1, ins["sampling"]["sampleSize"] + 1):
            for ch in ins["characteristics"]:
                body = {"unit": u, "characteristicId": ch["id"]}
                body.update({"value": ch["nominal"]} if ch["type"] == "VARIABLE" else {"attribute": "PASS"})
                c.put(f"/api/v1/inspections/{ref}/results", body, format="json")  # already recorded ones answer 409; fine
        self.assertEqual(c.get(f"/api/v1/inspections/{ref}/recommendation").json()["status"], "ACCEPT")
        r = c.post(f"/api/v1/inspections/{ref}/sign", {"decision": "REJECTED", "pin": "2468"}, format="json")
        self.assertEqual((r.status_code, r.json()["code"]), (400, "override_reason_required"))
        r = c.post(f"/api/v1/inspections/{ref}/sign", {"decision": "REJECTED", "pin": "2468", "overrideReason": "Burrs seen on several parts"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

    def test_roles_and_sites(self):
        auditor = self.client_for("AU-0001")
        self.assertEqual(auditor.get("/api/v1/inspections/INS-2026-0001").status_code, 200)
        self.assertEqual(auditor.post("/api/v1/inspections", {"lotCode": "LOT-2026-0421", "stage": "FINAL", "station": "AS-11"}, format="json").status_code, 403)
        self.assertEqual(self.client_for("QI-0001").post("/api/v1/lots/LOT-2026-0411/release", {"reason": "ok"}, format="json").status_code, 403)
        other = Site.objects.create(code="OTHER", name_fr="Autre")
        outsider = User.objects.create_user("QI-9999", "pw-test", full_name="Outsider")
        UserRole.objects.create(user=outsider, role=Role.QUALITY_MANAGER)
        UserSite.objects.create(user=outsider, site=other)
        c = APIClient()
        c.force_authenticate(outsider)
        self.assertEqual(c.get("/api/v1/inspections/INS-2026-0001").status_code, 404)
        self.assertEqual(c.get("/api/v1/lots/LOT-2026-0411").status_code, 404)

    def test_release_needs_reason_and_quality_manager(self):
        qm = self.client_for("QM-0001")
        lot = qm.get("/api/v1/lots/LOT-2026-0411").json()
        self.assertTrue(lot["allowedActions"]["canRelease"])
        self.assertEqual(qm.post("/api/v1/lots/LOT-2026-0411/release", {"reason": "", "expectedVersion": lot["version"]}, format="json").status_code, 400)
        r = qm.post("/api/v1/lots/LOT-2026-0411/release", {"reason": "Sorted 100 %, conforming", "expectedVersion": lot["version"]}, format="json")
        self.assertEqual(r.json()["status"], "RELEASED")

    def test_audit_is_append_only(self):
        e = AuditEvent.objects.first()
        with self.assertRaises(RuntimeError):
            e.save()
        with self.assertRaises(RuntimeError):
            e.delete()

    def test_database_rejects_inconsistent_characteristic(self):
        from apps.plans.models import Characteristic
        c = Characteristic.objects.filter(kind=Kind.VARIABLE).first()
        with self.assertRaises(IntegrityError), transaction.atomic():
            Characteristic.objects.filter(pk=c.pk).update(lsl=c.usl + 1)
