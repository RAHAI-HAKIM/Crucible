"""F2 CSV import of products, work orders and lots (spec F2; agent context §4, DO-3).

    POST /api/v1/masterdata/import/{products|work-orders|lots}?dryRun=true
    multipart `file`: UTF-8 CSV of at most 2 MB (a byte-order mark is accepted)
    -> {importedCount, failedCount, dryRun, errors: [{row, field, code, message}]}

Rules:
- The header line names the columns (any order, any case) and decides the separator: comma or semicolon.
- `row` is the line number in the file: the header is row 1, the first record row 2. `field` is the column.
- All or nothing: when any row fails, nothing is saved and importedCount is 0. A dry run never saves; its
  importedCount is the number of rows without a problem.
- Rows only create records. A code that already exists, in the database or earlier in the file, is `unique`.
- Work orders and lots must belong to one of the user's sites (another site answers `not_found`).
- Each created record has its own audit event; a saved import adds one MASTERDATA_IMPORTED event per site
  (one without a site for products, which all sites share).
"""

import csv
import io
import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, time

from django.core.exceptions import NON_FIELD_ERRORS, ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime

from apps.audit.services import record_audit
from apps.core.errors import ApiError
from apps.core.scoping import user_site_ids
from apps.lots.models import WorkOrder
from apps.lots.services import create_lot
from apps.masterdata import models as m
from apps.masterdata import services
from apps.masterdata.resources import RESOURCES

MAX_BYTES = 2 * 1024 * 1024


class RowError(Exception):
    def __init__(self, problems: list[tuple[str, str, str]]):
        super().__init__(problems)
        self.problems = problems  # (column, code, message)


@dataclass(frozen=True)
class Kind:
    required: tuple[str, ...]
    optional: tuple[str, ...]
    columns_of_fields: dict  # model or service field -> CSV column, for errors raised below

    @property
    def columns(self) -> tuple[str, ...]:
        return self.required + self.optional


KINDS = {
    "products": Kind(
        required=("code", "name_fr"),
        optional=("name_ar", "name_en", "family_code"),
        columns_of_fields={"family_id": "family_code"},
    ),
    "work-orders": Kind(
        required=("site_code", "code", "product_code", "line_code", "quantity", "opened_at"),
        optional=(),
        columns_of_fields={"site": "site_code", "product": "product_code", "line": "line_code"},
    ),
    "lots": Kind(
        required=("site_code", "code", "product_code", "quantity"),
        optional=("work_order_code", "supplier_code", "supplier_lot"),
        columns_of_fields={
            "site": "site_code",
            "product": "product_code",
            "work_order": "work_order_code",
            "supplier": "supplier_code",
        },
    ),
}


# -- reading the file ---------------------------------------------------------------------------------------
def _file_error(code: str, detail: str, **extra) -> ApiError:
    return ApiError(detail, code="validation_error", errors={"file": [code]}, **extra)


def read_rows(upload, kind: Kind):
    """Yield (row number, {column: value}) or raise a file-level 400."""
    if upload is None:
        raise _file_error("required", "Attach a CSV file as `file`.")
    if upload.size > MAX_BYTES:
        raise _file_error("size", "The file is larger than 2 MB.")
    try:
        text = upload.read().decode("utf-8-sig")
    except UnicodeDecodeError:
        raise _file_error("encoding", "The file is not UTF-8. Save it as CSV UTF-8.") from None
    if not text.strip():
        raise _file_error("empty", "The file is empty.")
    first_line = text.lstrip().split("\n", 1)[0]
    delimiter = ";" if first_line.count(";") > first_line.count(",") else ","
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
    header = [name.strip().lower() for name in next(reader)]
    missing = [c for c in kind.required if c not in header]
    unknown = [c for c in header if c not in kind.columns]
    repeated = sorted({c for c in header if header.count(c) > 1})
    if missing or unknown or repeated:
        raise _file_error(
            "columns",
            "The header line does not match the expected columns.",
            missing_columns=missing,
            unknown_columns=unknown,
            repeated_columns=repeated,
            expected_columns=list(kind.columns),
        )
    for cells in reader:
        if not any(cell.strip() for cell in cells):
            continue  # blank line
        if len(cells) != len(header):
            yield reader.line_num, None
            continue
        yield reader.line_num, {name: cell.strip() for name, cell in zip(header, cells, strict=True)}


# -- reading one row ----------------------------------------------------------------------------------------
class RowReader:
    """Turns the text of one row into values, collecting every problem of the row before raising."""

    def __init__(self, ctx: "Context", row: dict):
        self.ctx, self.row, self.problems = ctx, row, []

    def text(self, column: str) -> str:
        return self.row.get(column, "")

    def problem(self, column: str, code: str, message: str) -> None:
        self.problems.append((column, code, message))

    def record(self, column: str, model, label: str, optional: bool = False, **lookup):
        code = self.text(column)
        if not code:
            if not optional:
                self.problem(column, "required", "This column is required.")
            return None
        obj = self.ctx.find(model, code=code, **lookup)
        if obj is None:
            self.problem(column, "not_found", f"No {label} has this code.")
        elif getattr(obj, "active", True) is False:
            self.problem(column, "inactive", f"This {label} is deactivated.")
        return obj

    def site(self):
        """One of the user's sites. Another site is reported as not found, never as inactive (not revealed)."""
        code = self.text("site_code")
        site = self.ctx.find(m.Site, code=code) if code else None
        if site is not None and site.id not in self.ctx.site_ids:
            site = None
        if not code:
            self.problem("site_code", "required", "This column is required.")
        elif site is None:
            self.problem("site_code", "not_found", "No site has this code.")
        elif not site.active:
            self.problem("site_code", "inactive", "This site is deactivated.")
        return site

    def quantity(self):
        raw = self.text("quantity")
        try:
            value = int(raw)
        except ValueError:
            self.problem("quantity", "invalid" if raw else "required", "Give a whole number.")
            return None
        if value <= 0:
            self.problem("quantity", "min_value", "The quantity must be more than 0.")
            return None
        return value

    def moment(self, column: str):
        raw = self.text(column)
        value = parse_datetime(raw) if raw else None
        if value is None and raw and (day := parse_date(raw)):
            value = datetime.combine(day, time.min)
        if value is None:
            example = "Use a date such as 2026-12-28 or 2026-12-28T08:00."
            self.problem(column, "invalid" if raw else "required", example)
            return None
        return value if timezone.is_aware(value) else timezone.make_aware(value)  # site-local time

    def done(self):
        if self.problems:
            raise RowError(self.problems)


class Context:
    def __init__(self, actor):
        self.actor = actor
        self.site_ids = user_site_ids(actor)
        self._cache = {}

    def find(self, model, **lookup):
        key = (model, tuple(sorted(lookup.items(), key=lambda item: item[0])))
        if key not in self._cache:
            self._cache[key] = model.objects.filter(**lookup).first()
        return self._cache[key]


# -- one row of each kind: returns the site the record belongs to (None for products) ----------------------
def _product(ctx: Context, row: dict):
    r = RowReader(ctx, row)
    family = r.record("family_code", m.ProductFamily, "product family", optional=True)
    r.done()
    values = {name: r.text(name) for name in ("code", "name_fr", "name_ar", "name_en")}
    services.create(RESOURCES["products"], actor=ctx.actor, values={**values, "family": family})
    return None


def _work_order(ctx: Context, row: dict):
    r = RowReader(ctx, row)
    site = r.site()
    product = r.record("product_code", m.Product, "product")
    line = r.record("line_code", m.Line, "line", site=site) if site else None
    quantity, opened_at = r.quantity(), r.moment("opened_at")
    r.done()
    services.create_work_order(
        actor=ctx.actor,
        site=site,
        code=r.text("code"),
        product=product,
        line=line,
        quantity=quantity,
        opened_at=opened_at,
    )
    return site


def _lot(ctx: Context, row: dict):
    r = RowReader(ctx, row)
    site = r.site()
    product = r.record("product_code", m.Product, "product")
    quantity = r.quantity()
    order = r.record("work_order_code", WorkOrder, "work order", optional=True, site=site) if site else None
    supplier = r.record("supplier_code", m.Supplier, "supplier", optional=True)
    has_order, has_supplier = bool(r.text("work_order_code")), bool(r.text("supplier_code"))
    if has_order == has_supplier:
        r.problem("work_order_code", "origin", "Give a work order, or a supplier with its lot number, not both.")
    elif has_supplier and not r.text("supplier_lot"):
        r.problem("supplier_lot", "required", "A supplier lot needs the supplier's lot number.")
    if order is not None and product is not None and order.product_id != product.id:
        r.problem("product_code", "mismatch", "The work order makes another product.")
    r.done()
    create_lot(
        actor=ctx.actor,
        site=site,
        code=r.text("code"),
        product=product,
        quantity=quantity,
        work_order=order,
        supplier=supplier,
        supplier_lot=r.text("supplier_lot") if supplier else "",
    )
    return site


BUILDERS = {"products": _product, "work-orders": _work_order, "lots": _lot}


# -- the import ---------------------------------------------------------------------------------------------
def _problems_of(exc: ValidationError, kind: Kind) -> list[tuple[str, str, str]]:
    items = exc.error_dict.items() if hasattr(exc, "error_dict") else [(NON_FIELD_ERRORS, exc.error_list)]
    problems = []
    for field, errs in items:
        column = "" if field in (NON_FIELD_ERRORS, "non_field_errors") else kind.columns_of_fields.get(field, field)
        for err in errs:
            problems.append((column, err.code or "invalid", err.messages[0] if err.messages else ""))
    return problems


def run_import(kind_name: str, *, actor, upload, dry_run: bool) -> dict:
    kind, build = KINDS[kind_name], BUILDERS[kind_name]
    ctx = Context(actor)
    errors, failed_rows, ok_rows, per_site = [], 0, 0, Counter()
    with transaction.atomic():
        for number, row in read_rows(upload, kind):
            if row is None:
                problems = [("", "columns", "This row does not have as many cells as the header.")]
            else:
                try:
                    with transaction.atomic():
                        site = build(ctx, row)
                except RowError as exc:
                    problems = exc.problems
                except ValidationError as exc:
                    problems = _problems_of(exc, kind)
                except IntegrityError:
                    problems = [("code", "unique", "This code is already used.")]
                else:
                    ok_rows += 1
                    per_site[site] += 1
                    continue
            failed_rows += 1
            errors += [{"row": number, "field": f, "code": c, "message": msg} for f, c, msg in problems]
        saved = not dry_run and not errors
        if saved:
            import_id = str(uuid.uuid4())
            for site, count in per_site.items():
                record_audit(
                    actor=actor,
                    action="MASTERDATA_IMPORTED",
                    entity_type="masterdata.import",
                    entity_id=import_id,
                    entity_ref=kind_name,
                    site=site,
                    new_values={"import_id": import_id, "kind": kind_name, "rows": count},
                )
        else:
            transaction.set_rollback(True)
    return {
        "imported_count": ok_rows if (saved or dry_run) else 0,
        "failed_count": failed_rows,
        "dry_run": dry_run,
        "errors": errors,
    }
