# Crucible frontend

This page describes the frontend currently on `main`; it is not the product specification.
The [v1.2 specification](../docs/specification/Crucible_Specification_v1.2.md) and
[agent context](../docs/Crucible_Agent_Context.md) define scope and priorities. The separate
frontend redesign branch is not merged and is not part of this baseline.

## Current status

The current frontend implements the F4 inspection flow: select an eligible lot and plan,
sample, enter per-unit results, review the server recommendation, sign with a PIN, and show
the lot outcome. Other feature areas may be mocks or placeholders; inspect their code and
the matching backend before relying on them.

An offline queue prototype exists in `src/lib/offline`. F15 is scheduled after the project;
leave the prototype untouched and do not treat it as committed F4 behavior.

## Run and verify

```powershell
npm install
npm run dev
npm run dev:live
npm run typecheck
npm run build
```

`npm run dev` uses the in-browser mock API. `npm run dev:live` proxies API requests to the
Django backend. See the root [README](../README.md) for backend setup and demo users.

## Where to look

| Path | Purpose |
|------|---------|
| `src/features/inspections` | F4 screens and flow |
| `src/design-system` | Existing UI tokens and reusable primitives |
| `src/i18n` | French, Arabic, and English strings |
| `src/lib/api` | Frontend API client |
| `src/mocks` | In-browser mock transport and data |

The backend implementation is authoritative for live routes and behavior. There is no
approved standalone API contract yet; propose and get any new contract approved on its card
before implementing either side. Current main UI details are implementation history, not
approval of the unmerged redesign.
