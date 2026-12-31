import { API_BASE_URL } from './config';
import { networkStore } from '@/lib/offline/networkStore';
import { ApiError, kindFromStatus, type FieldErrors } from './errors';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue | QueryValue[]>;

export interface RequestOptions {
  method?: HttpMethod;
  query?: QueryParams;
  body?: unknown;
  /** Client-generated key so a retried POST never creates a duplicate record. */
  idempotencyKey?: string;
  /** Signed owner of a replayed offline operation (Stage 6.2, decision 30). Sent as X-Crucible-Queue-Owner. */
  queueOwnerToken?: string;
  /** Optimistic concurrency: the version the client last saw. Sent as If-Match. */
  ifMatchVersion?: number;
  signal?: AbortSignal;
  /** multipart upload with progress (attachments) */
  file?: File;
  onUploadProgress?: (fraction: number) => void;
}

export interface TransportRequest extends RequestOptions {
  method: HttpMethod;
  path: string;
  locale: string;
}

/** Accept-Language is sent so the backend can localise master-data labels. */
let currentLocale = 'fr';
export const setApiLocale = (locale: string) => {
  currentLocale = locale;
};

function buildQuery(query?: QueryParams): string {
  if (!query) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (Array.isArray(v)) v.forEach((x) => x != null && x !== '' && sp.append(k, String(x)));
    else if (v != null && v !== '' && v !== 'all') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

function readCookie(name: string): string | undefined {
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${name}=`))
    ?.split('=')[1];
}

/** Live transport: Django REST Framework with session cookie + CSRF. */
async function liveTransport<T>(req: TransportRequest): Promise<T> {
  const url = `${API_BASE_URL}${req.path}${buildQuery(req.query)}`;
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': req.locale };
  if (req.method !== 'GET') {
    const csrf = readCookie('csrftoken');
    if (csrf) headers['X-CSRFToken'] = decodeURIComponent(csrf);
  }
  if (req.idempotencyKey) headers['Idempotency-Key'] = req.idempotencyKey;
  if (req.queueOwnerToken) headers['X-Crucible-Queue-Owner'] = req.queueOwnerToken;
  if (req.ifMatchVersion != null) headers['If-Match'] = `"${req.ifMatchVersion}"`;

  if (req.file) return uploadWithProgress<T>(url, headers, req);

  let res: Response;
  try {
    res = await fetch(url, {
      method: req.method,
      headers: req.body !== undefined ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
      credentials: 'include',
      signal: req.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError({ kind: 'network', status: 0, message: (e as Error).message });
  }
  return parseResponse<T>(res);
}

/** A file, with the name the server gives it in Content-Disposition. */
export interface DownloadedFile {
  filename: string | undefined;
  content: Blob;
}

/** GET of a file. An error answer is JSON and is read like any other. The mock server has no file. */
async function download(path: string, query?: QueryParams): Promise<DownloadedFile> {
  if (!networkStore.isOnline()) throw new ApiError({ kind: 'network', status: 0, message: 'offline' });
  if (import.meta.env.VITE_API_MODE !== 'live') throw new ApiError({ kind: 'not_found', status: 404 });
  let res: Response;
  try {
    // an exact file type would be refused by the server's content negotiation (406), which only knows JSON
    res = await fetch(`${API_BASE_URL}${path}${buildQuery(query)}`, { headers: { Accept: '*/*', 'Accept-Language': currentLocale }, credentials: 'include' });
    if (res.ok) return { filename: /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1], content: await res.blob() };
  } catch (e) {
    throw new ApiError({ kind: 'network', status: 0, message: (e as Error).message });
  }
  return parseResponse<never>(res);
}

async function parseResponse<T>(res: Response): Promise<T> {
  const requestId = res.headers.get('X-Request-ID') ?? undefined;
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const body = (data ?? {}) as { detail?: string; code?: string; errors?: FieldErrors } & FieldErrors;
    throw new ApiError({
      kind: kindFromStatus(res.status),
      status: res.status,
      message: body.detail,
      code: body.code,
      fieldErrors: body.errors ?? (res.status === 400 ? (body as FieldErrors) : undefined),
      requestId,
      details: body as Record<string, unknown>,
    });
  }
  return data as T;
}

function uploadWithProgress<T>(url: string, headers: Record<string, string>, req: TransportRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(req.method, url);
    xhr.withCredentials = true;
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => e.lengthComputable && req.onUploadProgress?.(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError({ kind: 'network', status: 0 }));
    xhr.onload = () => {
      const res = new Response(xhr.responseText || null, { status: xhr.status });
      parseResponse<T>(res).then(resolve, reject);
    };
    const fd = new FormData();
    fd.append('file', req.file as File);
    if (req.body && typeof req.body === 'object') {
      Object.entries(req.body as Record<string, unknown>).forEach(([k, v]) => fd.append(k, String(v)));
    }
    req.signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(fd);
  });
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const req: TransportRequest = { ...opts, method: opts.method ?? 'GET', path, locale: currentLocale };
  if (!networkStore.isOnline()) throw new ApiError({ kind: 'network', status: 0, message: 'offline' });
  // Same test as API_MODE, written out so that a live build removes the branch and never ships the mock backend.
  if (import.meta.env.VITE_API_MODE !== 'live') {
    const { mockTransport } = await import('@/mocks/transport');
    return mockTransport<T>(req);
  }
  return liveTransport<T>(req);
}

export const apiClient = {
  get: <T>(path: string, query?: QueryParams, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'PATCH', body }),
  upload: <T>(path: string, file: File, opts?: Omit<RequestOptions, 'method' | 'file'>) =>
    request<T>(path, { ...opts, method: 'POST', file }),
  download,
};

export { buildQuery };
