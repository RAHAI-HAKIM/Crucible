"""
ISO 2859-1 single sampling, normal inspection (SRS CAL-01). Pure functions, no database.

Values come from apps/inspections/data/iso2859_1.json: only cells agreed by three published
reproductions are present, and they still need QA verification against the standard (RS-009).
A missing cell raises SamplingUnavailable; the service never guesses a value.
"""

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

TABLE_FILE = Path(__file__).parent / "data" / "iso2859_1.json"


class SamplingUnavailable(Exception):
    pass


@dataclass(frozen=True)
class SamplingPlan:
    code_letter: str
    sample_size: int
    ac: int
    re: int
    table_version: str


@lru_cache(maxsize=1)
def _table() -> dict:
    return json.loads(TABLE_FILE.read_text(encoding="utf-8"))


def code_letter(lot_size: int, level: str) -> str:
    if lot_size < 2:
        raise SamplingUnavailable("lot size must be at least 2")
    for row in _table()["code_letters"]:
        if row["max"] is None or lot_size <= row["max"]:
            if level not in row:
                raise SamplingUnavailable(f"inspection level {level} is not in the table")
            return row[level]
    raise SamplingUnavailable("no code letter")  # unreachable: the last row has no maximum


def sampling_plan(lot_size: int, level: str, aql: str) -> SamplingPlan:
    letter = code_letter(lot_size, level)
    column = _table()["single_normal"].get(aql)
    if column is None or letter not in column:
        raise SamplingUnavailable(f"AQL {aql}, code letter {letter}: value not verified in the table")
    n, ac, re = column[letter]
    # A sample can never be larger than the lot: the whole lot is inspected.
    return SamplingPlan(letter, min(n, lot_size), ac, re, _table()["version"])
