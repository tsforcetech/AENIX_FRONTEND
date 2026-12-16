import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { AllMastersPage } from './AllMastersPage';
import { CustomerCategoriesPage } from './CustomerCategoriesPage';
import { GenericMasterPage } from './GenericMasterPage';
import { SetupPage } from './SetupPage';

/** Live (API) master screens. Static paths take precedence over the prototype /masters/$key route. */
export function masterDataRoutes(parent: AppParentRoute) {
  return [
    createRoute({
      getParentRoute: () => parent,
      path: 'masters/customer-categories',
      component: CustomerCategoriesPage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'setup', component: SetupPage }),
    createRoute({ getParentRoute: () => parent, path: 'data', component: AllMastersPage }),
    createRoute({ getParentRoute: () => parent, path: 'data/$resource', component: GenericMasterPage }),
  ] as const;
}
