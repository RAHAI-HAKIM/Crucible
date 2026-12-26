"""F4 rules that the team may revisit, in one place.

Option B (decision 3): a NOT_MEASURED result makes its unit incomplete. While any unit is incomplete the
recommendation is NOT_AVAILABLE and the inspection cannot be signed (409 incomplete). The inspector fixes
it by measuring the characteristic, which is recorded as a correction of the NOT_MEASURED result.
"""

from decimal import Decimal

from apps.plans.models import CharacteristicKind

PASS, FAIL, NOT_MEASURED = "PASS", "FAIL", "NOT_MEASURED"


def evaluate(characteristic, value: Decimal | None, attribute: str | None) -> str | None:
    """Server evaluation. A value equal to a limit passes (spec F4: outside the limits fails)."""
    if characteristic.kind == CharacteristicKind.VARIABLE:
        if value is None:
            return None
        if characteristic.lsl is not None and value < characteristic.lsl:
            return FAIL
        if characteristic.usl is not None and value > characteristic.usl:
            return FAIL
        return PASS
    return attribute or None


def unit_state(results: list[str | None]) -> str:
    """Same order as the frontend: FAIL, EMPTY, PARTIAL, NOT_MEASURED, PASS."""
    if FAIL in results:
        return "FAIL"
    if all(r is None for r in results):
        return "EMPTY"
    if any(r is None for r in results):
        return "PARTIAL"
    if NOT_MEASURED in results:
        return "NOT_MEASURED"
    return "PASS"


def unit_complete(results: list[str | None]) -> bool:
    """Option B: complete only when every characteristic has a PASS or FAIL result."""
    return all(r in (PASS, FAIL) for r in results)


def recommendation_status(*, incomplete_units: int, nonconforming_units: int, rejection_number: int) -> str:
    if incomplete_units > 0:
        return "NOT_AVAILABLE"
    return "REJECT" if nonconforming_units >= rejection_number else "ACCEPT"


DECISION_FOR = {"ACCEPT": "ACCEPTED", "REJECT": "REJECTED"}


def decimals_of(raw: str) -> int:
    text = raw.strip().lower()
    if "e" in text:
        return max(0, -Decimal(text).as_tuple().exponent)
    return len(text.split(".")[1]) if "." in text else 0
