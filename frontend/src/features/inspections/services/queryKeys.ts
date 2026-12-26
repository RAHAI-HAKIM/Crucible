import type { TaskListParams } from '../types';

export const inspectionKeys = {
  all: ['inspections'] as const,
  tasks: (p: TaskListParams) => ['inspections', 'tasks', p] as const,
  startContext: ['inspections', 'start-context'] as const,
  scheduleFilters: ['inspections', 'schedule-filters'] as const,
  lots: (wo: string) => ['lots', 'by-wo', wo] as const,
  eligibility: (lot: string, stage: string) => ['lots', 'eligibility', lot, stage] as const,
  detail: (id: string) => ['inspections', id] as const,
  results: (id: string) => ['inspections', id, 'results'] as const,
  recommendation: (id: string) => ['inspections', id, 'recommendation'] as const,
  audit: (id: string) => ['inspections', id, 'audit'] as const,
};
