# Backend

The current `main` baseline implements F4 inspection execution. This README describes
implementation status, not product scope; use the adopted
[specification](../docs/specification/Crucible_Specification_v1.2.md) and
[agent context](../docs/Crucible_Agent_Context.md) for requirements and priorities.

## Current modules

| App | Responsibility |
|-----|----------------|
| `apps/core` | UUID base model, reference counter, settings, API error format |
| `apps/accounts` | Users, roles, sites, PINs, permission matrix |
| `apps/masterdata` | Sites, lines, stations, shifts, products, units, severities, work orders, lots |
| `apps/plans` | Seeded plans, versions, and characteristics |
| `apps/inspections` | F4 services, presenters, API views, sampling, and seed data |
| `apps/audit` | Append-only audit events |

F5 and later backend modules are not implemented. Check the code before building on a
frontend mock or placeholder.

## F4 notes

- Start commands are in the root [README](../README.md).
- Current API routes are defined in `apps/inspections/urls.py`; a mock or proposed frontend
  contract is not an approved backend contract.
- Business rules and sampling evaluation live in `apps/inspections/services.py`.
- `apps/inspections/data/iso2859_1.json` contains only cells on which three published
  reproductions agree. The values still need QA verification against the standard; missing
  cells are refused, never guessed.
- Inspection tasks are derived from lots with an approved plan; there is no task table yet.

The target stack is Python 3.12, Django + DRF, and PostgreSQL 16. The current local setup
uses SQLite by default; see the root README for the development configuration.
