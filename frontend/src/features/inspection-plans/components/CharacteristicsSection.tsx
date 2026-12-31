import { useRef, useState, type ReactNode } from 'react';
import { Button, ConfirmDialog, Icon, IconButton, Section, StateBlock, Tag, useToast } from '@/design-system';
import { SeverityBadge } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { limitsText, nameOf, showDecimal } from '../format';
import { usePlanMutation } from '../hooks/usePlans';
import { planService } from '../services/planService';
import type { Characteristic, PlanOptions, PlanVersion } from '../types';
import { CharacteristicDialog } from './CharacteristicDialog';
import { PlanSaveError } from './PlanSaveError';

interface CharacteristicsSectionProps {
  version: PlanVersion;
  /** given only when the version can be edited */
  editOptions?: PlanOptions;
}

/** The checks of a version, in inspection order. A draft can be edited; any other version is only read. */
export function CharacteristicsSection({ version, editOptions }: CharacteristicsSectionProps) {
  const { t } = useI18n();
  const toast = useToast();
  // The dialog stays open, with its text, even if this version is submitted or the characteristic removed meanwhile.
  const [form, setForm] = useState<{ record?: Characteristic; options: PlanOptions } | null>(null);
  const [toRemove, setToRemove] = useState<Characteristic | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());
  const rows = [...version.characteristics].sort((a, b) => a.position - b.position);
  const current = (c: Characteristic) => rows.find((r) => r.id === c.id) ?? c;

  const reorder = usePlanMutation((ids: string[]) => planService.reorder(version, ids));
  const remove = usePlanMutation(planService.removeCharacteristic);

  const move = (index: number, step: 1 | -1) => {
    const c = rows[index];
    const to = index + step;
    if (!c || to < 0 || to >= rows.length || reorder.isPending) return;
    const ids = rows.map((r) => r.id);
    ids.splice(index, 1);
    ids.splice(to, 0, c.id);
    reorder.mutate(ids, {
      onSuccess: () => {
        setAnnouncement(t('plans.chars.moved', { code: c.code, n: to + 1, total: rows.length }));
        // the row moved in the page: keep the keyboard on it, on the button that still works at either end
        const atEnd = step === 1 ? to === rows.length - 1 : to === 0;
        requestAnimationFrame(() => buttons.current.get(`${c.id}:${atEnd ? -step : step}`)?.focus());
      },
    });
  };

  return (
    <Section
      title={t('plans.chars.title')}
      aside={editOptions && <Button size="sm" icon={<Icon name="plus" />} aria-label={t('plans.chars.add')} onClick={() => setForm({ options: editOptions })}>{t('plans.chars.addShort')}</Button>}
    >
      <div className="grid" style={{ gap: 12 }}>
        {reorder.isError && <PlanSaveError error={reorder.error} />}
        {rows.length === 0 ? (
          <StateBlock compact title={t(editOptions ? 'plans.chars.none' : 'plans.chars.noneRead')} />
        ) : (
          <ol aria-label={t('plans.chars.title')} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rows.map((c, i) => (
              <li key={c.id} className="row" style={{ alignItems: 'flex-start', gap: 12, padding: '12px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
                <span className="mono muted" aria-hidden style={{ minWidth: 22 }}>{i + 1}</span>
                <CharacteristicText c={c} />
                {editOptions && (
                  <span className="row" style={{ gap: 4, marginInlineStart: 'auto', flexWrap: 'nowrap' }}>
                    {([-1, 1] as const).map((step) => (
                      <IconButton
                        key={step}
                        ref={(el) => { buttons.current.set(`${c.id}:${step}`, el); }}
                        label={t(step === -1 ? 'plans.chars.moveUp' : 'plans.chars.moveDown', { code: c.code })}
                        disabled={step === -1 ? i === 0 : i === rows.length - 1}
                        aria-disabled={reorder.isPending || undefined}
                        onClick={() => move(i, step)}
                      >
                        <Icon name={step === -1 ? 'chevu' : 'chevd'} />
                      </IconButton>
                    ))}
                    <IconButton label={t('plans.chars.editOne', { code: c.code })} onClick={() => setForm({ record: c, options: editOptions })}><Icon name="pen" /></IconButton>
                    <IconButton label={t('plans.chars.remove', { code: c.code })} onClick={() => { remove.reset(); setToRemove(c); }}><Icon name="trash" /></IconButton>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="visually-hidden" role="status">{announcement}</p>
      {form && (
        <CharacteristicDialog versionId={version.id} characteristic={form.record && current(form.record)} options={form.options} onClose={() => setForm(null)} />
      )}
      <ConfirmDialog
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        onConfirm={() => {
          if (!toRemove) return;
          remove.mutate(toRemove, {
            onSuccess: () => {
              toast.show('ok', t('plans.chars.removed', { code: toRemove.code }));
              setToRemove(null);
            },
          });
        }}
        busy={remove.isPending}
        tone="warn"
        icon={<Icon name="trash" />}
        title={t('plans.chars.removeTitle', { code: toRemove?.code ?? '' })}
        description={t('plans.chars.removeBody')}
        confirmLabel={t('plans.chars.removeShort')}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        error={remove.isError ? <PlanSaveError error={remove.error} /> : undefined}
      />
    </Section>
  );
}

/** Everything the inspector will be told, so that the reviewer approves what is really used. */
function CharacteristicText({ c }: { c: Characteristic }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const facts: [string, ReactNode][] = [];
  if (c.nominal != null) facts.push([t('plans.chars.nominal'), <bdi dir="ltr" className="mono">{showDecimal(f, c.nominal, c.decimals)}{c.unit && ` ${c.unit.symbol}`}</bdi>]);
  if (c.criterion) facts.push([t('plans.chars.criterion'), <bdi>{c.criterion}</bdi>]);
  if (c.failureInstruction) facts.push([t('plans.chars.failureInstruction'), <bdi>{c.failureInstruction}</bdi>]);
  if (c.defaultDefectCode) facts.push([t('plans.chars.defectCode'), <><bdi className="id">{c.defaultDefectCode.code}</bdi> · <bdi>{c.defaultDefectCode.name}</bdi></>]);
  return (
    <div style={{ flex: '1 1 240px', minWidth: 0, display: 'grid', gap: 6 }}>
      <div><bdi className="id"><b>{c.code}</b></bdi> · <bdi>{nameOf(c, locale)}</bdi></div>
      <div className="row" style={{ gap: 8 }}>
        <Tag>{t(`enums.charType.${c.kind}`)}</Tag>
        {c.kind === 'VARIABLE' && <bdi dir="ltr" className="mono">{limitsText(f, c)}</bdi>}
        <SeverityBadge severity={c.severity.code} />
        {c.photoOnFail && <Tag icon={<Icon name="camera" size={13} />}>{t('plans.chars.photoOnFail')}</Tag>}
      </div>
      {facts.map(([label, value]) => <small key={label}><span className="muted">{label}</span> · {value}</small>)}
    </div>
  );
}
