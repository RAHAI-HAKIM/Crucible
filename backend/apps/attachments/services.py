import hashlib
import io
import logging
import os
import re
import uuid
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from PIL import Image, UnidentifiedImageError

from apps.accounts.permissions import user_can
from apps.attachments.models import Attachment
from apps.audit.services import record_audit
from apps.core.errors import ApiError
from apps.core.settings_registry import get_setting

logger = logging.getLogger("crucible.attachments")

# Pillow format -> MIME type and extension. Only these can ever be accepted; the setting narrows them.
IMAGE_FORMATS = {"JPEG": ("image/jpeg", "jpg"), "PNG": ("image/png", "png"), "WEBP": ("image/webp", "webp")}
MAX_PHOTOS_PER_DEFECT = 5  # spec F5: "up to five photos"


def _file_error(code: str):
    return ValidationError({"file": ValidationError(code, code=code)})


def _sniff(data: bytes) -> tuple[str, str]:
    try:
        with Image.open(io.BytesIO(data)) as img:
            fmt = img.format
            img.verify()  # structural check of the whole file
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise _file_error("type") from None
    if fmt not in IMAGE_FORMATS:
        raise _file_error("type")
    return IMAGE_FORMATS[fmt]


def _safe_name(name: str) -> str:
    base = os.path.basename(name or "").strip() or "photo"
    base = re.sub(r"[\x00-\x1f\\/]", "_", base)
    return base[:200]


def store_upload(uploaded_file, *, user) -> Attachment:
    if not user_can(user, "defect.report"):
        raise ApiError("Your role does not allow this action.", code="permission_denied")
    if uploaded_file is None:
        raise _file_error("required")
    max_bytes = int(get_setting("uploads.max_photo_bytes"))
    if uploaded_file.size > max_bytes:
        raise _file_error("size")
    data = uploaded_file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise _file_error("size")
    if not data:
        raise _file_error("required")
    content_type, ext = _sniff(data)
    if content_type not in set(get_setting("uploads.photo_types")):
        raise _file_error("type")

    now = timezone.now()
    storage_name = f"attachments/{now:%Y/%m}/{uuid.uuid4().hex}.{ext}"
    path = Path(settings.MEDIA_ROOT) / storage_name
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "xb") as fh:
        fh.write(data)
    os.chmod(path, 0o640)
    try:
        return Attachment.objects.create(
            storage_name=storage_name,
            original_name=_safe_name(uploaded_file.name),
            content_type=content_type,
            size=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            uploaded_by=user,
        )
    except Exception:
        path.unlink(missing_ok=True)
        raise


def claim_for_defect(ids, *, user, defect, existing: int = 0) -> list[Attachment]:
    """Link the user's own unlinked uploads to a defect. Call inside the defect's transaction."""
    ids = list(dict.fromkeys(str(i) for i in (ids or [])))
    if existing + len(ids) > MAX_PHOTOS_PER_DEFECT:
        raise ValidationError({"attachments": ValidationError("max5", code="max5")})
    if not ids:
        return []
    try:
        uuids = [uuid.UUID(i) for i in ids]
    except ValueError:
        raise ValidationError({"attachment_ids": ValidationError("invalid", code="invalid")}) from None
    rows = list(Attachment.objects.select_for_update().filter(id__in=uuids, uploaded_by=user, defect__isnull=True))
    if len(rows) != len(uuids):
        raise ValidationError({"attachment_ids": ValidationError("invalid", code="invalid")})
    now = timezone.now()
    for row in rows:
        row.defect = defect
        row.linked_at = now
        row.save(update_fields=["defect", "linked_at"])
    return rows


def purge_orphans(*, now=None) -> int:
    hours = get_setting("uploads.orphan_purge_hours")
    if hours is None:
        return 0
    cutoff = (now or timezone.now()) - timedelta(hours=int(hours))
    count = 0
    for row in Attachment.objects.filter(defect__isnull=True, uploaded_at__lt=cutoff).iterator():
        with transaction.atomic():
            locked = Attachment.objects.select_for_update().filter(pk=row.pk, defect__isnull=True).first()
            if locked is None:
                continue
            path = locked.path
            record_audit(
                actor=None,
                action="ATTACHMENT_PURGED",
                entity=locked,
                entity_ref=locked.original_name,
                old_values={"size": locked.size, "sha256": locked.sha256, "uploaded_by": str(locked.uploaded_by_id)},
            )
            locked.delete()
            transaction.on_commit(lambda p=path: p.unlink(missing_ok=True))
            count += 1
    return count


def can_download(user, attachment: Attachment) -> bool:
    """An unlinked upload: its uploader only. A linked photo: anyone who may see the defect (`defect.view`)
    or export evidence (`defect.export`, spec §5.2 "Export reports and evidence", which includes the
    administrator), and only for the defect's site. `defect.export` gives no inbox or detail access."""
    if attachment.defect_id is None:
        return attachment.uploaded_by_id == user.pk
    from apps.core.scoping import user_site_ids

    allowed = user_can(user, "defect.view") or user_can(user, "defect.export")
    return allowed and attachment.defect.site_id in user_site_ids(user)
