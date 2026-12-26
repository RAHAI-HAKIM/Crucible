"""Idempotency-Key support for retried writes (offline replays from the sync centre).

Same key + same request + same user -> the stored first response is returned again (header Idempotent-Replayed).
Same key + other request             -> 409 idempotency_mismatch.
Same key already used by another user -> 409 queue_owner_mismatch, nothing written (Stage 6.2): a key names one
                                        logical operation, so it has at most one committed effect, whoever sends it.
The record is written in the same transaction as the business change, so a failed request leaves no record and
can simply be retried. Only successful (2xx) responses are stored. Requests with the same key are serialized by
a PostgreSQL transaction-level advisory lock on the key.

Retention: records are kept indefinitely. There is deliberately no purge job: deleting a record would let a late
replay of the same queued operation commit a second time.

Queue owner (Stage 6.2, decision 30): a replay carries the X-Crucible-Queue-Owner token of the user who captured
it (apps.core.queue_owner). It is checked before any lookup, domain write or record: a token that is not genuine
gives 409 queue_owner_invalid, a token of another user 409 queue_owner_mismatch. Refusals are audited as
QUEUE_OWNER_MISMATCH without a site, so only administrators see them (decision 20).
"""

import functools
import hashlib
import json

from django.core.serializers.json import DjangoJSONEncoder
from django.db import IntegrityError, connection, transaction
from rest_framework.response import Response

from apps.audit.services import record_audit
from apps.core import queue_owner
from apps.core.errors import IdempotencyMismatch, QueueOwnerInvalid, QueueOwnerMismatch
from apps.core.models import IdempotencyRecord

HEADER = "Idempotency-Key"
MAX_KEY = 100


class _Rollback(Exception):
    def __init__(self, response):
        self.response = response


class _ForeignKey(Exception):
    """The key was already committed by another user."""


def _refuse(request, key: str, reason: str, claimed: str | None, error):
    record_audit(
        actor=request.user,
        action="QUEUE_OWNER_MISMATCH",
        entity_type="core.idempotency",
        entity_id=(key or "-")[:64],
        entity_ref=request.path[:80],
        new_values={"method": request.method, "path": request.path, "reason": reason, "claimedOwner": claimed},
    )
    raise error()


def _check_owner(request, key: str) -> None:
    token = request.headers.get(queue_owner.HEADER)
    if token is None:
        return
    owner = queue_owner.owner_of(token.strip())
    if owner is None:
        _refuse(request, key, "invalid_token", None, QueueOwnerInvalid)
    if owner != str(request.user.pk):
        _refuse(request, key, "other_user", owner, QueueOwnerMismatch)


def _lock(key: str) -> None:
    with connection.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", [f"idempotency:{key}"])


def _hash(request) -> str:
    raw = request._request.body or b""
    return hashlib.sha256(request.method.encode() + b" " + request.path.encode() + b"\n" + raw).hexdigest()


def _replay(record: IdempotencyRecord, request_hash: str) -> Response:
    if record.request_hash != request_hash:
        raise IdempotencyMismatch()
    response = Response(record.response_body, status=record.status_code)
    response["Idempotent-Replayed"] = "true"
    return response


def idempotent(view_method):
    """Decorator for APIView handler methods (post, put, patch)."""

    @functools.wraps(view_method)
    def wrapper(view, request, *args, **kwargs):
        if not request.user.is_authenticated:
            return view_method(view, request, *args, **kwargs)
        key = request.headers.get(HEADER, "").strip()[:MAX_KEY]
        _check_owner(request, key)
        if not key:
            return view_method(view, request, *args, **kwargs)
        request_hash = _hash(request)
        try:
            with transaction.atomic():
                _lock(key)
                existing = IdempotencyRecord.objects.filter(key=key).order_by("created_at").first()
                if existing and existing.user_id != request.user.pk:
                    raise _ForeignKey()
                if existing:
                    return _replay(existing, request_hash)
                response = view_method(view, request, *args, **kwargs)
                if not 200 <= response.status_code < 300:
                    raise _Rollback(response)
                body = json.loads(json.dumps(response.data, cls=DjangoJSONEncoder))
                IdempotencyRecord.objects.create(
                    user=request.user,
                    key=key,
                    method=request.method,
                    path=request.path[:300],
                    request_hash=request_hash,
                    status_code=response.status_code,
                    response_body=body,
                )
            return response
        except _Rollback as rb:
            return rb.response
        except _ForeignKey:
            _refuse(request, key, "key_used_by_other_user", None, QueueOwnerMismatch)
        except IntegrityError:
            # Defensive: the advisory lock serializes same-key requests, so this should not happen.
            record = IdempotencyRecord.objects.filter(user=request.user, key=key).first()
            if record is None:
                raise
            return _replay(record, request_hash)

    return wrapper
