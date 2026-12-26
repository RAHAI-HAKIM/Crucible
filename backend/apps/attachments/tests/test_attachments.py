from datetime import timedelta

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.accounts.roles import Role
from apps.attachments.models import Attachment
from apps.audit.models import AuditEvent
from apps.core.models import Setting
from apps.defects.tests.helpers import catalogue, png_bytes, report, upload, upload_file
from apps.inspections.tests.helpers import build_world
from tests.factories import make_user


@pytest.fixture
def world(site, users):
    return build_world(site, users)


@pytest.fixture
def cat(db):
    return catalogue()


def post(api, f):
    return api.post("/api/v1/attachments", {"file": f}, format="multipart")


class TestUpload:
    @pytest.mark.parametrize(("fmt", "mime"), [("PNG", "image/png"), ("JPEG", "image/jpeg"), ("WEBP", "image/webp")])
    def test_accepted_types(self, api_as, world, fmt, mime):
        res = post(api_as(world.inspector), upload_file(name=f"a.{fmt.lower()}", fmt=fmt))
        assert res.status_code == 201
        att = Attachment.objects.get(pk=res.json()["id"])
        assert att.content_type == mime and att.defect is None and len(att.sha256) == 64
        assert att.path.is_file() and att.storage_name.startswith("attachments/")
        assert att.original_name == f"a.{fmt.lower()}"

    def test_type_is_sniffed_not_trusted(self, api_as, world):
        fake = upload_file(name="evil.png", data=b"<script>alert(1)</script>", content_type="image/png")
        res = post(api_as(world.inspector), fake)
        assert res.status_code == 400 and res.json()["errors"] == {"file": ["type"]}

    def test_gif_is_refused(self, api_as, world):
        res = post(api_as(world.inspector), upload_file(name="a.gif", fmt="GIF", content_type="image/gif"))
        assert res.status_code == 400 and res.json()["errors"] == {"file": ["type"]}

    def test_setting_narrows_types(self, api_as, world):
        Setting.objects.update_or_create(key="uploads.photo_types", defaults={"value": ["image/jpeg"]})
        res = post(api_as(world.inspector), upload_file())
        assert res.status_code == 400 and res.json()["errors"] == {"file": ["type"]}

    def test_size_limit(self, api_as, world):
        Setting.objects.update_or_create(key="uploads.max_photo_bytes", defaults={"value": 50})
        res = post(api_as(world.inspector), upload_file(data=png_bytes(size=(64, 64))))
        assert res.status_code == 400 and res.json()["errors"] == {"file": ["size"]}

    def test_missing_file(self, api_as, world):
        res = api_as(world.inspector).post("/api/v1/attachments", {}, format="multipart")
        assert res.status_code == 400 and res.json()["errors"] == {"file": ["required"]}

    def test_path_in_name_is_dropped(self, api_as, world):
        res = post(api_as(world.inspector), upload_file(name="../../etc/passwd.png"))
        assert Attachment.objects.get(pk=res.json()["id"]).original_name == "passwd.png"

    @pytest.mark.parametrize("role", [Role.AUDITOR, Role.ADMINISTRATOR, Role.ACTION_OWNER])
    def test_roles_without_report_right(self, api_as, world, role):
        assert post(api_as(world.users[role]), upload_file()).status_code == 403


class TestDownload:
    def test_unlinked_only_for_the_uploader(self, api_as, world):
        att_id = upload(api_as(world.inspector))
        res = api_as(world.inspector).get(f"/api/v1/attachments/{att_id}/download")
        assert res.status_code == 200 and res["Content-Type"] == "image/png"
        assert res["X-Content-Type-Options"] == "nosniff" and res["Content-Disposition"].startswith("attachment;")
        assert b"".join(res.streaming_content) == Attachment.objects.get(pk=att_id).path.read_bytes()
        assert api_as(world.qm).get(f"/api/v1/attachments/{att_id}/download").status_code == 404

    def test_linked_follows_the_defect(self, api_as, world, cat, other_site):
        api = api_as(world.inspector)
        att_id = upload(api)
        assert report(api, world, cat, attachmentIds=[att_id]).status_code == 201
        assert api_as(world.qm).get(f"/api/v1/attachments/{att_id}/download").status_code == 200
        assert api_as(world.users[Role.AUDITOR]).get(f"/api/v1/attachments/{att_id}/download").status_code == 200
        assert api_as(world.users[Role.ACTION_OWNER]).get(f"/api/v1/attachments/{att_id}/download").status_code == 404
        stranger = make_user("QM-9999", Role.QUALITY_MANAGER, sites=[other_site])
        assert api_as(stranger).get(f"/api/v1/attachments/{att_id}/download").status_code == 404

    def test_administrator_downloads_evidence_of_assigned_sites_only(self, api_as, world, cat, other_site):
        """Spec §5.2 "Export reports and evidence": Yes for the administrator; site scoping still applies."""
        att_id = upload(api_as(world.inspector))
        dref = report(api_as(world.inspector), world, cat, attachmentIds=[att_id]).json()["reference"]
        admin = api_as(world.users[Role.ADMINISTRATOR])
        res = admin.get(f"/api/v1/attachments/{att_id}/download")
        assert res.status_code == 200 and res["Content-Disposition"].startswith("attachment;")
        assert b"".join(res.streaming_content) == Attachment.objects.get(pk=att_id).path.read_bytes()
        # no defect pages for the administrator
        assert admin.get("/api/v1/defects").status_code == 403
        assert admin.get(f"/api/v1/defects/{dref}").status_code == 403
        other_admin = make_user("AD-9999", Role.ADMINISTRATOR, sites=[other_site])
        assert api_as(other_admin).get(f"/api/v1/attachments/{att_id}/download").status_code == 404
        # an administrator's own unlinked upload is not someone else's evidence
        assert admin.get(f"/api/v1/attachments/{upload(api_as(world.inspector))}/download").status_code == 404

    def test_anonymous(self, api, world):
        assert api.get("/api/v1/attachments/00000000-0000-0000-0000-000000000000/download").status_code == 401


class TestLinkAndPurge:
    def test_cannot_claim_someone_elses_upload(self, api_as, world, cat):
        att_id = upload(api_as(world.qm))
        res = report(api_as(world.inspector), world, cat, attachmentIds=[att_id])
        assert res.status_code == 400 and res.json()["errors"] == {"attachmentIds": ["invalid"]}

    def test_cannot_claim_twice(self, api_as, world, cat):
        api = api_as(world.inspector)
        att_id = upload(api)
        assert report(api, world, cat, attachmentIds=[att_id]).status_code == 201
        assert report(api, world, cat, attachmentIds=[att_id]).status_code == 400

    def test_purge_orphans(self, api_as, world, cat):
        api = api_as(world.inspector)
        old, linked, fresh = upload(api), upload(api), upload(api)
        report(api, world, cat, attachmentIds=[linked])
        Attachment.objects.filter(pk__in=[old, linked]).update(uploaded_at=timezone.now() - timedelta(hours=25))
        call_command("purge_orphan_attachments")
        assert set(Attachment.objects.values_list("id", flat=True).iterator()) == {
            Attachment.objects.get(pk=linked).pk,
            Attachment.objects.get(pk=fresh).pk,
        }
        assert AuditEvent.objects.filter(action="ATTACHMENT_PURGED").count() == 1

    def test_purge_removes_the_file_after_commit(self, api_as, world, django_capture_on_commit_callbacks):
        att_id = upload(api_as(world.inspector))
        Attachment.objects.filter(pk=att_id).update(uploaded_at=timezone.now() - timedelta(hours=30))
        path = Attachment.objects.get(pk=att_id).path
        with django_capture_on_commit_callbacks(execute=True):
            call_command("purge_orphan_attachments")
        assert not path.exists()
