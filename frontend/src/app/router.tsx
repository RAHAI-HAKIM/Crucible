import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, createHashRouter, Navigate } from 'react-router';
import { FutureFeature, PageSkeleton } from '@/components';
import { IS_MOCK } from '@/lib/api/config';
import type { Action } from '@/lib/permissions';
import { BACKEND_READY } from '@/lib/readiness';
import { AppShell } from './layout/AppShell';
import { NotFoundPage } from './routes/NotFoundPage';
import { Guard } from './routes/Guard';

/** Feature pages are code-split; each feature exports its pages from its barrel. */
const page = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await loader())[name] }));

const inspections = () => import('@/features/inspections');
const defects = () => import('@/features/defects');
const dashboard = () => import('@/features/dashboard');
const lots = () => import('@/features/lots');
const ncr = () => import('@/features/ncr');

const DashboardPage = page(dashboard, 'DashboardPage');
const KpiDrilldownPage = page(dashboard, 'KpiDrilldownPage');
const InspectionSchedulePage = page(inspections, 'InspectionSchedulePage');
const CreateInspectionPage = page(inspections, 'CreateInspectionPage');
const SamplingPage = page(inspections, 'SamplingPage');
const InspectionExecutionPage = page(inspections, 'InspectionExecutionPage');
const ResultsMatrixPage = page(inspections, 'ResultsMatrixPage');
const InspectionReviewPage = page(inspections, 'InspectionReviewPage');
const InspectionCompletePage = page(inspections, 'InspectionCompletePage');
const InspectionDetailPage = page(inspections, 'InspectionDetailPage');
const SyncCenterPage = page(inspections, 'SyncCenterPage');
const LotHoldPage = page(lots, 'LotHoldPage');
const LotLookupPage = page(lots, 'LotLookupPage');
const DefectInboxPage = page(defects, 'DefectInboxPage');
const DefectReportPage = page(defects, 'DefectReportPage');
const DefectSubmittedPage = page(defects, 'DefectSubmittedPage');
const DefectDetailPage = page(defects, 'DefectDetailPage');
const NcrListPage = page(ncr, 'NcrListPage');
const NcrOpenPage = page(ncr, 'NcrOpenPage');
const NcrDetailPage = page(ncr, 'NcrDetailPage');

const reports = () => import('@/features/reports');
const ReportsPage = page(reports, 'ReportsPage');
const admin = () => import('@/features/admin');
const MasterDataPage = page(admin, 'MasterDataPage');
const CsvImportPage = page(admin, 'CsvImportPage');

const plans = () => import('@/features/inspection-plans');
const PlanListPage = page(plans, 'PlanListPage');
const PlanCreatePage = page(plans, 'PlanCreatePage');
const PlanDetailPage = page(plans, 'PlanDetailPage');
const capa = () => import('@/features/capa');
const CapaListPage = page(capa, 'CapaListPage');
const CapaOpenPage = page(capa, 'CapaOpenPage');
const CapaDetailPage = page(capa, 'CapaDetailPage');
const MyActionsPage = page(capa, 'MyActionsPage');
const BackupSettingsPage = page(() => import('@/features/backup'), 'BackupSettingsPage');

const el = (node: ReactNode, action?: Action) => (
  <Suspense fallback={<PageSkeleton />}>{action ? <Guard action={action}>{node}</Guard> : node}</Suspense>
);

/** Hash routing is used for the single-file preview build (no server-side history fallback there). */
const createRouter = import.meta.env.VITE_ROUTER === 'hash' ? createHashRouter : createBrowserRouter;

export const router = createRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      // F9 — Quality dashboard
      { path: 'dashboard', element: el(<DashboardPage />, 'dashboard.view') },
      { path: 'dashboard/kpi/:kpi', element: el(<KpiDrilldownPage />, 'dashboard.view') },
      // F4 — Inspection execution
      { path: 'inspections', element: el(<InspectionSchedulePage />, 'inspection.view') },
      { path: 'inspections/new', element: el(<CreateInspectionPage />, 'inspection.execute') },
      { path: 'inspections/sync', element: el(<SyncCenterPage />, 'inspection.execute') }, // retry/discard queued writes (Stage 6.1.1)
      { path: 'inspections/:id', element: el(<InspectionDetailPage />, 'inspection.view') },
      { path: 'inspections/:id/sampling', element: el(<SamplingPage />, 'inspection.view') },
      { path: 'inspections/:id/execute', element: el(<InspectionExecutionPage />, 'inspection.execute') },
      { path: 'inspections/:id/results', element: el(<ResultsMatrixPage />, 'inspection.view') },
      { path: 'inspections/:id/review', element: el(<InspectionReviewPage />, 'inspection.view') }, // read-only for the auditor (decision 22)
      { path: 'inspections/:id/complete', element: el(<InspectionCompletePage />, 'inspection.view') },
      { path: 'lots', element: el(<LotLookupPage />, 'lot.view') },
      { path: 'lots/:code', element: el(<LotHoldPage />, 'lot.view') },
      // F5 — Defect logging
      { path: 'defects', element: el(<DefectInboxPage />, 'defect.view') },
      { path: 'defects/new', element: el(<DefectReportPage />, 'defect.report') },
      { path: 'defects/submitted/:key', element: el(<DefectSubmittedPage />, 'defect.report') },
      { path: 'defects/:ref', element: el(<DefectDetailPage />, 'defect.view') },
      // F6 — Nonconformance reports. The mock server has no NCR endpoint.
      ...(IS_MOCK
        ? [{ path: 'ncr/*', element: <FutureFeature code="F6" titleKey="future.ncr" /> }]
        : [
            { path: 'ncr', element: el(<NcrListPage />, 'ncr.view') },
            { path: 'ncr/new', element: el(<NcrOpenPage />, 'ncr.open') },
            { path: 'ncr/:ref', element: el(<NcrDetailPage />, 'ncr.view') },
          ]),
      // F11 — Reports: exports; a server without the report API answers 404 and the page says so
      { path: 'reports', element: el(<ReportsPage />, 'defect.export') },
      // F2 — Master data. The mock server has no master-data endpoint.
      ...(IS_MOCK
        ? []
        : [
            { path: 'admin', element: <Navigate to="/admin/master-data" replace /> },
            { path: 'admin/master-data/import', element: el(<CsvImportPage />, 'masterdata.manage') },
            { path: 'admin/master-data/:resource?', element: el(<MasterDataPage />, 'masterdata.manage') },
          ]),
      // F3, F7, F18: written, waiting for their API (lib/readiness.ts). No right is named yet: the server refuses.
      ...(BACKEND_READY.plans
        ? [
            { path: 'inspection-plans', element: el(<PlanListPage />) },
            { path: 'inspection-plans/new', element: el(<PlanCreatePage />) },
            { path: 'inspection-plans/:id', element: el(<PlanDetailPage />) },
          ]
        : [{ path: 'inspection-plans/*', element: <FutureFeature code="F3" titleKey="nav.plans" /> }]),
      ...(BACKEND_READY.capa
        ? [
            { path: 'capa', element: el(<CapaListPage />) },
            { path: 'capa/new', element: el(<CapaOpenPage />) },
            { path: 'capa/:ref', element: el(<CapaDetailPage />) },
            { path: 'my-actions', element: el(<MyActionsPage />) },
          ]
        : [
            { path: 'capa/*', element: <FutureFeature code="F7" titleKey="nav.capa" /> },
            { path: 'my-actions', element: <FutureFeature code="F7" titleKey="future.myActions" /> },
          ]),
      { path: 'admin/backup', element: BACKEND_READY.backup ? el(<BackupSettingsPage />) : <FutureFeature code="F18" titleKey="backup.title" /> },
      // Future features: structure only (placeholders)
      { path: 'analysis/*', element: <FutureFeature code="F10" titleKey="future.analysis" /> },
      { path: 'notifications', element: <FutureFeature code="F8" titleKey="nav.notifications" /> },
      { path: 'admin/*', element: <FutureFeature code="F13" titleKey="nav.admin" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
