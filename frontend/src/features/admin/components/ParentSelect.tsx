import { Button, Select } from '@/design-system';
import { useI18n } from '@/i18n';
import { useParents } from '../hooks/useParents';
import type { ParentSpec } from '../resources';

interface ParentSelectProps {
  parent: ParentSpec;
  value: string;
  onChange: (id: string) => void;
  /** the parent the record already has: it stays listed when it is inactive */
  current: string;
  disabled?: boolean;
  id: string;
  describedBy?: string;
  invalid: boolean;
}

/** Chooses the record's parent among the active ones. */
export function ParentSelect({ parent, value, onChange, current, disabled, id, describedBy, invalid }: ParentSelectProps) {
  const { t } = useI18n();
  const { options, isError, retry } = useParents(parent);
  const choices = options?.filter((o) => o.active || o.id === current) ?? [];
  // A parent that is not in the choices still shows as the current value instead of looking empty.
  const unlisted = value !== '' && !choices.some((o) => o.id === value);

  if (isError)
    return (
      <div id={id} role="alert" className="row" style={{ gap: 8 }}>
        <span>{t('admin.parent.failed')}</span>
        <Button size="sm" onClick={retry}>{t('common.actions.retry')}</Button>
      </div>
    );
  return (
    <>
      <Select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || !options}
        aria-required={parent.required}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
      >
        <option value="" disabled={parent.required}>{t(!options ? 'states.loading' : parent.required ? 'common.select' : 'admin.parent.none')}</option>
        {unlisted && <option value={value}>{t(options ? 'admin.parent.unlisted' : 'states.loading')}</option>}
        {choices.map((o) => (
          <option key={o.id} value={o.id}>{o.active ? o.label : t('admin.parent.inactive', { name: o.label })}</option>
        ))}
      </Select>
      {options && choices.length === 0 && <span className="help">{t('admin.parent.empty')}</span>}
    </>
  );
}
