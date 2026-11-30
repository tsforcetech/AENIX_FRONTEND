import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { BillingWorkbenchPage } from './BillingWorkbenchPage';

export function billingRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'billing', component: BillingWorkbenchPage }),
  ] as const;
}
