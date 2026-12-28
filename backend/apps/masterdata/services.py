"""F2 master-data writes (DO-3). Each function is one transaction that also writes its audit event (AUD-01).

Records are deactivated, never deleted (BR-06). Codes and parents never change after creation (resources.py).
Validation errors are raised with the wire name of the field (`siteId`, `code`, ...), so the API answers
`{"errors": {field: [codes]}}` the frontend can translate.
"""

from django.core.exceptions import NON_FIELD_ERRORS, ValidationError
from django.db import IntegrityError, transaction
from django.http import Http404

from apps.audit.services import record_audit
from apps.core.concurrency import assert_version
from apps.core.errors import Conflict
from apps.masterdata.resources import NAME_FIELDS, Resource


def snapshot(resource: Resource, obj) -> dict:
    """The writable values of a record, as the audit log keeps them (foreign keys as ids)."""
    values = {"code": obj.code, **{f: getattr(obj, f) for f in (*NAME_FIELDS, *resource.fields)}}
    for name in resource.foreign_keys:
        related_id = getattr(obj, f"{name}_id")
        values[name] = None if related_id is None else str(related_id)
    return values


def _inactive(resource: Resource, obj, names) -> dict:
    """A record may not be attached to a deactivated parent or reference."""
    errors = {}
    for name in names:
        related = getattr(obj, name)
        if related is not None and getattr(related, "active", True) is False:
            errors[name] = [ValidationError("This record is deactivated.", code="inactive")]
    return errors


def validate(obj, errors: dict | None = None, rename=lambda field: field) -> None:
    """full_clean() plus `errors` found by the caller, raised together under the names `rename` gives."""
    errors = dict(errors or {})
    try:
        obj.full_clean()
    except ValidationError as exc:
        for field, errs in exc.error_dict.items():
            errors.setdefault(field, []).extend(errs)
    # A (site, code) or (line, code) duplicate is reported on the code, where the user can correct it.
    for err in errors.pop(NON_FIELD_ERRORS, []):
        if err.code == "unique_together":
            errors.setdefault("code", []).append(ValidationError("This code is already used.", code="unique"))
        else:
            errors.setdefault(NON_FIELD_ERRORS, []).append(err)
    if errors:
        raise ValidationError({rename(field): errs for field, errs in errors.items()})


def _validate(resource: Resource, obj, errors: dict) -> None:
    validate(obj, errors, resource.api_name)


def _save(resource: Resource | None, obj, **kwargs) -> None:
    try:
        with transaction.atomic():
            obj.save(**kwargs)
    except IntegrityError:  # a concurrent create took the code between the check and the insert
        raise ValidationError({"code": ValidationError("This code is already used.", code="unique")}) from None


def _locked(queryset, pk):
    obj = queryset.select_for_update(of=("self",)).filter(pk=pk).first()
    if obj is None:
        raise Http404  # unknown, or in a site the user cannot see: existence is not revealed
    return obj


def create(resource: Resource, *, actor, values: dict):
    with transaction.atomic():
        obj = resource.model(**values)
        _validate(resource, obj, _inactive(resource, obj, resource.foreign_keys))
        _save(resource, obj)
        record_audit(
            actor=actor,
            action="MASTERDATA_CREATED",
            entity=obj,
            entity_ref=obj.code,
            site=resource.site_of(obj),
            new_values=snapshot(resource, obj),
        )
    return obj


def update(resource: Resource, queryset, pk, *, actor, values: dict, expected_version: int):
    """Partial update. Sending the current code or parent again is fine; changing either is refused."""
    with transaction.atomic():
        obj = _locked(queryset, pk)
        assert_version(obj, expected_version)
        fixed = [f for f in ("code", resource.parent) if f and f in values and values[f] != getattr(obj, f)]
        if fixed:
            raise ValidationError(
                {resource.api_name(f): ValidationError("Set at creation only.", code="read_only") for f in fixed}
            )
        before = snapshot(resource, obj)
        for name, value in values.items():
            setattr(obj, name, value)
        after = snapshot(resource, obj)
        changed = [key for key in after if after[key] != before[key]]
        if not changed:
            return obj  # nothing to record; the version stays as it was
        _validate(resource, obj, _inactive(resource, obj, [c for c in changed if c in resource.refs]))
        _save(resource, obj)
        record_audit(
            actor=actor,
            action="MASTERDATA_UPDATED",
            entity=obj,
            entity_ref=obj.code,
            site=resource.site_of(obj),
            old_values={key: before[key] for key in changed},
            new_values={key: after[key] for key in changed},
        )
    return obj


def create_work_order(*, actor, site, code, product, line, quantity, opened_at):
    """Work orders are master data (F2) but have no edit screen in this contract: the CSV import creates them."""
    from apps.lots.models import WorkOrder

    with transaction.atomic():
        order = WorkOrder(site=site, code=code, product=product, line=line, quantity=quantity, opened_at=opened_at)
        validate(order)
        if line.site_id != site.id:
            raise ValidationError({"line": ValidationError("The line is in another site.", code="mismatch")})
        _save(None, order)
        record_audit(
            actor=actor,
            action="MASTERDATA_CREATED",
            entity=order,
            entity_ref=order.code,
            site=site,
            new_values={
                "code": code,
                "product": str(product.id),
                "line": str(line.id),
                "quantity": quantity,
                "opened_at": opened_at,
            },
        )
    return order


def set_active(resource: Resource, queryset, pk, *, actor, active: bool, expected_version: int):
    """Deactivate or reactivate one record. Reactivation needs an active parent (a line needs its site)."""
    with transaction.atomic():
        obj = _locked(queryset, pk)
        assert_version(obj, expected_version)
        if obj.active == active:
            code = "already_active" if active else "already_inactive"
            raise Conflict("The record is already in this state.", code=code)
        if active and resource.parent:
            _validate(resource, obj, _inactive(resource, obj, [resource.parent]))
        obj.active = active
        _save(resource, obj, update_fields=["active"])
        record_audit(
            actor=actor,
            action="MASTERDATA_ACTIVATED" if active else "MASTERDATA_DEACTIVATED",
            entity=obj,
            entity_ref=obj.code,
            site=resource.site_of(obj),
            old_values={"active": not active},
            new_values={"active": active},
        )
    return obj
