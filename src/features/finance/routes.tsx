import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { CreditNotePage } from './CreditNotePages';
import { CreditPoliciesPage } from './CreditPoliciesPage';
import { DocPage, DocsListPage } from './DocsPages';
import { FinanceHomePage } from './FinanceHomePage';
import { JournalPage, JournalsPage } from './JournalsPage';
import { PayablesPage, ReceivablesPage } from './LedgersPage';
import { PeriodsPage } from './PeriodsPage';
import { ProFormaListPage, ProFormaPage } from './ProFormaPages';
import { RemittanceAccountsPage } from './RemittanceAccountsPage';
import { ReportsPage } from './ReportsPage';
import { VatPage } from './VatPage';
import { accountsDRoutes } from './accounts-d-routes';
import { validateEditSearch } from '@/shared/ui/edit-link';

/** Live (API) accounts (FE-INT-05-A): finance workbench, financial years & periods, journal register (05-A); reports, receivables, payables, VAT (05-B); financial documents up to approval (05-C). */
export function financeRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'finance', component: FinanceHomePage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/periods', component: PeriodsPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/journals', component: JournalsPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/journals/$id', component: JournalPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/reports', component: ReportsPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/receivables', component: ReceivablesPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/payables', component: PayablesPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/credit-policies',
      component: CreditPoliciesPage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'finance/vat', component: VatPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/docs/$kind', component: DocsListPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/docs/$kind/$id',
      component: DocPage,
      validateSearch: validateEditSearch,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/credit-notes/$id',
      component: CreditNotePage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'finance/pro-forma', component: ProFormaListPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/pro-forma/$id', component: ProFormaPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/remittance-accounts',
      component: RemittanceAccountsPage,
    }),
    ...accountsDRoutes(parent),
  ];
}
