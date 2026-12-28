# F3 inspection plans: screens and fields

Input for the F3 API contract. Requirements stay in the specification (§ 5.2, § 6.2 F3) and in `PLAN-01`–`PLAN-08`.

**Status of each element**

| Mark | Meaning |
|---|---|
| **B** | Rule or table already in the backend (`apps/plans`). It has no REST endpoint: plans are managed only in the Django administration. |
| **S** | Required by the specification, not in the backend. |
| **C** | Needs an answer in the backend contract (see [Contract questions](#contract-questions)). |

**State of the screens.** The three screens are built in `frontend/src/features/inspection-plans` and tested in a browser against a temporary API only. They are not connected: the REST API does not exist and `/inspection-plans/*` still shows the "later release" page. The endpoints and fields they need are in [F3 API requirements](F3_api_requirements.md), and the known limits in the [README of the feature](../../frontend/src/features/inspection-plans/README.md).

## Workflow

```mermaid
stateDiagram-v2
  [*] --> DRAFT: new plan or new version
  DRAFT --> SUBMITTED: submit
  SUBMITTED --> DRAFT: return, comment required
  SUBMITTED --> APPROVED: approve
  APPROVED --> RETIRED: a newer version is approved
```

These four codes are the ones in the backend (**B**). `data-model.md` still lists other names (pending, superseded).

## Who can do what

| Action | Administrator | Quality manager | Others |
|---|---|---|---|
| Create and edit a plan (`plan.edit`) | Yes | Yes | – |
| Approve or return (`plan.approve`) | Yes | Yes | – |
| Read plans and history | Yes | Yes | **C** |

**Self-approval.** The specification asks for a second person, with an exception and a recorded reason for a plant with one approver. The backend (decision 49) lets any approver approve their own version if they give a reason, and marks the review as a self-review. The screen follows the backend: when the reviewer is the author, a reason is required and the history shows "Auto-approbation".

## Screens

| # | Screen | Route |
|---|---|---|
| 1 | Plan list | `/inspection-plans` |
| 2 | Create a plan | `/inspection-plans/new` |
| 3 | Plan page: current version, draft editor, review and history | `/inspection-plans/:id` |

Approval is part of screen 3, not another page: the reviewer reads the same content the author wrote.

### 1. Plan list

```text
Plans de contrôle                                         [Nouveau plan]
[Produit v] [Étape v] [Statut v]  [Recherche ..........]
Code            Nom                 Produit  Étape   En vigueur  Statut
IP-DS20-FINAL   Contrôle final …    DS-20    Final   v2          Approuvée
IP-DS20-INPR    Contrôle en cours   DS-20    En c.   v1          À approuver (v2)
```

| Column or filter | Source | Mark |
|---|---|---|
| Code, name | `InspectionPlan.code`, `name_fr/ar/en` in the user's language | B |
| Product, stage | `product`, `stage`: `INCOMING`, `IN_PROCESS`, `FINAL` | B |
| Version in use | number of the approved version, or "No approved version" | B |
| Status | status of the newest version | B |
| Changed on | last change | B |
| Filters | product, stage, status, text | **C** |

### 2. Create a plan

| Field | Rule | Mark |
|---|---|---|
| Site | Required; hidden when the user has one site | B |
| Product | Required, active products | B; list endpoint is F2 |
| Stage | Required | B |
| Code | Required, 40 characters, unique in the site | B |
| Name | French required; Arabic and English optional; 200 characters | B |

Only one active plan is allowed per site, product and stage. The error names that plan and links to it (**C**: needs its own error code). Creating a plan does not create a version, because the sampling rule is required and has no default: the plan page then asks for the rules and starts version 1 (**C**: no service creates a plan today).

### 3. Plan page

```text
Contrôle final arbre DS-20                              [Soumettre]
IP-DS20-FINAL · Produit · Étape · Site · Version en vigueur
[Version 2 Brouillon] [Version 1 Approuvée]
Échantillonnage   Règle · Niveau · NQA
Fréquence         Chaque lot
Caractéristiques  1 C-01 Diamètre  19,80–20,20 mm  Majeur  [^][v][…]
                  2 C-02 Longueur  249,50–250,50 mm        [+]
Historique des versions et des revues
```

**Sampling and frequency**

| Field | Shown when | Rule | Mark |
|---|---|---|---|
| Rule | always | `ISO_2859_1`, `FIXED`, `HUNDRED_PERCENT` | B |
| Inspection level | ISO 2859-1 | I, II, III, S1–S4 | B |
| AQL | ISO 2859-1 | chosen from the server's list, never typed | B; the list needs an endpoint **C** |
| Sample size | fixed | whole number, 1 or more | B |
| Acceptance number | fixed | 0 or more, lower than the sample size | B |
| Frequency | always | `EVERY_LOT`, `EVERY_N_UNITS`, `EVERY_N_HOURS`, `ONCE_PER_SHIFT`, `FIRST_PIECE` | B |
| N | every N units or hours | whole number, 1 or more | B |

Two notes stay on the page because users would otherwise be misled: the sampling table is provisional until it is checked against the standard, and only "every lot" creates tasks in the schedule today (decision 47).

**Characteristics**

| Field | Variable | Attribute | Rule | Mark |
|---|---|---|---|---|
| Code | yes | yes | 40 characters, unique in the version | B |
| Name (French, Arabic, English) | yes | yes | French required | B |
| Type | `VARIABLE` | `ATTRIBUTE` | required | B |
| Unit | required | hidden | from the unit list | B |
| Lower and upper limit | at least one | hidden | lower < upper; a value equal to a limit passes | B |
| Nominal | optional | hidden | | B |
| Decimals | 0 to 6, default 2 | hidden | | B |
| Acceptance criterion | – | what "conforming" means | | B, one language |
| Severity on failure | yes | yes | required | B |
| Suggested defect code | optional | optional | preselected in the defect report | B |
| Photo requested on failure | optional | optional | | B |
| Instruction on failure | optional | optional | shown to the inspector | B, one language |

Changing the type clears the fields that no longer apply when the characteristic is saved, after a warning. Order is changed with "up" and "down" buttons, so it also works with a keyboard and on a tablet.

**Actions on a version**

| Status | Quality manager or administrator can | Backend |
|---|---|---|
| Draft | edit, submit (at least one characteristic) | `submit_version` B; editing **C** |
| Submitted | approve, or return with a comment | `approve_version`, `reject_version` B |
| Approved | create a new version, copied from this one | `create_version(copy_from=…)` B |
| Retired | read, or copy into a new version | B |

Approving retires the previous approved version. Inspections already started keep theirs. When a draft already exists, "new version" opens it instead of creating another (proposal **C**).

**History** shows, for each version: author, submission, each review with reviewer, outcome, comment and self-approval mark. Reviews are never edited. A comparison with the previous version is useful to the reviewer but not required by the specification: it is not built.

## Errors

| Server answer | Screen |
|---|---|
| `required`, `max_length`, `unique_together`, `max_value`, `invalid_choice`, `lsl_usl`, `not_allowed` on a field | message under that field |
| 409 `plan_version_locked`, `invalid_plan_status` | "The status has changed"; the page shows the new status, and typed text stays visible for copying |
| 409 `version_conflict` in a form | the typed text stays; the saved and typed values are compared, and the user keeps theirs or takes the saved ones |
| 409 `version_conflict` on submit, approve or return | refused until the dialog is closed and the current version read |

## Contract questions

Asked to the feature owner.

| # | Question | Proposal |
|---|---|---|
| 1 | Endpoints | none exists; list, detail with versions, create, update draft, characteristics, submit, approve, return, new version |
| 2 | Services to add | create a plan, edit a draft's rules, edit, remove and reorder characteristics |
| 3 | Who reads plans | quality manager, administrator and auditor; inspectors keep seeing the plan inside an inspection |
| 4 | Several drafts at once | at most one draft or submitted version per plan |
| 5 | Criterion and failure instruction | one language in the code, French and Arabic in the data model. Two languages are needed for an Arabic shop floor |
| 6 | Deactivating a plan | `active` exists; say what happens to its open tasks |
| 7 | AQL and level lists | served by the API so that the screen keeps no copy |
| 8 | Version check | submit, approve and return refuse an outdated `expectedVersion`, so nobody approves content they have not seen |
| 9 | Duplicate active plan | 409 `active_plan_exists` with `planId` and `planCode`; the model answers `invalid` today |
| 10 | Position and stable key | set by the server when a characteristic is added |
| 11 | Data model names | update the status names and rule C4 in `data-model.md`, or record the difference as a decision (product owner) |

## Coverage of the definition of done

| Requirement of F3 | Where |
|---|---|
| One plan per product and stage | Screen 2 |
| Attribute and variable characteristics, photo on failure, instruction | Screen 3, characteristics |
| One sampling rule and one frequency per plan | Screen 3 |
| Versions; approval by a second person or recorded reason | Screen 3, actions and history |
| A started inspection keeps its version | Backend, already in place; explained on screen |
