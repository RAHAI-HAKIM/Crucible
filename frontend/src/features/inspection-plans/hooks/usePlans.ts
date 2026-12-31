import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { planKeys, planService } from '../services/planService';
import type { PlanListParams } from '../types';

/**
 * The backend already sends `plan.edit` and `plan.approve` in `allowedActions`, but the shared `Action` type does not
 * list them yet. Once it does, `can('plan.edit')` and `can('plan.approve')` replace this hook. The server decides again.
 */
export function usePlanRights() {
  const actions = useAuth().user?.allowedActions;
  return { canEdit: actions?.includes('plan.edit') ?? false, canApprove: actions?.includes('plan.approve') ?? false };
}

export const usePlans = (p: PlanListParams) =>
  useQuery({ queryKey: planKeys.list(p), queryFn: ({ signal }) => planService.list(p, signal), placeholderData: keepPreviousData });

export const usePlan = (id: string) => useQuery({ queryKey: planKeys.detail(id), queryFn: () => planService.detail(id) });

export const usePlanOptions = () => useQuery({ queryKey: planKeys.options, queryFn: planService.options });

/**
 * A write to a plan. It stays pending until the open screens show the new state, so the next write carries the
 * current version number. After an error too: on a conflict the page then holds the version that won.
 */
export function usePlanMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    // 'always': offline, the request fails visibly instead of waiting in memory for the connection
    networkMode: 'always',
    mutationFn: fn,
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: planKeys.all, predicate: (q) => q.queryKey[1] !== planKeys.options[1] }),
        // the inspection start page shows the approved plan of a lot
        qc.invalidateQueries({ queryKey: ['lots', 'eligibility'] }),
      ]),
  });
}
