# T15 · Arabic user guide and screenshots

Status on 28 December 2026. The guides are [Arabic](../user-guide/ar.md) and [French](../user-guide/fr.md). There is one guide for all roles; the inspector's parts are 1, 2, 3 and 6.

**Result.** The Arabic guide covers the inspection, lot and defect screens that work today. **No native Arabic speaker has approved it.**

## 1. Starting point

Branch `feat/S1-UX-masterdata-ui`, commit `f211e81d33e48a07dfe5f29919239abd381b43c8`, clean working tree. The T11, T16 and T13 commits are in its history.

## 2. Backup

`backup-before-t15.bundle`, in the shared project files outside the repository. `git bundle verify` accepted it. It holds the branch at `f211e81`, and needs the commits of `main`.

## 3. Guides updated

| File | Change |
|---|---|
| `docs/user-guide/ar.md` | Added: navigation, dashboard, finding a task, task statuses, a worked sampling example, adding photos later, finding a defect, defect and lot statuses, reading a past inspection, and a table of what is not available |
| `docs/user-guide/fr.md` | The same additions, so that both guides cover the same work. The existing text is otherwise kept |

## 4. Workflows covered

Sign-in and language; navigation and search; dashboard; finding, starting and resuming an inspection; sampling; recording and correcting results; review and PIN signature; defect report, with photos; triage; lot hold and release; finding defects, lots and past inspections; rights of each role.

## 5. Screenshots

Taken from the running application with its real local backend and demo data, 1100 px wide, then reduced to 900 px. Arabic images are in `docs/user-guide/images/ar/`, French ones in `docs/user-guide/images/`.

| Image | Arabic and French |
|---|---|
| `02-echantillon`, `03-execution`, `04-revue`, `05-pin` | Replaced: they showed the layout before T13. 02 and 03 are taller, to show Ac, Re and the **report a defect** button |
| `06-declaration` | Replaced: older date, and the French image had an American date format |
| `10-tableau-de-bord`, `11-menu`, `12-defauts` | New |
| `01-planning`, `07-tri`, `08-lot-bloque`, `09-liberation` | Kept: compared with new captures, no visible difference |

The names on the screens belong to the demo users. Defect titles are in French because the demo users typed them in French.

## 6. Described as unavailable or incomplete

| Subject | What the guides say |
|---|---|
| NCR and lot decision, CAPA | Not available |
| Notifications | None are sent |
| PDF and Excel reports | Buttons are disabled. Only the defect list can be exported, as CSV |
| Offline work | Nothing is saved without a network |
| Sampling table | Interim and not verified, not for a real production decision |
| Dashboard definitions | Not confirmed yet. A dash means "not available", not zero |
| Defect statuses after "rejected" | Shown in the filter but not used yet |
| Inspection plans | Prepared in the technical administration |
| Finding a lot by work order or serial number | Not available |
| Language | Kept in the browser, not in the account |

## 7. Arabic terms

The words agreed in [F14 languages](F14_languages_and_rtl.md#agreed-words) are kept without change. Buttons, statuses and page names are copied from the Arabic interface. Words used by the guide only: التنقّل (moving around), المرشحات (filters), الشريط الأحمر (red banner), شعار (logo). Numbers use Latin digits, as in the application. Reference codes are isolated so that they read left to right.

## 8. Checks

| Check | Result |
|---|---|
| Names quoted in the guides, compared with the interface texts | Every button, status and page name matches. The others are ordinary words in bold and one server text seen on the screen |
| New instructions, in the running application: search by code, lot code entry, defect preview, photos tab, inspection tabs, offline message, KPI page, phone menu, access of the four other roles | Behave as described |
| Images compared with the text around them | Match |
| Rendering of both guides as HTML in Chrome: 12 images, 13 tables, links, headings, direction | No broken link or image, no broken table, Arabic headings right to left |

The guides were rendered with a local Markdown converter, not on GitHub. No source file changed, so the application's own tests were not run.

## 9. Native Arabic review

The questions listed in [F14 languages](F14_languages_and_rtl.md#for-a-native-arabic-reader) are still open. New sentences to read first:

| Text | Question |
|---|---|
| تُقبل الدفعة ما دام عدد الوحدات غير المطابقة لا يتجاوز 1 | Clear enough for an operator? |
| الشرطة «—» … تعني أن الوظيفة غير متاحة بعد، لا أن العدد صفر | Natural? |
| المرشحات | Understood, or is خيارات التصفية better? |
| اعزل القطعة وضع عليها علامة | Usual instruction on the shop floor? |
| أبلغ مدير الجودة، واتبع إجراء مصنعك | إجراء also means "action" in the menu. Confusing? |

## 10. Limits

- The first sign-in with a forced new password, the account lock and the signature lock were not repeated for T15. Their text comes from the earlier guide work and did not change.
- No inspection was signed and no defect was sent again: the demo data was left as it is. Those screens did not change in T15.
- The images show a computer screen. The guides describe the phone menu without an image.
- F2 and F3 screens were opened only through test routes, in T13. Users cannot reach them: `inspection-plans/*` and `admin/*` in `frontend/src/app/router.tsx` lead to the "later version" page. They are not in the guides.
- On phones, the global search in the top bar is hidden. The search fields inside the pages are shown. The guides say which one to use.
