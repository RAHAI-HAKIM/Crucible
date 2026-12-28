/** Test data only. Shapes follow the provisional types of the feature; nothing in `src` imports this file. */
import type { SessionUser } from '@/features/auth';
import type { Characteristic, PlanDetail, PlanOptions, PlanStatus, PlanSummary, PlanVersion } from '@/features/inspection-plans';

const site = { id: 'site-1', name: 'Site test' };
export const author = { id: 'user-author', name: 'Auteur Test' };
export const reviewer = { id: 'user-reviewer', name: 'Relecteur Test' };

export const user = (id: string, allowedActions: string[]): SessionUser => ({
  id, name: 'Utilisateur Test', workId: 'T-0001', role: 'QUALITY_MANAGER', initials: 'UT', site, siteScope: [site], allowedActions,
});

export const options: PlanOptions = {
  products: [{ id: 'product-1', code: 'P-01', name: 'Pièce test' }],
  units: [{ id: 'unit-mm', code: 'MM', name: 'Millimètre', symbol: 'mm' }],
  severities: [{ id: 'severity-major', code: 'MAJOR' }],
  defectCodes: [{ id: 'defect-1', code: 'D-01', name: 'Défaut test' }],
  inspectionLevels: ['II'],
  aqlValues: ['1.0'],
};

export const variable: Characteristic = {
  id: 'char-1', version: 3, code: 'C-01', position: 1, kind: 'VARIABLE', nameFr: 'Diamètre', nameAr: 'القطر', nameEn: 'Diameter',
  unit: options.units[0]!, lsl: '19.800000', usl: '20.200000', nominal: '20.000000', decimals: 2, criterion: '',
  severity: options.severities[0]!, photoOnFail: true, failureInstruction: 'Isoler la pièce', defaultDefectCode: options.defectCodes[0]!,
};
export const attribute: Characteristic = {
  ...variable, id: 'char-2', code: 'C-02', position: 2, kind: 'ATTRIBUTE', nameFr: 'Aspect', nameAr: '', nameEn: '',
  unit: null, lsl: null, usl: null, nominal: null, criterion: 'Aucune rayure', photoOnFail: false, failureInstruction: '', defaultDefectCode: null,
};

const approval = { approvedBy: reviewer, approvedAt: '2026-12-02T10:00:00Z' };
export const version = (status: PlanStatus, over: Partial<PlanVersion> = {}): PlanVersion => ({
  id: `version-${over.number ?? 1}`, version: 5, updatedAt: '2026-12-01T09:00:00Z', number: 1, status, author, createdAt: '2026-12-01T08:00:00Z',
  submittedAt: status === 'DRAFT' ? null : '2026-12-01T09:00:00Z',
  ...(status === 'APPROVED' || status === 'RETIRED' ? approval : { approvedBy: null, approvedAt: null }),
  samplingRule: 'ISO_2859_1', inspectionLevel: 'II', aql: '1.000', fixedSampleSize: null, fixedAcceptanceNumber: null,
  frequency: 'EVERY_LOT', frequencyValue: null, characteristics: [variable, attribute], reviews: [], ...over,
});

const head = {
  id: 'plan-1', version: 1, updatedAt: '2026-12-02T10:00:00Z', code: 'IP-TEST', nameFr: 'Plan test', nameAr: 'خطة اختبار', nameEn: 'Test plan',
  site, product: options.products[0]!, stage: 'FINAL' as const, active: true,
};
export const plan = (...versions: PlanVersion[]): PlanDetail => ({ ...head, versions });
export const summary = (over: Partial<PlanSummary> = {}): PlanSummary => ({
  ...head, approvedVersion: 1, latestVersion: { number: 2, status: 'SUBMITTED' }, ...over,
});
