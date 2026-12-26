"""Variable lot rules, isolated so the team (or a later F6/SOMEMI decision) changes them in one place.

Current rules come from spec v1.2 only:
- F4: a rejected lot goes on hold.  F6: a critical defect holds the lot automatically.
- F6: only a quality manager can release a held lot, with a reason.
"""

from apps.lots.models import LotStatus

HOLD_TRIGGERS = frozenset({"INSPECTION_REJECTED", "CRITICAL_DEFECT", "MANUAL"})

# Precondition functions run by release_lot(); each takes (lot, actor) and raises an ApiError to refuse.
# Empty in v1 (decision 10): future NCR, containment, disposition or re-inspection rules go here.
RELEASE_PRECONDITIONS: list = []

ALLOWED_TRANSITIONS: dict[str, frozenset[str]] = {
    LotStatus.IN_PRODUCTION: frozenset({LotStatus.AWAITING, LotStatus.IN_INSPECTION, LotStatus.HELD, LotStatus.CLOSED}),
    LotStatus.AWAITING: frozenset({LotStatus.IN_INSPECTION, LotStatus.HELD, LotStatus.CLOSED}),
    LotStatus.IN_INSPECTION: frozenset(
        {LotStatus.ACCEPTED, LotStatus.HELD, LotStatus.AWAITING, LotStatus.IN_PRODUCTION}
    ),
    LotStatus.ACCEPTED: frozenset({LotStatus.IN_INSPECTION, LotStatus.AWAITING, LotStatus.HELD, LotStatus.CLOSED}),
    LotStatus.HELD: frozenset({LotStatus.RELEASED}),  # only through release_lot()
    LotStatus.RELEASED: frozenset({LotStatus.IN_INSPECTION, LotStatus.AWAITING, LotStatus.HELD, LotStatus.CLOSED}),
    LotStatus.CLOSED: frozenset(),
}
