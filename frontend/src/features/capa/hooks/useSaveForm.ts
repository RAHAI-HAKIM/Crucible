import { useState, type BaseSyntheticEvent } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { useI18n } from '@/i18n';
import { fieldErrors, isVersionConflict, type CapaErrorCode } from '../services/capaErrors';
import { useCapaMutation } from './useCapa';

/**
 * Saves a form and puts the server's field errors on its fields. `failed` is true when a general message is needed.
 * `names`: the fields that can show an error, named as in the request.
 */
export function useSaveForm<F extends FieldValues>(form: UseFormReturn<F>, names: readonly Path<F>[], send: (values: F) => Promise<unknown>, onSaved: () => void) {
  const { t } = useI18n();
  const [unmatched, setUnmatched] = useState(false);
  const save = useCapaMutation(send);
  const conflict = isVersionConflict(save.error);
  const submit = form.handleSubmit((values) => {
    if (save.isPending || conflict) return;
    save.mutate(values, {
      onSuccess: onSaved,
      onError: (e) => {
        const { fields, complete } = fieldErrors(e, names);
        setUnmatched(!complete);
        for (const [name, message] of fields) form.setError(name, { message });
      },
    });
  });
  return {
    submit: (e?: BaseSyntheticEvent) => void submit(e),
    pending: save.isPending,
    error: save.error,
    conflict,
    failed: save.isError && !conflict && unmatched,
    reset: save.reset,
    errorOf: (name: Path<F>) => {
      const code = form.getFieldState(name, form.formState).error?.message as CapaErrorCode | undefined;
      return code && t(`capa.errors.${code}`);
    },
  };
}

/** The usual attributes of a control inside `Field`. */
export const aria = (ids: { id: string; describedBy: string | undefined; invalid: boolean }, required = false) => ({
  id: ids.id, 'aria-describedby': ids.describedBy, 'aria-invalid': ids.invalid || undefined, 'aria-required': required || undefined,
});
