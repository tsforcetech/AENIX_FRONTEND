import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { CustomerCategoriesPage } from './CustomerCategoriesPage';

/** Live (API) master screens. Static paths take precedence over the prototype /masters/$key route. */
export function masterDataRoutes(parent: AppParentRoute) {
  return [
    createRoute({
      getParentRoute: () => parent,
      path: 'masters/customer-categories',
      component: CustomerCategoriesPage,
    }),
  ] as const;
}
