import { apiClient } from '@/lib/api';
import type { SessionUser } from '../types';

export const authService = {
  me: () => apiClient.get<SessionUser>('/auth/me'),
};
export const authKeys = { me: ['auth', 'me'] as const };
