# Sprint 1 — what each role does for the MVP

**Goal:** F4 (inspection execution) working end to end for the Wednesday presentation. F4 only.
Card details and acceptance criteria: [sprint-01-cards.md](sprint-01-cards.md).
Timeline and scope: [sprint-01.md](sprint-01.md).

**What we show:** an inspector signs in, picks a line, station and lot, sees the sample size, records
every result per unit, gets a proposal, chooses accept or reject, signs with a PIN, and the lot is
accepted or put on hold. In French and Arabic, on a tablet.

## Everyone

1. Pull `main`. Read [AGENTS.md](../../../AGENTS.md) and the [data model](../../architecture/data-model.md).
2. One card, one branch, one pull request. You must be able to explain it.
3. Do not copy from `mvp-v1`. Never invent a value, table, field or endpoint: ask.
4. Blocked? Say it at once and tag the card.

**To start your coding tool**, replace the two placeholders:

```text
Read AGENTS.md, docs/architecture/data-model.md and docs/process/sprints/sprint-01-todo.md.
My role is <role>. I am working on card <ID> from docs/process/sprints/sprint-01-cards.md.
Check that everything it depends on is done. If not, stop and tell me.
Otherwise tell me your plan in a few lines and wait for my approval.
```

## Product owner

- [ ] Restart pull request merged into `main`; repository access for everyone (EN-021)
- [ ] Data model decided (EN-008); open questions answered
- [ ] Approved design reachable: link on RS-027 or export in `docs/design/`
- [ ] Presentation time announced; pull requests reviewed

## Backend lead

- [ ] RS-021 review the data model: **first**
- [ ] EN-023 F4 API contract in `docs/architecture/api-contract.md`, agreed with the frontend lead: **blocks the screens**
- [ ] Models and migrations for the "now" tables (after RS-021 and EN-002)
- [ ] US-001 login, PIN, role and site checks
- [ ] EN-010 audit events
- [ ] EN-013 sampling code (values only from the checked table)
- [ ] API for US-016, US-017, US-018, US-019, US-020

## Frontend lead

- [ ] EN-003 skeleton: FR / AR / EN, right-to-left, API client
- [ ] EN-026 components from the approved design
- [ ] F4 screens on mock data from EN-023: US-016, US-017, US-018, US-019
- [ ] Station after line on "Choose a lot"; on review, two choices with neither pre-selected, and a reason if the choice differs from the proposal
- [ ] Connect to the real API

## UX lead

- [ ] Every French and Arabic text given to the frontend lead: **first**
- [ ] Arabic reviewed by a native reader
- [ ] Design updated for station, the two choices and the reason field
- [ ] Built screens compared with the design; differences listed
- [ ] RS-028 five-minute demo script and backup video

## QA lead

- [ ] RS-009 authorised ISO 2859-1 source; letters A, B, D, E, P, Q at AQL 2.5 settled, or blocker reported: **first**
- [ ] RS-025 F4 acceptance cases
- [ ] EN-013 sampling tests
- [ ] RS-026 factory questions
- [ ] Acceptance cases run before the presentation; results recorded

## DevOps lead

- [ ] EN-005 local PostgreSQL, works on two laptops: **first**
- [ ] EN-002 backend skeleton, no models
- [ ] EN-004 CI on pull requests
- [ ] EN-024 seed data, synthetic only (after the models)
- [ ] EN-025 accept and reject paths on a clean database

## Scrum Master

- [ ] Cards on Trello with members and due dates
- [ ] Blockers checked twice a day; no pull request left waiting
- [ ] Freeze announced 3 hours before presenting
- [ ] RS-029 walkthrough: each member explains one part

## Who waits for whom

```text
Data model review ─> API contract ─> screens on mock data ─┐
        │                                                  ├─> connect ─> acceptance cases ─> freeze ─> rehearsal
        └─> skeleton + PostgreSQL ─> models ─> API ────────┘
ISO source ─> sampling code and tests ─> API
Texts and design ─> components ─> screens
```
