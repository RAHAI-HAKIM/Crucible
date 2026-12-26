"""Owner of an operation queued offline on a shared device (Stage 6.2, decision 30).

/auth/me gives each user a token signed with SECRET_KEY that names them. The frontend stamps every queued
operation with the token of the user who captured it and sends it back on replay in the header below. The server
accepts the replay only when the token is genuine and names the signed-in user, so queued work is never written
under another person's identity. The token is bound to the user, not to a session (offline work may wait for days),
and has no expiry; rotating SECRET_KEY invalidates it, and the frontend then keeps the item blocked, never deletes it.
"""

from django.core import signing

HEADER = "X-Crucible-Queue-Owner"
_SALT = "crucible.queue-owner"


def issue_token(user) -> str:
    return signing.dumps({"u": str(user.pk)}, salt=_SALT, compress=True)


def owner_of(token: str) -> str | None:
    """The user id the token was issued to, or None when the token is not genuine."""
    try:
        data = signing.loads(token, salt=_SALT)
    except signing.BadSignature:
        return None
    owner = data.get("u") if isinstance(data, dict) else None
    return owner if isinstance(owner, str) else None
