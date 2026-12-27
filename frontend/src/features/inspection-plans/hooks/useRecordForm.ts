import { useEffect, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

const same = (a: FieldValues, b: FieldValues) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Ties a form to a saved record that can change underneath it. The typed text is never replaced: `base` is the record
 * the typing started from, and its version goes with the save, so the server can refuse to overwrite someone's change.
 * `toValues` must be stable.
 */
export function useRecordForm<R extends { version: number }, F extends FieldValues>(
  record: R | undefined,
  toValues: (r: R | undefined) => F,
  form: UseFormReturn<F>,
) {
  const [base, setBase] = useState(record);
  const latest = useRef(record);
  const { isDirty } = form.formState;
  const { reset, getValues } = form;

  useEffect(() => {
    latest.current = record;
    if (!record || record.version === base?.version) return;
    if (!isDirty) {
      reset(toValues(record));
      setBase(record);
      // the record moved on, but not in what this form edits: its new version number is safe to use
    } else if (same(toValues(record), toValues(base))) setBase(record);
  }, [record, base, isDirty, reset, toValues]);

  return {
    base,
    /** Conflict: keep the typed values and let the next save replace the current ones. */
    keepMine: () => setBase(latest.current),
    /** Conflict: drop the typed values and show the current ones. */
    loadSaved: () => {
      reset(toValues(latest.current));
      setBase(latest.current);
    },
    /** After a save: the form is no longer dirty. */
    markSaved: () => {
      const now = latest.current;
      if (now && now.version !== base?.version) {
        reset(toValues(now));
        setBase(now);
      } else reset(getValues());
    },
  };
}
