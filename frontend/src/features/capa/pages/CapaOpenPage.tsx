import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { Button, ButtonLink, Callout, Field, Icon, PageHeader, Section, Textarea, useToast } from '@/design-system';
import { PageSkeleton } from '@/components';
import { useUnsavedGuard } from '@/features/inspection-plans/hooks/useUnsavedGuard';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { newIdempotencyKey } from '@/lib/utils/id';
import { CapaLoadError, CapaSaveError } from '../components/CapaErrors';
import { Containment } from '../components/LinkedNcrs';
import { NcrPicker } from '../components/NcrPicker';
import { PeoplePicker } from '../components/PeoplePicker';
import { useCapaMutation, useEligibleNcrs } from '../hooks/useCapa';
import { openSchema, toCreatePayload, type OpenForm } from '../schemas/capaSchemas';
import { fieldErrors, type CapaErrorCode } from '../services/capaErrors';
import { capaService } from '../services/capaService';
import type { LinkedNcr } from '../types';

/** F7: opens a CAPA from one or more NCRs. `?ncr=` brings the NCR the user comes from. */
export function CapaOpenPage() {
  const { t } = useI18n();
  const [sp] = useSearchParams();
  const wanted = sp.get('ncr')?.trim() ?? '';
  // the server refuses this list to anyone who cannot open a CAPA
  const start = useEligibleNcrs(wanted);
  const first = start.data?.results.find((n) => n.reference === wanted);
  return (
    <>
      <PageHeader
        crumbs={[{ label: `${t('capa.title')} ${t('capa.title2')}`, to: '/capa' }, { label: t('capa.form.crumb') }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={t('capa.eyebrow')}
        title={`${t('capa.form.title')} ${t('capa.form.title2')}`}
        lead={t('capa.form.lead')}
      />
      {start.isPending ? (
        <PageSkeleton />
      ) : !start.data ? (
        <CapaLoadError error={start.error} onRetry={() => void start.refetch()} />
      ) : (
        <OpenCapaForm key={wanted} first={first} missing={wanted && !first ? wanted : undefined} />
      )}
    </>
  );
}

function OpenCapaForm({ first, missing }: { first?: LinkedNcr; missing?: string }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const [key, setKey] = useState(newIdempotencyKey);
  const [unmatched, setUnmatched] = useState(false);
  const { register, control, handleSubmit, setError, setValue, getValues, formState: { errors, isDirty } } = useForm<OpenForm>({
    resolver: zodResolver(openSchema),
    defaultValues: { ncrs: first ? [first] : [], problem: '', memberIds: [] },
  });
  const ncrs = useController({ control, name: 'ncrs' }).field;
  const members = useController({ control, name: 'memberIds' }).field;
  const create = useCapaMutation((v: OpenForm) => capaService.create(toCreatePayload(v), key));
  const guard = useUnsavedGuard(isDirty, { title: t('capa.form.leaveTitle'), body: t('capa.form.leaveBody') });
  const siteId = ncrs.value[0]?.siteId;

  // people belong to a site: when it changes, the team chosen for the other one is dropped
  const { onChange: setMembers } = members;
  const shownSite = useRef(siteId);
  useEffect(() => {
    if (siteId === shownSite.current) return;
    shownSite.current = siteId;
    setMembers([]);
  }, [siteId, setMembers]);

  const submit = handleSubmit((values) => {
    if (create.isPending) return;
    create.mutate(values, {
      onSuccess: (capa) => {
        toast.show('ok', t('capa.form.created', { ref: capa.ref }));
        guard.allow();
        void nav(`/capa/${encodeURIComponent(capa.ref)}`, { replace: true });
      },
      onError: (e) => {
        // refused for good: the corrected form is a new request. After a lost connection, the same key avoids a second CAPA.
        if (isApiError(e) && e.kind === 'validation') setKey(newIdempotencyKey());
        const { fields, complete } = fieldErrors(e, ['ncrRefs', 'problem', 'memberIds'] as const);
        setUnmatched(!complete || fields.some(([name]) => name === 'memberIds'));
        for (const [name, message] of fields) setError(name === 'ncrRefs' ? 'ncrs' : name, { message });
      },
    });
  });

  const errorOf = (name: 'ncrs' | 'problem') => {
    const code = errors[name]?.message as CapaErrorCode | undefined;
    return code && t(`capa.errors.${code}`);
  };
  const copyText = (n: LinkedNcr) => {
    const typed = getValues('problem').trim();
    const text = [n.title, n.description].filter(Boolean).join('\n');
    setValue('problem', typed ? `${typed}\n${text}` : text, { shouldDirty: true, shouldValidate: true });
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate style={{ maxWidth: 860 }}>
      <Section title={t('capa.form.ncrs')}>
        <div className="grid" style={{ gap: 12 }}>
          {missing && ncrs.value.length === 0 && <Callout tone="warn" role="status">{t('capa.form.ncrNotEligible', { ref: missing })}</Callout>}
          <p className="help" style={{ margin: 0 }}>{t('capa.form.ncrsHelp')}</p>
          {errorOf('ncrs') && <Callout tone="bad" role="alert">{errorOf('ncrs')}</Callout>}
          <NcrPicker value={ncrs.value} onChange={(v) => setValue('ncrs', v, { shouldDirty: true, shouldValidate: errors.ncrs !== undefined })} />
        </div>
      </Section>
      {ncrs.value.length > 0 && <Section title={t('capa.sections.containment')}><Containment ncrs={ncrs.value} /></Section>}
      <Section title={t('capa.sections.problem')}>
        <div className="grid" style={{ gap: 12 }}>
          <Field label={t('capa.form.problem')} required requiredLabel={t('common.validation.requiredMark')} help={t('capa.form.problemHelp')} error={errorOf('problem')}>
            {(ids) => <Textarea id={ids.id} dir="auto" rows={5} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('problem')} />}
          </Field>
          {ncrs.value.length > 0 && (
            <div className="row">
              {ncrs.value.map((n) => <Button key={n.reference} size="sm" variant="ghost" icon={<Icon name="file" />} onClick={() => copyText(n)}>{t('capa.form.useNcrText', { ref: n.reference })}</Button>)}
            </div>
          )}
        </div>
      </Section>
      {siteId && (
        <Section title={t('capa.form.team')}>
          <div className="grid" style={{ gap: 12 }}>
            <p className="help" style={{ margin: 0 }}>{t('capa.form.teamHelp')}</p>
            <PeoplePicker siteId={siteId} value={members.value} onChange={members.onChange} />
          </div>
        </Section>
      )}
      {create.isError && unmatched && (
        <div style={{ marginBottom: 16 }}>
          {isApiError(create.error) && create.error.kind === 'network' ? <Callout tone="bad" role="alert">{t('capa.form.submitFailed')}</Callout> : <CapaSaveError error={create.error} />}
        </div>
      )}
      <div className="row">
        <Button type="submit" variant="primary" icon={<Icon name="plus" />} loading={create.isPending}>{t('capa.form.submit')}</Button>
        <ButtonLink to="/capa" variant="ghost">{t('common.actions.cancel')}</ButtonLink>
      </div>
      {guard.dialog}
    </form>
  );
}
