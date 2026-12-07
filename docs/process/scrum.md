# Scrum working agreement — Crucible (G2-Team4)

This is how we plan, build and show our work over the 14 weeks.
It is a living document: the retrospective may change it, and the change is committed here.

---

## 1. Roles

| Scrum role | Assigned lead | Responsibilities |
|------------|---------------|------------------|
| **Product Owner (PO)** | Project lead and product owner | Owns product scope and the Trello backlog, writes and accepts stories, maintains the adopted specification and agent context, decides what is done for the demo, and talks to the supervisor and pilot plants. |
| **Scrum Master (SM)** | Frontend and PWA lead | Runs the ceremonies and keeps them short, chases blockers, updates the burndown each week, makes sure every PR gets reviewed within a day, balances the weekly peer reviews. |
| **Developers** | Six-person team, including the PO | Estimate, pull work, build, test, and review each other's work. Each holds a *specialist lead role* from specification §14. |


### Specialist lead roles (spec §14)

These are not Scrum roles; they say who **reviews and has the final technical word** in an
area. Everyone still writes code everywhere.

| Lead role | Owns |
|-----------|------|
| Project lead and product owner | Scope, deferred list, backlog, milestone reporting, go/no-go gates R1–R3, pilot relations and interviews with QA; first version of data model; F3 plan rules, F4 sampling rules, F12 traceability |
| Backend lead | REST API and workflow services for F1 and F5–F7, audit infrastructure (F13), hosting decision (R2), review of data-model changes |
| Frontend and PWA lead | React app, F4–F6 screens, traceability view, Arabic RTL (F14), performance budget (R5), sprint ceremonies |
| UX, documentation and business plan | Screen design and F2, F3, F7 screens; French and Arabic text (F14); user guide, brand checks and business-plan sections 9–12 |
| QA, security and compliance | Test plan and reference validation (R7), interviews and usability tests (R4), security tests, ANPDP enquiry and privacy documents (R1), DoD checks; read-only F9, F11, F13 screens |
| Data, analytics and DevOps | F2 master-data services, F9 dashboard queries, F11 reports and PDF engine, F18 backup, CI, Docker, staging, Arabic PDF sample, F10 control charts later |

The role-to-person mapping is in specification §14; this agreement keeps only the roles.

## 2. Sprint calendar

Six **one-week sprints** cover the 14-week milestone plan: Sprint 0 covers Weeks 1–4;
Sprints 1–5 each cover two weeks. See milestone §15 of the adopted specification.


| Sprint | Dates | Plan weeks | Sprint goal (from specification §15) | Risk gates to clear |
|--------|-------|------------|--------------------------------------|---------------------|
| **0** | 21–27 Nov | 1–4 | Repository, backlog, roles, interviews, reference product trial, architecture, data model and specification; confirm CI, staging and ANPDP enquiry. | R1 enquiry sent · R3 evidence started |
| **1** | 28 Nov–4 Dec | 5–6 | Authentication, PIN, role/site checks, audit events and F4 working end to end on the agreed model; presented 2 Dec. See [sprint-01](sprints/sprint-01.md). | R7 table source found |
| **2** | 5–11 Dec | 7–8 | F5 and F6 for UC1, F2 master data and CSV import, Arabic/French NCR PDF sample, first interviews. | R7 table tests · R3 evidence |
| **3** | 12–18 Dec | 9–10 | F7, F3 screens, F12, F13, F9 dashboard and UC2 on staging. | MVP gate · funding decision |
| **4** | 19–25 Dec | 11–12 | F11, F14, F18, usability/security/device tests and hosting measure; then Should features in order F19, F8, F17, F20, F10, only after all Musts. | R4 · R5 · R10 · R16 |
| **5** | 26 Dec–1 Jan | 13–14 | Fixes, two synthetic demo configurations, documentation, installer, website, video and final presentation of UC1–UC3. | Report against objectives |

F15 offline mode and the pilot-conversion signal are after the project, not Sprint 3.


## 3. Ceremonies

Time boxes are maximums. If a meeting finishes early, it finishes.

| Event | When | Time box | Who | Output |
|-------|------|----------|-----|--------|
| **Sprint planning** | Day 1 of the sprint | 90 min | All | Sprint goal, sprint backlog on Trello (cards moved from *Product Backlog* to *Sprint Backlog*), each card has an owner and points |
| **Daily scrum** | Every working day, **async** in the team chat before 10:00, plus a **15-min call on Sunday and Wednesday** *(adjust days to the timetable)* | 15 min | Developers | Each person posts: *Done since last · Doing next · Blocked by* |
| **Backlog refinement** | Mid-sprint (day 5 or 6) | 45 min | PO + whoever takes the next stories | Next sprint's stories meet the Definition of Ready |
| **Sprint review** | Last day of the sprint | 45 min | All + supervisor when possible | Live demo on staging once provisioned; PO accepts or rejects each story, backlog updated |
| **Sprint retrospective** | Right after the review | 30 min | All, SM facilitates | At most **2** improvement actions, each with an owner, added as cards to the next sprint |
| **Weekly burndown + peer review** | End of each week (spec §13 R6, §14) | 10 min | SM | Burndown updated; each member has reviewed at least one PR from someone else that week |

Everything is recorded in one file per sprint, `docs/process/sprints/sprint-NN.md`, created
from [the template](templates/sprint-record.md). The record of who did what (spec §14) comes
from three places: the Trello card owners, the git history, and these sprint records.

## 4. Artifacts

| Artifact | Where | Commitment |
|----------|-------|------------|
| Product backlog | Trello list *Product Backlog* | Live source for card status and ordering; PO owns the order |
| Sprint backlog | Trello list *Sprint Backlog* + *In Progress* + *In Review* | The sprint goal |
| Increment | `main` branch, tagged `v0.<sprint>.0` at each review, deployed to staging | The Definition of Done |

## 5. Estimation

- **Story points**, Fibonacci: 1, 2, 3, 5, 8, 13. Estimated together by planning poker
  (a free online tool or fingers on the count of three).
- **Anything above 8 is split** before it enters a sprint.
- A card that one person can finish in **≤ 2 days** is the target size: small cards keep the
  board moving and make blockers visible early.
- Points go at the start of the card title in brackets: `(5) US-021 …` — readable by the
  "Scrum for Trello" style extensions and by eye.
- Velocity = points of stories that met the Definition of Done in the sprint. Unfinished
  stories score 0 and return to the backlog (re-estimated if needed).

## 6. Definition of Ready (a story can enter a sprint when…)

- [ ] It has an ID and follows *As a <role>, I want <capability>, so that <benefit>*.
- [ ] It has testable **acceptance criteria** (a checklist on the card).
- [ ] It references requirement IDs from the [SRS index](../srs/SRS.md); their meaning is checked against the specification and agent context.
- [ ] It is estimated and is **8 points or less**.
- [ ] Dependencies are known and either done or planned earlier in the same sprint.
- [ ] For UI stories: a sketch or wireframe is attached, and the Arabic term is known or flagged.

## 7. Definition of Done (a story is done when…)

The pull-request template repeats this list so it is checked at review time.

- [ ] All acceptance criteria are met and the **PO has accepted** it (at review or earlier).
- [ ] Code is merged to `main` through a reviewed pull request; configured CI checks are green. Until CI is configured, run and record relevant local checks; missing CI does not count as passed.
- [ ] Unit and API tests are written; domain logic coverage stays ≥ 70%.
- [ ] Permissions are enforced by **role and site** on every new endpoint, with a test for a forbidden access.
- [ ] All new UI text exists in Arabic, French and English; the screen was checked in RTL and LTR.
- [ ] Nothing industry-specific is hard-coded.
- [ ] Record changes are written to the audit log.
- [ ] It runs on **staging** once staging is provisioned; until then, this DoD item is not met.
- [ ] User-facing behavior is reflected in the agent context or user guide where needed; changes to product requirements are approved by the PO and applied to the canonical specification.

## 8. Working agreements

These target the realities of a student team with exams and other courses.

1. **No card, no work.** If it is not on the board, it does not exist — create the card first, even for 1-hour tasks.
2. **Pull, don't push.** Take the top card you can do; do not wait to be assigned. Put your face on it immediately.
3. **WIP limit: 2 cards per person in *In Progress*.** Finish before starting.
4. **Review within one working day.**
5. **Meetings start on time** and have a written outcome in the sprint record.
6. **Decisions are written down** — in the sprint record, an ADR (`docs/architecture/adr/`) or the card. A decision only in a voice call did not happen.

## 9. Burndown

Updated by the SM every last working day of the week:
remaining story points in the sprint backlog. Keep it in a
Trello burndown Power-Up, and paste the chart into the sprint
record at the review.
