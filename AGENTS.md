# Working rules

For every member and every coding tool they use. Draft until the team accepts it (EN-022).
If your tool does not load this file by itself, tell it to read it before each task.
A person owns each change: a tool may write it, the person understands, checks and answers for it.

## The path of a change

1. Take one card and move it to *In Progress* ([Scrum rules](docs/process/scrum.md)).
2. Create its branch from an up-to-date `main` ([branches and commits](CONTRIBUTING.md)).
3. Work by the rules below; commit as `type(scope): summary` with `Refs: <card ID>`.
4. Open a pull request with the template filled in; move the card to *In Review*.
5. Another member reviews it, checks pass, squash-merge; the card goes to *Done*.

Never push to `main`, and never let a tool merge, push or approve on its own.

## Before writing code

1. Work on **one card**, on one branch named as in [CONTRIBUTING.md](CONTRIBUTING.md).
2. Read the card, its SRS IDs in [docs/srs/SRS.md](docs/srs/SRS.md), and what it depends on: the
   [data model](docs/architecture/data-model.md), the API contract (`docs/architecture/api-contract.md`)
   and the design (`docs/design/`).
3. Say in a few lines what will change and wait for the person's approval.

## Stop and ask

- The data model, API contract or design is missing, not agreed, or does not fit the card.
- A dependency, table, field, endpoint or screen is needed that is not written there.
- A standard's value (AQL, constants) is unknown. **Never infer or invent it.**
- The change touches a folder led by someone else, or goes beyond the card.

## Always

- Stack: Python 3.12, Django + DRF, PostgreSQL 16; React + TypeScript strict. No substitutes.
- Business rules and calculations in backend services, with tests. The browser is never trusted.
- Role and site checked on every endpoint, with a test for forbidden access.
- Every change to a record writes an audit event from the service layer. Nothing is deleted.
- No user-visible text in code: French, Arabic and English files. CSS logical properties only.
- Only the agreed design tokens and components. No industry terms in code.
- No pre-filled or pre-selected inspection answer.
- No secrets, real people, customer names or foreign services.
- Do not copy code from `mvp-v1`.

## Before the pull request

- Run lint, tests and build; report failures as they are. Never weaken a test to make it pass.
- Say what was **not** verified.
- Under 400 changed lines where possible; no unrelated changes.
- The author writes the "In my own words" section of the PR themselves.
