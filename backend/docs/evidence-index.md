# Evidence index (25 December 2026)

> **Note:** The raw `reports/` folder listed below is intentionally excluded from Git (see `.gitignore` and `handover/README.md`). Entries referencing `reports/...` are historical pointers to the archived local evidence outside this repository.

Where the F4, F5 and F9 evidence lives. **Project folder** means the persistent shared folder `/mnt/project-files/crucible/`; it is outside Git.

## Frontend baselines

The frontend folder is not under Git. A tree hash is the SHA-256 of the sorted `sha256sum` list of every file under `src/`, computed from the frontend folder (`find src -type f | LC_ALL=C sort | xargs -d '\n' sha256sum | sha256sum`).

| Tree | Meaning |
|---|---|
| `85ad2fea536572007f77896f45f5fbff81c61238c52973d62b5c1efb71f4d0f0` | F9 accepted baseline (historical; unchanged) |
| `2853488a2514f9d8190f017d607807d02f01774aa1ab8ec973ce0ec412b9219a` | Current F4/F5 candidate (`85ad2fea` plus fixes A and B) |

## Written records copied into this repository

Byte-identical copies of the project-folder files; the SHA-256 is the same in both places. Relative links inside them (`runs/`, `screens/`, scripts) point to the project folder, where those files stay.

| Repository path | Content | SHA-256 | Note |
|---|---|---|---|
| `reports/f9-final-acceptance/ACCEPTANCE.md` | F9 formal acceptance record (25 Dec 2026) | `0244b065b68a56f87a69fd0e9f2e8ad7eb4e59ced8dd3c2e73c58e77deb929f5` | matches the source folder SHA256SUMS |
| `reports/f9-final-acceptance/REVIEW.md` | F9 final acceptance review (source of decisions 40–45) | `6b050c95300a49ac6fe16e68bbce8c90668b1120777ed228d161c2901af19b0a` | matches the source folder SHA256SUMS |
| `reports/f9-final-acceptance/CORRECTIONS-REPORT.md` | F9 final corrections and verification | `4ce2d83db3ab64ed131000dff32061f4afc3156f63bfc9ef77c92ecfe155efc4` | matches the source folder SHA256SUMS |
| `reports/f4-f5-acceptance-gap/REVIEW.md` | F4/F5 consolidated acceptance-gap review (source of decision 46 items) | `ab0a8cf70ca96f7afe42c6eb2434b5dc0fb0c4ed46cb6f287584b4731834cefa` | source folder has no SHA256SUMS |
| `reports/f4-f5-local-verify/REPORT.md` | F4/F5 browser verification on 85ad2fea | `2823c14afce05e2af1819210d3c3704edf62e9d74126b97cb5dcf37a396f52d4` | matches the source folder SHA256SUMS |
| `reports/f4-sampling-pkey-fix/REPORT.md` | Fixes A and B: implementation report | `07fb8f39aff2085f2369456df13a4d825b0cb1a9d7bb6ae9bfc3929643713775` | matches the source folder SHA256SUMS |
| `reports/f4-sampling-pkey-fix/frontend-changes.diff` | Fixes A and B: frontend diff | `8d69ef00c7572637b5a7ee840f1791a8f1bd3146ada54b471d555fcbc75727e3` | matches the source folder SHA256SUMS |
| `reports/f4-f5-refresh-2853488a/REPORT.md` | F4/F5 final browser refresh on 2853488a | `c732e76f13ce12f7703e1554c0c9d377ac023f2b5b07c3fe51625a3ff8f2b025` | matches the source folder SHA256SUMS |
| `reports/f4-touch-targets/APPROVAL.md` | Decision 38 implementation approval | `42fcc1e8438db6c368b214e9defbec3352b540976c4973b2d26d2f4129221569` | matches the source folder SHA256SUMS |
| `reports/f4-shift-range/APPROVAL.md` | F4 Arabic shift-range display approval | `76a6abe6ff39ccbed5ca658be5cd8ac048e325a9ca5cafea0fc455b67c391dd3` | matches the source folder SHA256SUMS |
| `reports/f5-arabic-fix/APPROVAL.md` | F5 Arabic display fixes D1–D3 approval | `5d0ab071623ff89b86d77e34e4ce97938d36df33103c011285fa6d412aa9987e` | not listed in the source folder SHA256SUMS |
| `reports/f9-arabic-display/APPROVAL.md` | F9 Arabic display corrections and mock activity approval | `d4ef46561196cfcc2d83405b3225c33c32941a67b13272a52fdb7869104ec80f` | matches the source folder SHA256SUMS |
| `reports/f9-activity-site/APPROVAL.md` | F9 recent-activity site filter approval | `a09bce52b5232458e3a574346bf051255916302bca158b120b22768c81856d4a` | matches the source folder SHA256SUMS |
| `reports/f9-popover/APPROVAL.md` | F9 KPI definition popover approval | `e58d4e40819150028f5678c426ffee49e721c1a6f80ecc1151e40857867f9473` | matches the source folder SHA256SUMS |
| `reports/f4-tablet-acceptance/F4-real-tablet-checklist.md` | Physical-tablet checklist (pending session) | `5b3ce2cbfcb919d84eff7868eea4023ad6bc199890305b8a186d042c1c6d0529` | matches the source folder SHA256SUMS |
| `reports/nf5-stage2b-final/nf5-stage2b-acceptance-report.md` | NF5 stage 2b final verification on 8dcbe6e | `47a9d353ab62fb4930427f802125e4194a48f05cea745aacc2eadf34f198aaaf` | source folder has no SHA256SUMS |
| `reports/f4-sampling-pkey-fix/APPROVAL.md` | Fixes A and B: approval record | `649d4958a5cd1db917da6c25cc16dad4eff4252e649b37036bf2d90487d630b2` | new in the repository; not in the project folder |

## Kept outside Git (project folder)

Large files, source archives and backups. Each folder carries a `SHA256SUMS` file; verify with `sha256sum -c SHA256SUMS` inside the folder.

| Project-folder path | Content | SHA-256 |
|---|---|---|
| `reports/f9-final-acceptance/frontend-source-f9-final-20261225.tar.gz` | F9 accepted frontend `src/` snapshot (tree `85ad2fea`) | `a1baca4cdcc0c336dbebcf7e36bb5e61ae1e27eb9dcc0db645da93901f93e8a2` |
| `reports/f4-sampling-pkey-fix/frontend-source-f4-sampling-pkey-20261225.tar.gz` | F4/F5 candidate frontend `src/` snapshot (tree `2853488a`) | `b28385fffcbedc09382f245ff01f1dc26cf8181077dfc4e16710ad1b072eded0` |
| `backups/pre-f4-sampling-pkey-20261225T1106Z/frontend.tar.gz` | Frontend backup before fixes A and B (tree `85ad2fea`) | `cd9defff6a69802c7eb28b92e2c8f3d36b33cac39c324260c72ff62148be6814` |
| `backups/backend-all-refs-0566f1b-20261225T1233Z/crucible-backend-all.bundle` | Git bundle of all 21 branches up to `0566f1b` (includes `5c5c098`) | `7a11d3f8dac6e9bf7660b5ccc9f41ac0ab9eff7d9d1da7ab801e4d02b4aabb93` |
| `backups/f9-disposable-source-crucible_browser-20261225T0035Z.dump` | Database dump used for the disposable and scratch test databases | `d7ca35913a5b0b7465515493e1eebc14ef4f99e174336a58a669d3fa7f91aefd` |

Evidence folders (screenshots, logs, scripts, fingerprints), identified by the SHA-256 of their `SHA256SUMS` file:

| Project-folder path | Files listed | SHA-256 of `SHA256SUMS` |
|---|---|---|
| `reports/f9-final-acceptance/` | 97 | `28fa7d664a528b8e8398f37794d6ea1f50be8b0dce770e5cb21f5750175ec660` |
| `reports/f4-f5-local-verify/` | 210 | `41b2789e32901190177fa151dbbd4dc92714927eb42331e92c829e7693c1800f` |
| `reports/f4-sampling-pkey-fix/` | 42 | `afcaba77e8c84c42fcddc7cb79cc4ce4d0534ddbeb3fe44e7122aec729faae5b` |
| `reports/f4-f5-refresh-2853488a/` | 133 | `cc2f13386ab42eaa57c56cbd516069a724b5b07d68726a334b0ca0ca55ad3c5c` |
| `backups/backend-all-refs-0566f1b-20261225T1233Z/` | 5 | `584cf77e7d57ad7efa59f344e84f6d30fc4327b863b6e45a79dc84aabc39e4b2` |
| `backups/pre-f4-sampling-pkey-20261225T1106Z/` | 2 | `afda66913fbc5c7070bac2bc8d5c349fcd25ecb16a9f786cead1ed410967e2c9` |

Commits made after the bundle (`415e2b4` and later) exist in this repository only, until a new bundle is made. The project folder also has a `format-patch` copy of `415e2b4` in `reports/docs-consolidation-415e2b4/`.
