/** Runtime API configuration. `mock` runs an in-browser mock backend; `live` calls Django REST Framework. */
export type ApiMode = 'mock' | 'live';

export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'mock';
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const IS_MOCK = API_MODE === 'mock';
/**
 * Offline queue (F15). Out of the current release (team leader, 25 Dec 2026; backend decision 52, which supersedes
 * the release scope of decisions 28 to 31). Off in live builds: a write made without a connection fails visibly
 * instead of being queued. `VITE_OFFLINE_QUEUE=on` turns the retained code back on; mock mode keeps it for the demos
 * and tests unless `VITE_OFFLINE_QUEUE=off`. Items already queued on a device stay retryable in the sync centre.
 */
export const OFFLINE_QUEUE_ENABLED: boolean =
  import.meta.env.VITE_OFFLINE_QUEUE === 'on' || (IS_MOCK && import.meta.env.VITE_OFFLINE_QUEUE !== 'off');
