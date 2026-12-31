import { ApiError, kindFromStatus } from '@/lib/api/errors';
import { API_BASE_URL } from '@/lib/api/config';

/** Report files are binary, so they bypass the JSON api client. The session cookie authenticates the request. */
export async function downloadReport(path: string, query: Record<string, string>): Promise<void> {
  const res = await fetch(`${API_BASE_URL}${path}?${new URLSearchParams(query).toString()}`, { credentials: 'include' });
  if (!res.ok) throw new ApiError({ kind: kindFromStatus(res.status), status: res.status });

  const filename = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'report';
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
