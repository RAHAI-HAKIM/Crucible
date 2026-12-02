import { z } from 'zod';

/** Client-side completeness only. Eligibility, plan and sampling are decided by the backend. */
export const startInspectionSchema = z.object({
  lineId: z.string().min(1, 'required'),
  workOrder: z.string().min(1, 'required'),
  lotCode: z.string().min(1, 'required'),
  stage: z.enum(['INCOMING', 'IN_PROCESS', 'FINAL'], { message: 'required' }),
  shiftId: z.string().min(1, 'required'),
  station: z.string().min(1, 'required'),
});
export type StartInspectionForm = z.infer<typeof startInspectionSchema>;
