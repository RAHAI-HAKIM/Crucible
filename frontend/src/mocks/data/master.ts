/* MOCK BACKEND — master data (sites, lines, products, shifts, people). Illustrative values. */
import type { Severity, UserRole } from '@/types/domain';
import { l, type L } from './util';

export const SITE = { id: 'DZ-ORN', name: l('Oran Plant · DZ-ORN', 'Usine d’Oran · DZ-ORN', 'مصنع وهران · DZ-ORN') };
export const SITES = [SITE, { id: 'DZ-ALG', name: l('Algiers Plant · DZ-ALG', 'Usine d’Alger · DZ-ALG', 'مصنع الجزائر · DZ-ALG') }];

/** Every mock line is on the Oran site (`siteId`, decision 36). */
export const LINES: Array<{ id: string; name: L; siteId: string }> = [
  { id: 'L1', name: l('Line 1 · Machining', 'Ligne 1 · Usinage', 'الخط 1 · التشغيل'), siteId: SITE.id },
  { id: 'L2', name: l('Line 2 · Assembly', 'Ligne 2 · Assemblage', 'الخط 2 · التجميع'), siteId: SITE.id },
  { id: 'L3', name: l('Line 3 · Heat treatment', 'Ligne 3 · Traitement thermique', 'الخط 3 · المعالجة الحرارية'), siteId: SITE.id },
  { id: 'L4', name: l('Line 4 · Coating', 'Ligne 4 · Revêtement', 'الخط 4 · الطلاء'), siteId: SITE.id },
];

export const PRODUCTS: Array<{ id: string; name: L }> = [
  { id: 'DS-20', name: l('Drive shaft Ø20', 'Arbre de transmission Ø20', 'عمود إدارة Ø20') },
  { id: 'BRK-40', name: l('Mounting bracket 40', 'Support de fixation 40', 'حامل تثبيت 40') },
  { id: 'HSG-12', name: l('Pump housing 12', 'Corps de pompe 12', 'غلاف مضخة 12') },
];

/** Oran shifts with their scheduled hours (`HH:MM`, site-local; an end before the start crosses midnight). */
export const SHIFTS: Array<{ id: string; name: L; siteId: string; startsAt: string; endsAt: string }> = [
  { id: 'A', name: l('Shift A · 06–14', 'Équipe A · 06–14', 'الوردية A · 06–14'), siteId: SITE.id, startsAt: '06:00', endsAt: '14:00' },
  { id: 'B', name: l('Shift B · 14–22', 'Équipe B · 14–22', 'الوردية B · 14–22'), siteId: SITE.id, startsAt: '14:00', endsAt: '22:00' },
  { id: 'C', name: l('Shift C · 22–06', 'Équipe C · 22–06', 'الوردية C · 22–06'), siteId: SITE.id, startsAt: '22:00', endsAt: '06:00' },
];

export const STATIONS: Record<string, string[]> = {
  L1: ['ST-05', 'ST-06', 'ST-07', 'ST-08'],
  L2: ['AS-11', 'AS-12', 'AS-13'],
  L3: ['HT-01', 'HT-02'],
  L4: ['CT-01', 'CT-02'],
};

export interface MockPerson {
  id: string;
  name: string;
  workId: string;
  role: UserRole;
  roleLabel: L;
}
export const PEOPLE: Record<UserRole, MockPerson> = {
  QUALITY_MANAGER: { id: 'u-qm', name: 'Amel Haddad', workId: 'QM-0102', role: 'QUALITY_MANAGER', roleLabel: l('Quality Manager', 'Responsable qualité', 'مدير الجودة') },
  QUALITY_INSPECTOR: { id: 'u-qi', name: 'Samir Benali', workId: 'QI-0417', role: 'QUALITY_INSPECTOR', roleLabel: l('Quality Inspector', 'Inspecteur qualité', 'مفتش الجودة') },
  PRODUCTION_SUPERVISOR: { id: 'u-ps', name: 'Karim Touati', workId: 'PS-0233', role: 'PRODUCTION_SUPERVISOR', roleLabel: l('Production Supervisor', 'Superviseur de production', 'مشرف الإنتاج') },
  ADMINISTRATOR: { id: 'u-ad', name: 'Lina Mansouri', workId: 'AD-0007', role: 'ADMINISTRATOR', roleLabel: l('Administrator', 'Administrateur', 'المسؤول') },
  ACTION_OWNER: { id: 'u-ao', name: 'Yacine Kaci', workId: 'AO-0311', role: 'ACTION_OWNER', roleLabel: l('Action Owner', 'Responsable d’action', 'مالك الإجراء') },
  AUDITOR: { id: 'u-au', name: 'Nora Belkacem', workId: 'AU-0050', role: 'AUDITOR', roleLabel: l('Auditor', 'Auditeur', 'المدقق') },
};

export const CATEGORIES: Array<{ id: string; name: L }> = [
  { id: 'dim', name: l('Dimensional', 'Dimensionnel', 'أبعاد') },
  { id: 'surf', name: l('Surface finish', 'État de surface', 'تشطيب السطح') },
  { id: 'burr', name: l('Burr / edge', 'Bavure / arête', 'نتوء / حافة') },
  { id: 'thread', name: l('Thread', 'Filetage', 'اللولبة') },
  { id: 'por', name: l('Porosity', 'Porosité', 'المسامية') },
  { id: 'coat', name: l('Coating', 'Revêtement', 'الطلاء') },
  { id: 'align', name: l('Misalignment', 'Désalignement', 'عدم المحاذاة') },
  { id: 'cont', name: l('Contamination', 'Contamination', 'التلوث') },
  { id: 'oth', name: l('Other', 'Autre', 'أخرى') },
];

export interface MockDefectCode {
  code: string;
  title: L;
  severity: Severity;
  categoryId: string;
  characteristicIds: string[];
}
export const DEFECT_CODES: MockDefectCode[] = [
  { code: 'D-DIM-01', title: l('Diameter above USL', 'Diamètre au-dessus de la LSS', 'القطر فوق الحد الأعلى'), severity: 'MAJOR', categoryId: 'dim', characteristicIds: ['C-01'] },
  { code: 'D-DIM-02', title: l('Length out of tolerance', 'Longueur hors tolérance', 'الطول خارج التفاوت'), severity: 'MAJOR', categoryId: 'dim', characteristicIds: ['C-02'] },
  { code: 'D-SRF-03', title: l('Surface scratch on journal', 'Rayure sur la portée', 'خدش على سطح المحمل'), severity: 'MINOR', categoryId: 'surf', characteristicIds: ['C-03'] },
  { code: 'D-BUR-01', title: l('Burr on keyway edge', 'Bavure sur rainure de clavette', 'نتوء على حافة مجرى الخابور'), severity: 'MAJOR', categoryId: 'burr', characteristicIds: [] },
  { code: 'D-THR-02', title: l('Thread No-Go gauge enters', 'Filetage : le calibre N’entre-pas pénètre', 'مقياس "لا يدخل" يدخل اللولبة'), severity: 'MAJOR', categoryId: 'thread', characteristicIds: ['C-04'] },
  { code: 'D-POR-01', title: l('Porosity in casting wall', 'Porosité dans la paroi', 'مسامية في جدار الصب'), severity: 'MAJOR', categoryId: 'por', characteristicIds: [] },
  { code: 'D-COT-04', title: l('Coating thickness low', 'Épaisseur de revêtement faible', 'سماكة الطلاء منخفضة'), severity: 'MINOR', categoryId: 'coat', characteristicIds: [] },
  { code: 'D-CRK-01', title: l('Crack at fillet radius', 'Fissure au rayon de raccordement', 'شرخ عند نصف قطر الوصلة'), severity: 'CRITICAL', categoryId: 'dim', characteristicIds: [] },
  { code: 'D-CON-02', title: l('Oil contamination on face', 'Contamination d’huile sur la face', 'تلوث بالزيت على الوجه'), severity: 'MAJOR', categoryId: 'cont', characteristicIds: [] },
  { code: 'D-ALN-01', title: l('Bore misalignment', 'Désalignement d’alésage', 'عدم محاذاة التجويف'), severity: 'MAJOR', categoryId: 'align', characteristicIds: [] },
];

export const PART_ZONES: Array<{ id: string; name: L }> = [
  { id: 'Z1', name: l('Chamfer · left end', 'Chanfrein · extrémité gauche', 'الشطفة · الطرف الأيسر') },
  { id: 'Z2', name: l('Bearing journal', 'Portée de roulement', 'محمل الارتكاز') },
  { id: 'Z3', name: l('Shoulder / fillet radius', 'Épaulement / rayon', 'الكتف / نصف القطر') },
  { id: 'Z4', name: l('Keyway', 'Rainure de clavette', 'مجرى الخابور') },
  { id: 'Z5', name: l('Main body', 'Corps principal', 'الجسم الرئيسي') },
  { id: 'Z6', name: l('Thread · right end', 'Filetage · extrémité droite', 'اللولبة · الطرف الأيمن') },
];
