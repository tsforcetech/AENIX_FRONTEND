import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { FinanceHomePage } from './FinanceHomePage';
import { JournalPage, JournalsPage } from './JournalsPage';
import { PeriodsPage } from './PeriodsPage';

/** Live (API) accounts (FE-INT-05-A): finance workbench, financial years & periods, journal register. */
export function financeRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'finance', component: FinanceHomePage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/periods', component: PeriodsPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/journals', component: JournalsPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/journals/$id', component: JournalPage }),
  ];
}
