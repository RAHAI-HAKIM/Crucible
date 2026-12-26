"""Sampling service (spec F4: "the system computes the sample size and the acceptance numbers").

`plan_for()` is a pure function: same rule, lot size, level, AQL and table give the same plan. The result
is stored on the inspection as a snapshot (table id, edition, verified flag, checksum), so a later table
change never alters a started or signed inspection.

Decision 4: ISO 2859-1:2026 could not be obtained, so the only table is an interim transcription of
MIL-STD-105E (sampling_tables/interim-mil-std-105e-v1.json), marked verified=false. An unverified table
is used only when CRUCIBLE_MODE is dev, test or demo. In prod it is refused. There is no setting, flag or
admin option that lifts this restriction: the check reads only the deployment mode and the table's own
verified flag, and a table becomes verified only by shipping a new, checked data file in the code.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from django.conf import settings

from apps.core.errors import ApiError, Conflict

TABLE_DIR = Path(__file__).resolve().parent / "sampling_tables"
SERVICE_VERSION = "crucible-sampling 1.0"
UNVERIFIED_TABLE_MODES = frozenset({"dev", "test", "demo"})

# Checksums of the shipped table files. A data file whose content does not match is refused, so a table
# cannot be edited (or "verified") in place without a code change and review.
TABLE_CHECKSUMS = {
    "interim-mil-std-105e-v1": "sha256:2d10ab892757e6129b382c266509ee8f5ce02fd726ffba34366580bb1d2cbf9f",
}


class SamplingError(ApiError):
    default_code = "sampling_error"
    default_detail = "No sampling plan can be computed for this lot."


@dataclass(frozen=True)
class SamplingTable:
    id: str
    standard: str
    edition: str
    table_reference: str
    verified: bool
    checksum: str
    source: str
    code_letters: tuple
    aql_columns: tuple
    letters: dict
    notes: tuple = field(default_factory=tuple)

    @property
    def letter_order(self) -> list[str]:
        return list(self.letters)


def _checksum(raw: bytes) -> str:
    return "sha256:" + hashlib.sha256(raw).hexdigest()


@lru_cache(maxsize=8)
def load_table(table_id: str) -> SamplingTable:
    path = TABLE_DIR / f"{table_id}.json"
    if table_id not in TABLE_CHECKSUMS or not path.is_file():
        raise SamplingError(f"Unknown sampling table {table_id!r}.", code="sampling_table_unknown")
    raw = path.read_bytes()
    checksum = _checksum(raw)
    expected = TABLE_CHECKSUMS[table_id]
    if expected is not None and expected != checksum:
        raise SamplingError("The sampling table file was modified.", code="sampling_table_checksum")
    data = json.loads(raw)
    if data["id"] != table_id:
        raise SamplingError("The sampling table id does not match its file.", code="sampling_table_unknown")
    return SamplingTable(
        id=data["id"],
        standard=data["standard"],
        edition=data["edition"],
        table_reference=data["tableReference"],
        verified=bool(data["verified"]) and bool(data.get("verifiedBy")) and bool(data.get("verifiedAt")),
        checksum=checksum,
        source=data.get("source", ""),
        code_letters=tuple(data["codeLetters"]),
        aql_columns=tuple(data["aqlColumns"]),
        letters=data["letters"],
        notes=tuple(data.get("notes", [])),
    )


def table_permitted(table: SamplingTable, mode: str | None = None) -> bool:
    mode = settings.CRUCIBLE_MODE if mode is None else mode
    return table.verified or mode in UNVERIFIED_TABLE_MODES


def assert_table_permitted(table: SamplingTable, mode: str | None = None) -> None:
    if not table_permitted(table, mode):
        raise Conflict(
            "The sampling table is not verified, so it cannot be used in production. "
            "A verified ISO 2859-1 table must be installed first.",
            code="sampling_table_unverified",
            table_id=table.id,
        )


@dataclass(frozen=True)
class SamplingPlan:
    rule: str
    lot_size: int
    sample_size: int
    acceptance_number: int
    rejection_number: int
    inspection_level: str = ""
    aql: str = ""
    code_letter: str = ""
    table_code_letter: str = ""  # letter whose plan was used after following arrows
    hundred_percent: bool = False  # the sample was capped at the lot size
    table_id: str = ""
    standard: str = ""
    edition: str = ""
    table_reference: str = ""
    table_verified: bool = False
    table_checksum: str = ""
    service_version: str = SERVICE_VERSION

    def as_dict(self) -> dict:
        return asdict(self)


def _aql_key(aql) -> str:
    """Normalise 1, 1.0, Decimal('1.000') to the column label of the table ('1.0')."""
    value = Decimal(str(aql))
    for label in _ALL_AQL_LABELS:
        if Decimal(label) == value:
            return label
    raise SamplingError(f"AQL {aql} is not a preferred value.", code="sampling_aql_invalid")


_ALL_AQL_LABELS = (
    "0.010 0.015 0.025 0.040 0.065 0.10 0.15 0.25 0.40 0.65 1.0 1.5 2.5 4.0 6.5 10 15 25 40 65 100 150 250 400 650 1000"
).split()


def code_letter(table: SamplingTable, lot_size: int, level: str) -> str:
    for row in table.code_letters:
        if lot_size >= row["from"] and (row["to"] is None or lot_size <= row["to"]):
            try:
                return row[level]
            except KeyError:
                raise SamplingError(f"Unknown inspection level {level!r}.", code="sampling_level_invalid") from None
    raise SamplingError("The lot size is below the smallest range of the table.", code="sampling_lot_size")


def _resolve(table: SamplingTable, letter: str, aql_label: str) -> tuple[str, int, int]:
    """Follow the arrows of Table II-A: 'down' = first plan below, 'up' = first plan above (same column).
    The sample size is the one of the row where the plan is found."""
    if aql_label not in table.aql_columns:
        raise SamplingError(
            f"AQL {aql_label} is not in the {table.id} table.", code="sampling_aql_not_in_table", aql=aql_label
        )
    order = table.letter_order
    index = order.index(letter)
    seen = 0
    while 0 <= index < len(order) and seen <= len(order):
        cell = table.letters[order[index]]["cells"][aql_label]
        if cell is None:
            raise SamplingError(
                f"The table has no transcribed plan for code letter {order[index]} at AQL {aql_label}.",
                code="sampling_cell_missing",
                code_letter=order[index],
                aql=aql_label,
            )
        if cell == "down":
            index += 1
        elif cell == "up":
            index -= 1
        else:
            return order[index], int(cell[0]), int(cell[1])
        seen += 1
    raise SamplingError("The sampling table arrows lead outside the table.", code="sampling_cell_missing")


def plan_for(
    *,
    rule: str,
    lot_size: int,
    inspection_level: str = "",
    aql=None,
    table: SamplingTable | None = None,
    fixed_sample_size: int | None = None,
    fixed_acceptance_number: int | None = None,
) -> SamplingPlan:
    if lot_size is None or lot_size < 1:
        raise SamplingError("The lot size must be at least 1.", code="sampling_lot_size")

    if rule == "ISO_2859_1":
        if table is None:
            raise SamplingError("No sampling table is configured.", code="sampling_table_unknown")
        aql_label = _aql_key(aql)
        letter = code_letter(table, lot_size, inspection_level)
        used_letter, ac, re = _resolve(table, letter, aql_label)
        n = int(table.letters[used_letter]["sampleSize"])
        capped = n >= lot_size
        return SamplingPlan(
            rule=rule,
            lot_size=lot_size,
            sample_size=min(n, lot_size),
            acceptance_number=ac,
            rejection_number=re,
            inspection_level=inspection_level,
            aql=aql_label,
            code_letter=letter,
            table_code_letter=used_letter,
            hundred_percent=capped,
            table_id=table.id,
            standard=table.standard,
            edition=table.edition,
            table_reference=table.table_reference,
            table_verified=table.verified,
            table_checksum=table.checksum,
        )

    if rule == "FIXED":
        if not fixed_sample_size:
            raise SamplingError("The plan has no fixed sample size.", code="sampling_plan_incomplete")
        if fixed_acceptance_number is None:
            raise SamplingError(
                "The plan has a fixed sample size but no acceptance number.", code="sampling_plan_incomplete"
            )
        n = min(fixed_sample_size, lot_size)
        return SamplingPlan(
            rule=rule,
            lot_size=lot_size,
            sample_size=n,
            acceptance_number=fixed_acceptance_number,
            rejection_number=fixed_acceptance_number + 1,
            hundred_percent=fixed_sample_size >= lot_size,
            standard="Fixed sample (plan)",
        )

    if rule == "HUNDRED_PERCENT":
        # Interpretation (docs/decisions.md): every unit is inspected and any nonconforming unit rejects.
        return SamplingPlan(
            rule=rule,
            lot_size=lot_size,
            sample_size=lot_size,
            acceptance_number=0,
            rejection_number=1,
            hundred_percent=True,
            standard="100 % inspection (plan)",
        )

    raise SamplingError(f"Unknown sampling rule {rule!r}.", code="sampling_rule_invalid")


def plan_for_version(version, lot_size: int, *, mode: str | None = None) -> SamplingPlan:
    """The plan for a plan version, applying the production restriction on unverified tables."""
    from apps.core.settings_registry import get_setting

    table = None
    if version.sampling_rule == "ISO_2859_1":
        table = load_table(get_setting("sampling.active_table"))
        assert_table_permitted(table, mode)
    return plan_for(
        rule=version.sampling_rule,
        lot_size=lot_size,
        inspection_level=version.inspection_level,
        aql=version.aql,
        table=table,
        fixed_sample_size=version.fixed_sample_size,
        fixed_acceptance_number=version.fixed_acceptance_number,
    )


EXPLANATION = {
    "fr": {
        "letter": "Taille de lot {lot} au niveau {level} : lettre-code {letter}.",
        "plan": "Lettre {used}, NQA {aql}, échantillonnage simple, sévérité normale : n = {n}, Ac = {ac}, Re = {re}.",
        "arrow": "La table renvoie de la lettre {letter} à la lettre {used} (flèche) : son effectif est utilisé.",
        "capped": "L'effectif dépasse la taille du lot : contrôle à 100 % des {n} unités.",
        "fixed": "Échantillon fixe du plan : n = {n}, Ac = {ac}, Re = {re}.",
        "hundred": "Contrôle à 100 % : {n} unités, Ac = 0, Re = 1.",
        "count": "Une unité avec au moins une caractéristique en échec compte une fois comme non conforme.",
        "unverified": "Table provisoire non vérifiée ({table}) : réservée au développement, aux tests et aux démos.",
    },
    "en": {
        "letter": "Lot size {lot} at inspection level {level} gives code letter {letter}.",
        "plan": "Code letter {used}, AQL {aql}, single sampling, normal severity gives n = {n}, Ac = {ac}, Re = {re}.",
        "arrow": "The table points from code letter {letter} to {used} (arrow); that row's sample size is used.",
        "capped": "The sample size reaches the lot size: inspect all {n} units (100 %).",
        "fixed": "Fixed sample from the plan: n = {n}, Ac = {ac}, Re = {re}.",
        "hundred": "100 % inspection: {n} units, Ac = 0, Re = 1.",
        "count": "A unit with at least one failed characteristic counts once as nonconforming.",
        "unverified": "Interim, unverified table ({table}): for development, tests and demos only.",
    },
    "ar": {
        "letter": "حجم الدفعة {lot} عند مستوى الفحص {level} يعطي حرف الرمز {letter}.",
        "plan": "الحرف {used} مع AQL {aql}، معاينة مفردة، شدة عادية: n = {n}، Ac = {ac}، Re = {re}.",
        "arrow": "يحيل الجدول من الحرف {letter} إلى الحرف {used} (سهم)، ويُستعمل حجم عينته.",
        "capped": "حجم العينة يبلغ حجم الدفعة: تُفحص كل الوحدات ({n}) بنسبة 100 %.",
        "fixed": "عينة ثابتة من الخطة: n = {n}، Ac = {ac}، Re = {re}.",
        "hundred": "فحص بنسبة 100 %: {n} وحدة، Ac = 0، Re = 1.",
        "count": "كل وحدة فيها خاصية فاشلة واحدة على الأقل تُعدّ غير مطابقة مرة واحدة.",
        "unverified": "جدول مؤقت غير مُتحقَّق منه ({table}): للتطوير والاختبار والعرض فقط.",
    },
}


def explanation(snapshot: dict, lang: str) -> list[str]:
    """Readable steps of a stored plan snapshot, in the request language."""
    text = EXPLANATION.get(lang, EXPLANATION["fr"])
    s = snapshot
    args = {
        "lot": s["lot_size"],
        "level": s.get("inspection_level", ""),
        "letter": s.get("code_letter", ""),
        "used": s.get("table_code_letter") or s.get("code_letter", ""),
        "aql": s.get("aql", ""),
        "n": s["sample_size"],
        "ac": s["acceptance_number"],
        "re": s["rejection_number"],
        "table": s.get("table_id", ""),
    }
    lines = []
    if s["rule"] == "ISO_2859_1":
        lines.append(text["letter"].format(**args))
        if args["used"] != args["letter"]:
            lines.append(text["arrow"].format(**args))
        lines.append(text["plan"].format(**args))
        if s.get("hundred_percent"):
            lines.append(text["capped"].format(**args))
        if not s.get("table_verified"):
            lines.append(text["unverified"].format(**args))
    elif s["rule"] == "FIXED":
        lines.append(text["fixed"].format(**args))
        if s.get("hundred_percent"):
            lines.append(text["capped"].format(**args))
    else:
        lines.append(text["hundred"].format(**args))
    lines.append(text["count"].format(**args))
    return lines


def check_structure(table: SamplingTable) -> list[str]:
    """Consistency checks of a table file (not a check against the standard itself)."""
    problems = []
    levels = ("S1", "S2", "S3", "S4", "I", "II", "III")
    previous_to = 1
    for row in table.code_letters:
        if row["from"] != previous_to + 1:
            problems.append(f"Lot size ranges are not contiguous at {row['from']}")
        previous_to = row["to"] if row["to"] is not None else previous_to
        for level in levels:
            if row.get(level) not in table.letters:
                problems.append(f"Unknown code letter {row.get(level)!r} for lots from {row['from']}")
    if table.code_letters and table.code_letters[-1]["to"] is not None:
        problems.append("The last lot size range must be open-ended")
    sizes = [table.letters[letter]["sampleSize"] for letter in table.letter_order]
    if sizes != sorted(sizes):
        problems.append("Sample sizes do not increase with the code letter")
    for letter in table.letter_order:
        for aql in table.aql_columns:
            cell = table.letters[letter]["cells"].get(aql, "missing")
            if cell == "missing":
                problems.append(f"{letter} has no cell for AQL {aql}")
                continue
            if isinstance(cell, list) and not (len(cell) == 2 and 0 <= cell[0] < cell[1]):
                problems.append(f"{letter} AQL {aql}: Ac must be below Re")
            if cell in ("up", "down"):
                try:
                    _resolve(table, letter, aql)
                except SamplingError:
                    problems.append(f"{letter} AQL {aql}: the arrow leads to no plan")
    return problems
