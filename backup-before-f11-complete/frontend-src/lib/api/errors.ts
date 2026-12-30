export type ApiErrorKind =
  | 'network'       // no connection / fetch failed
  | 'unauthorised'  // 401 — session expired
  | 'forbidden'     // 403 — role not allowed (backend authoritative)
  | 'not_found'     // 404
  | 'conflict'      // 409 — record changed since loaded (version mismatch)
  | 'validation'    // 400 / 422 — field errors
  | 'server';       // 5xx or unexpected

export interface FieldErrors {
  [field: string]: string[];
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly code: string | undefined;
  readonly fieldErrors: FieldErrors;
  readonly requestId: string | undefined;
  /** extra structured payload from the error body (e.g. PIN attempts remaining) */
  readonly details: Record<string, unknown>;

  constructor(init: {
    kind: ApiErrorKind;
    status: number;
    message?: string;
    code?: string;
    fieldErrors?: FieldErrors;
    requestId?: string;
    details?: Record<string, unknown>;
  }) {
    super(init.message ?? init.kind);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status;
    this.code = init.code;
    this.fieldErrors = init.fieldErrors ?? {};
    this.requestId = init.requestId;
    this.details = init.details ?? {};
  }
}

export function kindFromStatus(status: number): ApiErrorKind {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthorised';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409 || status === 412) return 'conflict';
  if (status === 400 || status === 422) return 'validation';
  return 'server';
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;
export const isNetworkError = (e: unknown): boolean => isApiError(e) && e.kind === 'network';
