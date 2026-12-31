import { useDeferredValue, useState } from 'react';
import { Button, Callout, Icon, SearchInput, Skeleton } from '@/design-system';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { useEligibleNcrs } from '../hooks/useCapa';
import type { LinkedNcr } from '../types';
import { CapaLoadError } from './CapaErrors';
import { NcrBlock } from './LinkedNcrs';

/** Chooses NCRs among those the server offers. The screen applies no eligibility rule of its own. */
export function NcrPicker({ value, onChange }: { value: LinkedNcr[]; onChange: (ncrs: LinkedNcr[]) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const q = useDeferredValue(text.trim());
  const found = useEligibleNcrs(q);
  const choices = found.data?.results.filter((n) => !value.some((v) => v.reference === n.reference)) ?? [];
  const hidden = found.data ? found.data.count > found.data.results.length : false;

  return (
    <div className="grid" style={{ gap: 12 }}>
      {value.map((n) => (
        <NcrBlock
          key={n.reference}
          ncr={n}
          aside={
            <Button size="sm" variant="ghost" icon={<Icon name="x" />} onClick={() => onChange(value.filter((v) => v.reference !== n.reference))}>
              {t('capa.form.removeNcr', { ref: n.reference })}
            </Button>
          }
        >
          <NcrPlace ncr={n} />
        </NcrBlock>
      ))}
      <SearchInput value={text} onChange={setText} placeholder={t('capa.form.ncrSearch')} label={t('capa.form.ncrSearch')} style={{ display: 'block', maxWidth: 'none' }} />
      {found.isPending ? (
        <Skeleton height={60} />
      ) : !found.data ? (
        <CapaLoadError error={found.error} onRetry={() => void found.refetch()} />
      ) : (
        <div className="grid" style={{ gap: 8, maxHeight: 340, overflowY: 'auto' }}>
          {choices.map((n) => (
            <NcrBlock key={n.reference} ncr={n} aside={<Button size="sm" icon={<Icon name="plus" />} aria-label={`${t('capa.form.addNcr')} ${n.reference}`} onClick={() => onChange([...value, n])}>{t('plans.chars.addShort')}</Button>}>
              <NcrPlace ncr={n} />
            </NcrBlock>
          ))}
          {choices.length === 0 && (value.length === 0 || q !== '') && <Callout tone="info">{t(q ? 'capa.form.ncrNoMatch' : 'capa.form.ncrNone')}</Callout>}
          {hidden && <p className="help" style={{ margin: 0 }}>{t('capa.form.ncrMore', { n: found.data.results.length })}</p>}
        </div>
      )}
    </div>
  );
}

function NcrPlace({ ncr }: { ncr: LinkedNcr }) {
  const { t } = useI18n();
  const site = useAuth().user?.siteScope.find((s) => s.id === ncr.siteId)?.name;
  return (
    <small className="muted">
      {t('ncr.detail.lot')} <bdi className="id">{ncr.lotCode}</bdi>{site && <> · <bdi>{site}</bdi></>} · {t(`enums.ncrStatus.${ncr.status}`)}
    </small>
  );
}
