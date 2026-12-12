import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { FleetPage } from './FleetPage';
import { TripDetailPage } from './TripDetailPage';
import { validateEditSearch } from '@/shared/ui/edit-link';

/** Live (API) operations: fleet (OP009). Kept apart from the prototype /fleet screen. */
export function opsFleetRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'ops/fleet', component: FleetPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/fleet/trips/$tripId',
      component: TripDetailPage,
      validateSearch: validateEditSearch,
    }),
  ] as const;
}
