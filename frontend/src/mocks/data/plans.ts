/* MOCK BACKEND — approved inspection plans and characteristics (F3 is out of scope; read-only here). */
import type { CharacteristicType } from '@/features/inspections/types';
import type { InspectionStage } from '@/types/domain';
import { l, type L } from './util';

export interface MockChar {
  id: string;
  code: string;
  name: L;
  type: CharacteristicType;
  unit?: string;
  lsl?: number;
  usl?: number;
  nominal?: number;
  decimals?: number;
  criterion?: L;
  photoOnFail: boolean;
}

export interface MockPlan {
  id: string;
  productId: string;
  stage: InspectionStage;
  version: number;
  approvedBy: string;
  approvedAt: string;
  aql: string;
  inspectionLevel: string;
  characteristics: MockChar[];
}

const DS20: MockChar[] = [
  { id: 'C-01', code: 'C-01', name: l('Shaft diameter', 'Diamètre de l’arbre', 'قطر العمود'), type: 'VARIABLE', unit: 'mm', lsl: 19.8, usl: 20.2, nominal: 20.0, decimals: 2, photoOnFail: false },
  { id: 'C-02', code: 'C-02', name: l('Overall length', 'Longueur totale', 'الطول الكلي'), type: 'VARIABLE', unit: 'mm', lsl: 249.5, usl: 250.5, nominal: 250.0, decimals: 2, photoOnFail: false },
  { id: 'C-03', code: 'C-03', name: l('Surface finish', 'État de surface', 'تشطيب السطح'), type: 'ATTRIBUTE', criterion: l('No scratch, dent or tool mark visible at 30 cm under shop lighting (VS-04).', 'Aucune rayure, bosse ou trace d’outil visible à 30 cm sous l’éclairage atelier (VS-04).', 'لا خدش ولا انبعاج ولا أثر أداة مرئي على بعد 30 سم تحت إضاءة الورشة (VS-04).'), photoOnFail: true },
  { id: 'C-04', code: 'C-04', name: l('Thread gauge Go/No-Go', 'Calibre filetage Entre/N’entre pas', 'مقياس اللولبة يدخل/لا يدخل'), type: 'ATTRIBUTE', criterion: l('Go gauge enters fully; No-Go gauge does not exceed two turns.', 'Le calibre Entre passe entièrement ; le N’entre-pas ne dépasse pas deux tours.', 'المقياس "يدخل" يدخل كليًا؛ و"لا يدخل" لا يتجاوز دورتين.'), photoOnFail: false },
];
const BRK40: MockChar[] = [
  { id: 'C-01', code: 'C-01', name: l('Hole spacing', 'Entraxe des trous', 'المسافة بين الثقوب'), type: 'VARIABLE', unit: 'mm', lsl: 79.8, usl: 80.2, nominal: 80.0, decimals: 2, photoOnFail: false },
  { id: 'C-02', code: 'C-02', name: l('Flatness', 'Planéité', 'الاستواء'), type: 'VARIABLE', unit: 'mm', lsl: 0, usl: 0.1, nominal: 0.03, decimals: 3, photoOnFail: false },
  { id: 'C-03', code: 'C-03', name: l('Weld visual', 'Aspect de soudure', 'الفحص البصري للحام'), type: 'ATTRIBUTE', criterion: l('Continuous bead, no crack, no porosity visible.', 'Cordon continu, sans fissure ni porosité visible.', 'خط لحام متصل بلا شروخ أو مسامية ظاهرة.'), photoOnFail: true },
];
const HSG12: MockChar[] = [
  { id: 'C-01', code: 'C-01', name: l('Bore diameter', 'Diamètre d’alésage', 'قطر التجويف'), type: 'VARIABLE', unit: 'mm', lsl: 41.95, usl: 42.05, nominal: 42.0, decimals: 3, photoOnFail: false },
  { id: 'C-02', code: 'C-02', name: l('Casting porosity', 'Porosité de fonderie', 'مسامية الصب'), type: 'ATTRIBUTE', criterion: l('No visible pore larger than 0.5 mm on sealing faces.', 'Aucun pore visible de plus de 0,5 mm sur les faces d’étanchéité.', 'لا مسام ظاهرة أكبر من 0.5 مم على أسطح الإحكام.'), photoOnFail: true },
  { id: 'C-03', code: 'C-03', name: l('Leak test', 'Test d’étanchéité', 'اختبار التسرب'), type: 'ATTRIBUTE', criterion: l('No pressure drop at 6 bar for 30 s.', 'Aucune chute de pression à 6 bar pendant 30 s.', 'لا انخفاض في الضغط عند 6 بار لمدة 30 ثانية.'), photoOnFail: false },
];

export const PLANS: MockPlan[] = [
  { id: 'IP-DS20-FINAL', productId: 'DS-20', stage: 'FINAL', version: 4, approvedBy: 'Amel Haddad', approvedAt: '2026-11-18T09:30:00Z', aql: '1.0', inspectionLevel: 'II', characteristics: DS20 },
  { id: 'IP-DS20-INPR', productId: 'DS-20', stage: 'IN_PROCESS', version: 2, approvedBy: 'Amel Haddad', approvedAt: '2026-10-02T10:00:00Z', aql: '1.5', inspectionLevel: 'II', characteristics: DS20.slice(0, 2) },
  { id: 'IP-HSG12-FINAL', productId: 'HSG-12', stage: 'FINAL', version: 3, approvedBy: 'Amel Haddad', approvedAt: '2026-09-09T08:00:00Z', aql: '1.0', inspectionLevel: 'II', characteristics: HSG12 },
  { id: 'IP-BRK40-FINAL', productId: 'BRK-40', stage: 'FINAL', version: 6, approvedBy: 'Amel Haddad', approvedAt: '2026-10-30T13:00:00Z', aql: '1.0', inspectionLevel: 'II', characteristics: BRK40 },
  { id: 'IP-BRK40-INC', productId: 'BRK-40', stage: 'INCOMING', version: 1, approvedBy: 'Amel Haddad', approvedAt: '2026-08-14T13:00:00Z', aql: '2.5', inspectionLevel: 'II', characteristics: BRK40.slice(0, 1) },
];

export const planFor = (productId: string, stage: InspectionStage) => PLANS.find((p) => p.productId === productId && p.stage === stage) ?? null;

/**
 * MOCK ONLY — stands in for the backend ISO 2859-1 sampling service.
 * Single sampling, normal severity, general level II. The real tables live server-side.
 */
export function mockSamplingService(lotSize: number, aql: string) {
  const rows = [
    { max: 150, letter: 'F', n: 20 },
    { max: 280, letter: 'G', n: 32 },
    { max: 500, letter: 'H', n: 50 },
    { max: 1200, letter: 'J', n: 80 },
    { max: 3200, letter: 'K', n: 125 },
  ];
  const row = rows.find((r) => lotSize <= r.max) ?? rows[rows.length - 1]!;
  const acByAql: Record<string, Record<string, number>> = {
    '1.0': { F: 0, G: 1, H: 1, J: 2, K: 3 },
    '1.5': { F: 1, G: 1, H: 2, J: 3, K: 5 },
    '2.5': { F: 1, G: 2, H: 3, J: 5, K: 7 },
  };
  const ac = acByAql[aql]?.[row.letter] ?? 1;
  return { codeLetter: row.letter, sampleSize: row.n, acceptanceNumber: ac, rejectionNumber: ac + 1 };
}
