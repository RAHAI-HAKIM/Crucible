import { useState } from 'react';
import { Button, ButtonLink, ClearFilters, FilterSelect, Icon, PageHeader, Section, Tag, type FilterOption } from '@/design-system';
import { usePermissions } from '@/features/auth';
import { useDefectExport } from '@/features/defects/hooks/useDefectExport';
import { useDefectCatalogue } from '@/features/defects/hooks/useDefectQueries';
import { useShiftLabel } from '@/features/defects/shiftLabel';
import { DEFECT_STATUSES, toDefectQuery } from '@/features/defects/types';
import { useI18n } from '@/i18n';
import { SEVERITIES } from '@/types/domain';

/** F11 documents that the server cannot produce yet: docs/design/F11_reports_requirements.md */
const LATER = ['lotInspection', 'ncr', 'eightD', 'period'] as const;

const NONE = { period: 'all', severity: 'all', status: 'all', category: 'all', line: 'all', shift: 'all' };

/** F11: what can be exported today, and what cannot yet. */
export function ReportsPage() {
  const { t } = useI18n();
  const can = usePermissions();
  const [p, setP] = useState(NONE);
  // the catalogue (categories, lines, shifts) is only for those who can see the defects; the administrator only exports
  const seesDefects = can('defect.view');
  const cat = useDefectCatalogue(seesDefects);
  const shiftLabel = useShiftLabel();
  const select = (key: keyof typeof NONE, label: string, options: FilterOption[]) => (
    <FilterSelect label={label} value={p[key]} onChange={(v) => setP((x) => ({ ...x, [key]: v }))} options={[{ value: 'all', label: t('common.filters.all') }, ...options]} />
  );
  const named = (rows: { id: string; name: string }[] | undefined) => (rows ?? []).map((r) => ({ value: r.id, label: r.name }));
  const { run, exporting } = useDefectExport();
  return (
    <>
      <PageHeader eyebrow={t('ui.nav.g.qual')} title={t('nav.reports')} lead={t('reports.lead')} />
      <Section title={t('reports.defects')}>
        <div className="grid" style={{ gap: 14 }}>
          <p style={{ margin: 0 }}>{t('reports.defectsHelp')}</p>
          <div className="row" style={{ gap: 10 }}>
            {select('period', t('defects.filters.period'), (['24h', '7d', '30d'] as const).map((x) => ({ value: x, label: t(`defects.filters.periods.${x}`) })))}
            {select('severity', t('ui.p.df_filt_sev'), SEVERITIES.map((x) => ({ value: x, label: t(`enums.severity.${x}`) })))}
            {select('status', t('ui.p.df_filt_status'), DEFECT_STATUSES.map((x) => ({ value: x, label: t(`enums.defectStatus.${x}`) })))}
            {seesDefects && select('category', t('ui.p.df_filt_cat'), named(cat.data?.categories))}
            {seesDefects && select('line', t('common.filters.line'), named(cat.data?.lines))}
            {seesDefects && select('shift', t('common.filters.shift'), (cat.data?.shifts ?? []).map((x) => ({ value: x.id, label: shiftLabel(x.name) })))}
            {Object.values(p).some((v) => v !== 'all') && <ClearFilters onClick={() => setP(NONE)}>{t('common.filters.clear')}</ClearFilters>}
          </div>
          <div className="row" style={{ gap: 10 }}>
            <Button variant="primary" icon={<Icon name="download" />} loading={exporting} onClick={() => void run(toDefectQuery(p))}>{t('reports.exportList')}</Button>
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
