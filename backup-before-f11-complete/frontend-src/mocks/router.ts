/* MOCK BACKEND — tiny request router used by the mock transport. */
import type { HttpMethod } from '@/lib/api/apiClient';
import type { UserRole } from '@/types/domain';

export class MockHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown> = {},
  ) {
    super(String(body.detail ?? status));
  }
}

export interface MockContext {
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  locale: string;
  role: UserRole;
  file?: File;
  onUploadProgress?: (f: number) => void;
  ifMatchVersion?: number;
}

export type MockHandler = (ctx: MockContext) => unknown | Promise<unknown>;
interface Route {
  method: HttpMethod;
  parts: string[];
  handler: MockHandler;
}
const routes: Route[] = [];

export function route(method: HttpMethod, pattern: string, handler: MockHandler) {
  routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });
}

export function match(method: HttpMethod, path: string): { handler: MockHandler; params: Record<string, string> } | null {
  const segs = path.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method || r.parts.length !== segs.length) continue;
    const params: Record<string, string> = {};
    const ok = r.parts.every((p, i) => {
      const seg = decodeURIComponent(segs[i]!);
      if (p.startsWith(':')) {
        params[p.slice(1)] = seg;
        return true;
      }
      return p === seg;
    });
    if (ok) return { handler: r.handler, params };
  }
  return null;
}

/** Optimistic concurrency check, mirroring the If-Match contract proposed for DRF. */
export function assertVersion(current: number, expected: number | undefined) {
  if (expected != null && expected !== current) {
    throw new MockHttpError(409, { code: 'version_conflict', detail: 'The record changed since you loaded it.', currentVersion: current });
  }
}

export const paginate = <T,>(rows: T[], page: number, pageSize: number) => ({
  count: rows.length,
  page,
  pageSize,
  results: rows.slice((page - 1) * pageSize, page * pageSize),
});
