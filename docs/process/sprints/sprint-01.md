# Sprint 1 (restart) — 30 Nov to 4 Dec 2026

**Sprint goal:** present F4 (inspection execution) working end to end on Wednesday 2 Dec, on a
redesigned interface and the agreed data model, with every member able to explain it.

To-do per role: [sprint-01-todo.md](sprint-01-todo.md). Cards to copy to Trello: [sprint-01-cards.md](sprint-01-cards.md). Roles: [scrum.md](../scrum.md#1-roles).
Working rules: [AGENTS.md](../../../AGENTS.md).

## 1. Why a restart

The first F4 prototype was judged rushed and its design insufficient. It is kept on branch
`mvp-v1` as a reference, not a base to copy from.

| Weakness of `mvp-v1` | Requirement it misses |
|----------------------|-----------------------|
| Measurements are never stored; only defects are sent | INSP-03, INSP-06 |
| The server trusts the defects reported by the browser | BR-04 |
| Pass/fail checks start on "conforming" without an answer | INSP-03 |
| Any 4-digit PIN signs; no login, roles or site scope | AUTH-04..08 |
| Plans and lines hard-coded with bottling terms | BR-01, MD-04 |
| No audit log; SQLite instead of PostgreSQL | AUD-01, DC-01 |
| AQL values from unofficial sites that disagree | VER-02, R7 |

## 2. Scope of the Wednesday demo: F4 only

| In | Out of this demo |
|----|------------------|
| Login with seeded users; role and site checked on the F4 endpoints | Full F1 (lockout, badge switch, user screens) |
| Seeded site, line, product, lots and one approved plan | Full F2 and F3 screens, versioning, approval workflow |
| F4: plan proposed, sample size, results per unit, flags, proposal, PIN signature, hold | Defect records (F5), NCR, CAPA, dashboard, offline, PDF |
| French and Arabic, tablet layout | Staging server, load and penetration tests |
| Every result stored; audit event on each change | Any claim that it is ready for production |

F5 is not part of this sprint.

## 3. Timeline

| When | Gate |
|------|------|
| Mon evening | Data-model decisions; restart PR merged; cards on Trello |
| Tue morning | Data model v1 and **API contract frozen**; wireframes walked through |
| Tue midday | **Design approved by the team**; both sides build from the same contract |
| Tue evening | Backend F4 tests green; screens running on mock responses |
| Wed morning | Integration, acceptance cases, fixes |
| Wed, 3 h before presenting | **Freeze**: only blocking fixes |
| Wed, 2 h before presenting | Rehearsal; each member explains one part |

If a gate slips, scope is cut, not checks. First cuts: PIN keypad polish, the second seeded
product, the Arabic copy review (the Arabic layout stays).

## 4. Risks

- **Two days for design and build.** The contract and design gates are what make parallel work possible.
- **Agents drift.** One standard file, one card per branch, human review on every PR.
- **AQL values not verified by Wednesday.** Show the demo with the note "values to be verified".
- **Docker missing on some laptops.** Use a local PostgreSQL 16.

## 5. Review, retrospective, contribution log

To fill in at the end of the sprint (see the [template](../templates/sprint-record.md)).
