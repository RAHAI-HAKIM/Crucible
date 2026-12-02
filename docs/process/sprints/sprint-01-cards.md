# Sprint 1 — Trello cards

Owners are given by **role**; the Scrum Master sets the member on the board. Points are left for the team.

## 1. Create the cards

Copy the block, *Add a card* in **Sprint Backlog**, paste, create one card per line.

```text
EN-021 Restart base
EN-022 Working rules (AGENTS.md)
EN-008 Data model v1
RS-021 Review the data model
EN-023 API contract for F4
EN-002 Backend skeleton
EN-010 Audit event helper
US-001 Minimal login and access checks
EN-013 Sampling as pure functions
US-016 Lot and plan proposed
US-017 Sample size shown
US-018 Results per unit
US-019 Decision and PIN signature
US-020 Rejected lot on hold
RS-022 Redesign 1: flow and wireframes
RS-023 Redesign 2: visual system
RS-024 Design check: feasibility and RTL
RS-027 Redesign 3: mockups and handoff
EN-003 Frontend skeleton
EN-026 Component set from the tokens
RS-009 Authorised ISO 2859-1 tables
RS-025 F4 acceptance cases
RS-026 Factory questions
EN-004 CI on pull requests
EN-005 Local PostgreSQL and one-command start
EN-024 Seed data
EN-025 End-to-end check of the demo path
RS-028 Demo script and fallback
RS-029 Team walkthrough
```

## 2. Fill each card

Paste the first block into the description and the second into a checklist named *Acceptance criteria* (one item per line).

### EN-021 Restart base

```text
Owner role: Product owner
Labels: Must, Enabler, DevOps
Due: Mon evening
Depends on: -
Why: Start from a clean base without losing the first prototype.
```

```text
mvp-v1 pushed
Restart PR merged into main
Roles and sprint docs up to date
```

### EN-022 Working rules (AGENTS.md)

```text
Owner role: Product owner
Labels: Must, Enabler, QA / Security
Due: Mon evening
Depends on: -
Why: Every agent follows the same rules, so the code does not drift.
```

```text
Whole team has read AGENTS.md
Objections answered
Each member's tool reads it
```

### EN-008 Data model v1

```text
Owner role: Product owner
Labels: Must, Enabler, Backend
Due: Tue morning
Depends on: -
Why: Everything else is built on it.
```

```text
Open decisions answered in docs/architecture/data-model.md
Diagram matches the decisions
Document marked as agreed
```

### RS-021 Review the data model

```text
Owner role: Backend lead
Labels: Must, Research / Docs, Backend
Due: Tue morning
Depends on: EN-008
Why: A second pair of eyes before the first migration.
```

```text
Checked against INSP-*, PLAN-* and BR-*
Comments answered
```

### EN-023 API contract for F4

```text
Owner role: Backend lead
Labels: Must, Enabler, Backend
Due: Tue morning
Depends on: EN-008
Why: Both sides build in parallel from one contract.
```

```text
Request and response examples for every F4 call, errors included
Frontend lead agrees
Frozen: later changes need both leads
```

### EN-002 Backend skeleton

```text
Owner role: DevOps lead
Labels: Must, Enabler, Backend
Due: Tue morning
Depends on: EN-021
Why: A correct base on the agreed stack.
```

```text
Django + DRF, PostgreSQL 16, settings from environment
Health endpoint returns 200
Lint and tests run
No domain model or migration before EN-008 is agreed
```

### EN-010 Audit event helper

```text
Owner role: Backend lead
Labels: Must, Enabler, Backend
Due: Tue evening
Depends on: EN-008
Why: Every change to a record is traceable.
```

```text
Written by the service layer, not the UI
Stores user, time, entity, action, old and new values
No update or delete API
```

### US-001 Minimal login and access checks

```text
Owner role: Backend lead
Labels: Must, Story, Backend
Due: Tue evening
Depends on: EN-008
Why: Only known users inspect and sign.
```

```text
Session login, Argon2id
PIN stored hashed and checked on signature
Role and site checked on F4 endpoints
Forbidden access tested
```

### EN-013 Sampling as pure functions

```text
Owner role: Backend lead (code), QA lead (tests)
Labels: Must, Enabler, Backend
Due: Tue evening
Depends on: RS-009
Why: The sample size must be right and checkable.
```

```text
Tables in a data file, not in code branches
Every lot-size boundary tested
Unverified cells marked; values never inferred
```

### US-016 Lot and plan proposed

```text
Owner role: Backend lead (API) + Frontend lead (screen)
Labels: Must, Story, Backend, Frontend
Due: Wed morning
Depends on: EN-023, RS-027
Why: The inspector starts on the right plan.
```

```text
Only approved plans are proposed
No plan: clear message, inspection blocked
```

### US-017 Sample size shown

```text
Owner role: Backend lead (API) + Frontend lead (screen)
Labels: Must, Story, Backend, Frontend
Due: Wed morning
Depends on: EN-013
Why: The inspector knows how many units to check.
```

```text
n, Ac and Re come from the server
Copied into the inspection
```

### US-018 Results per unit

```text
Owner role: Backend lead (API) + Frontend lead (screen)
Labels: Must, Story, Backend, Frontend
Due: Wed morning
Depends on: US-016
Why: Every answer is recorded, not only failures.
```

```text
Nothing is pre-filled or pre-selected
Out-of-limit value flagged at once
Every result stored
Server checks the limits itself
```

### US-019 Decision and PIN signature

```text
Owner role: Backend lead (API) + Frontend lead (screen)
Labels: Must, Story, Backend, Frontend
Due: Wed morning
Depends on: US-018, US-001
Why: A named person confirms the proposal.
```

```text
Server computes the proposal from stored results
Signer may decide otherwise; a reason is then required and marked
Neither choice is pre-selected
Wrong PIN refused
Signed inspection cannot be changed
```

### US-020 Rejected lot on hold

```text
Owner role: Backend lead
Labels: Must, Story, Backend
Due: Wed morning
Depends on: US-019
Why: A rejected lot must not move on.
```

```text
Status changes to on hold
Audit event written
```

### RS-022 Redesign 1: flow and wireframes

```text
Owner role: Product owner (draft in Figma Make), UX lead (review)
Labels: Must, Research / Docs, UX / Docs
Due: Tue morning
Depends on: -
Why: Fix the interaction before the look.
```

```text
What was wrong in mvp-v1 is listed
F4 flow on one page, one task per screen
Tablet wireframes with large number entry
Normal, empty, error, out-of-limit and on-hold states
```

### RS-023 Redesign 2: visual system

```text
Owner role: Product owner (draft in Figma Make), UX lead (review)
Labels: Must, Research / Docs, UX / Docs
Due: Tue midday
Depends on: -
Why: One look, defined once.
```

```text
Colour, type, spacing and radius tokens
AA contrast, 44 px targets, visible focus
Colour is never the only signal
Button, field, number entry, chip, dialog and toast with their states
```

### RS-024 Design check: feasibility and RTL

```text
Owner role: Frontend lead
Labels: Must, Research / Docs, Frontend
Due: Tue midday
Depends on: RS-022
Why: No surprise during the build.
```

```text
Comments answered before the design is approved
Arabic mirroring checked
```

### RS-027 Redesign 3: mockups and handoff

```text
Owner role: Product owner (draft in Figma Make), UX lead (review)
Labels: Must, Research / Docs, UX / Docs
Due: Tue midday
Depends on: RS-022, RS-023
Why: The developers build exactly this.
```

```text
Every F4 screen in French and Arabic
Text in both languages listed
One person outside the design completes the flow
Team approves it; exported to docs/design/
```

### EN-003 Frontend skeleton

```text
Owner role: Frontend lead
Labels: Must, Enabler, Frontend
Due: Tue midday
Depends on: EN-021
Why: A correct base for the screens.
```

```text
React + TypeScript strict, router, API client
FR / AR / EN files, RTL switch verified
Loading and error states
No F4 screen before the design is approved
```

### EN-026 Component set from the tokens

```text
Owner role: Frontend lead
Labels: Must, Enabler, Frontend
Due: Tue evening
Depends on: RS-023, EN-003
Why: Screens reuse the same parts.
```

```text
Matches RS-023 in both directions
Keyboard focus visible
```

### RS-009 Authorised ISO 2859-1 tables

```text
Owner role: QA lead
Labels: Must, Risk gate, Research / Docs, QA / Security
Due: Tue evening
Depends on: -
Why: A wrong sample size leads to a wrong decision.
```

```text
Source named
Letters A, B, D, E, P and Q at AQL 2.5 settled, or blocker reported
Table data file checked cell by cell
```

### RS-025 F4 acceptance cases

```text
Owner role: QA lead
Labels: Must, Research / Docs, QA / Security
Due: Tue midday
Depends on: EN-008
Why: Defines what working means before building.
```

```text
Accept, reject, out of limit, wrong PIN, no plan, other site
Each case names its SRS IDs
Run and recorded on Wednesday
```

### RS-026 Factory questions

```text
Owner role: QA lead
Labels: Should, Research / Docs, QA / Security
Due: Wed
Depends on: -
Why: The demand must shape the product.
```

```text
AQL per plan or per severity
Lot and work-order numbering, defect codes, devices
Names and contacts kept out of the repository
```

### EN-004 CI on pull requests

```text
Owner role: DevOps lead
Labels: Must, Enabler, DevOps
Due: Tue evening
Depends on: EN-002, EN-003
Why: No broken code reaches main.
```

```text
Lint, tests and build on both sides
A broken PR shows red
```

### EN-005 Local PostgreSQL and one-command start

```text
Owner role: DevOps lead
Labels: Must, Enabler, DevOps
Due: Tue midday
Depends on: EN-021
Why: Everyone runs the same thing.
```

```text
.env.example, no secrets
Works on two laptops from the README
Fallback without Docker documented
```

### EN-024 Seed data

```text
Owner role: DevOps lead
Labels: Must, Enabler, DevOps
Due: Tue evening
Depends on: EN-008
Why: The demo needs realistic data.
```

```text
Repeatable script
Synthetic data only, machined-part example
Terms are data, not code
Lots for an accept path and a reject path
```

### EN-025 End-to-end check of the demo path

```text
Owner role: DevOps lead
Labels: Must, Enabler, QA / Security
Due: Wed morning
Depends on: US-019, US-020
Why: Proves the whole chain works.
```

```text
Accept and reject paths on a clean database
Outcome recorded in the sprint record
```

### RS-028 Demo script and fallback

```text
Owner role: UX lead
Labels: Must, Research / Docs, UX / Docs
Due: Wed morning
Depends on: -
Why: A calm presentation.
```

```text
Five minutes
States what is real and what is out of scope
Recorded video as fallback
```

### RS-029 Team walkthrough

```text
Owner role: Scrum Master
Labels: Must, Research / Docs, QA / Security
Due: Wed, 2 h before
Depends on: EN-025
Why: Everyone understands the work, not only its author.
```

```text
Each member explains one part and answers two questions
Weak points noted
```
