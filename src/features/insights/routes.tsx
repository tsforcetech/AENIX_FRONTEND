import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { DashboardPage } from './DashboardPage';
import { ExceptionsPage } from './ExceptionsPage';
import { KpiLibraryPage } from './KpiLibraryPage';
import { ReportRunnerPage } from './ReportRunnerPage';
import type { ReportsSearch } from './ReportsCentrePage';
import { SchedulesPage } from './SchedulesPage';

export function validateReportsCentreSearch(s: Record<string, unknown>): ReportsSearch {
  return {
    q: typeof s.q === 'string' && s.q.trim() ? s.q.slice(0, 100) : undefined,
    area: typeof s.area === 'string' && /^[A-Za-z]{1,30}$/.test(s.area) ? s.area : undefined,
  };
}

/**
 * Reports and dashboards (FE-INT-07-C). `/reports` itself is registered by the reports feature
 * (prototype page or live centre). Static paths win over `/reports/$reportCode`.
 */
export function insightsRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'reports/exceptions', component: ExceptionsPage }),
    createRoute({ getParentRoute: () => parent, path: 'reports/kpis', component: KpiLibraryPage }),
    createRoute({ getParentRoute: () => parent, path: 'reports/schedules', component: SchedulesPage }),
    createRoute({ getParentRoute: () => parent, path: 'reports/$reportCode', component: ReportRunnerPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'dashboards/$code',
      component: () => <DashboardPage />,
    }),
  ] as const;
}
