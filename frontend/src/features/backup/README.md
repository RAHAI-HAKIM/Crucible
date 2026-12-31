# backup: backup and restore settings (F18)

`BackupSettingsPage`, expected at `/admin/backup`: backup status, schedule, history, restore, data retention.

**The F18 API does not exist**, so `backup` is `false` in `src/lib/readiness.ts` and the address shows the "later release" page. With today's server it can only say that backups are not managed
in Crucible. The proposed contract, the safety conditions of a restore and the connection steps are in
`docs/design/F18_backup_requirements.md`. Tests with fixtures are in `frontend/tests/backup` (`npm run test:backup`).

- `services/backupService.ts`, `types.ts`, `services/backupErrors.ts`: everything assumed about the API, marked PROPOSED.
- `rules.ts`: what the screen may say. In doubt it says "unknown". Rights come from `allowedActions`, never from a role.
- `hooks/useConfirmedSave.ts`: check, confirm, send once.

Reused from `inspection-plans`: the unsaved-text guard, `useRecordForm` and `ConflictNotice`.

## Kept apart on purpose

- "Completed" is a copy that was written. "Restored in a test" is a dated result of the server.
- A restore that was accepted is in progress. Only the server's record says that it is completed.
