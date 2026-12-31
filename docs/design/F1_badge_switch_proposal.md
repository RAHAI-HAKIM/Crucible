# F1: fast user switch by badge number on a shared tablet

Status on 31 December 2026: **the badge switch is a proposal, not approved, and no server has it.** Sign-in, sign-out, password and PIN are unchanged.

What works today: **Switch user** in the account menu. It ends the session with the normal sign-out, opens the sign-in page, and returns the next person to the same page after their own work ID and password. Nothing in the security rules changes.

What is prepared and switched off: a window that asks for the badge number and the PIN (option A below). It is in `frontend/src/features/auth` (`components/SwitchUserDialog.tsx`, `services/switchUser.ts`), calls the proposed `POST /auth/switch`, and appears only when `badgeSwitch` is `true` in `frontend/src/lib/readiness.ts`. It was tried with a temporary answer only.

## What is written

- Specification F1 (Must): a PIN, separate from the password, signs inspection decisions, "with a fast user switch by badge number on a shared tablet".
- Decision 31 (approved): the present "Sign out" is not that fast switch.
- `User.badge_number` exists, is optional and unique, and is only edited in the technical administration. No endpoint reads it.

What is not written: what the user must give besides the badge number.

## Why the badge number alone is not enough

A badge number is printed, readable by others and used for years. Signing in with it alone would let anyone act, and sign the audit trail, under another name. It identifies a person; it does not prove who they are.

## Options

| | A. Badge number + PIN | B. Badge number + password | C. No change |
|---|---|---|---|
| Speed | Fast | Little faster than today | As today |
| Security | The PIN is short: it needs the same lockout as signing, and only on a tablet already approved by an administrator | As today | As today |
| Remark | The same PIN opens the session and signs: a PIN seen once is enough for both. A signature must still ask for the PIN again | Meets the words of the specification, weakly | Requirement stays open |

**Proposed: A**, with a shorter session, only on registered tablets. Until the product owner and the security owner decide, C applies.

## What the backend would need

1. `POST /auth/switch {badgeNumber, pin}`: a new session with a new CSRF token, and the end of the previous one. The same answer for an unknown badge, a wrong PIN and an inactive account.
2. Lockout per account and a request limit per tablet; an audit event for each switch, refusal and lockout.
3. A way to register and remove a tablet, and the length of a switched session.
4. A user without a PIN or a badge number keeps the normal sign-in.

The frontend already protects a change of user on the same browser: the other tabs reload, cached data is dropped, and waiting offline items belong to their author (decisions 30, 31 and 34). The window keeps neither the badge number nor the PIN on the device, and empties the PIN after a refusal.
