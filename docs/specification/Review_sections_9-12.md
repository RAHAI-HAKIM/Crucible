# Review of sections 9 to 12

Reviewed on 27 December 2026 against [specification v1.2](Crucible_Specification_v1.2.md), the [agent context](../Crucible_Agent_Context.md) of 26 December and the code.

**The specification was not edited.** `AGENTS.md` asks to keep it verbatim. Each correction below gives the exact text to replace, ready for the next version.

## Figures

All tables were recalculated: revenue, Year-1 costs, Years 2 and 3, sensitivity cases (conversion, price, hosting cost, staffing), margins, lifetime value, acquisition cost, payback, funding and the marketing budget. **Every total agrees with its lines and with the other sections**, after normal rounding, except correction 2.

The plans also match the feature list: Starter holds the Must features, Standard adds the Should features and Business the Could features.

## Corrections

| # | Section | Text now | Proposed text | Evidence |
|---|---|---|---|---|
| 1 | 9.4 | "Marketing, itemised in § 11.1" | "Marketing, itemised in § 11.2" | The budget table is in 11.2. Same total, 300,000 DZD |
| 2 | 9.2, stretch Year 2 | On average "22", revenue "5,320,000" | Either explain in a note why the average is 22, or use 23 | The other averages of Years 2 and 3 are the middle of the two year ends: 14.5, 41.5 and 80. For 6 and 40 it is 23. See the effect below |
| 3 | 9.3 and 9.5 | Hosting cost "measured in Sprint 4 (NF9)" | "measured on staging before the first paid pilot (NF9)" | The current four-sprint plan has no hosting measurement. The result of the plan depends on this number, so it needs an owner and a date |
| 4 | 11.1 | End of the project "expected on 1 January 2027 (§ 15)" | "expected at the final presentation; date to be confirmed with the supervisor (§ 15)" | The four sprints of 2 to 3 days started after 26 December, and Sprint 1 is not finished |
| 5 | 12.1 | "generate inspection histories, NCR/8D reports and monthly summaries" | "generate inspection histories, NCR/8D reports and period reports" | F11 puts the monthly summary after the project |
| 6 | 12.2, closed NCRs with complete record | "Closed NCRs with disposition, root cause and evidence attached" | "Closed NCRs with disposition and justification, and a root cause in the linked CAPA when one was opened" | The agreed NCR contract has no root cause. It belongs to the CAPA |
| 7 | 12.2, scheduled inspections completed | "those due from plan frequencies" | "those scheduled by the system" | Only "every lot" creates tasks today (decision 47). The other frequencies would be missing from the ratio |

**Effect of correction 2 if 23 is used:** Year-2 stretch revenue becomes 5,500,000 DZD, hosting rises by 36,000 and contingency by about 4,000. The result moves from (547,000) to about (407,000) DZD, and the cumulative need from 947,000 to about 807,000. §§ 9.2, 9.5 and 10.3 would change together. The present figure is the more cautious one.

## What cannot be claimed yet

These sentences describe the target product. They are correct as a plan, but not as a description of today's application. Do not reuse them in a demonstration, leaflet or website until the feature works.

| Section | Statement | Today |
|---|---|---|
| 12.1 | Managers see open NCRs, held lots and overdue actions in one place | Held lots only. NCR and CAPA figures show "not available" (F6, F7) |
| 12.1 | NCRs and CAPA traceable by lot | Inspections and defects only (F6, F7, F12) |
| 12.1, 9.1 | Records export to PDF, Excel and CSV | CSV export of defects only (F11) |
| 12.1 | Short guides in Arabic and French | Both written for F4 and F5; the Arabic one still needs a native reader |
| 9.1 | Offline mode, control charts, notifications and the read-only API in Standard; supplier quality and machine import in Business | Not built and outside the four sprints. Keep them marked as future |
| 9.1 | On-premise and hosted deployment | Compose file present; no hosted environment confirmed |

## Can the metrics be measured?

| Metric (§ 12.2) | Data available today |
|---|---|
| Weekly active inspectors, activation | Yes, from signed inspections. No report exists |
| Time to record a nonconformity | Yes, by timing test users (O3) |
| Scheduled inspections completed | Partly, see correction 7 |
| Time to close an NCR | After F6 |
| Corrective actions on time, repeat defects after closure | After F7 |
| Report generation time | After F11 |
| Satisfaction, price acceptance, conversion, renewal | Outside the application: survey, interviews and orders |

"Closed on time" needs one definition. § 12.2 counts **actions**, while the dashboard calls the same figure "CAPA on time". The F7 contract should settle it (question 13 of the [F7 screens](../design/F7_CAPA_screens.md)).

## Checks that remain open

These cannot be answered from the repository and stay as the specification lists them: number of plants in the market, two hosting quotes, legal form and VAT, reading of Law 18-07 by counsel, and the price reaction of at least 15 practitioners. Interview evidence was not reviewed here.
