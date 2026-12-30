import { z } from 'zod';
import type { NcrFieldError } from '../services/ncrErrors';
import { DISPOSITIONS, type OpenNcrPayload } from '../types';

/* Checks before sending; the server checks again. Messages are codes of `ncr.errors`. */
const E = (code: NcrFieldError) => code;
const needed = z.string().trim().min(1, E('required'));

export const openNcrSchema = z.object({
  lotCode: needed,
  defectRefs: z.array(z.string()),
  // length of `Ncr.title` in backend/apps/ncr/models.py
  title: needed.max(200, E('tooLong')),
  description: needed,
  // typed as text, so an empty field is "required" and not zero
  affectedQuantity: needed.regex(/^\d+$/, E('integer')).refine((v) => !/^\d+$/.test(v) || Number(v) > 0, E('positive')),
});
export type OpenNcrForm = z.infer<typeof openNcrSchema>;
export const toOpenPayload = (v: OpenNcrForm): OpenNcrPayload => ({ ...v, affectedQuantity: Number(v.affectedQuantity) });

export const containmentSchema = z.object({ description: needed });
export type ContainmentForm = z.infer<typeof containmentSchema>;

export const dispositionSchema = z.object({ disposition: z.enum(DISPOSITIONS, E('required')), justification: needed });
export type DispositionForm = z.infer<typeof dispositionSchema>;
