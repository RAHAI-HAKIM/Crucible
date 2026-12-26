import io
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

from apps.masterdata import models as md
from tests.factories import severity


def png_bytes(size=(4, 4), fmt="PNG") -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, (200, 30, 30)).save(buf, format=fmt)
    return buf.getvalue()


def upload_file(name="photo.png", fmt="PNG", data=None, content_type="image/png"):
    return SimpleUploadedFile(name, data if data is not None else png_bytes(fmt=fmt), content_type=content_type)


def catalogue():
    """Two categories, three codes, a zone. Returns a dict of the rows."""
    crit = severity("CRITICAL")
    major = severity("MAJOR")
    severity("MINOR")
    surf = md.DefectCategory.objects.create(code="SURF", name_fr="Surface", name_en="Surface")
    dim = md.DefectCategory.objects.create(code="DIM", name_fr="Dimension", name_en="Dimension")
    other = md.DefectCategory.objects.create(code="OTH", name_fr="Autre", is_other=True)
    scratch = md.DefectCode.objects.create(code="SCR-01", name_fr="Rayure", category=surf, default_severity=major)
    crack = md.DefectCode.objects.create(code="CRK-01", name_fr="Fissure", category=surf, default_severity=crit)
    oversize = md.DefectCode.objects.create(code="DIM-01", name_fr="Hors cote", category=dim, default_severity=major)
    zone = md.PartZone.objects.create(code="Z-TOP", name_fr="Face supérieure", position=1)
    return {
        "surf": surf,
        "dim": dim,
        "other": other,
        "scratch": scratch,
        "crack": crack,
        "oversize": oversize,
        "zone": zone,
    }


def routine_payload(w, cat, **over) -> dict:
    body = {
        "source": "ROUTINE_OPERATION",
        "inspectionId": None,
        "unit": None,
        "characteristicId": None,
        "lotCode": w.lot.code,
        "lineId": str(w.line.pk),
        "station": w.station.code,
        "shiftId": str(w.shift.pk),
        "detectedAt": (timezone.now() - timedelta(minutes=5)).isoformat(),
        "code": cat["scratch"].code,
        "title": "Rayure sur la face",
        "description": "Visible à l'œil nu",
        "suggestedCategoryId": str(cat["surf"].pk),
        "severity": "MAJOR",
        "quantity": 2,
        "locationZoneId": str(cat["zone"].pk),
        "attachmentIds": [],
    }
    body.update(over)
    return body


def report(api, w, cat, **over):
    return api.post("/api/v1/defects", routine_payload(w, cat, **over), format="json")


def upload(api, **kw) -> str:
    res = api.post("/api/v1/attachments", {"file": upload_file(**kw)}, format="multipart")
    assert res.status_code == 201, res.json()
    return res.json()["id"]
