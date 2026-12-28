import { Checkbox, Skeleton } from '@/design-system';
import { ApiErrorState } from '@/components';
import { useI18n } from '@/i18n';
import type { PersonRef } from '@/types/api';
import { useCapaPeople } from '../hooks/useCapa';

/** People already chosen stay in the list when the server no longer offers them. */
export const withCurrent = (people: PersonRef[], current: PersonRef[]) => [...people, ...current.filter((c) => !people.some((p) => p.id === c.id))];

/** The optional 8D team. The server gives the people who can be chosen. */
export function PeoplePicker({ siteId, current = [], value, onChange }: { siteId?: string; current?: PersonRef[]; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useI18n();
  const people = useCapaPeople(siteId);
  if (people.isPending) return <Skeleton height={44} />;
  if (people.isError && current.length === 0) return <ApiErrorState compact error={people.error} onRetry={() => void people.refetch()} />;
  const choices = withCurrent(people.data?.results ?? [], current);
  if (choices.length === 0) return <p className="help" style={{ margin: 0 }}>{t('capa.form.teamNone')}</p>;
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(min(200px,100%),1fr))', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
      {choices.map((p) => (
        <Checkbox
          key={p.id}
          label={<bdi>{p.name}</bdi>}
          checked={value.includes(p.id)}
          onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((id) => id !== p.id))}
        />
      ))}
    </div>
  );
}
