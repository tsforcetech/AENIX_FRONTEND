import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { BillingPage } from './BillingPage';
import { ChargePage, PreparationPage } from './BillingDocPages';

/** Live (API) billing workbench (OP011). Kept apart from the prototype /billing screen. */
export function opsBillingRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'ops/billing', component: BillingPage }),
    createRoute({ getParentRoute: () => parent, path: 'ops/billing/charges/$id', component: ChargePage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/billing/preparations/$id',
      component: PreparationPage,
    }),
  ];
}
