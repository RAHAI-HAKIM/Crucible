# Requirement ID index

**This is an identifier registry, not a requirements source.** Product scope, priorities,
business rules and quality targets come from the team-adopted
[Crucible Specification v1.2](../specification/Crucible_Specification_v1.2.md).
The [agent context](../Crucible_Agent_Context.md) records team-agreed implementation guidance
and repository state. If this index or another derived document conflicts with either, follow
the source documents and ask the PO when the conflict is unclear.

The identifiers below were retained from SRS v0.2 so existing cards and code references
remain searchable. Their earlier detailed descriptions are not authoritative; verify meaning
against the specification and agent context.

## Feature crosswalk

| Feature | Priority in v1.2 | Preserved IDs |
|---------|------------------|---------------|
| F1 Authentication and roles | Must | `AUTH-01`–`AUTH-12` |
| F2 Master data | Must | `MD-01`–`MD-07` |
| F3 Inspection plan builder | Must | `PLAN-01`–`PLAN-08` |
| F4 Inspection execution | Must | `INSP-01`–`INSP-10` |
| F5 Defect logging | Must | `DEF-01`–`DEF-05` |
| F6 NCR and disposition | Must | `NCR-01`–`NCR-07` |
| F7 CAPA | Must | `CAPA-01`–`CAPA-09` |
| F8 Notifications and escalation | Should | `NOT-01`–`NOT-04` |
| F9 Quality dashboard | Must | `DASH-01`–`DASH-05` |
| F10 Statistical analysis | Should | `SPC-01`–`SPC-05` |
| F11 Reports and exports | Must | `RPT-01`–`RPT-07` |
| F12 Lot traceability | Must | `TRC-01`–`TRC-03` |
| F13 Audit trail and record integrity | Must | `AUD-01`–`AUD-06` |
| F14 Languages and layout | Must | `I18N-01`–`I18N-05` |
| F15 Offline mode | Should, after the project | `OFF-01`–`OFF-05` |
| F16 Supplier quality | Could | `SUP-01`–`SUP-03` |
| F17 Gauge and calibration register | Should | `GAU-01`–`GAU-02` |
| F18 Administration and backup | Must | `ADM-01`–`ADM-05` |
| F19 Data export and read-only API | Should | Not assigned |
| F20 First-article report | Should | Not assigned |
| F21 Measuring-machine import | Could | Not assigned |

F19–F21 need PO-assigned IDs before cards or code use requirement references for them.

## Other preserved ID groups

These are retained for existing cross-references only; this list does not define requirements:

| Prefix | Existing range |
|--------|----------------|
| `BR` | `BR-01`–`BR-14` |
| `CAL` | `CAL-01`–`CAL-12` |
| `AS` | `AS-01`–`AS-09` |
| `COM` | `COM-01`–`COM-04` |
| `DAT` | `DAT-01`–`DAT-06` |
| `DC` | `DC-01`–`DC-13` |
| `HW` | `HW-01`–`HW-03` |
| `MNT` | `MNT-01`–`MNT-05` |
| `PRIV` | `PRIV-01`–`PRIV-08` |
| `SEC` | `SEC-01`–`SEC-14` |
| `SW` | `SW-01`–`SW-06` |
| `UI` | `UI-01`–`UI-09` |
| `VER` | `VER-01`–`VER-10` |
| `TBD` | `TBD-01`–`TBD-17` |

The `NF1`–`NF9` labels are also retained for cross-references. Check all non-functional
targets and open decisions against the canonical documents before implementation.

## Using IDs

- Put relevant stable IDs on Trello cards alongside the applicable specification section.
- Do not use this index to decide product behavior or assign priority.
- The PO assigns any new IDs on Trello. Never reuse an ID or invent a requirement.
