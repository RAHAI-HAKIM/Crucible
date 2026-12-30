/* MOCK BACKEND — developer scenario switches (shown only in mock mode, in the Scenario panel). */
import type { UserRole } from '@/types/domain';

export type FailMode = 'server' | 'conflict' | 'expired' | 'forbidden';
export interface MockScenario {
  role: UserRole;
  latency: 'fast' | 'normal' | 'slow';
  /** the next non-GET request fails with this error, then resets */
  failNext: FailMode | null;
  /** every GET fails (service unavailable) */
  failReads: boolean;
  dashboard: 'normal' | 'insufficient' | 'empty';
  uploadFailure: boolean;
}

let state: MockScenario = {
  role: 'QUALITY_MANAGER',
  latency: 'normal',
  failNext: null,
  failReads: false,
  dashboard: 'normal',
  uploadFailure: false,
};
try {
  const saved = sessionStorage.getItem('crucible.mockScenario');
  if (saved) state = { ...state, ...(JSON.parse(saved) as Partial<MockScenario>), failNext: null };
} catch {
  /* ignore */
}
const listeners = new Set<() => void>();

export const mockScenario = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  set(patch: Partial<MockScenario>) {
    state = { ...state, ...patch };
    try {
      sessionStorage.setItem('crucible.mockScenario', JSON.stringify(state));
    } catch {
      /* ignore */
    }
    listeners.forEach((l) => l());
  },
};
