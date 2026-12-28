import type { CapaAction, CapaDetail, CapaVerification, ComparisonRow, ComparisonWindow } from './types';

/*
 * What a screen offers. The server decides again on every request; these functions only make sure that a button never
 * promises more than the server allowed, and never on a closed CAPA or on someone else's action.
 */

export const isClosed = (c: Pick<CapaDetail, 'closedAt'>) => c.closedAt !== null;

/** The server's rights on the record. A closed CAPA is read-only, whatever the answer says. */
export const capaRights = (c: Pick<CapaDetail, 'closedAt' | 'allowedActions'>): CapaDetail['allowedActions'] =>
  isClosed(c) ? { canEdit: false, canAddAction: false, canVerify: false, canClose: false } : c.allowedActions;

/** Only the owner declares an action completed: a manager's right to update an action does not cover it here. */
export function actionRights(a: Pick<CapaAction, 'owner' | 'completedAt' | 'allowedActions'>, userId: string | undefined, closed: boolean) {
  const { canEdit, canComplete, canAddEvidence } = a.allowedActions;
  const open = !closed && a.completedAt === null;
  return { canEdit: open && canEdit, canComplete: open && canComplete && a.owner.id === userId, canAddEvidence: !closed && canAddEvidence };
}

const complete = (w: ComparisonWindow | null) => w !== null && w.defects !== null && w.inspected !== null && w.rate !== null;
/** Both periods have every figure and the server says that they can be compared. */
export const isComparable = (r: ComparisonRow) => r.enoughData && complete(r.before) && complete(r.after);

/** A result needs a finished period, as the server reports it, and complete figures for every code and line. */
export const canJudge = (v: CapaVerification, blockers: string[]) =>
  v.startedAt !== null && !blockers.includes('period') && v.comparison.length > 0 && v.comparison.every(isComparable);

/** A due date has no time: read it in the user's own time zone, so that it never shows the day before. */
export const localDay = (day: string) => `${day}T00:00:00`;
