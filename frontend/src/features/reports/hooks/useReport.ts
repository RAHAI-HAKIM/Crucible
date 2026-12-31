import { useMutation } from '@tanstack/react-query';
import { useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import type { DownloadedFile } from '@/lib/api';
import { saveFile } from '@/lib/utils/saveFile';

/** Asks the server for a report, then saves the file. `fallbackName` is used when the server gives no name. */
export function useReport<V>(fetchFile: (v: V) => Promise<DownloadedFile>, fallbackName: (v: V) => string) {
  const { t } = useI18n();
  const toast = useToast();
  return useMutation({
    // 'always': offline, the request fails visibly instead of starting later on its own
    networkMode: 'always',
    mutationFn: async (v: V) => {
      const file = await fetchFile(v);
      const name = file.filename ?? fallbackName(v);
      saveFile(name, file.content);
      return name;
    },
    onSuccess: (name) => toast.show('ok', t('reports.done'), name),
  });
}
