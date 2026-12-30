/*
 * MOCK BACKEND — transport.
 * Stands in for Django REST Framework while the backend is not available.
 * Every response from here is illustrative; the UI shows a MOCK DATA marker.
 */
import type { TransportRequest } from '@/lib/api/apiClient';
import { ApiError, kindFromStatus } from '@/lib/api/errors';
import { match, MockHttpError } from './router';
import { mockScenario } from './scenario';
import './handlers';

const idempotent = new Map<string, unknown>();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mockTransport<T>(req: TransportRequest): Promise<T> {
  const sc = mockScenario.get();
  const base = sc.latency === 'fast' ? 60 : sc.latency === 'slow' ? 1800 : 280;
  await wait(base + Math.random() * base * 0.6);

  const [path, qs] = req.path.split('?');
  const query: Record<string, string> = {};
  Object.entries(req.query ?? {}).forEach(([k, v]) => {
    if (v != null && v !== '' && v !== 'all') query[k] = Array.isArray(v) ? v.join(',') : String(v);
  });
  new URLSearchParams(qs).forEach((v, k) => (query[k] = v));

  try {
    if (req.method === 'GET' && sc.failReads) throw new MockHttpError(503, { detail: 'Service unavailable (mock scenario)' });
    if (req.method !== 'GET' && sc.failNext) {
      const mode = sc.failNext;
      mockScenario.set({ failNext: null });
      const status = mode === 'conflict' ? 409 : mode === 'expired' ? 401 : mode === 'forbidden' ? 403 : 500;
      throw new MockHttpError(status, { detail: `Mock scenario: ${mode}` });
    }
    if (req.idempotencyKey && idempotent.has(req.idempotencyKey)) return idempotent.get(req.idempotencyKey) as T;

    const m = match(req.method, path ?? '');
    if (!m) throw new MockHttpError(404, { detail: `No mock handler for ${req.method} ${path}` });
    const result = await m.handler({
      params: m.params,
      query,
      body: req.body,
      locale: req.locale,
      role: sc.role,
      file: req.file,
      onUploadProgress: req.onUploadProgress,
      ifMatchVersion: req.ifMatchVersion,
    });
    // structured clone so callers never mutate the mock database
    const out = (result === undefined ? undefined : JSON.parse(JSON.stringify(result))) as T;
    if (req.idempotencyKey) idempotent.set(req.idempotencyKey, out);
    return out;
  } catch (e) {
    if (e instanceof MockHttpError) {
      throw new ApiError({
        kind: kindFromStatus(e.status),
        status: e.status,
        message: String(e.body.detail ?? ''),
        code: e.body.code as string | undefined,
        fieldErrors: e.body.errors as Record<string, string[]> | undefined,
        requestId: `mock-${Math.random().toString(36).slice(2, 8)}`,
        details: e.body,
      });
    }
    throw e;
  }
}
