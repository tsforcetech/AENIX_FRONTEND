import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { FinanceWorkbenchPage } from './FinanceWorkbenchPage';

export function accountsRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'accounts', component: FinanceWorkbenchPage }),
  ] as const;
}
