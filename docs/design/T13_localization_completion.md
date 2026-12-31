# T13 · Localisation: language preference, translations, right-to-left

Status on 28 December 2026. Requirement: F14 and NF7 in the [specification](../specification/Crucible_Specification_v1.2.md). Agreed words and texts written by the server: [F14 languages](F14_languages_and_rtl.md).

**Result.** Translations and layout are done for the pages that exist. The language is kept reliably **in the browser**. It is **not saved in the user's account**, because the API has no way to read or save it. F14 is therefore not complete.

## 1. Starting point

Branch `feat/S1-UX-masterdata-ui`, commit `f96056c`. T11 (`6a5ba02`, `8b2e303`) and T16 (`f96056c`) are in its history and are unchanged.

## 2. Language preference before T13

| Fact | Where |
|---|---|
| One language state, stored in the browser as `crucible.locale` | `frontend/src/i18n/I18nProvider.tsx` |
| The API receives it as `Accept-Language` | `frontend/src/lib/api/apiClient.ts` |
| The sign-in and password pages ignored it and followed the browser's own language | `backend/apps/accounts/views.py`, `LoginView`, `PasswordChangeView` |
| Other open tabs kept the old language until a reload | `I18nProvider.tsx` |
| `User.language` exists, but only the technical administration can change it | `backend/apps/accounts/models.py`, `admin.py` |

## 3. What was implemented

- **Sign-in and password pages follow the choice.** The frontend also writes `django_language`, the standard cookie that the server's existing `LocaleMiddleware` already reads. No backend file changed. The cookie holds only `fr`, `ar` or `en`.
- **Open tabs follow a change at once**, and keep the text already typed in their forms.
- **No wrong direction at load.** Language and direction are set before the first paint, and an invalid saved value falls back to French.
- **Honest text.** The account menu says that the choice is kept in this browser only, not in the account.

There is still one language state and one stored choice. The cookie is a copy for the server and is never read by the frontend. No save request is sent, and none is simulated.

## 4. API contracts

| Contract | Used | Verified on the real backend |
|---|---|---|
| `Accept-Language` on API calls | Yes, unchanged | Yes |
| `django_language` cookie on server pages | Yes, new | Yes: sign-in page and its error message |
| `GET /api/v1/auth/me` | Yes, unchanged | Yes: the response has no `language` |
| Saving the user's language | **Does not exist** | Accounts routes are `csrf`, `logout` and `me` only. No remote branch has one |

### Needed from the backend (proposal, not an agreed contract)

Owner of F1: backend lead. The minimum is:

1. Add `"language": "fr" | "ar" | "en"` to the response of `GET /api/v1/auth/me`.
2. Let signed-in users change only their own language. For example:

```
PATCH /api/v1/auth/me        {"language": "ar"}
200                          same body as GET /api/v1/auth/me, with "language": "ar"
400                          any other value, or any other field
401 / 403                    no session / missing CSRF token
```

3. Decide whether the change is written to the audit trail.
4. Tests: another user's language is untouched, and invalid values are refused.

`User.language` defaults to `fr`, so existing accounts cannot be told apart from accounts that chose French. The owner should decide whether the first sign-in keeps the browser's language or uses `fr`.

### Then in the frontend

Add `language` to `SessionUser`, apply it when the session loads, and save it on a change. If saving fails, keep the new language on screen, say that it was not saved to the account, and offer to try again. Remove the "this browser only" text.

## 5. Translations

- 2243 keys in each language: none missing, none extra, none empty, and all placeholders match. No component uses an unknown key.
- One new text, `ui.langNote`, in three languages. One Arabic spelling corrected (`ui.p.s_single`: عيّنات, as elsewhere). No key was renamed or removed.
- The words fixed earlier (contrôle, RNC, NQA, bloqué) are still consistent.
- 558 keys have no direct use in the code. They include the texts prepared for pages that are not built. They were kept.

## 6. Layout

| Page | Before | Now |
|---|---|---|
| Schedule, defect list, lots and sampling, phone | The fields **inside these pages** were hidden: list search, lot code, serial number | Shown. The global search in the **top bar** is a different field: it was and stays hidden on phones |
| Lot page, phone | Scrolled sideways (33 px in French) | Label above value, no scrolling |
| Sampling, phone | Ac and Re texts cut | One column |
| Inspection pages, phone and tablet | Codes cut; in Arabic the start was hidden | Codes wrap onto a second line |
| Execution, tablet | Measured value cut | The verdict sits under the value |
| Lists, phone | Tags cut, and two codes ran together | Tags wrap, and codes are separated |

The changes are in `crucible.css`, `LotHoldPage.tsx` and `SamplingFigures.tsx`. They use logical properties, with no rule for Arabic alone. The first two files are shared or belong to F5, so the **frontend lead should review them**.

## 7. Remaining

| Item | Owner |
|---|---|
| Language saved in the account (section 4) | Backend lead, then frontend |
| On a shared browser, the next user finds the previous user's language | Solved by the item above |
| Schedule on a tablet: the status column needed sideways scrolling in the table | Done, see [F14 languages](F14_languages_and_rtl.md#layout-checks) |
| French and Arabic wording written by the server | Backend and data owners, listed in [F14 languages](F14_languages_and_rtl.md#texts-written-by-the-server) |
| F2 and F3 pages have no route in the application yet, so users cannot open them | Frontend lead |
| Guide images 02 to 05 showed the previous layout | Done in [T15](T15_arabic_guide_completion.md) |

## 8. Native Arabic review

**No native speaker has approved the Arabic.** The checks here cover consistency and layout only. The open questions are listed in [F14 languages](F14_languages_and_rtl.md#for-a-native-arabic-reader). Please add « تُحفظ في هذا المتصفح فقط، وليس في حسابك » (account menu).

## 9. Tests

Real local application and backend with demo data, in Chrome, at 375, 820 and 1280 px.

| Test | Result |
|---|---|
| Preference: French, Arabic, English, French, Arabic from the account menu with a half-filled defect form; refresh; navigation; second tab; sign-out; wrong password; sign-in; invalid saved value | 81 of 81 |
| 29 page addresses in 3 languages and 3 widths: language, direction, no sideways page scroll, no raw key or placeholder, no text from the wrong language | 1044 of 1044 |
| Account menu, navigation panel and lot release dialog, 3 languages, 3 widths | 54 of 54 |
| Pages affected by the last style change, repeated | 180 of 180 |
| F3 plan pages and F2 list and import pages through a **test-only route**, with a **simulated** plans API. Users cannot open these pages: in the application, their addresses show the "later version" page | No page-level scroll, wrong direction or raw key |
| Contract tests and sign-in tests of the backend | Pass |
| Type check and production build | Pass |

The 29 addresses: dashboard and a KPI; schedule, new inspection and sync; two inspections with sampling, execution, review, results and completion; the lot page and three lots; the defect list, new defect and two defects; the pages of later features (plans, NCR, CAPA, my actions, reports, analysis, notifications, administration); and an unknown address.

In the first runs, two pages failed because the script waited for a heading they do not have, and the menu checks failed while the test database had no free connections. Both were repeated and passed. The table shows the final results.

## 10. Not testable

| Test | State |
|---|---|
| Same user on another device or in a clean browser | **Blocked.** Opens in French, not in the user's choice |
| Another user's preference is not reused on the same browser | **Blocked.** The next user finds the previous language |
| Saving fails, and the user is told | **Blocked.** There is no save request |
| F2 and F3 in the real navigation | No route yet: `inspection-plans/*` and `admin/*` lead to the "later version" page |
| Safari, Firefox and real phones | Not tested |
