# Documentation

## Authority

- [Crucible Specification v1.2](specification/Crucible_Specification_v1.2.md) is the product and business baseline. The team adopted it for current work at the 6 December 2026 meeting; its cover still identifies it as a draft for team review.
- [Crucible Agent Context](Crucible_Agent_Context.md) records the agreed working context, implementation guidance, and repository snapshot.
- The [SRS index](srs/SRS.md), process documents, and architecture documents are derived references. They must be kept consistent with the specification and agent context.

## Documents

| Folder or file | Purpose |
|----------------|---------|
| [`specification/`](specification/) | Canonical product specification and business plan in Markdown |
| [`srs/`](srs/) | Stable requirement-ID index for cards and code references; not a separate requirements source |
| [`process/`](process/) | Scrum agreement, Trello guidance, templates, and historical sprint records |
| [`architecture/`](architecture/) | Technical data model derived from the product baseline |
| [`research/`](research/) | Practitioner interview guide and anonymised research |
| [`brand/`](brand/) | Current brand assets and first review; the name and logo recommendation is in [T16](design/T16_brand_validation.md) |
| [`design/`](design/) | **[Frontend delivery](design/UX_frontend_delivery.md): what works, with which server, tests, decisions and how to run it.** Screen designs and what each waits for: F3 (screens built, waiting for [these endpoints](design/F3_api_requirements.md)), F7 (screens written, waiting for [a backend](design/F7_api_requirements.md)), F18 (settings screen written, [no backup system yet](design/F18_backup_requirements.md)), F11 ([reports](design/F11_reports_requirements.md)), F6 and F12 ([screens work, requested backend changes](design/F6_F12_integration_notes.md)), F1 ([badge switch proposal](design/F1_badge_switch_proposal.md); the sign-out version works, the badge version is not approved); [language and right-to-left status](design/F14_languages_and_rtl.md) and [T13 report](design/T13_localization_completion.md) (F14); [Arabic guide report](design/T15_arabic_guide_completion.md) (T15); [words for reports, traceability and backup](design/F11_F12_F18_terminology.md) (F11, F12, F18) |
| [`user-guide/`](user-guide/) | User guide by role, in [French](user-guide/fr.md) and [Arabic](user-guide/ar.md), for the features that work today |

## Writing rules

- Use Markdown and Mermaid for editable diagrams.
- Refer to requirements by stable IDs from the SRS index, and verify their meaning against the specification and agent context.
- Do not duplicate product requirements, business rules, or backlog status in secondary documents.
- Keep personal data and interview contact details out of the repository.
