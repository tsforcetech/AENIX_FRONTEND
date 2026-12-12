import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { JobDetailPage } from './JobDetailPage';
import { JobsListPage } from './JobsListPage';
import { validateEditSearch } from '@/shared/ui/edit-link';

/** Live (API) operations: jobs. Kept apart from the prototype /work-orders screens. */
export function opsJobsRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'ops/jobs', component: JobsListPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/jobs/$jobId',
      component: JobDetailPage,
      validateSearch: validateEditSearch,
    }),
  ] as const;
}
