import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { Button, ButtonLink, Callout, Field, Icon, Input, PageHeader, Select, useToast } from '@/design-system';
import { ApiErrorState, PageSkeleton, PermissionDenied } from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { newIdempotencyKey } from '@/lib/utils/id';
import type { NamedRef } from '@/types/api';
import { PlanSaveError } from '../components/PlanSaveError';
import { usePlanMutation, usePlanOptions, usePlanRights } from '../hooks/usePlans';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { planSchema, toPlanPayload, type PlanForm } from '../schemas/planSchemas';
import { duplicatePlan, fieldErrors, type PlanErrorCode } from '../services/planErrors';
import { planService } from '../services/planService';
import { STAGES, type PlanOptions } from '../types';

/** F3: a new plan for one site, product and stage. Its first version starts on the plan's page. */
export function PlanCreatePage() {
  const { user, loading } = useAuth();
  const { canEdit } = usePlanRights();
  const options = usePlanOptions();
  if (loading) return <PageSkeleton />;
  if (!user || !canEdit) return <PermissionDenied />;
  if (options.isPending) return <PageSkeleton />;
  if (!options.data) return <ApiErrorState error={options.error} onRetry={() => void options.refetch()} backTo="/inspection-plans" />;
  return <CreateForm options={options.data} sites={user.siteScope} />;
}

function CreateForm({ options, sites }: { options: PlanOptions; sites: NamedRef[] }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const [key] = useState(newIdempotencyKey);
  const [unmatched, setUnmatched] = useState(false);
  const oneSite = sites.length === 1;
  const { register, handleSubmit, setError, formState: { errors, isDirty } } = useForm<PlanForm>({
    resolver: zodResolver(planSchema),
    defaultValues: { siteId: oneSite ? sites[0]?.id : '', productId: '', stage: '', code: '', nameFr: '', nameAr: '', nameEn: '' },
  });
  const create = usePlanMutation((v: PlanForm) => planService.create(toPlanPayload(v), key));
  const guard = useUnsavedGuard(isDirty);
  const existing = duplicatePlan(create.error);

  const submit = handleSubmit((values) => {
    if (create.isPending) return;
    create.mutate(values, {
      onSuccess: (plan) => {
        toast.show('ok', t('plans.form.created', { code: values.code }));
        guard.allow();
        void nav(`/inspection-plans/${plan.id}`, { replace: true });
      },
      onError: (e) => {
        const { fields, complete } = fieldErrors(e, Object.keys(values));
        setUnmatched(!complete || (oneSite && fields.some(([name]) => name === 'siteId')));
        for (const [name, message] of fields) setError(name as keyof PlanForm, { message });
      },
    });
  });

  const field = (name: keyof PlanForm, label: string, control: (aria: object) => ReactNode, required = true, help?: string) => {
    const code = errors[name]?.message as PlanErrorCode | undefined;
    return (
      <Field label={label} required={required} requiredLabel={t('common.validation.requiredMark')} help={help} error={code && t(`plans.errors.${code}`)}>
        {(ids) => control({ id: ids.id, 'aria-describedby': ids.describedBy, 'aria-invalid': ids.invalid || undefined, 'aria-required': required || undefined, ...register(name) })}
      </Field>
    );
  };
  const select = (choices: { id: string; label: string }[]) => (aria: object) => (
    <Select {...aria}>
      <option value="" disabled>{t('common.select')}</option>
      {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
    </Select>
  );
  const input = (props: object) => (aria: object) => <Input autoComplete="off" {...props} {...aria} />;
  const pair = { gridTemplateColumns: 'repeat(auto-fit,minmax(min(240px,100%),1fr))', gap: 16, alignItems: 'start' };

  return (
    <>
      <PageHeader
        crumbs={[{ label: `${t('plans.title')} ${t('plans.title2')}`, to: '/inspection-plans' }, { label: t('plans.new') }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={t('plans.eyebrow')}
        title={`${t('plans.form.createTitle')} ${t('plans.form.createTitle2')}`}
        lead={t('plans.form.oneActive')}
      />
      <form onSubmit={(e) => void submit(e)} noValidate className="card pad grid" style={{ gap: 16, maxWidth: 860 }}>
        {!oneSite && field('siteId', t('plans.form.site'), select(sites.map((s) => ({ id: s.id, label: s.name }))))}
        <div className="grid" style={pair}>
          {field('productId', t('plans.form.product'), select(options.products.map((x) => ({ id: x.id, label: `${x.code} · ${x.name}` }))), true, options.products.length === 0 ? t('plans.form.noProducts') : undefined)}
          {field('stage', t('plans.form.stage'), select(STAGES.map((s) => ({ id: s, label: t(`enums.stage.${s}`) }))))}
        </div>
        {field('code', t('plans.form.code'), input({ mono: true, dir: 'ltr' }))}
        {field('nameFr', t('plans.form.nameFr'), input({ dir: 'ltr' }))}
        <div className="grid" style={pair}>
          {field('nameAr', t('plans.form.nameAr'), input({ dir: 'rtl' }), false)}
          {field('nameEn', t('plans.form.nameEn'), input({ dir: 'ltr' }), false)}
        </div>
        {existing ? (
          <Callout tone="bad" role="alert">
            <p>{t('plans.errors.duplicatePlan')}</p>
            {existing.id && <ButtonLink size="sm" to={`/inspection-plans/${existing.id}`} style={{ marginTop: 8 }}>{existing.code ? t('plans.errors.openPlan', { code: existing.code }) : t('common.actions.open')}</ButtonLink>}
          </Callout>
        ) : (
          create.isError && unmatched && <PlanSaveError error={create.error} />
        )}
        <div className="row">
          <Button type="submit" variant="primary" icon={<Icon name="plus" />} loading={create.isPending}>{t('plans.form.create')}</Button>
          <ButtonLink to="/inspection-plans" variant="ghost">{t('common.actions.cancel')}</ButtonLink>
        </div>
      </form>
      {guard.dialog}
    </>
  );
}
