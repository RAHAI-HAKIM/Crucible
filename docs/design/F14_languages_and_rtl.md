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

Still open (frontend lead): on a tablet, the status column of the schedule needs sideways scrolling inside the table, in all three languages.

## Texts written by the server

These come from the backend and need its owners:

- French dashboard definitions say « inspections signées », « retouche » and « NC ». The interface says « contrôles signés », « reprise » and « RNC ».
- Lot history uses the masculine in Arabic (مقبول، موقوف، مغلق، مُفرج عنه) and an arrow `→` that points the wrong way in Arabic.
- The Arabic sampling explanation says معاينة مفردة and فاشلة. The interface says أخذ عيّنات مفرد and غير مطابقة. The table name is always in English.
- Counts such as « 3 وحدات » use one plural form for every number.
- Plan names and acceptance criteria appear in French when no Arabic text was entered.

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

[French](../user-guide/fr.md) and [Arabic](../user-guide/ar.md) guides cover the same six parts: sign-in and navigation, inspection, defect report, triage, lot release and consultation. Their last update, their images and their checks are in the [T15 report](T15_arabic_guide_completion.md). The images show the real screens with demo data. They leave out F2 and F3, which are not reachable in the application yet, and everything listed under "not available yet" at the end of each guide.
