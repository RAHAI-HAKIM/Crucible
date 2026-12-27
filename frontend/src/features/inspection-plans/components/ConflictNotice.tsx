import { Button, Callout } from '@/design-system';
import { useI18n } from '@/i18n';

export interface ValueRow {
  id: string;
  label: string;
  value: string;
}

/** Someone else saved first. Shows what differs and lets the user choose; the form below still holds the typed text. */
export function ConflictNotice({ saved, mine, onKeep, onDiscard }: { saved: ValueRow[]; mine: ValueRow[]; onKeep: () => void; onDiscard: () => void }) {
  const { t } = useI18n();
  const ids = [...new Set([...saved, ...mine].map((r) => r.id))];
  const rows = ids.flatMap((id) => {
    const s = saved.find((r) => r.id === id);
    const m = mine.find((r) => r.id === id);
    return (s?.value ?? '') === (m?.value ?? '') ? [] : [{ id, label: s?.label ?? m?.label ?? '', saved: s?.value || '—', mine: m?.value || '—' }];
  });
  return (
    <Callout tone="warn" role="alert" title={t('states.conflict.title')}>
      <p>{t('plans.conflict.body')}</p>
      {rows.length > 0 && (
        <ul style={{ margin: '8px 0', paddingInlineStart: 18 }}>
          {rows.map((r) => (
            <li key={r.id}>
              <b style={{ display: 'inline' }}>{r.label}</b> · {t('plans.conflict.saved')} <bdi>{r.saved}</bdi> · {t('plans.conflict.mine')} <bdi>{r.mine}</bdi>
            </li>
          ))}
        </ul>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <Button size="sm" onClick={onKeep}>{t('plans.conflict.keep')}</Button>
        <Button size="sm" variant="ghost" onClick={onDiscard}>{t('plans.conflict.discard')}</Button>
      </div>
    </Callout>
  );
}
