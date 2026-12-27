import { useState } from 'react';
import { Button, Callout, ConfirmDialog, Icon, useToast } from '@/design-system';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { newIdempotencyKey } from '@/lib/utils/id';
import { usePlanMutation, usePlanRights } from '../hooks/usePlans';
import { fieldErrors, isStatusChanged, isVersionConflict } from '../services/planErrors';
import { planService } from '../services/planService';
import type { PlanVersion } from '../types';
import { PlanSaveError } from './PlanSaveError';

type Action = 'submit' | 'approve' | 'return' | 'copy';
interface Open {
  action: Action;
  /**
   * The version as the user read it. If it changes while the dialog is open, the server refuses, and confirming again
   * is refused too: nobody approves content they have not seen.
   */
  version: PlanVersion;
  key: string;
}

interface VersionActionsProps {
  planId: string;
  version: PlanVersion;
  /** the version being written or reviewed, if there is one: a second one is not started */
  openVersion: PlanVersion | undefined;
  /** the rules on the page have unsaved changes */
  unsaved: boolean;
  onShow: (n: number | null) => void;
}

/** What the user can do with a version: submit, approve, return, or start a new one from it. */
export function VersionActions({ planId, version, openVersion, unsaved, onShow }: VersionActionsProps) {
  const { t } = useI18n();
  const toast = useToast();
  const { user } = useAuth();
  const { canEdit, canApprove } = usePlanRights();
  const [open, setOpen] = useState<Open | null>(null);
  const run = usePlanMutation(({ action, version: v, key, text }: Open & { text: string }) =>
    action === 'submit' ? planService.submit(v)
    : action === 'approve' ? planService.approve(v, text)
    : action === 'return' ? planService.returnToDraft(v, text)
    : planService.copyVersion(planId, v.id, key),
  );
  const refused = (field: string) => fieldErrors(run.error, [field]).fields.length > 0;
  const own = open?.version.author.id === user?.id || refused('reason');
  const n = open?.version.number ?? version.number;

  const start = (action: Action) => {
    run.reset();
    setOpen({ action, version, key: newIdempotencyKey() });
  };
  const DONE = { submit: 'plans.submit.done', approve: 'plans.review.approved', return: 'plans.review.returned', copy: 'plans.version.created' } as const;
  const confirm = (text: string) => {
    if (!open || run.isPending) return;
    run.mutate({ ...open, text }, {
      onSuccess: () => {
        toast.show('ok', t(DONE[open.action], { n }));
        setOpen(null);
        if (open.action === 'copy') onShow(null);
      },
    });
  };

  const TEXTS = {
    submit: { title: t('plans.submit.title', { n }), body: t('plans.submit.body'), label: t('plans.submit.action') },
    approve: { title: t('plans.review.approveTitle', { n }), body: t('plans.review.approveBody'), label: t('plans.review.approve') },
    return: { title: t('plans.review.returnTitle', { n }), body: undefined, label: t('plans.review.returnAction') },
    copy: { title: t('plans.version.newVersion'), body: t('plans.version.newVersionHelp', { n }), label: t('plans.version.newVersion') },
  };
  const text = TEXTS[open?.action ?? 'submit'];
  const requiredMessage = t('plans.errors.required');
  const reason =
    open?.action === 'return' ? { label: t('plans.review.comment'), help: t('plans.review.commentHelp'), requiredMessage }
    : open?.action === 'approve' && own ? { label: t('plans.review.selfReason'), help: t('plans.review.selfReasonHelp'), requiredMessage }
    : undefined;

  const empty = version.characteristics.length === 0;
  const stale = isVersionConflict(run.error) || isStatusChanged(run.error);
  return (
    <>
      {version.status === 'DRAFT' && canEdit && (
        <>
          <Button variant="primary" icon={<Icon name="sign" />} disabled={empty || unsaved} aria-describedby={empty || unsaved ? 'plan-submit-why' : undefined} onClick={() => start('submit')}>
            {t('plans.submit.action')}
          </Button>
          {(empty || unsaved) && <span id="plan-submit-why" className="help">{t(empty ? 'plans.errors.noCharacteristics' : 'plans.version.saveFirst')}</span>}
        </>
      )}
      {version.status === 'SUBMITTED' && canApprove && (
        <>
          <Button icon={<Icon name="back" className="flip" />} onClick={() => start('return')}>{t('plans.review.returnAction')}</Button>
          <Button variant="primary" icon={<Icon name="checkc" />} onClick={() => start('approve')}>{t('plans.review.approve')}</Button>
        </>
      )}
      {(version.status === 'APPROVED' || version.status === 'RETIRED') && canEdit && (
        openVersion ? (
          <Button icon={<Icon name="arrow" className="flip" />} onClick={() => onShow(openVersion.number)}>{t('plans.version.open', { n: openVersion.number })}</Button>
        ) : (
          <Button icon={<Icon name="plus" />} onClick={() => start('copy')}>{t('plans.version.newVersion')}</Button>
        )
      )}
      <ConfirmDialog
        open={open !== null}
        onClose={() => setOpen(null)}
        onConfirm={confirm}
        busy={run.isPending}
        tone={open?.action === 'return' ? 'warn' : 'neutral'}
        title={text.title}
        description={text.body}
        reason={reason}
        confirmLabel={text.label}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        error={
          run.isError ? (
            refused('characteristics') ? <Callout tone="bad" role="alert">{t('plans.errors.noCharacteristics')}</Callout>
            : refused('reason') || refused('comment') ? <Callout tone="bad" role="alert">{t('plans.errors.textNeeded')}</Callout>
            : <>
                <PlanSaveError error={run.error} right={open?.action === 'approve' || open?.action === 'return' ? 'approve' : 'edit'} />
                {stale && reason && <p className="help" style={{ margin: 0 }}>{t('plans.conflict.copyText')}</p>}
              </>
          ) : undefined
        }
      />
    </>
  );
}
