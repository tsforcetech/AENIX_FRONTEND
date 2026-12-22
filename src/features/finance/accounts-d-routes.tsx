import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { BankRecPage, BankRecSessionPage, BankStatementPage, BankStatementsPage } from './BankRecPages';
import {
  CustomerAdvancePage,
  CustomerAdvancesPage,
  IssuedChequePage,
  IssuedChequesPage,
  ReceivedChequePage,
  ReceivedChequesPage,
  VendorAdvancePage,
  VendorAdvancesPage,
} from './ChequesAdvancesPages';
import { ContraListPage, ContraPage } from './ContraPages';
import { OpeningListPage, OpeningPage } from './OpeningBalancePages';
import { CustomerRefundPage, CustomerRefundsPage, VendorRefundPage, VendorRefundsPage } from './RefundPages';
import { VendorBankAccountsPage } from './VendorBankAccountsPage';
import { validateEditSearch } from '@/shared/ui/edit-link';

/** Accounts part 4 (FE-INT-05-D): banking, refunds, opening balances and read-only cheque/advance registers. */
export function accountsDRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'finance/contra-vouchers', component: ContraListPage }),
    createRoute({ getParentRoute: () => parent, path: 'finance/contra-vouchers/$id', component: ContraPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/opening-balances',
      component: OpeningListPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/opening-balances/$id',
      validateSearch: validateEditSearch,
      component: OpeningPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/customer-refunds',
      component: CustomerRefundsPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/customer-refunds/$id',
      component: CustomerRefundPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/vendor-refunds',
      component: VendorRefundsPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/vendor-refunds/$id',
      component: VendorRefundPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/vendor-bank-accounts',
      component: VendorBankAccountsPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/bank-statements',
      component: BankStatementsPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/bank-statements/$id',
      component: BankStatementPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/bank-reconciliation',
      component: BankRecPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/bank-reconciliation/$id',
      component: BankRecSessionPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/received-cheques',
      component: ReceivedChequesPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/received-cheques/$id',
      component: ReceivedChequePage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/issued-cheques',
      component: IssuedChequesPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/issued-cheques/$id',
      component: IssuedChequePage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/customer-advances',
      component: CustomerAdvancesPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/customer-advances/$id',
      component: CustomerAdvancePage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/vendor-advances',
      component: VendorAdvancesPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'finance/vendor-advances/$id',
      component: VendorAdvancePage,
    }),
  ];
}
