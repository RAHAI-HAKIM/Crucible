import { z } from 'zod';
import type { CapaErrorCode } from '../services/capaErrors';
import {
  CAUSE_CATEGORIES, type ActionPayload, type ActionType, type AnalysisPayload, type CapaAction, type CapaDetail, type CauseCategory, type CreateCapaPayload,
  type LinkedNcr, type ProblemPayload, type VerificationPayload,
} from '../types';

/* Checks before sending; the server checks again. Messages are codes of `capa.errors`. Maximum lengths are the server's. */

const E = (code: CapaErrorCode) => code;
const needed = (code: CapaErrorCode) => z.string().trim().min(1, E(code));

/* ---- Problem and team ---- */

const problemShape = { problem: needed('problemRequired'), memberIds: z.array(z.string()) };
export const problemSchema = z.object(problemShape);
export type ProblemForm = z.infer<typeof problemSchema>;
export const problemValues = (c: Pick<CapaDetail, 'problem' | 'team'> | undefined): ProblemForm => ({
  problem: c?.problem ?? '',
  memberIds: c?.team.map((p) => p.id) ?? [],
});
export const toProblemPayload = (v: ProblemForm): ProblemPayload => ({ problem: v.problem, memberIds: v.memberIds });

/* ---- New CAPA ---- */

export const openSchema = z.object({
  // a CAPA has one site, so its NCRs share it
  ncrs: z
    .array(z.custom<LinkedNcr>())
    .min(1, E('ncrRequired'))
    .refine((xs) => new Set(xs.map((n) => n.siteId)).size <= 1, E('sameSite')),
  ...problemShape,
});
export type OpenForm = z.infer<typeof openSchema>;
export const toCreatePayload = (v: OpenForm): CreateCapaPayload => ({ ncrRefs: v.ncrs.map((n) => n.reference), ...toProblemPayload(v) });

/* ---- Root cause ---- */

/** Rows offered at first, after the "5 Whys". Fewer or more are accepted. */
const WHY_ROWS = 5;

export interface AnalysisForm {
  whys: { answer: string }[];
  causes: Record<CauseCategory, { on: boolean; description: string }>;
  rootCause: string;
}
type AnalysisSource = Pick<CapaDetail, 'whys' | 'causes' | 'rootCause'>;

export const analysisValues = (c: AnalysisSource | undefined): AnalysisForm => {
  const saved = c?.whys ?? [];
  return {
    whys: Array.from({ length: Math.max(WHY_ROWS, saved.length) }, (_, i) => ({ answer: saved[i] ?? '' })),
    causes: Object.fromEntries(
      CAUSE_CATEGORIES.map((k) => {
        const cause = c?.causes.find((x) => x.category === k);
        return [k, { on: cause !== undefined, description: cause?.description ?? '' }];
      }),
    ) as AnalysisForm['causes'],
    rootCause: c?.rootCause ?? '',
  };
};

/** Nothing is required: an analysis can be saved step by step. Empty answers are left out and the order is kept. */
export const toAnalysisPayload = (v: AnalysisForm): AnalysisPayload => ({
  whys: v.whys.map((w) => w.answer.trim()).filter(Boolean),
  causes: CAUSE_CATEGORIES.filter((k) => v.causes[k].on).map((category) => ({ category, description: v.causes[category].description.trim() })),
  rootCause: v.rootCause.trim(),
});

/* ---- Action ---- */

export interface ActionForm {
  type: ActionType | '';
  description: string;
  ownerId: string;
  dueDate: string;
}
export const actionSchema: z.ZodType<ActionForm, ActionForm> = z.object({
  type: z.custom<ActionType | ''>().refine((v) => !!v, E('typeRequired')),
  description: needed('descriptionRequired'),
  ownerId: needed('ownerRequired'),
  dueDate: needed('dueRequired'),
});
export const actionValues = (a: CapaAction | undefined): ActionForm => ({
  type: a?.type ?? '',
  description: a?.description ?? '',
  ownerId: a?.owner.id ?? '',
  dueDate: a?.dueDate ?? '',
});
export const toActionPayload = (v: ActionForm) => v as ActionPayload;

/* ---- Effectiveness check ---- */

export interface VerificationForm {
  result: 'effective' | 'notEffective' | '';
  comment: string;
}
export const verificationSchema = z
  .object({ result: z.custom<VerificationForm['result']>(), comment: z.string().trim() })
  .superRefine((v, ctx) => {
    if (!v.result) ctx.addIssue({ code: 'custom', path: ['result'], message: 'choose' });
    if (v.result === 'notEffective' && !v.comment) ctx.addIssue({ code: 'custom', path: ['comment'], message: E('commentRequired') });
  });
export const toVerificationPayload = (v: VerificationForm): VerificationPayload => ({ effective: v.result === 'effective', comment: v.comment });
