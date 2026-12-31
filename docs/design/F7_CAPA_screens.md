# F7 CAPA: screens and fields

Input for the F7 API contract. Owner of the feature: backend lead. Screens: UX and documentation lead.
Requirements stay in the specification (§ 5.2, § 5.3 UC2, § 6.2 F7) and in `CAPA-01`–`CAPA-09`; this page only says how the screens show them.

**Status of each element**

| Mark | Meaning |
|---|---|
| **S** | Required by the specification or planned in `docs/architecture/data-model.md`. Not in the backend. |
| **R** | Already works in Crucible for another feature and can be reused. |
| **C** | Needs an answer in the backend contract (see [Contract questions](#contract-questions)). |

**Status on 28 December 2026:** the four screens are written in `frontend/src/features/capa`, but they are not connected. Nothing of F7 exists in the backend: no table, no endpoint and no `capa.*` permission. `/capa/*` and `/my-actions` still show the "later release" page. The proposed endpoints, the choices made for now and the open decisions are in [F7_api_requirements.md](F7_api_requirements.md). The only live trace is `GET /metrics/capa-status`, which answers `NO_DATA`.

## Workflow

```mermaid
flowchart LR
  N[One or more NCRs] --> O[Open CAPA: problem, team]
  O --> R[Root cause: 5 Whys, optional 6M]
  R --> A[Actions: owner, due date, evidence]
  A --> V[Verification period]
  V --> E{Effective?}
  E -- no --> A
  E -- yes --> P[Quality manager signs with PIN]
  P --> X[Closed, read-only]
```

## Who can do what

From § 5.2. The screen hides or disables an action the role cannot do and shows the matching `capa.who.*` text. The server decides.

| Action | Quality manager | Production supervisor | Action owner | Auditor | Inspector | Administrator |
|---|---|---|---|---|---|---|
| Browse CAPA | Yes | Yes | Own actions only | Read-only | **C** | **C** |
| Open a CAPA, edit the problem, team and analysis | Yes | Yes | – | – | – | – |
| Add and assign actions | Yes | Yes | – | – | – | – |
| Update an action, add evidence | Yes | Yes | Own | – | – | – |
| Record the effectiveness check | Yes | – | – | – | – | – |
| Close with PIN | Yes | – | – | – | – | – |
| Export | Yes | Yes | – | Yes | – | Yes |

## Screens

Four screens are enough. There is no separate root-cause, action or closure page: the specification asks for one form.

| # | Screen | Route | Reuses |
|---|---|---|---|
| 1 | CAPA list | `/capa` | List layout, filters and paging of the defect inbox (**R**) |
| 2 | Open a CAPA | `/capa/new?ncr=NCR-…` | Form and leave-page guard of the defect report (**R**) |
| 3 | CAPA record | `/capa/:ref` | `AuditTimeline`, `PhotoUploader`, `PinSignatureDialog` (**R**) |
| 4 | My actions | `/my-actions` | Same list layout |

### 1. CAPA list

```text
Actions correctives et préventives                      [Ouvrir une CAPA]
[Statut v] [Responsable v] [x] En retard  [RNC]  [Recherche ........]
Référence      Problème            RNC   Statut   Actions  Échéance
CAPA-2026-0001 Longueur hors tol.   2    …        1/3      15 janv.  En retard
                                                        1–10 sur 12  < >
```

| Column or filter | Source | Mark |
|---|---|---|
| Reference | `Capa.reference`, `CAPA-YYYY-NNNN` given by the server | S |
| Problem | `Capa.problem`, first line | S |
| Linked NCRs | count of `CapaNcr`; link when there is one | S |
| Status | `Capa.status` | S, values **C** |
| Actions | completed / total, counted by the server | S |
| Next due date, overdue mark | earliest `due_date` of actions not completed | S, the server decides "overdue" **C** |
| Opened by | `opened_by` | S |
| Filters | status, action owner, with an overdue action, NCR reference, text | names **C** |

Default order: overdue first, then next due date. States: loading, no CAPA, no match, error with retry, no permission.

### 2. Open a CAPA

Entry points: the button on an NCR (`/ncr/:ref`), with that NCR already filled in, and the button on the list. Both appear only when the server allows it.

| Field | Rule on screen | Mark |
|---|---|---|
| NCRs covered | At least one; add by reference; each row shows title, lot and status | S; which NCR statuses, same site, already in another CAPA: **C** |
| Problem | Required. Suggested from the NCR title and description, and editable | S; maximum length **C** |
| Team | Optional list of active users | S (`CapaMember`); user list endpoint **C** |

Containment is **not** entered here. It is recorded on the NCR (`ContainmentAction`) and shown read-only, so it is never typed twice.

After saving, go to the CAPA record. If the connection fails, say that nothing was confirmed and allow a retry with the same idempotency key (**R**).

### 3. CAPA record

One page with the 8D headings in this order. On a phone the sections are stacked and all open; folding them is not built.

```text
CAPA-2026-0001   [statut]                      Prochaine action: …
RNC-… · RNC-…    Ouverte par … le …
1 Équipe         2 Problème        3 Confinement (lecture seule)
4 Cause racine   Pourquoi 1 … Pourquoi n   [+]   6M: [Machine][Méthode]…
5 Actions        type · action · responsable · échéance · preuves · état
6 Vérification   Avant | Après      (Efficace) (Non efficace)
7 Clôture        [Clôturer la CAPA]  ce qui manque encore
Historique
```

**Root cause**

| Field | Rule on screen | Mark |
|---|---|---|
| Why 1…n | Ordered free text (`CapaWhy.position`, `answer`). Add and remove. Five rows are offered, not forced. | S; minimum and maximum **C** |
| 6M categories | Optional, several allowed: machine, method, material, manpower, measurement, environment. Each opens a short "cause found" text (`CapaCause`) | S; code names **C** |
| Root cause | The conclusion that actions must remove (`Capa.root_cause`) | S; required before closure **C** |

A drawn Ishikawa diagram is out of version 1. The six categories are plain toggles.

**Actions**

| Field | Rule on screen | Mark |
|---|---|---|
| Type | Corrective or preventive, required | S; code names **C** |
| Action to carry out | Required text | S; maximum length **C** |
| Owner | Required; only people who may be assigned | S; endpoint and eligibility **C** |
| Due date | Required; the picker starts today | S; past dates **C** |
| Evidence | Photos through the existing uploader: JPEG, PNG or WebP, 10 MB each (**R**) | S; the link to an action, the number of files, and PDF or Excel files **C** |
| Completed on | Set by the server when the owner marks the action completed | S; whether evidence is required, who may undo it **C** |

**Verification**

| Field | Rule on screen | Mark |
|---|---|---|
| Verification period (days) | `verification_days`; start and earliest check date shown | S; default, who changes it and what starts it **C** |
| Before and after | Two columns side by side for the **same defect code and line**, each with its dates | S; see question 7 |
| Not enough data | Shown when the server says so. Never a zero that looks like success. | S, response **C** |
| Effective / not effective | Required choice by the quality manager, no preselection | S |
| Comment | Required when not effective | proposal **C** |
| Earlier checks | One line per `round` | S |

"Not effective" keeps the CAPA open and asks for new actions, as in Figure 1 of the specification. Demonstration data is back-dated and must be labelled as such.

**Closure**

The button is available to a quality manager when the server allows it. Otherwise the page lists what is missing: root cause, unfinished actions, end of the verification period, an effective check. The dialog is the existing PIN dialog (**R**):

| Server answer | Screen |
|---|---|
| 422 `pin_invalid` | "PIN incorrect" and the attempts left |
| 423 `pin_locked` | "Signature locked", with the text of the existing dialog. It does not show the time |
| `pin_not_set` | Ask an administrator to set the PIN |
| 409 `version_conflict` | "Changed in the meantime", reload |

A signature is never queued offline and is not retried automatically. After closure every field is read-only and the record shows who closed it and when.

### 4. My actions

For the action owner this is the main page. It lists only actions assigned to the signed-in user, most urgent first: action, CAPA reference, type, due date, overdue mark, evidence count. The user opens the action, adds evidence and marks it completed. **C**: whether an action owner may read the rest of the CAPA (problem and root cause help them, but § 5.2 limits them to their own actions).

## Statuses

`data-model.md` plans a status on `Capa` and `CapaAction` but does not name the values. The screens need to tell these situations apart; the identifiers are for the contract to fix. The labels below are in the language files under proposed codes.

| Situation | Proposed French | Proposed Arabic | Proposed English |
|---|---|---|---|
| Opened, cause being analysed | En analyse | قيد التحليل | In analysis |
| Actions running | Actions en cours | الإجراءات قيد التنفيذ | Actions in progress |
| Waiting for or doing the check | En vérification | قيد التحقق | In verification |
| Closed | Clôturée | مغلق | Closed |

For an action, "to do" and "completed" are enough. "Overdue" is computed from the due date and should not be stored as a status.

## Contract questions

Asked to the backend lead. Each has a proposal, so the contract can be written by confirming or correcting it.

| # | Question | Proposal |
|---|---|---|
| 1 | Names of permissions | `capa.view`, `capa.manage`, `capa.action.update`, `capa.close`, plus `allowedActions` in each response, as for NCR |
| 2 | Status codes and transitions | Four CAPA situations and two action states above; the server moves the status |
| 3 | Which NCRs can be chosen | Same site, any status except closed; one NCR may be in several CAPAs only if the product owner accepts it |
| 4 | Does closing an NCR depend on its CAPA? | No. The frozen F6 contract has no such link |
| 5 | Who can be an owner, and which endpoint lists them | Active users of the site, returned as id and name only |
| 6 | Verification period | A site setting as default, changeable by the quality manager until it starts; it starts when the last action is completed |
| 7 | Before and after comparison | The specification says **defect counts**, the data model stores **rates**. Return the counts, the inspected quantity and the rate, so both can be shown. When the NCRs cover several code and line pairs, return one row for each pair |
| 8 | Not effective | Save the round, go back to "actions running", and require at least one new action |
| 9 | Evidence | Add `capa_action` to `Attachment`; keep images only for the first version; exclude linked files from the 24-hour orphan purge |
| 10 | Read access for inspectors, administrators and action owners | Follow § 5.2 strictly and state it in the contract. The roadmap also says "owner-only actions" |
| 11 | Concurrency and closure | `expectedVersion` on every write; closed records refuse every write with one stable code |
| 12 | Audit event names | One for each of: opened, analysis saved, action added, changed and completed, check recorded, closed |
| 13 | KPI meaning | `overdue` and `completedOnTime` of `/metrics/capa-status`: do they count actions or CAPAs? The dashboard texts currently say both. The roadmap refers to `CAL-12`, whose meaning is not written in the repository |

## Coverage of the definition of done

| Requirement of F7 | Where |
|---|---|
| Opened from one or more NCRs | Screen 2 |
| 8D headings on one form | Screen 3 |
| Free-text 5 Whys, optional 6M tags, no drawn Ishikawa | Screen 3, root cause |
| Owner, due date, evidence upload | Screen 3, actions; screen 4 |
| Closure only after the verification period, by the quality manager | Screen 3, closure |
| Before and after shown side by side | Screen 3, verification |
| PIN re-authentication (UC2) | Existing PIN dialog |
| 8D PDF | F11. The button appears only when the report exists |
| Visible from the lot (UC2) | F12. The lot page needs the CAPA reference |
