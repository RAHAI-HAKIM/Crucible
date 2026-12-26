# Browser scenarios (e2e)

Playwright scripts that drive the **real frontend** against this backend and check the result in the database.
They use `playwright-core` with an installed Chrome; nothing is added to the frontend (decision D1 of Stage 6.1.1).

## Setup

1. **Scratch database.** Never run these against a database you care about: the scripts create lots,
   inspections, results and defects. `fixtures.py` refuses a database named `crucible`.

   ```bash
   createdb -h /tmp crucible_e2e
   POSTGRES_DB=crucible_e2e python manage.py migrate
   POSTGRES_DB=crucible_e2e python manage.py seed_demo --password demo-password-2026 --pin 1234
   ```

   The scenarios need the demo users QI-0417 (inspector) and PS-0233 (supervisor) on the same site, the
   template lot `LOT-24-1189`, and a task due delay (`inspections.task_due_delay_minutes`, decision 6).
2. **Backend:** `POSTGRES_DB=crucible_e2e python manage.py runserver 127.0.0.1:8000`.
3. **Frontend in live mode:** in the frontend folder, `npx vite --mode live --port 5173 --host 127.0.0.1`.
4. **Scripts:** `cd e2e && npm install`, or point `NODE_PATH` at an existing `node_modules` that has
   `playwright-core`.

| Variable | Default | Meaning |
|---|---|---|
| `POSTGRES_DB` | (required) | the scratch database, also used by `fixtures.py` through `manage.py shell` |
| `E2E_BASE` | `http://127.0.0.1:5173` | frontend URL (it proxies `/api` and `/accounts` to Django) |
| `E2E_PASSWORD` | `demo-password-2026` | password of the demo users |
| `E2E_PYTHON` | `python` | Python of the backend virtual environment |
| `CHROME_PATH` | `/usr/bin/google-chrome` | Chrome or Chromium executable |

## Run

```bash
cd e2e
POSTGRES_DB=crucible_e2e node offline-queue.js        # all scenarios
POSTGRES_DB=crucible_e2e node offline-queue.js S4     # one scenario by prefix
```

Each check prints `PASS` or `FAIL`, and the exit code is non-zero when one fails. A scenario that crashes reports
`FAIL <scenario>: ran to the end` with the error.

## offline-queue.js (Stage 6.2, decision 30)

One browser profile stands for one shared device. A = QI-0417, B = PS-0233. B may record results on the same site,
so only the owner rule can stop B from sending A's work.

| Scenario | What it shows |
|---|---|
| S1 same user reconnects | item stamped with A's signed token; sent once; `recorded_by` A; one idempotency record |
| S2 different user after sign-out | Sign out keeps the item; nothing sent under B; B sees only an aggregate count (no owner, label, value); sent as A when A is back |
| S3 session expiry during replay | 401 keeps the item (`blocked_auth`), opens the session dialog, writes nothing; sent as A after A signs in |
| S4 a request arriving after sign-out | the late request (A's old cookie) gets 401 and writes nothing; A's operation sent under B's session with A's token gets 409 `queue_owner_mismatch`, an edited token 409 `queue_owner_invalid`; both refusals audited without a site |
| S5 network cut during replay | server commits, the response is lost; the retransmission is answered from the idempotency record; exactly one effect |
| S6 duplicate by another user | B re-sending A's committed defect operation, with the header removed or replaced, gets 409; one defect, reported by A |
| S7 two users on one device | each user's item is sent under its own owner only |
| S8 recovery after a failed sync | failed item kept; B gets no retry or discard; A retries and it is sent as A |
| S9 legacy unowned item | an item from the old v1 queue is never sent, cannot be discarded, and is kept |

**Limits.**
- "Offline" is simulated by aborting the write requests. Playwright's `setOffline()` does not fire the window events the app listens to.
- Reconnecting is simulated by dispatching the browser's `online` event.
- Browsers cancel requests on navigation, so S4 re-sends the late request from Node with the cookies it left with. S4 is a request that reaches the server after the logout; a request already in flight when Sign out is clicked is covered by `lifecycle.js` L2 and L3, and one cut by a logout while the server processes it by the backend tests (`TestSignOutDuringReplay`).

## stage62-ui.js (Stage 6.2 B and D)

- **B.** The auditor's schedule (`/inspections`) loads with no 4xx, and its line and shift filters have options from `/inspections/schedule-filters`. `start-context` stays 403 for the auditor. QI-0417 is checked as a control.
- **D.** In en, fr and ar:
  - the dashboard breadcrumb and eyebrow name the selected scope;
  - "All assigned sites" (in each language) is shown for AD-0007 and AU-2090 when they are on two sites;
  - the site name is shown for one selected site, and for QM-0102, who has a single site;
  - no site id appears anywhere on the page;
  - the page is right to left in Arabic.

This script needs AU-2090 assigned to both sites of the scratch database.

## f5-browser.js (F5 browser checklist)

This script runs `docs/f5-browser-checklist.md` on the scratch database. The results, with the lines that are not
covered, are recorded in that checklist.

| Part | Covers |
|---|---|
| A | Report form: lists, stations, zones and default severity; the sixth photo and the file-type message; future time; a routine MAJOR defect; a CRITICAL defect that holds its lot; "Log defect" from a FAIL result |
| R | The recurrence rule (3 reports of one code at one station) |
| B | Inbox: counters against their lists, preset, search, filter, sort, paging, and the CSV export (file name, BOM, accents) |
| C | Detail and triage: photos and their download header, classify, history, reclassify, two-tab conflict, reject without and with a reason, raising to CRITICAL holds the lot, NCR unavailable |
| D | Lot page: held by the critical defect; release with a reason |
| E | Roles and sites: no triage or export for the inspector; the auditor read-only; isolation from another site (list, URL, photo, export) |
| M | French and Arabic at 390 px: no horizontal scroll, translated, right to left |

```bash
POSTGRES_DB=crucible_e2e node f5-browser.js       # all parts
POSTGRES_DB=crucible_e2e node f5-browser.js C     # parts run in order, and later parts need A
```

## lifecycle.js (Stage 6.2.1: session lifecycle of the queue)

| Scenario | Checks |
|---|---|
| L1 expired session, earlier `/auth/me` data still held | after the 401 nothing is sent, even once B signs in in another tab (no owner refusal needed on the server); B sees only the count; A signs in again and the item is sent once, recorded by A |
| L2 replay in flight when Sign out is clicked | Sign out waits: the replay finishes before the logout request; one effect, by A; the item shows synced; the session ended |
| L3 replay committed, response still pending | Sign out waits about 5 s, then logs out; the item is not shown as synced; A's next sign-in resends it and gets the stored result; still one effect |
| L4 and L5 logout fails (offline, server error) | the app stays, says "Not signed out … still signed in"; the server session is active; the item is kept and syncs again |
| L6 logout with an expired session | logout answers 401 and the login page opens; the item is kept and sent once at A's next sign-in |

```bash
POSTGRES_DB=crucible_e2e node lifecycle.js        # all, about 2 minutes
POSTGRES_DB=crucible_e2e node lifecycle.js L3     # one scenario by prefix
```

The fixture op `kill_sessions` ends a user's server sessions, as an expiry would.

## final-verification.js (Stage 6.2.2 and 6.2.3)

V1 timed-out replay and reload; V2a and V2b in-flight replay with a failed logout; V3 stale sign-in data;
V3b draft isolation; V3c a user switch in another tab with no 401 here; V3d a tab that misses the storage signal
(the dialog check detects the new user); V3e the same user signs in again (no reload, input kept); V3f sign-out
in one tab clears the others; V3g a burst of storage events (no reload loop); V3h a failed logout tells no other
tab. V4 (the `session_ended` middleware) is backend only: `apps/core/tests/test_session_middleware.py`.

```bash
POSTGRES_DB=crucible_e2e node final-verification.js      # about 8 minutes (two cases wait for the 60 s refresh)
POSTGRES_DB=crucible_e2e node final-verification.js V3c  # one scenario by prefix
```

## f5-touch-targets.js (F5 touch targets on an inspection-linked defect and its lot)

TT1 every control on an inspection-linked defect (all tabs) and its lot page is at least 44 × 44 px on touch
(390, 800 and 1024 px) in en, fr and ar; desktop (1440 px) sizes are only reported. TT2 no control overlaps or
covers another. TT3 no horizontal overflow, and with `E2E_BASE_BEFORE` the layout is compared with the unchanged
frontend (the Related tab's rows are 44 px apart on touch by design). TT4 keyboard focus and a visible outline on
each record link (every viewport). TT5 the record links still navigate. TT7 the section-header inspection link:
every character of the identifier lies inside the link's box, and a tap over each character (its line, and the top
and bottom of the box) reaches it; the heading beside it is not clipped. TT6 (`TT_PART=related`) related-defect rows: it
writes a lot and three routine defects. The main part only reads the database (a seeded inspection-linked defect).

```bash
POSTGRES_DB=crucible_e2e TT_VIEWS=390 node f5-touch-targets.js   # one width (about 4 minutes; all four: about 16)
POSTGRES_DB=crucible_e2e TT_PART=related node f5-touch-targets.js # TT6, all widths
```
