/** Runtime API configuration. `mock` runs an in-browser mock backend; `live` calls Django REST Framework. */
export type ApiMode = 'mock' | 'live';

export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'mock';
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const IS_MOCK = API_MODE === 'mock';
