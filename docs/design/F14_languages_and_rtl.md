# F14 · Languages and right-to-left layout: status

Status on 28 December 2026. The latest changes and test results are in the [T13 report](T13_localization_completion.md). The requirement is in the [specification](../specification/Crucible_Specification_v1.2.md) (F14, NF7). This page records the agreed words, what works, and what is still open.

## Agreed words

| Concept | French | Arabic | English |
|---|---|---|---|
| Inspection (activity) | Contrôle | فحص، الفحوصات | Inspection |
| Inspection plan | Plan de contrôle | خطة الفحص | Inspection plan |
| Quality inspector | Contrôleur qualité | مفتش الجودة | Quality inspector |
| Production supervisor | Chef de production | مشرف الإنتاج | Production supervisor |
| Lot on hold | Bloqué | موقوفة | On hold |
| NCR | RNC | عدم المطابقة (short), تقرير عدم المطابقة | NCR |
| Acceptance limit | NQA | AQL | AQL |
| Failed result, unit | Non conforme | غير مطابق | Failed, nonconforming |
| Work order | OF | أمر العمل | Work order |
| Sample, sampling | Échantillon, échantillonnage | العيّنة، أخذ العيّنات | Sample, sampling |
| Version of a plan, edition of a standard | Version, édition | النسخة، الطبعة | Version, edition |
| Rework | Reprise | إعادة العمل | Rework |
| Record, history | Fiche, historique | سجل، السجل الزمني | Record, history |
| Signature PIN | PIN | رمز التوقيع | PIN |

Words for reports, lot traceability and backup: [F11, F12 and F18](F11_F12_F18_terminology.md).

Rules for new texts:

- The three locale files have no plural forms. Write counts as « Lots bloqués : {n} » or `الدفعات الموقوفة: {n}`, not as a noun after the number.
- Do not write that something is sent, notified or saved offline unless the feature works.
- No text in components: everything goes through the locale files.

## Corrected in this pass

- French mixed « inspection » and « contrôle », « inspecteur » and « contrôleur », « superviseur » and « chef de production », and « en attente » and « bloqué » for the same thing. One word is kept for each.
- Arabic used two or three words for sample, work order, filter, PIN, version and "failed". One word is kept for each. Lot statuses now agree with the feminine word دفعة.
- Arabic counts such as « 1 دفعات » were wrong for most numbers and are rewritten.
- Texts that described something not available are corrected: opening an NCR from a held lot, the signature "until the offline policy is confirmed", the "synced" plan label, and a technical note on the pages of later features.
- Six F4 and F5 page files had fixed English text (`AQL`, `NCR`, a search example, raw codes such as `CRITICAL` in the lot chain) or the wrong label. They now use the locale files. No behaviour changed.

## Language preference: not per user yet

| Question | Finding |
|---|---|
| Is there a field? | Yes, `User.language`. It can only be changed in the technical administration. |
| Does `GET /api/v1/auth/me` return it? | No. |
| Can the user change it through the API? | No endpoint. |
| What does the application use? | The browser only (`crucible.locale` in local storage). |
| After sign-out and sign-in | Kept, on the same browser. It is shared by everyone who uses that browser. |
| On another device | Not kept. |
| Sign-in and password pages | Since T13, follow the last language used in Crucible on this browser. |
| Several open tabs | Since T13, all tabs follow a change at once. |

Specification F14 asks for a switch per user, so this part is **blocked by the backend**. The account menu says that the choice is kept in this browser only.

Needed from the accounts owner:

1. Return `language` in `GET /api/v1/auth/me`.
2. Provide an authenticated way for users to change their own language, limited to `fr`, `ar` and `en`. Its path and its audit rule are the owner's decision.

Then, in the frontend: add the field to the session type, apply it in `I18nProvider` once the session is loaded, save it when the user switches, and keep local storage only as the value used before sign-in. The proposed request and response are in the [T13 report](T13_localization_completion.md#4-api-contracts).

## Layout checks

The F2 import page, the F3, F4, F5 and F9 pages, and the lot pages were opened in the three languages at 375, 820 and 1280 px. The F2 and F3 pages were opened through test-only routes: users cannot reach them yet. Direction, arrows, tables, dialogs, forms, codes and numbers were checked. Pagination and "next" arrows point the right way in Arabic, and codes and measurements stay left to right.

Corrected by T13: search fields hidden inside pages on phones (the global search in the top bar stays hidden there), the lot page that scrolled sideways, the narrow Ac and Re boxes, cut schedule tags, the cut measured value, and cut codes in the fact strip.

Corrected on 28 December 2026, after T13:

| Where | Before | Now |
|---|---|---|
| Schedule and defect list, tablet | Status, action or place column outside the screen | Every column visible at 768 and 820 px. Same columns and sorting. |
| Results matrix, 820 px | Result or defect column outside the screen | All columns visible with the three characteristics of the demonstration plan |
| Part-zone picker of the defect form | Long names cut (« Microcontrôleur ») | Whole names. Two rows of five on tablets. |
| Step bar of an inspection, phone | Current step could be off the screen | Five numbers visible, with the name of the current step. Screen readers still get all names. |
| Offline page, phone | Four narrow columns with overlapping labels | Two columns |
| Reported and classified comparison, phone | Last column cut | Three columns visible |
| Fact strip, Arabic, phone | Codes split over two lines | A code stays whole when it fits its cell |
| Defect list, Arabic | Station and shift in left-to-right order | Station isolated, shift in Arabic order |
| Nonconforming count of an inspection record | « 1 وحدات · 1 خصائص » | « الوحدات: 1 · الخصائص: 1 » |
| French dashboard and audit labels | « Le plus ancien: » | « Le plus ancien : » |
| Path navigation name (screen readers) and small heading of the offline page in the code | Fixed English text | Translated |

Kept on purpose: on a phone, the results matrix, the tabs and the lot chain scroll sideways inside their own area. The page itself never does. A plan with many characteristics also makes the matrix scroll on a tablet.

Checked on 28 December 2026 after these corrections: 29 page addresses in three languages at 375, 820 and 1280 px, 1044 of 1044 checks (language, direction, no sideways page scroll, no raw key, no text from another language).

Checked on 30 December 2026: the NCR, master data, CSV import and reports pages, in three languages at 375, 820 and 1280 px, against the real backend (master data against the branch `feat/S1-DO-masterdata-api`). The same day, again after the last changes: the eleven master-data lists, the lots of a work order, the release window and the export filters.

Checked again on 31 December 2026 with the reports, the lot search and the user switch, in the same languages and sizes. An automatic accessibility check (axe-core, WCAG 2.1 A and AA) of 18 pages, in light and dark, found five kinds of faults: accessible names that left out the visible text, tabs pointing to missing panels, a link inside a button on phone cards, scrolling tables without keyboard focus, and one contrast. They are corrected and the check finds nothing more. It does not replace a test with a screen reader.

## Texts written by the server

These come from the backend and need its owners:

- French dashboard definitions say « inspections signées », « retouche » and « NC ». The interface says « contrôles signés », « reprise » and « RNC ».
- Lot history uses the masculine in Arabic (مقبول، موقوف، مغلق، مُفرج عنه) and an arrow `→` that points the wrong way in Arabic.
- The Arabic sampling explanation says معاينة مفردة and فاشلة. The interface says أخذ عيّنات مفرد and غير مطابقة. The table name is always in English.
- Counts such as « 3 وحدات » use one plural form for every number.
- Plan names and acceptance criteria appear in French when no Arabic text was entered.

Added on 30 December 2026:

| Source in `backend/apps` | What the user sees | Handled in the frontend? |
|---|---|---|
| `masterdata/csv_import.py`: row messages are in English only | French and Arabic users would read English problems | Yes: the screen translates the `code`. An unknown code still shows the English message |
| `analytics/texts.py`, `basis_f6`: "Available with NCR management (F6)", French « NC » | The definition of the "open NCRs" figure says that F6 is still to come | Only on the tile. The definition text is the server's |
| `defects/views.py`, export: English column names and raw codes such as `MAJOR` | An Arabic or French reader opens an English file | No. The reports page says that the column names are in English |
| `ncr`: people sent as ids | No name for actions of other people | The date is shown alone |
| `core/errors.py`: `detail` messages | Nothing: no screen shows them | Yes: the screens translate codes |

## For a native Arabic reader

The Arabic was checked for consistency and layout only. **No native speaker has approved it.** Please check first:

| Text | Question |
|---|---|
| رقم العمل (work ID, sign-in page) | May be read as "work number". Is رقم التسجيل or الرقم الوظيفي clearer? |
| مدقق (auditor) | Or مراجع? |
| حرج، رئيسي، ثانوي (severities) | Usual words in Algerian factories? |
| إيقاف، موقوفة، الإفراج (hold, release) | Or حجز، محجوزة? |
| الاحتواء (containment) | Understood without the English word? |
| إعادة العمل (rework) | Or إعادة التشغيل? |
| الدقة (resolution of a measurement) | Can be read as "accuracy" |
| وصفية، متغيّرة (attribute, variable) | Clear for an inspector? |
| مردود المرور الأول (first-pass yield) | Usual expression? |
| الإجراءات التصحيحية (CAPA in the menu) | Short form leaves out "preventive" |
| The whole [Arabic guide](../user-guide/ar.md) | Tone, grammar, and words used on the shop floor. Sentences to read first: [T15 report](T15_arabic_guide_completion.md#9-native-arabic-review) |

## User guides

[French](../user-guide/fr.md) and [Arabic](../user-guide/ar.md) guides cover the same seven parts: sign-in and navigation, inspection, defect report, triage, lot release, NCR and consultation. Their images and checks up to 28 December are in the [T15 report](T15_arabic_guide_completion.md). On 30 December the NCR part was added, and the images of the held lot, the release, the dashboard and the menu were taken again. The images show the real screens with demo data. On 31 December the reports and the change of user were added, without new images. The guides leave out F3, which is not reachable yet, F2, whose API is not in `main` yet, and everything listed under "not available yet" at the end of each guide.
