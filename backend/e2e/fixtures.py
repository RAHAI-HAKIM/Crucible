"""E2E fixtures and database checks, run through `manage.py shell` (see README). Prints one JSON line.

Usage (from lib.js): E2E_OP=<op> E2E_ARG=<json> python manage.py shell -c "exec(open('e2e/fixtures.py').read())"
Writes only to the database named by POSTGRES_DB, which must be a scratch database.
"""

import json
import os

from django.conf import settings

assert settings.DATABASES["default"]["NAME"] != "crucible", "use a scratch database for e2e"
op = os.environ["E2E_OP"]
arg = json.loads(os.environ.get("E2E_ARG", "{}"))
out = None


def _user_id(work_id):
    from apps.accounts.models import User

    return User.objects.get(work_id=work_id).pk


if op == "new_lot":
    # a fresh AWAITING lot cloned from a template lot of the site, with its every-lot task generated
    from apps.inspections import tasks
    from apps.lots.models import Lot

    lot = Lot.objects.get(code=arg["template"])
    lot.pk = None
    lot.code = arg["code"]
    lot.status = "AWAITING"
    lot.version = 0
    lot.save()
    tasks.generate_all()
    out = {"lot": lot.code}

elif op == "results":
    from apps.inspections.models import Result

    rows = Result.objects.filter(unit__inspection__reference=arg["ref"]).select_related("recorded_by", "unit")
    out = [{"unit": r.unit.number, "char": str(r.characteristic_id), "by": r.recorded_by.work_id} for r in rows]

elif op == "keys":
    from apps.core.models import IdempotencyRecord

    out = [{"key": r.key, "user": r.user.work_id} for r in IdempotencyRecord.objects.filter(key__in=arg["keys"])]

elif op == "defects":
    from apps.defects.models import Defect

    out = [{"ref": d.reference, "by": d.reported_by.work_id} for d in Defect.objects.filter(title=arg["title"])]

elif op == "refusals":
    from apps.audit.models import AuditEvent

    qs = AuditEvent.objects.filter(action="QUEUE_OWNER_MISMATCH", entity_id__in=arg["keys"])
    out = [
        {"key": e.entity_id, "actor": e.actor.work_id, "site": e.site_id, "reason": e.new_values["reason"]} for e in qs
    ]

elif op == "kill_sessions":
    # ends every server-side session of one user, as an expiry would (the browser keeps its cookie)
    from django.contrib.sessions.models import Session

    killed = 0
    for sess in Session.objects.all():
        if sess.get_decoded().get("_auth_user_id") == str(_user_id(arg["workId"])):
            sess.delete()
            killed += 1
    out = {"killed": killed}

elif op == "sessions":
    from django.contrib.sessions.models import Session

    uid = str(_user_id(arg["workId"]))
    out = {"count": sum(1 for s in Session.objects.all() if s.get_decoded().get("_auth_user_id") == uid)}

elif op == "defect_count":
    # independent count of the defects of some sites, for comparing the inbox with the database
    from datetime import timedelta

    from django.db.models import Q
    from django.utils import timezone

    from apps.defects.models import Defect

    qs = Defect.objects.filter(site__code__in=arg["sites"])
    f = arg.get("filters", {})
    if "severity" in f:
        qs = qs.filter(severity__code=f["severity"])
    if "status" in f:
        qs = qs.filter(status=f["status"])
    if "source" in f:
        qs = qs.filter(source=f["source"])
    if "line" in f:
        qs = qs.filter(Q(process_area_id=f["line"]) | Q(process_area__isnull=True, line_id=f["line"]))
    if "shift" in f:
        qs = qs.filter(shift_id=f["shift"])
    if "category" in f:
        qs = qs.filter(category_id=f["category"])
    if "hours" in f:
        qs = qs.filter(detected_at__gte=timezone.now() - timedelta(hours=f["hours"]))
    if "q" in f:
        qs = qs.filter(Q(reference__icontains=f["q"]) | Q(title__icontains=f["q"]) | Q(lot__code__icontains=f["q"]))
    out = {"count": qs.count()}

elif op == "export_events":
    from apps.audit.models import AuditEvent

    qs = (
        AuditEvent.objects.filter(action="EXPORT", entity_id=arg["exportId"])
        if arg.get("exportId")
        else (AuditEvent.objects.filter(action="EXPORT").order_by("-id")[: arg.get("last", 5)])
    )
    out = [
        {
            "actor": e.actor.work_id if e.actor_id else None,
            "site": e.site.code if e.site_id else None,
            "exportId": e.entity_id,
            "rows": (e.new_values or {}).get("rows"),
            "filters": (e.new_values or {}).get("filters"),
        }
        for e in qs
    ]

elif op == "shift_audit":
    # NF5 stage 2b-4: the shift audit written with DEFECT_REPORTED, for the defect with this reference or description
    from django.db.models import Q

    from apps.audit.models import AuditEvent
    from apps.defects.models import Defect

    d = Defect.objects.get(Q(reference=arg["ref"]) if "ref" in arg else Q(description=arg["text"]))
    ev = AuditEvent.objects.filter(action="DEFECT_REPORTED", entity_ref=d.reference).first()
    out = {"ref": d.reference, "shift": (ev.new_values or {}).get("shift") if ev else None}

elif op == "defects_by_text":
    # offline submission check: defects with this description, and their DEFECT_REPORTED audit events
    from apps.audit.models import AuditEvent
    from apps.defects.models import Defect

    refs = list(Defect.objects.filter(description=arg["text"]).values_list("reference", flat=True))
    events = AuditEvent.objects.filter(action="DEFECT_REPORTED", entity_ref__in=refs)
    out = {
        "refs": refs,
        "audits": events.count(),
        "origins": [(e.new_values or {}).get("shift", {}).get("reported_origin") for e in events],
    }

elif op == "result_audits":
    # offline submission check: RESULT_RECORDED audit events of one inspection
    from apps.audit.models import AuditEvent

    out = AuditEvent.objects.filter(action="RESULT_RECORDED", entity_ref=arg["ref"]).count()

elif op == "site_of_defect":
    from apps.defects.models import Defect

    out = {"site": Defect.objects.get(reference=arg["ref"]).site.code}

elif op == "set_sites":
    # C3 site-change test: give one user exactly these sites (codes); the first is the default site. Returns the old.
    from apps.accounts.models import User, UserSite
    from apps.masterdata.models import Site

    user = User.objects.get(work_id=arg["workId"])
    old = {
        "sites": sorted(UserSite.objects.filter(user=user).values_list("site__code", flat=True)),
        "default": user.default_site.code if user.default_site_id else None,
    }
    sites = list(Site.objects.filter(code__in=arg["sites"]))
    UserSite.objects.filter(user=user).exclude(site__in=sites).delete()
    for s in sites:
        UserSite.objects.get_or_create(user=user, site=s)
    user.default_site = next(s for s in sites if s.code == (arg.get("default") or arg["sites"][0]))
    user.save(update_fields=["default_site"])
    out = old

elif op == "temp_shift":
    # Decision 35 test: an extra Oran shift 10:00-11:00 overlapping shift A, so no single shift applies there.
    from datetime import time

    from apps.masterdata.models import Shift, Site

    if arg.get("action") == "add":
        site = Site.objects.get(code="DZ-ORN")
        Shift.objects.update_or_create(
            site=site,
            code="X-OVERLAP",
            defaults={"name_fr": "Chevauchement", "starts_at": time(10), "ends_at": time(11), "active": True},
        )
    else:
        for s in Shift.objects.filter(code="X-OVERLAP"):
            try:
                s.delete()
            except Exception:  # referenced by a report: keep the row, inactive
                Shift.objects.filter(pk=s.pk).update(active=False)
    out = list(Shift.objects.filter(code="X-OVERLAP", active=True).values_list("code", flat=True))

print("E2E_JSON " + json.dumps(out))
