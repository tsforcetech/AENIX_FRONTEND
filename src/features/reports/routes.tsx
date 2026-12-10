import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { ReportsCentrePage } from '@/features/insights/ReportsCentrePage';
import { validateReportsCentreSearch } from '@/features/insights/routes';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { ReportsPage } from './ReportsPage';
import { validateReportsSearch } from './tabs';

/** /reports: the prototype's sample reports, or the live reports centre (FE-INT-07-C) in real mode. */
export function reportsRoutes(parent: AppParentRoute) {
  return [
    createRoute({
      getParentRoute: () => parent,
      path: 'reports',
      validateSearch: (s: Record<string, unknown>) => ({
        ...validateReportsSearch(s),
        ...validateReportsCentreSearch(s),
      }),
      component: PROTOTYPE_MODE ? ReportsPage : ReportsCentrePage,
    }),
  ] as const;
}
