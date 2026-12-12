import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { InvoiceMatchingPage } from './InvoiceMatchingPage';
import { PoDetailPage } from './PoDetailPage';
import { PoListPage } from './PoListPage';
import { PoVariancesPage } from './PoVariancesPage';
import { validateEditSearch } from '@/shared/ui/edit-link';

/** Live (API) operations: purchase orders (OP008). Kept apart from the prototype /purchase-orders screens. */
export function opsPurchaseOrderRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'ops/purchase-orders', component: PoListPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/purchase-orders/$poId',
      component: PoDetailPage,
      validateSearch: validateEditSearch,
    }),
    createRoute({ getParentRoute: () => parent, path: 'ops/purchase-variances', component: PoVariancesPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/vendor-invoice-matching',
      component: InvoiceMatchingPage,
    }),
  ] as const;
}
