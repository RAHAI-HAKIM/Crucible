# Working rules

## Sources of truth

- [Crucible Specification v1.2](docs/specification/Crucible_Specification_v1.2.md) is authoritative for product scope, priorities, and business requirements. Its cover still says “draft for team review”; the team adopted it as the working baseline at the 6 December 2026 meeting.
- [Crucible Agent Context](docs/Crucible_Agent_Context.md) is authoritative for team workflow, implementation guidance, and the current repository baseline.
- The [SRS index](docs/srs/SRS.md), process documents, and architecture documents are derived references. They must not introduce conflicting product requirements.

## Change workflow

1. Work on one Trello card at a time. Move it to *In Progress* and create its branch from an up-to-date `main`, following [CONTRIBUTING.md](CONTRIBUTING.md).
2. Read the card, relevant sections of the specification and agent context, and applicable derived references.
3. Before writing code, state the intended change and wait for the person responsible for the card to approve it.
4. Commit as `type(scope): summary` with `Refs: <card ID>`. Open a pull request using the repository template and move the card to *In Review*. Never push to `main`, merge, or approve a pull request on your own.

Stop and ask the product owner when a required decision or standard value is absent or unclear; when the applicable data model, API contract, or design is missing or not agreed; when an endpoint, field, or screen is needed but not specified; when a change exceeds the card; or when it touches a folder owned by someone else.

## Engineering rules

- Stack: Python 3.12, Django + DRF, PostgreSQL 16; React + strict TypeScript.
- Keep business rules and calculations in backend services and test them. Never trust the browser for authorization or business rules.
- Check role and site on every endpoint, with a test for forbidden access.
- Every record change must write an audit event from the service layer. Nothing is deleted.
- User-visible text belongs in French, Arabic, and English files. CSS uses logical properties only.
- Use only agreed design tokens and components. Do not introduce industry terms into code.
- Do not pre-fill or pre-select inspection answers. Do not copy code from `mvp-v1`.
- Do not put credentials, real customer names, or personal data in code, fixtures, logs, or new documents. The canonical specification is preserved verbatim; do not copy its team roster elsewhere.

## Before review

- Run the relevant lint, tests, and build; report failures as they are and say what was not verified. Never weaken a test to make it pass.
- Keep the change under 400 lines where possible and avoid unrelated changes.
- The author writes the “In my own words” section of the pull request.
