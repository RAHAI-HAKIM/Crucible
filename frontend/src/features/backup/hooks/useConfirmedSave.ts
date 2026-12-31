import { useRef, useState, type BaseSyntheticEvent } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { isVersionConflict, refusedFields } from '../services/backupErrors';
import { useBackupMutation } from './useBackup';

/** A settings form that is checked, then confirmed in a dialog, then sent. Nothing is sent before the confirmation. */
export function useConfirmedSave<F extends FieldValues>(form: UseFormReturn<F>, names: readonly Path<F>[], send: (values: F) => Promise<unknown>, onSaved: () => void) {
  const [asked, setAsked] = useState<F | null>(null);
  const [unmatched, setUnmatched] = useState(false);
  /** one confirmation sends one request, even on a double click before the dialog shows that it is busy */
  const sent = useRef(false);
  const save = useBackupMutation(send);
  const conflict = isVersionConflict(save.error);
  const submit = form.handleSubmit((values) => {
    if (save.isPending || conflict) return;
    save.reset();
    sent.current = false;
    setAsked(values);
  });
  return {
    submit: (e?: BaseSyntheticEvent) => void submit(e),
    /** the values waiting for a confirmation */
    asked,
    cancel: () => setAsked(null),
    confirm: () => {
      if (!asked || sent.current) return;
      sent.current = true;
      save.mutate(asked, {
        onSuccess: onSaved,
        onError: (e) => {
          const { fields, complete } = refusedFields(e, names);
          setUnmatched(!complete);
          for (const name of fields) form.setError(name, { message: 'invalid' });
        },
        onSettled: () => setAsked(null),
      });
    },
    pending: save.isPending,
    error: save.error,
    conflict,
    failed: save.isError && !conflict && unmatched,
    reset: save.reset,
  };
}
