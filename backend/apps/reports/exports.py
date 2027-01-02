"""Shared, audited tabular exports for F11."""

import csv
import io
import uuid
from collections import Counter
from datetime import date, datetime, time, timedelta

from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import record_audit
from apps.core.scoping import user_site_ids
from apps.masterdata.models import Site
from apps.reports.labels import texts

# (column key, label key in labels.py)
COLUMNS = [
    ("record_type", "record_type"),
    ("reference", "reference"),
    ("site", "site"),
    ("lot", "lot"),
    ("title", "title_field"),
    ("description", "description"),
    ("status", "status"),
    ("severity", "severity"),
    ("quantity", "quantity"),
    ("disposition", "disposition"),
    ("opened_at", "opened_at"),
    ("closed_at", "closed_at"),
    ("closure_status", "closure_status"),
    ("containment_actions", "containment"),
]
HEADERS = [key for key, _ in COLUMNS]


def translated(rows, lang):
    """Headings and fixed values in the report language. Stored codes without a label stay as they are."""
    t = texts(lang)
    coded = {HEADERS.index(name) for name in ("record_type", "status", "disposition", "closure_status")}
    return (
        [t[label_key] for _, label_key in COLUMNS],
        [[t.get(value, value) if i in coded else value for i, value in enumerate(row)] for row in rows],
    )


def _date(value, field):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValidationError({field: "Use an ISO date (YYYY-MM-DD)."}) from None


def period_bounds(params):
    start = _date(params.get("from"), "from")
    end = _date(params.get("to"), "to")
    if end < start:
        raise ValidationError({"to": "The end date must not be before the start date."})
    if (end - start).days > 366:
        raise ValidationError({"to": "A report period cannot exceed 366 days."})
    tz = timezone.get_current_timezone()
    return (
        timezone.make_aware(datetime.combine(start, time.min), tz),
        timezone.make_aware(datetime.combine(end + timedelta(days=1), time.min), tz),
    )


def safe_cell(value):
    if value is None:
        return ""
    if not isinstance(value, str):
        return value
    return "'" + value if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


def period_rows(user, start, end):
    from apps.defects.models import Defect
    from apps.ncr.models import Ncr

    site_ids = user_site_ids(user)
    defects = (
        Defect.objects.filter(site_id__in=site_ids, detected_at__gte=start, detected_at__lt=end)
        .select_related("site", "lot", "severity")
        .order_by("detected_at", "reference")
    )
    ncrs = (
        Ncr.objects.filter(site_id__in=site_ids, created_at__gte=start, created_at__lt=end)
        .select_related("site", "lot")
        .prefetch_related("containment_actions__done_by")
        .order_by("created_at", "reference")
    )

    rows, counts = [], Counter()
    for defect in defects.iterator(chunk_size=500):
        rows.append(
            [
                "nonconformity",
                defect.reference,
                defect.site.code,
                defect.lot.code if defect.lot_id else "",
                defect.title,
                defect.description,
                defect.status,
                defect.severity.code,
                defect.quantity,
                "",
                timezone.localtime(defect.detected_at).isoformat(timespec="minutes"),
                "",
                {"CLOSED": "closed_state", "REJECTED": "rejected_state"}.get(defect.status, "open_state"),
                "",
            ]
        )
        counts[defect.site_id] += 1
    for ncr in ncrs.iterator(chunk_size=500):
        closed_at = ncr.closed_at
        actions = " | ".join(
            f"{action.description} ({action.done_by.full_name}; "
            f"{timezone.localtime(action.done_at).isoformat(timespec='minutes')})"
            for action in ncr.containment_actions.all()
        )
        rows.append(
            [
                "NCR",
                ncr.reference,
                ncr.site.code,
                ncr.lot.code,
                ncr.title,
                ncr.description,
                ncr.status,
                "",
                ncr.affected_quantity,
                ncr.disposition,
                timezone.localtime(ncr.created_at).isoformat(timespec="minutes"),
                timezone.localtime(closed_at).isoformat(timespec="minutes") if closed_at else "",
                "closed_state" if closed_at else "open_state",
                actions,
            ]
        )
        counts[ncr.site_id] += 1
    rows.sort(key=lambda row: (row[10], row[1]))
    return rows, counts


def audit_export(user, filters, counts, file_format):
    export_id = str(uuid.uuid4())
    sites = {site.pk: site for site in Site.objects.filter(pk__in=user_site_ids(user))}
    with transaction.atomic():
        for site in sorted(sites.values(), key=lambda item: item.code) or [None]:
            record_audit(
                actor=user,
                action="EXPORT",
                entity_type="reports.period",
                entity_id=export_id,
                entity_ref=f"period.{file_format}",
                new_values={"export_id": export_id, "filters": filters, "rows": counts.get(site.pk, 0) if site else 0},
                site=site,
            )


def csv_response(rows, filename, headers=HEADERS):
    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(headers)
    writer.writerows([[safe_cell(value) for value in row] for row in rows])
    response = HttpResponse("\ufeff" + output.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


def xlsx_response(rows, filename, headers=HEADERS, rtl=False):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Crucible"
    sheet.sheet_view.rightToLeft = rtl
    sheet.append(headers)
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="24445C")
    for row in rows:
        sheet.append([safe_cell(value) for value in row])
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for column in sheet.columns:
        width = min(48, max(12, max(len(str(cell.value or "")) for cell in column) + 2))
        sheet.column_dimensions[get_column_letter(column[0].column)].width = width
    output = io.BytesIO()
    workbook.save(output)
    response = HttpResponse(
        output.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response
