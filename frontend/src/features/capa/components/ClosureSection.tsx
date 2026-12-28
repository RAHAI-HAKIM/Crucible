import { useState } from 'react';
import { Button, Callout, Icon, Section, useToast } from '@/design-system';
import { useAuth } from '@/features/auth';
import { PinSignatureDialog } from '@/features/inspections/components/PinSignatureDialog';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useNetwork } from '@/lib/offline';
import { useCapaMutation } from '../hooks/useCapa';
import { capaRights, isClosed } from '../rules';
import { isPinNotSet } from '../services/capaErrors';
import { capaService } from '../services/capaService';
import { CLOSURE_BLOCKERS, type CapaDetail } from '../types';
import { CapaSaveError } from './CapaErrors';

type Blocker = (typeof CLOSURE_BLOCKERS)[number];
const isKnown = (b: string): b is Blocker => (CLOSURE_BLOCKERS as readonly string[]).includes(b);

/** Closure by PIN. The server lists what is missing; the signature is sent once and never kept for later. */
export function ClosureSection({ capa }: { capa: CapaDetail }) {
  const { t } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const { user } = useAuth();
  const { online } = useNetwork();
  // what the user read when starting to sign: a later change makes the server refuse
  const [signing, setSigning] = useState<CapaDetail | null>(null);
  const close = useCapaMutation((v: { capa: CapaDetail; pin: string }) => capaService.close(v.capa, v.pin));
  const { canClose } = capaRights(capa);
  const known = capa.closureBlockers.filter(isKnown);

  if (isClosed(capa))
    return (
      <Section id="closure" title={t('capa.sections.closure')}>
        <Callout tone="ok" title={t('capa.detail.closedBy', { by: capa.closedBy?.name ?? '—', at: f.dateTime(capa.closedAt) })}>{t('capa.detail.closed')}</Callout>
      </Section>
    );

  // the PIN pad shows a wrong or locked PIN; any other refusal cannot be solved by typing again
  const pinProblem = isApiError(close.error) && ((close.error.status === 422 && !isPinNotSet(close.error)) || close.error.status === 423);
  return (
    <Section id="closure" title={t('capa.sections.closure')}>
      <div className="grid" style={{ gap: 14 }}>
        {capa.closureBlockers.length > 0 ? (
          <Callout tone="warn" title={t('capa.close.blocked')}>
            <ul style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
              {known.map((b) => <li key={b}>{t(`capa.close.missing.${b}`)}</li>)}
              {known.length < capa.closureBlockers.length && <li>{t('capa.close.otherReason')}</li>}
            </ul>
          </Callout>
        ) : (
          <Callout tone="ok">{t('capa.close.ready')}</Callout>
        )}
        {close.isError && !pinProblem && (isPinNotSet(close.error) ? <Callout tone="bad" role="alert">{t('capa.close.pinNotSet')}</Callout> : <CapaSaveError error={close.error} />)}
        {canClose ? (
          <>
            <div>
              <Button variant="primary" icon={<Icon name="sign" />} disabled={capa.closureBlockers.length > 0 || !online} onClick={() => { close.reset(); setSigning(capa); }}>
                {t('capa.close.action')}
              </Button>
            </div>
            {!online && <p className="help" style={{ margin: 0 }}>{t('capa.detail.offline')}</p>}
          </>
        ) : (
          <p className="help" style={{ margin: 0 }}><Icon name="lock" size={13} /> {t('capa.who.close')}</p>
        )}
      </div>
      {user && signing && (
        <PinSignatureDialog
          open={!close.isError || pinProblem}
          onClose={() => setSigning(null)}
          user={user}
          recommendation="ACCEPT"
          title={t('capa.close.title', { ref: capa.ref })}
          notice={t('capa.close.body')}
          pending={close.isPending}
          error={pinProblem ? close.error : null}
          onSign={(pin) =>
            close.mutate({ capa: signing, pin }, {
              onSuccess: () => {
                setSigning(null);
                toast.show('ok', t('capa.close.done', { ref: capa.ref }));
              },
              onError: (e) => {
                if (!isApiError(e) || (e.status !== 422 && e.status !== 423) || isPinNotSet(e)) setSigning(null);
              },
            })
          }
        />
      )}
    </Section>
  );
}
