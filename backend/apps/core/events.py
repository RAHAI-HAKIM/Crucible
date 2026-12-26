"""After-commit domain events (section 14.2, clarified in 15.1 and 16.3).

A service calls `emit("lot.held", lot_id=...)` inside its transaction. Each subscriber is registered with
Django's `transaction.on_commit()`, so it runs only if the transaction commits and never on rollback.

Limitations (deliberate, documented in docs/architecture.md): callbacks live only in process memory, run
in the same request after the commit, are not retried, and leave no delivery record. A subscriber that
fails cannot undo the committed business change: its error is caught and logged with the request ID, and
the other subscribers still run. Anything that must not be lost needs its own recovery path (inspection
tasks have the idempotent `generate_inspection_tasks` command). Reliable notifications (F8) will need a
transactional outbox; it is not built now.

Payloads must be JSON-serialisable (ids and plain values), so an outbox can later store them unchanged.
"""

import json
import logging
from collections import defaultdict
from collections.abc import Callable

from django.db import transaction

logger = logging.getLogger("crucible.events")

EVENT_NAMES = frozenset(
    {
        "lot.created",
        "lot.status_changed",
        "lot.held",
        "lot.released",
        "plan.version_approved",
        "inspection.signed",
    }
)

_subscribers: dict[str, list[Callable[..., None]]] = defaultdict(list)


def subscribe(name: str, handler: Callable[..., None]) -> None:
    if name not in EVENT_NAMES:
        raise ValueError(f"Unknown event {name!r}")
    if handler not in _subscribers[name]:
        _subscribers[name].append(handler)


def unsubscribe(name: str, handler: Callable[..., None]) -> None:
    if handler in _subscribers.get(name, []):
        _subscribers[name].remove(handler)


def subscribers(name: str) -> list[Callable[..., None]]:
    return list(_subscribers.get(name, []))


def _run(name: str, handler: Callable[..., None], payload: dict) -> None:
    try:
        handler(**payload)
    except Exception:  # noqa: BLE001 - a subscriber must never break the request after commit
        logger.exception("Event subscriber failed", extra={"event": name, "handler": repr(handler)})


def emit(name: str, **payload) -> None:
    if name not in EVENT_NAMES:
        raise ValueError(f"Unknown event {name!r}")
    json.dumps(payload)  # raises TypeError for anything an outbox could not store
    for handler in subscribers(name):
        transaction.on_commit(lambda h=handler: _run(name, h, dict(payload)))
