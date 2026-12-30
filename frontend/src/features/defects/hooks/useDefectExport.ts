import { useState } from 'react';
import { useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { defectService } from '../services/defectService';
import type { DefectListParams } from '../types';

/** Asks the server for the CSV of the defects that match the filters, then saves it. The server records the export. */
export function useDefectExport() {
  const { t } = useI18n();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const run = async (params: DefectListParams) => {
    setExporting(true);
    try {
      const res = await defectService.exportCsv(params);
      const url = URL.createObjectURL(new Blob([res.content], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.show('ok', t('defects.inbox.exported'), res.filename);
    } catch (e) {
      toast.show('bad', t('defects.inbox.exportFailed'), t(isApiError(e) && e.kind === 'forbidden' ? 'states.denied.body' : 'states.error.body'));
    } finally {
      setExporting(false);
    }
  };
  return { run, exporting };
}
