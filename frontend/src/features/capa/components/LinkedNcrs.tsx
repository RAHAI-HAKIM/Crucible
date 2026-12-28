import type { ReactNode } from 'react';
import { KeyValue, Tag } from '@/design-system';
import { RecordId } from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { LinkedNcr } from '../types';

/** What the NCRs say, marked as theirs: it is never edited or copied into the CAPA here. */
export function LinkedNcrs({ ncrs }: { ncrs: LinkedNcr[] }) {
  const { t, tDynamic } = useI18n();
  const { can } = useAuth();
  const lots = can('lot.view');
  const defects = can('defect.view');
  return (
    <div className="grid" style={{ gap: 12 }}>
      <p className="help" style={{ margin: 0 }}>{t('capa.detail.fromNcrHelp')}</p>
      {ncrs.map((n) => (
        <NcrBlock key={n.ref} ncr={n} aside={<Tag>{tDynamic(`enums.ncrStatus.${n.status}`, n.status)}</Tag>}>
          {n.description && <p style={{ margin: 0, whiteSpace: 'pre-line' }}><bdi>{n.description}</bdi></p>}
          <KeyValue
            items={[
              { label: t('ncr.detail.lot'), value: <RecordId to={lots ? `/lots/${encodeURIComponent(n.lotCode)}` : undefined}>{n.lotCode}</RecordId> },
              {
                label: t('ncr.detail.defects'),
                value: n.defects.length === 0 ? t('ncr.detail.noDefects') : (
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                    {n.defects.map((d) => (
                      <li key={d.ref}><RecordId to={defects ? `/defects/${encodeURIComponent(d.ref)}` : undefined}>{d.ref}</RecordId> · <bdi className="id">{d.code}</bdi> · <bdi>{d.title}</bdi></li>
                    ))}
                  </ul>
                ),
              },
            ]}
          />
        </NcrBlock>
      ))}
    </div>
  );
}

/** Containment recorded on the NCRs (F6), read-only. */
export function Containment({ ncrs }: { ncrs: LinkedNcr[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const rows = ncrs.flatMap((n) => n.containmentActions.map((a) => ({ ...a, ncr: n.ref })));
  return (
    <div className="grid" style={{ gap: 10 }}>
      <p className="help" style={{ margin: 0 }}>{t('capa.containment.help')}</p>
      {rows.length === 0 ? (
        <p style={{ margin: 0 }}>{t('capa.containment.none')}</p>
      ) : (
        <ul className="grid" style={{ gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
          {rows.map((a) => (
            <li key={a.id}>
              <span style={{ whiteSpace: 'pre-line' }}><bdi>{a.description}</bdi></span>
              <small className="muted" style={{ display: 'block' }}><bdi className="id">{a.ncr}</bdi> · {t('ncr.containment.by', { by: a.doneBy.name, at: f.dateTime(a.doneAt) })}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NcrBlock({ ncr, aside, children }: { ncr: LinkedNcr; aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className="grid" style={{ gap: 10, padding: 14, border: '1px solid var(--line)', borderRadius: 10 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ minInlineSize: 0, overflowWrap: 'anywhere' }}><b className="id"><bdi>{ncr.ref}</bdi></b> · <bdi>{ncr.title}</bdi></span>
        {aside}
      </div>
      {children}
    </div>
  );
}
