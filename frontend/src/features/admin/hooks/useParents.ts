import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { nameOf, RESOURCES, type ParentSpec } from '../resources';
import { masterDataKeys, masterDataService } from '../services/masterDataService';
import type { MasterRecord, MasterResource } from '../types';

export interface ParentOption {
  id: string;
  label: string;
  active: boolean;
}

/** The records a parent field can point to. Loads nothing while the API does not define the parent. */
export function useParents(parent: ParentSpec | undefined) {
  const { user } = useAuth();
  const { locale } = useI18n();
  const source = parent?.api ? parent.source : undefined;
  const fromList = source !== undefined && source !== 'sites';
  const q = useQuery({
    queryKey: masterDataKeys.parents(source as MasterResource),
    queryFn: () => masterDataService.listAll(source as MasterResource),
    enabled: fromList,
  });
  const sites = user?.siteScope;

  const options = useMemo((): ParentOption[] | undefined => {
    // the user's site scope holds active sites only
    if (source === 'sites') return (sites ?? []).map((s) => ({ id: s.id, label: s.name, active: true }));
    if (!source) return undefined;
    // codes repeat between sites (every site can have a line L1), so a user of several sites also sees the site
    const siteName = (r: MasterRecord) => {
      const site = (sites?.length ?? 0) > 1 ? RESOURCES[source].parent?.api?.read(r) : undefined;
      return site && (site.name ?? sites?.find((s) => s.id === site.id)?.name);
    };
    return q.data?.map((r) => ({ id: r.id, label: [r.code, nameOf(r, locale), siteName(r)].filter(Boolean).join(' · '), active: r.active }));
  }, [source, sites, q.data, locale]);

  return { options, isError: fromList && q.isError, retry: () => void q.refetch() };
}
