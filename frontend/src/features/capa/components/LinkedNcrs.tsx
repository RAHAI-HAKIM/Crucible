import type { ReactNode } from 'react';
import { KeyValue } from '@/design-system';
import { RecordId } from '@/components';
import { useAuth } from '@/features/auth';
import { NcrStatusTag } from '@/features/ncr/components/NcrTags';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { LinkedNcr } from '../types';

/** What the NCRs say, marked as theirs: it is never edited or copied into the CAPA here. */
export function LinkedNcrs({ ncrs }: { ncrs: LinkedNcr[] }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const lots = can('lot.view');
  const defects = can('defect.view');
  return (
    <div className="grid" style={{ gap: 12 }}>
      <p className="help" style={{ margin: 0 }}>{t('capa.detail.fromNcrHelp')}</p>
      {ncrs.map((n) => (
        <NcrBlock key={n.reference} ncr={n} link={can('ncr.view')} aside={<NcrStatusTag status={n.status} />}>
          {n.description && <p style={{ margin: 0, whiteSpace: 'pre-line' }}><bdi>{n.description}</bdi></p>}
          <KeyValue
            items={[
              { label: t('ncr.detail.lot'), value: <RecordId to={lots ? `/lots/${encodeURIComponent(n.lotCode)}` : undefined}>{n.lotCode}</RecordId> },
              {
                label: t('ncr.detail.defects'),
                value: n.defects.length === 0 ? t('ncr.detail.noDefects') : (
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                    {n.defects.map((d) => (
                      <li key={d.reference}><RecordId to={defects ? `/defects/${encodeURIComponent(d.reference)}` : undefined}>{d.reference}</RecordId> · <bdi>{d.title}</bdi></li>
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
  const { user } = useAuth();
  const rows = ncrs.flatMap((n) => n.containmentActions.map((a) => ({ ...a, ncr: n.reference })));
  return (
    <div className="grid" style={{ gap: 10 }}>
      <p className="help" style={{ margin: 0 }}>{t('capa.containment.help')}</p>
      {rows.length === 0 ? (
        <p style={{ margin: 0 }}>{t('capa.containment.none')}</p>
      ) : (
        <ul className="grid" style={{ gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
          {rows.map((a, i) => (
            <li key={`${a.ncr}${i}`}>
              <span style={{ whiteSpace: 'pre-line' }}><bdi>{a.description}</bdi></span>
              <small className="muted" style={{ display: 'block' }}><bdi className="id">{a.ncr}</bdi> · {a.doneBy === user?.id ? t('ncr.containment.by', { by: `\u2068${user.name}\u2069`, at: `\u2068${f.dateTime(a.doneAt)}\u2069` }) : <bdi>{f.dateTime(a.doneAt)}</bdi>}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NcrBlock({ ncr, link = false, aside, children }: { ncr: LinkedNcr; link?: boolean; aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className="grid" style={{ gap: 10, padding: 14, border: '1px solid var(--line)', borderRadius: 10 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ minInlineSize: 0, overflowWrap: 'anywhere' }}><RecordId strong to={link ? `/ncr/${encodeURIComponent(ncr.reference)}` : undefined}>{ncr.reference}</RecordId> · <bdi>{ncr.title}</bdi></span>
        {aside}
      </div>
      {children}
    </div>
  );
}
