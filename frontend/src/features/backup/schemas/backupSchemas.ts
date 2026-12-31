import { z } from 'zod';
import type { BackupSchedule, DataRetention, RetentionPayload, SchedulePayload } from '../types';
import type { BackupErrorCode } from '../services/backupErrors';

const code = (c: BackupErrorCode) => c;

export const scheduleSchema = z.object({
  enabled: z.boolean(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, code('time')),
});
export type ScheduleForm = z.infer<typeof scheduleSchema>;
export const scheduleValues = (s: BackupSchedule | undefined): ScheduleForm => ({ enabled: s?.enabled ?? false, startTime: s?.startTime ?? '' });
export const toSchedulePayload = (v: ScheduleForm): SchedulePayload => ({ enabled: v.enabled, startTime: v.startTime });

/** The limits always come from the server. */
export const retentionSchema = (min: number, max: number) =>
  z.object({
    years: z.string().trim().regex(/^\d{1,4}$/, code('whole')).refine((v) => !/^\d{1,4}$/.test(v) || (Number(v) >= min && Number(v) <= max), code('range')),
  });
export interface RetentionForm {
  years: string;
}
export const retentionValues = (r: DataRetention | undefined): RetentionForm => ({ years: r?.years == null ? '' : String(r.years) });
export const toRetentionPayload = (v: RetentionForm): RetentionPayload => ({ years: Number(v.years) });
