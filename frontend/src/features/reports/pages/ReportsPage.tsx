import { useState } from 'react';
import { Button, ButtonLink, FilterSelect, Icon, PageHeader, Section, Tag } from '@/design-system';
import { usePermissions } from '@/features/auth';
import { useDefectExport } from '@/features/defects/hooks/useDefectExport';
import { useI18n } from '@/i18n';

/** F11 documents that the server cannot produce yet: docs/design/F11_reports_requirements.md */
const LATER = ['lotInspection', 'ncr', 'eightD', 'period'] as const;

/** F11: what can be exported today, and what cannot yet. */
export function ReportsPage() {
  const { t } = useI18n();
  const can = usePermissions();
  const [period, setPeriod] = useState('all');
  const { run, exporting } = useDefectExport();
  return (
    <>
      <PageHeader eyebrow={t('ui.nav.g.qual')} title={t('nav.reports')} lead={t('reports.lead')} />
      <Section title={t('reports.defects')}>
        <div className="grid" style={{ gap: 14 }}>
          <p style={{ margin: 0 }}>{t('reports.defectsHelp')}</p>
          <div className="row" style={{ gap: 10 }}>
            <FilterSelect
              label={t('defects.filters.period')}
              value={period}
              onChange={setPeriod}
              options={[{ value: 'all', label: t('common.filters.all') }, ...(['24h', '7d', '30d'] as const).map((x) => ({ value: x, label: t(`defects.filters.periods.${x}`) }))]}
            />
            <Button variant="primary" icon={<Icon name="download" />} loading={exporting} onClick={() => void run({ period })}>{t('reports.exportList')}</Button>
            {can('defect.view') && <ButtonLink variant="ghost" to="/defects" arrow>{t('reports.moreFilters')}</ButtonLink>}
          </div>
          <p className="help" style={{ margin: 0 }}>{t('reports.exportNote')}</p>
        </div>
      </Section>
      <Section title={t('reports.later')}>
        <p style={{ marginTop: 0 }}>{t('reports.laterHelp')}</p>
        <ul className="grid" style={{ gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
          {LATER.map((r) => (
            <li key={r} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span style={{ flex: '1 1 200px' }}>{t(`reports.types.${r}`)}</span>
              <Tag icon={<Icon name="clock" size={13} />}>{t('future.short')}</Tag>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
