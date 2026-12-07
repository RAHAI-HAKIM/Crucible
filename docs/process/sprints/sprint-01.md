# Sprint 1 (restart) — historical note

**Dates:** 30 November–4 December 2026
**Goal:** present F4 inspection execution working end to end on 2 December.

This is a brief record of the sprint's intended scope, not an execution or retrospective
report. The current `main` branch contains the F4 frontend and backend baseline. The separate
frontend redesign branch was not merged; this note does not approve or request that design.

## Scope

| Included in the F4 demo | Deferred |
|-------------------------|----------|
| Seeded login and role/site checks on F4 endpoints | Full account management and user workflows |
| Seeded site, line, product, lots, and approved plan | Full master-data and inspection-plan screens |
| Sampling, per-unit results, result flags, PIN signature, and lot hold | Defect/NCR/CAPA workflows, dashboard, offline mode, and reports |
| French and Arabic interface; audit event on record changes | Staging, load, and penetration tests |

The F4 prototype on `mvp-v1` was not a base for new work; repository rules prohibit copying
from it. The specification and agent context define the current requirements.

Trello is the source for card ownership, acceptance criteria, and status. Git history is the
source for implementation changes. The duplicate card list and role-by-role to-do file were
removed so they cannot drift from Trello.
