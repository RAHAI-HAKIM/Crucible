import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { isApiError } from '@/lib/api';
import { sessionStore } from '@/lib/api/sessionStore';

const onError = (e: unknown) => {
  if (isApiError(e) && e.kind === 'unauthorised') sessionStore.set(true);
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // never retry permission / not-found / conflict; retry transient errors twice
      retry: (count, e) => (isApiError(e) && ['forbidden', 'not_found', 'conflict', 'unauthorised', 'validation', 'network'].includes(e.kind) ? false : count < 2),
    },
    mutations: { retry: false },
  },
});
