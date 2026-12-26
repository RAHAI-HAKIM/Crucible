import { useId, useRef, useState } from 'react';
import { Button, ButtonLink, Callout, Icon, PageHeader, Section, SegmentedControl, Stepper } from '@/design-system';
import { ApiErrorState, PageSkeleton, PermissionDenied } from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { ImportErrors } from '../components/ImportErrors';
import { useCanManageMasterData, useCsvImport } from '../hooks/useMasterData';
import { CSV_MAX_MB, csvFileError, type CsvFileError } from '../schemas/csvFile';
import type { ImportKind, ImportResult } from '../types';

const KINDS: ImportKind[] = ['products', 'work-orders', 'lots'];

/** F2 CSV import: the server checks the file without saving (`dryRun`), then the user confirms the import. */
export function CsvImportPage() {
  const { user, loading } = useAuth();
  const allowed = useCanManageMasterData();
  if (loading) return <PageSkeleton />;
  if (!user || !allowed) return <PermissionDenied />;
  return <CsvImport />;
}

function CsvImport() {
  const { t } = useI18n();
  const inputId = useId();
  const [kind, setKind] = useState<ImportKind>('products');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<CsvFileError | null>(null);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const latest = useRef<File | null>(null);
  const send = useCsvImport(setProgress);

  const busy = send.isPending;
  const importing = busy && !send.variables.dryRun;
  // What the server says it did decides, not what was asked: an answer without `dryRun` means the rows are saved.
  const done = result !== null && !result.dryRun;
  const checked = result?.dryRun ? result : null;
  // Whether the server saves the good rows of a file that also has bad ones is not in the contract, so a file is
  // imported only when every row is ready.
  const ready = checked !== null && checked.failedCount === 0 && checked.errors.length === 0 && checked.importedCount > 0;

  const startOver = () => {
    latest.current = null;
    setFile(null);
    setFileError(null);
    setResult(null);
    send.reset();
  };
  const choose = async (chosen: File | undefined) => {
    if (!chosen || busy) return;
    startOver();
    latest.current = chosen;
    const error = await csvFileError(chosen);
    if (latest.current !== chosen) return; // another file was chosen meanwhile
    setFileError(error);
    if (!error) setFile(chosen);
  };
  const run = (dryRun: boolean) => {
    if (!file || busy) return;
    setProgress(0);
    setResult(null);
    send.mutate({ kind, file, dryRun }, { onSuccess: setResult });
  };

  const title = `${t('admin.import.title')} ${t('admin.import.title2')}`;
  const step = done || importing ? 2 : result ? 1 : 0;

  return (
    <>
      <PageHeader
        crumbs={[{ label: t('ui.nav.admin') }, { label: t('ui.sub.masterdata'), to: '/admin/master-data' }, { label: title }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={t('ui.sub.masterdata')}
        title={title}
        lead={t('admin.import.lead')}
        actions={<ButtonLink to="/admin/master-data" icon={<Icon name="back" className="flip" />}>{t('ui.sub.masterdata')}</ButtonLink>}
      />
      <Stepper
        label={title}
        steps={[t('admin.import.steps.file'), t('admin.import.steps.check'), t('admin.import.steps.result')].map((label, i) => ({
          label,
          state: i < step || (done && i === step) ? 'done' : i === step ? 'current' : 'todo',
        }))}
      />
      {!done && (
        <Section title={t('admin.import.file')}>
          <div className="grid" style={{ gap: 14 }}>
            <SegmentedControl
              label={t('admin.import.kind')}
              value={kind}
              onChange={(k) => {
                if (busy || k === kind) return;
                setKind(k);
                setResult(null);
                send.reset();
              }}
              options={KINDS.map((value) => ({ value, label: t(`admin.import.kinds.${value}`) }))}
            />
            <label
              htmlFor={inputId}
              className={`drop${drag ? ' over' : ''}${busy ? ' full' : ''}`}
              aria-disabled={busy}
              onDragOver={(e) => {
                e.preventDefault();
                if (!busy) setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void choose(e.dataTransfer.files[0]);
              }}
            >
              <Icon name="upload" size={28} />
              <b>{file ? <bdi>{file.name}</bdi> : t('admin.import.choose')}</b>
              <span className="muted">{t('admin.import.fileHelp', { mb: CSV_MAX_MB })}</span>
              <span className="muted">{t('admin.import.excelHelp')}</span>
              <input
                id={inputId}
                type="file"
                accept=".csv,text/csv"
                disabled={busy}
                className="visually-hidden"
                onChange={(e) => {
                  void choose(e.target.files?.[0]);
                  e.target.value = ''; // the same file can be chosen again after it is corrected
                }}
              />
            </label>
            {fileError && <Callout tone="bad" role="alert">{t(`admin.import.errors.${fileError}`, { mb: CSV_MAX_MB })}</Callout>}
            {!checked && (
              <div className="row">
                <Button variant="primary" disabled={!file} loading={busy && !importing} onClick={() => run(true)}>{t('admin.import.check')}</Button>
              </div>
            )}
            {busy && (
              <p role="status" className="muted">
                {progress < 1 ? t('admin.import.sending', { pct: Math.round(progress * 100) }) : t(importing ? 'admin.import.importing' : 'admin.import.checking')}
              </p>
            )}
          </div>
        </Section>
      )}
      {send.isError && <ImportFailure error={send.error} dryRun={send.variables.dryRun} onRetry={() => run(true)} />}
      {result && (
        <Section title={t(done ? 'admin.import.resultTitle' : 'admin.import.checkTitle')}>
          <div className="grid" style={{ gap: 14 }}>
            <Callout tone={done ? (result.failedCount > 0 ? 'warn' : 'ok') : ready ? 'ok' : 'warn'} role="status" title={t(done ? 'admin.import.imported' : 'admin.import.ready', { n: result.importedCount })}>
              {(result.failedCount > 0 || result.errors.length > 0) && <p>{t('admin.import.rejected', { n: result.failedCount })}</p>}
              {done ? (
                result.failedCount > 0 && <p>{t('admin.import.partial')}</p>
              ) : (
                <>
                  <p>{t('admin.import.checkNotSaved')}</p>
                  {!ready && <p>{t(result.failedCount > 0 || result.errors.length > 0 ? 'admin.import.fixFirst' : 'admin.import.nothing')}</p>}
                </>
              )}
            </Callout>
            <div className="row">
              {ready && <Button variant="primary" onClick={() => run(false)}>{t('admin.import.confirm')}</Button>}
              {done && <Button onClick={startOver}>{t('admin.import.another')}</Button>}
            </div>
          </div>
        </Section>
      )}
      {result && result.errors.length > 0 && (
        <Section title={t('admin.import.errorsTitle')} pad={false}>
          <ImportErrors errors={result.errors} />
        </Section>
      )}
    </>
  );
}

/** A check or an import that got no result. After an import, only a clear refusal means that nothing was saved. */
function ImportFailure({ error, dryRun, onRetry }: { error: unknown; dryRun: boolean; onRetry: () => void }) {
  const { t } = useI18n();
  const { kind, status } = isApiError(error) ? error : { kind: undefined, status: 0 };
  if (kind === 'forbidden') return <Callout tone="bad" role="alert">{t('admin.who')}</Callout>;
  if (kind === 'validation') return <Callout tone="bad" role="alert">{t('admin.import.errors.failed')}</Callout>;
  if (status === 413) return <Callout tone="bad" role="alert">{t('admin.import.errors.size', { mb: CSV_MAX_MB })}</Callout>;
  if (dryRun || kind === 'not_found') return <ApiErrorState error={error} onRetry={onRetry} compact />;
  return <Callout tone="warn" role="alert">{t('admin.import.errors.unknown')}</Callout>;
}
