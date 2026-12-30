import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { Button, ButtonLink, Callout, Checkbox, Field, Icon, Input, PageHeader, Section, Skeleton, Textarea, useToast } from '@/design-system';
import { DefectStatusTag, SeverityBadge } from '@/components';
import { useUnsavedGuard } from '@/features/inspection-plans/hooks/useUnsavedGuard';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { newIdempotencyKey } from '@/lib/utils/id';
import { NcrRows } from '../components/LotNcrs';
import { NcrSaveError } from '../components/NcrSaveError';
import { useLotDefects, useNcrMutation } from '../hooks/useNcr';
import { openNcrSchema, toOpenPayload, type OpenNcrForm } from '../schemas/ncrSchemas';
import { fieldErrors, refusal, type NcrFieldError } from '../services/ncrErrors';
import { ncrService } from '../services/ncrService';

const FIELDS = ['lotCode', 'defectRefs', 'title', 'description', 'affectedQuantity'] as const;

/** F6: opens an NCR on a lot. `?lot=` and `?defect=` come from the lot and defect pages. */
export function NcrOpenPage() {
  const { t } = useI18n();
  const [sp] = useSearchParams();
  const lot = sp.get('lot')?.trim() ?? '';
  const defect = sp.get('defect')?.trim() ?? '';
  return (
    <>
      <PageHeader
        crumbs={[{ label: `${t('ncr.title')} ${t('ncr.title2')}`, to: '/ncr' }, { label: t('ncr.form.crumb') }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={t('ncr.eyebrow')}
        title={`${t('ncr.form.title')} ${t('ncr.form.title2')}`}
        lead={t('ncr.form.lead')}
      />
      <OpenNcrForm key={`${lot}|${defect}`} lot={lot} defect={defect} />
    </>
  );
}

function OpenNcrForm({ lot, defect }: { lot: string; defect: string }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const key = useRef(newIdempotencyKey());
  /** the lot whose defects and NCRs are shown */
  const [shownLot, setShownLot] = useState(lot);
  const [unmatched, setUnmatched] = useState(false);
  const { register, handleSubmit, setError, setValue, watch, formState: { errors, isDirty } } = useForm<OpenNcrForm>({
    resolver: zodResolver(openNcrSchema),
    defaultValues: { lotCode: lot, defectRefs: defect ? [defect] : [], title: '', description: '', affectedQuantity: '' },
  });
  const open = useNcrMutation((v: OpenNcrForm) => ncrService.open(toOpenPayload(v), key.current));
  const guard = useUnsavedGuard(isDirty, { title: t('ncr.form.leaveTitle'), body: t('ncr.form.leaveBody') });
  const defects = useLotDefects(shownLot, true);
  const chosen = watch('defectRefs');

  const submit = handleSubmit((values) =>
    open.send(values, {
      onSuccess: (n) => {
        toast.show('ok', t('ncr.form.created', { ref: n.reference }));
        guard.allow();
        void nav(`/ncr/${encodeURIComponent(n.reference)}`, { replace: true });
      },
      onError: (e) => {
        // refused for good: the corrected form is a new request. After a lost connection, the same key avoids a second NCR.
        if (isApiError(e) && e.kind === 'validation') key.current = newIdempotencyKey();
        const { fields, complete } = fieldErrors(e, FIELDS);
        setUnmatched(!complete);
        for (const [name, message] of fields) setError(name, { message });
      },
    }),
  );
  const errorOf = (name: keyof OpenNcrForm) => {
    const code = errors[name]?.message as NcrFieldError | undefined;
    return code && t(`ncr.errors.${code}`);
  };
  const lotField = register('lotCode', {
    onChange: () => {
      // the defects chosen belong to the previous lot
      if (chosen.length > 0) setValue('defectRefs', [], { shouldDirty: true });
    },
  });
  // a short pause after typing. Not on leaving the field: the page would move under the button being pressed.
  const typedLot = watch('lotCode').trim();
  useEffect(() => {
    const id = setTimeout(() => setShownLot(typedLot), 400);
    return () => clearTimeout(id);
  }, [typedLot]);
  const required = { required: true, requiredLabel: t('common.validation.requiredMark') };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate style={{ maxWidth: 860 }}>
      <Section title={t('ncr.form.lot')}>
        <div className="grid" style={{ gap: 14 }}>
          <Field label={t('ncr.form.lot')} {...required} help={t('ncr.form.lotHelp')} error={errorOf('lotCode')}>
            {(ids) => <Input mono dir="ltr" autoComplete="off" style={{ maxWidth: 320 }} id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...lotField} />}
          </Field>
          {shownLot && (
            <div className="grid" style={{ gap: 8 }}>
              <span className="lbl">{t('ncr.form.existing')}</span>
              <NcrRows lot={shownLot} />
            </div>
          )}
        </div>
      </Section>
      {shownLot && (
        <Section title={t('ncr.form.defects')}>
          <div className="grid" style={{ gap: 10 }}>
            <p className="help" style={{ margin: 0 }}>{t('ncr.form.defectsHelp')}</p>
            {errorOf('defectRefs') && <Callout tone="bad" role="alert">{errorOf('defectRefs')}</Callout>}
            {defects.isPending ? (
              <Skeleton height={44} />
            ) : defects.isError ? (
              <Callout tone="warn" role="alert" action={<Button size="sm" onClick={() => void defects.refetch()}>{t('common.actions.retry')}</Button>}>{t('ncr.form.defectsFailed')}</Callout>
            ) : defects.data.results.length === 0 ? (
              <p style={{ margin: 0 }}>{t('ncr.form.defectsNone')}</p>
            ) : (
              <>
                {defects.data.results.map((d) => (
                  <Checkbox
                    key={d.ref}
                    checked={chosen.includes(d.ref)}
                    onChange={(e) => setValue('defectRefs', e.target.checked ? [...chosen, d.ref] : chosen.filter((x) => x !== d.ref), { shouldDirty: true })}
                    label={
                      <span className="row" style={{ gap: 8 }}>
                        <b className="id">{d.ref}</b> <bdi style={{ overflowWrap: 'anywhere' }}>{d.title}</bdi> <SeverityBadge severity={d.severity} /> <DefectStatusTag status={d.status} />
                      </span>
                    }
                  />
                ))}
                {defects.data.count > defects.data.results.length && <p className="help" style={{ margin: 0 }}>{t('ncr.form.defectsMore', { n: defects.data.results.length })}</p>}
              </>
            )}
          </div>
        </Section>
      )}
      <Section title={t('ncr.form.description')}>
        <div className="grid" style={{ gap: 14 }}>
          <Field label={t('ncr.form.titleField')} {...required} help={t('ncr.form.titleHelp')} error={errorOf('title')}>
            {(ids) => <Input dir="auto" autoComplete="off" id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('title')} />}
          </Field>
          <Field label={t('ncr.form.description')} {...required} help={t('ncr.form.descriptionHelp')} error={errorOf('description')}>
            {(ids) => <Textarea dir="auto" rows={5} id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('description')} />}
          </Field>
          <Field label={t('ncr.form.quantity')} {...required} help={t('ncr.form.quantityHelp')} error={errorOf('affectedQuantity')}>
            {(ids) => <Input mono inputMode="numeric" autoComplete="off" style={{ maxWidth: 180 }} id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('affectedQuantity')} />}
          </Field>
        </div>
      </Section>
      {open.isError && unmatched && (
        <div style={{ marginBottom: 16 }}>
          {refusal(open.error) === 'saveFailed' ? <Callout tone="bad" role="alert">{t('ncr.form.submitFailed')}</Callout> : <NcrSaveError error={open.error} />}
        </div>
      )}
      <div className="row">
        <Button type="submit" variant="primary" icon={<Icon name="plus" />} loading={open.isPending}>{t('ncr.form.submit')}</Button>
        <ButtonLink to="/ncr" variant="ghost">{t('common.actions.cancel')}</ButtonLink>
      </div>
      {guard.dialog}
    </form>
  );
}
