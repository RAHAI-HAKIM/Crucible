"""Data for the NCR report (F11), read through the user's site scope."""

from django.utils import timezone

from apps.core.i18n import label
from apps.ncr.selectors import get_ncr_for_user

from .labels import texts


def _when(value):
    return timezone.localtime(value).strftime("%d/%m/%Y %H:%M") if value else ""


def build_ncr_report(user, reference, lang):
    ncr, t = get_ncr_for_user(user, reference), texts(lang)
    context = {
        "t": t,
        "lang": lang,
        "direction": "rtl" if lang == "ar" else "ltr",
        "generated_at": _when(timezone.now()),
        "ncr": {
            "reference": ncr.reference,
            "site": label(ncr.site, lang=lang),
            "lot": ncr.lot.code,
            "inspection": ncr.inspection.reference if ncr.inspection else "",
            "status": t.get(ncr.status, ncr.status),
            "title": ncr.title,
            "description": ncr.description,
            "affected": ncr.affected_quantity,
            "opened_by": ncr.opened_by.full_name,
            "opened_at": _when(ncr.created_at),
            "disposition": t.get(ncr.disposition, ncr.disposition),
            "justification": ncr.justification,
            "decided_by": ncr.decided_by.full_name if ncr.decided_by else "",
            "decided_at": _when(ncr.decided_at),
            "closed_by": ncr.closed_by.full_name if ncr.closed_by else "",
            "closed_at": _when(ncr.closed_at),
        },
        "containment": [
            {"description": a.description, "by": a.done_by.full_name, "date": _when(a.done_at)}
            for a in ncr.containment_actions.all()
        ],
        "defects": [{"reference": link.defect.reference, "title": link.defect.title} for link in ncr.defects.all()],
    }
    return ncr, context
