import { Icon } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { Sampling } from '../types';

/** Server-returned ISO 2859-1 figures (.samp, n block, .acre, .sysmark). Nothing here is computed on the device. */
export function SamplingFigures({ sampling }: { sampling: Sampling }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <>
      <div className="samp">
        <div>
          <span className="lbl">{t('inspections.sampling.lotSize')}</span>
          <b>{f.number(sampling.lotSize)}</b>
        </div>
        <div>
          <span className="lbl">{t('inspections.sampling.level')}</span>
          <b>{sampling.inspectionLevel || '—'}</b>
        </div>
        <div>
          <span className="lbl">{t('inspections.sampling.aql')}</span>
          <b>{sampling.aql || '—'}</b>
        </div>
        <div className="hl">
          <span className="lbl">{t('inspections.sampling.codeLetter')}</span>
          <b>{sampling.codeLetter || '—'}</b>
        </div>
      </div>
      <div className="card" style={{ padding: 26, display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr)', gap: 28, alignItems: 'center', position: 'relative', overflow: 'hidden' }}>
        <div className="blueprint" style={{ position: 'absolute', inset: 0, opacity: 0.7, pointerEvents: 'none' }} />
        <div style={{ position: 'relative' }}>
          <span className="lbl">{t('inspections.sampling.sampleSize')}</span>
          <div className="num" style={{ font: '700 140px/.8 var(--f-disp)', letterSpacing: '-.02em', marginTop: 8 }}>{sampling.sampleSize}</div>
          <span className="muted">{t('inspections.sampling.units')}</span>
        </div>
        <div style={{ position: 'relative', display: 'grid', gap: 12 }}>
          <div className="acre">
            <div className="a">
              <span className="lbl">{t('inspections.sampling.ac')} · Ac</span>
              <br />
              <b>{sampling.acceptanceNumber}</b>
              <p className="help" style={{ margin: '6px 0 0' }}>{t('inspections.sampling.acHelp', { ac: sampling.acceptanceNumber })}</p>
            </div>
            <div className="r">
              <span className="lbl">{t('inspections.sampling.re')} · Re</span>
              <br />
              <b>{sampling.rejectionNumber}</b>
              <p className="help" style={{ margin: '6px 0 0' }}>{t('inspections.sampling.reHelp', { re: sampling.rejectionNumber })}</p>
            </div>
          </div>
          <div className="sysmark">
            <Icon name="server" />
            <div>
              <b style={{ color: 'var(--info)' }}>{t('inspections.sampling.returnedBy')}</b> ·{' '}
              <span className="mono" style={{ fontSize: 11.5 }}>
                POST /api/sampling · {sampling.serviceVersion} · {sampling.requestId}
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
