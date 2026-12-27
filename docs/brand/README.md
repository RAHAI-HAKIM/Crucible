# Name and logo review

> **Updated:** the [T16 brand validation](../design/T16_brand_validation.md) replaces the name findings and the logo recommendation below. The registers of the European Union and the United States have since been read.

Reviewed on 27 December 2026. It covers the open points of § 8 of the specification. **It is not a legal clearance.** Nobody has cleared the name, and no register was searched directly.

## Name

"Crucible" is used the same way in the specification, the application header, the sign-in page and the documents. Two places differ:

| Where | Now | Proposal |
|---|---|---|
| Browser tab, `frontend/index.html` | "Crucible QMS" | "Crucible", the name in § 8 |
| Arabic screens | "Crucible" in Latin letters | Keep. No Arabic spelling has been approved |

### What the web search found

| Same-word use | Finding | Why it matters |
|---|---|---|
| CRUCIBLE, United States trademark, registration 5585471 | [Listed](https://trademark.justia.com/878/30/crucible-87830814.html) as registered on 16 October 2018 in class 9 for "downloadable computer software for collaborative code review". The owner is a "proprietary limited company"; the page hides its name. | **Most important.** It is a software mark in the class our product would use. § 8 mentions the tool but not a registered mark. The page is a stored copy, so its status today must be checked. |
| CRUCIBLE, two older United States applications | [74002375](https://trademarks.justia.com/740/02/crucible-74002375.html) and [74488297](https://trademarks.justia.com/744/88/crucible-74488297.html): business modelling software, both abandoned | Low |
| Crucible Industries, specialty steel | [Erasteel announced in February 2025](https://www.erasteel.com/wp-content/uploads/2025/02/PR-Erasteel-acquisition-of-Crucible-Industries-assets-February-2025.pdf) that it bought assets including intellectual property. The text does not say who holds the word "Crucible" now. | Metal goods, but our first customers are machined-parts plants. § 8 calls the maker "defunct"; its marks may have a new owner. |
| Quality, inspection or manufacturing software | No product with this name found | Agrees with § 8 |

### Still to do before any public use

| Check | Status |
|---|---|
| INAPI (Algeria) | Not done. First priority: it is the launch market |
| EUIPO and WIPO | Not done |
| USPTO: status and owner of registration 5585471 | Not done |
| Domain name | Not checked |
| Reading by a trademark adviser | Not done. The class 9 registration is the question to ask |

Record for each search: the date, the exact words, the classes (9 for software, 42 for hosted software), the result and who did it.

Until this is finished, use the name for the academic project and its demonstration only. The website and leaflet of § 11.2 should wait.

## Logo

Three different marks exist. No document says which one is approved.

| Mark | File | Used in | Contrast |
|---|---|---|---|
| Blue angular symbol, `#007BFF` | `docs/brand/logo.svg` | nowhere in the application | 3.98:1 on white, 4.95:1 on near-black |
| Crucible vessel, brand blue | `frontend/src/design-system/icons/Icon.tsx` | application header | 6.19:1 on white (`#2D639E`), 9.82:1 on near-black (`#8DBBEE`) |
| Black square, letter C, orange | `frontend/public/favicon.svg` | browser tab | orange on black 4.23:1 |

Graphics need 3:1 (WCAG 2.1 AA), so all three pass. The blue symbol would not pass the 4.5:1 rule if its colour were used for small text.

| Check | Result |
|---|---|
| Header, light and dark | The vessel follows the theme |
| Small size | At 16 px the gaps of the blue symbol close up; the C stays readable |
| Dark browser tab | The black square of the C disappears into a dark tab; only the letter remains |
| Reports and print | No version exists for PDF, for one-colour printing or as an image file |
| Sign-in page | Name only, no logo |
| Installed on a tablet | No icon files and no web manifest |
| Files | The browser icon carries a large embedded metadata block that is not needed |

### Recommendation

Choose **one** mark. The vessel is the best candidate: it is already in the product, it illustrates the meaning given in § 8, it adapts to light and dark, and it reads the same from right to left. This is a proposal to the product owner, not a decision.

After the choice, produce: a colour version, a one-colour version, a version for dark backgrounds, icons of 16, 32, 180, 192 and 512 px, and a layout with the name. Then replace the browser icon and `docs/brand/logo.svg`, and put the mark on the sign-in page and in the F11 report header.

The files in `frontend/index.html`, `frontend/public/` and the shared icons belong to the frontend lead, and the sign-in page to the backend lead. They were not changed.

## Correction to propose for § 8

The specification says the visual identity is "not yet designed". Three designs exist and none is approved. Proposed text:

> **Logo and visual identity:** three candidate marks exist (repository, application header, browser icon). One must be approved, then produced for screen, PDF reports and print, with sufficient contrast (NF6).
