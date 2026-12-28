import { useState } from 'react';
import { Button, Callout, Section } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useBackupMutation } from '../hooks/useBackup';
import { restoreOutcome } from '../services/backupErrors';
import { backupService } from '../services/backupService';
import { shownRestore } from '../rules';
import type { BackupSettings, RestorePoint, RestoreRun } from '../types';
import { NotProvided } from './BackupErrors';
import { RestoreTestText } from './BackupParts';
import { RestoreDialog } from './RestoreDialog';

const STATE = {
  running: { tone: 'info', title: 'backup.restore.running', help: 'backup.restore.runningHelp' },
  completed: { tone: 'ok', title: 'backup.restore.completed', help: 'backup.restore.completedHelp' },
  failed: { tone: 'bad', title: 'backup.restore.failed', help: 'backup.restore.failedHelp' },
  unknown: { tone: 'warn', title: 'backup.restore.unknown', help: 'backup.restore.unknownHelp' },
} as const;

/**
 * The result always comes from `latest`, the server's record of the last restore. A request that was accepted, lost or
 * cut is never shown as a restore that is done, and nothing is sent twice.
 */
export function RestoreSection({ restore, canRestore, stale }: { restore: BackupSettings['restore']; canRestore: boolean; stale: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const [chosen, setChosen] = useState<RestorePoint | null>(null);
  /** the last restore known when the request left */
  const [before, setBefore] = useState<string | null>(null);
  const start = useBackupMutation(({ point, confirmation, key }: { point: RestorePoint; confirmation: string; key: string }) => backupService.restore(point.ref, confirmation, key));

  if (!restore) {
    return (
      <Section id="restore" title={t('backup.sections.restore')}>
        <Callout tone="info" title={t('backup.restore.unavailableTitle')}>{t('backup.restore.unavailableBody')}</Callout>
      </Section>
    );
  }

  const outcome = start.isError ? restoreOutcome(start.error) : null;
  const latest: RestoreRun | null = restore.latest;
  // sent, but the server shows no new restore yet: nobody knows what happened
  const unanswered = !start.isPending && (outcome === 'unknown' || start.isSuccess) && (latest?.id ?? null) === before;
  const state = unanswered ? 'unknown' : latest && shownRestore(latest, stale);
  const blocked = stale || start.isPending || unanswered || state === 'running' || state === 'unknown';

  return (
    <Section id="restore" title={t('backup.sections.restore')}>
      <div className="grid" style={{ gap: 14 }}>
        <Callout tone="warn">{t('backup.restore.warning')}</Callout>
        {state && (
          <Callout tone={STATE[state].tone} role={state === 'completed' || state === 'running' ? 'status' : 'alert'} title={t(STATE[state].title)}>
            <p>{t(STATE[state].help)}</p>
            {latest && !unanswered && (
              <p>
                <bdi className="id">{latest.backupRef}</bdi> · {t('backup.restore.startedBy', { by: latest.startedBy, at: f.dateTimeFull(latest.startedAt) })}
              </p>
            )}
          </Callout>
        )}
        {(outcome === 'refused' || outcome === 'notSent') && <Callout tone="bad" role="alert">{t(outcome === 'refused' ? 'backup.restore.refused' : 'backup.errors.notSent')}</Callout>}
        <h3 style={{ margin: 0 }}>{t('backup.restore.points')}</h3>
        {restore.points.length === 0 ? (
          <NotProvided>{t('backup.restore.noPoints')}</NotProvided>
        ) : (
          <ul className="grid" style={{ gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
            {restore.points.map((p) => (
              <li key={p.ref} className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
                <span style={{ minWidth: 0, flex: '1 1 220px' }}>
                  <b className="id" style={{ overflowWrap: 'anywhere' }}><bdi>{p.ref}</bdi></b>
                  <small className="muted" style={{ display: 'block' }}>{t('backup.restore.date', { at: f.dateTimeFull(p.dataAt) })}</small>
                  <small className="muted" style={{ display: 'block' }}><RestoreTestText test={p.restoreTest} /></small>
                </span>
                {canRestore && (
                  <Button size="sm" disabled={blocked} aria-label={t('backup.restore.actionFor', { ref: p.ref })} onClick={() => { start.reset(); setChosen(p); }}>
                    {t('backup.restore.action')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!canRestore && <NotProvided>{t('backup.restore.denied')}</NotProvided>}
      </div>
      {chosen && (
        <RestoreDialog
          point={chosen}
          busy={start.isPending}
          onClose={() => setChosen(null)}
          onConfirm={(confirmation, key) => {
            setBefore(latest?.id ?? null);
            start.mutate({ point: chosen, confirmation, key }, { onSettled: () => setChosen(null) });
          }}
        />
      )}
    </Section>
  );
}
