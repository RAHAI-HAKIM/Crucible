"""The contract checker itself: value types, literal unions, nullability, optional fields, records, generics."""

from tests.contract.ts_interfaces import check, parse_interfaces

TYPES = parse_interfaces(
    """
export type Status = 'OK' | 'NO_DATA';
export interface Page<T> { count: number; results: T[]; }
export interface Item {
  id: string;
  count: number;
  flag: boolean;
  status: Status;
  tone: 'ok' | 'bad';
  value: number | null;
  note?: string;
  tags: string[];
  byKey: Partial<Record<'a' | 'b', number>>;
  nested: { at: string; by: string | null };
}
"""
)
GOOD = {
    "id": "x",
    "count": 2,
    "flag": True,
    "status": "OK",
    "tone": "ok",
    "value": None,
    "tags": ["t"],
    "byKey": {"a": 1},
    "nested": {"at": "now", "by": None},
}


def errors(value, name="Item"):
    return check(value, ("ref", name, []), TYPES)


def test_a_valid_value_passes():
    assert errors(GOOD) == []
    assert errors({**GOOD, "note": "n", "value": 1.5}) == []


def test_primitive_types():
    assert errors({**GOOD, "id": 1}) == ["$.id: expected string, got int"]
    assert errors({**GOOD, "count": "2"}) == ["$.count: expected number, got str"]
    assert errors({**GOOD, "count": True}) == ["$.count: expected number, got bool"]
    assert errors({**GOOD, "flag": 1}) == ["$.flag: expected boolean, got int"]
    assert errors({**GOOD, "tags": ["t", 3]}) == ["$.tags[1]: expected string, got int"]


def test_literal_unions_and_aliases():
    assert errors({**GOOD, "status": "BAD"}) == ["$.status: 'BAD' is not one of ['NO_DATA', 'OK']"]
    assert errors({**GOOD, "tone": "warn"}) == ["$.tone: 'warn' is not one of ['bad', 'ok']"]


def test_nullability():
    assert errors({**GOOD, "count": None}) == ["$.count: null where the type does not allow null"]
    assert errors({**GOOD, "note": None}) == [
        "$.note: null where the type does not allow null"
    ]  # optional, not nullable
    assert errors({**GOOD, "nested": {"at": None, "by": None}}) == [
        "$.nested.at: null where the type does not allow null"
    ]


def test_keys_and_records():
    missing = {k: v for k, v in GOOD.items() if k != "id"}
    assert errors(missing) == ["$.id: missing"]
    assert errors({**GOOD, "extra": 1}) == ["$.extra: not in the interface"]
    assert errors({**GOOD, "byKey": {"c": 1}}) == ["$.byKey.<key c>: 'c' is not one of ['a', 'b']"]
    assert errors({**GOOD, "byKey": {"a": "1"}}) == ["$.byKey.a: expected number, got str"]


def test_generics():
    assert check({"count": 1, "results": [GOOD]}, ("ref", "Page", [("ref", "Item", [])]), TYPES) == []
    bad = check({"count": 1, "results": [{**GOOD, "id": 2}]}, ("ref", "Page", [("ref", "Item", [])]), TYPES)
    assert bad == ["$.results[0].id: expected string, got int"]


# The CAPA union as adopted in the frontend on 21 December 2026 (frontend_types/dashboard.ts).
PROPOSED_CAPA = parse_interfaces(
    """
export type CapaStatusResponse =
  | { status: 'NO_DATA'; open: null; dueSoon: null; overdue: null; completedOnTime: null }
  | { status: 'OK' | 'INSUFFICIENT_DATA'; open: number; dueSoon: number; overdue: number; completedOnTime: number };
"""
)


def test_union_of_objects_and_exact_null():
    spec = ("ref", "CapaStatusResponse", [])
    nulls = {"status": "NO_DATA", "open": None, "dueSoon": None, "overdue": None, "completedOnTime": None}
    assert check(nulls, spec, PROPOSED_CAPA) == []
    assert check({**nulls, "open": 0}, spec, PROPOSED_CAPA)  # a fake zero with NO_DATA is refused
    counts = {"status": "OK", "open": 1, "dueSoon": 0, "overdue": 0, "completedOnTime": 2}
    assert check(counts, spec, PROPOSED_CAPA) == []
    assert check({**counts, "open": None}, spec, PROPOSED_CAPA)  # null counts only with NO_DATA


def test_the_backend_capa_answer_fits_the_union(api_as, users, site):
    from apps.accounts.roles import Role

    body = api_as(users[Role.QUALITY_MANAGER]).get("/api/v1/metrics/capa-status").json()
    assert check(body, ("ref", "CapaStatusResponse", []), PROPOSED_CAPA) == []
