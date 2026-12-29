from apps.accounts.permissions import user_can
from apps.ncr.models import Ncr, NcrStatus


def summary(ncr: Ncr) -> dict:
    return {
        "reference": ncr.reference,
        "status": ncr.status,
        "title": ncr.title,
        "lot_code": ncr.lot.code,
        "lot_held": ncr.lot.status == "HELD",
        "affected_quantity": ncr.affected_quantity,
        "disposition": ncr.disposition or None,
        "created_at": ncr.created_at,
        "version": ncr.version,
    }


def allowed_actions(ncr: Ncr, user) -> dict:
    return {
        "can_contain": ncr.status in (NcrStatus.OPEN, NcrStatus.CONTAINED) and user_can(user, "ncr.contain"),
        "can_disposition": ncr.status == NcrStatus.CONTAINED and user_can(user, "ncr.disposition"),
        "can_close": ncr.status == NcrStatus.DISPOSITIONED and user_can(user, "ncr.disposition"),
    }


def detail(ncr: Ncr, user) -> dict:
    return {
        "reference": ncr.reference,
        "site_id": str(ncr.site_id),
        "lot_code": ncr.lot.code,
        "inspection_id": str(ncr.inspection_id) if ncr.inspection_id else None,
        "status": ncr.status,
        "title": ncr.title,
        "description": ncr.description,
        "affected_quantity": ncr.affected_quantity,
        "opened_by": str(ncr.opened_by_id),
        "disposition": ncr.disposition or None,
        "justification": ncr.justification,
        "decided_by": str(ncr.decided_by_id) if ncr.decided_by_id else None,
        "decided_at": ncr.decided_at,
        "disposition_done_at": ncr.disposition_done_at,
        "closed_by": str(ncr.closed_by_id) if ncr.closed_by_id else None,
        "closed_at": ncr.closed_at,
        "version": ncr.version,
        "created_at": ncr.created_at,
        "updated_at": ncr.updated_at,
        "lot": {
            "code": ncr.lot.code,
            "status": ncr.lot.status,
            "held": ncr.lot.status == "HELD",
            "version": ncr.lot.version,
        },
        "defects": [
            {"reference": link.defect.reference, "title": link.defect.title, "status": link.defect.status}
            for link in ncr.defects.all()
        ],
        "containment_actions": [
            {
                "description": action.description,
                "done_by": str(action.done_by_id),
                "done_at": action.done_at,
            }
            for action in ncr.containment_actions.all()
        ],
        "allowed_actions": allowed_actions(ncr, user),
    }
