import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { GrnPage, ProductListPage } from './InboundPages';
import { DispatchPage, OutboundRequestPage, PodPage, ReleaseOrderPage } from './OutboundPages';
import { AdjustmentPage, ReturnPage, StockCountPage, TransferPage } from './StockControlPages';
import { AgeingPage } from './AgeingPage';
import { ItemsPage } from './ItemsPage';
import { LotsPage } from './LotsPage';
import { PalletsPage } from './PalletsPage';
import { ShelfLifePage } from './ShelfLifePage';
import { StockOnHandPage } from './StockOnHandPage';
import { WarehousePage } from './WarehousePage';
import { DocListsPage } from './DocListsPage';
import { MultiSiteStoragePage } from './MultiSiteStoragePage';
import { ReconciliationPage, ReconciliationsPage } from './ReconciliationPages';
import { DamageReportPage, PeriodStatementPage } from './WhReportsPages';

/** Live (API) warehouse (OP010). Kept apart from the prototype /warehouse screen. */
export function opsWarehouseRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse', component: WarehousePage }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/items', component: ItemsPage }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/stock', component: StockOnHandPage }),
    // DELTA-1221 warehouse operations (BE-045, BE-179, BE-182, BE-183, BE-185).
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/documents/$kind',
      component: DocListsPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/damage-report',
      component: DamageReportPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/period-statement',
      component: PeriodStatementPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/reconciliations',
      component: ReconciliationsPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/reconciliations/$id',
      component: ReconciliationPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/storage-multi-site',
      component: MultiSiteStoragePage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/lots', component: LotsPage }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/pallets', component: PalletsPage }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/ageing', component: AgeingPage }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/shelf-life', component: ShelfLifePage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/product-lists/$id',
      component: ProductListPage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/grns/$id', component: GrnPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/outbound/$id',
      component: OutboundRequestPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/release-orders/$id',
      component: ReleaseOrderPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/dispatches/$id',
      component: DispatchPage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/pods/$id', component: PodPage }),
    createRoute({ getParentRoute: () => parent, path: 'ops/warehouse/returns/$id', component: ReturnPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/transfers/$id',
      component: TransferPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/stock-counts/$id',
      component: StockCountPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'ops/warehouse/stock-adjustments/$id',
      component: AdjustmentPage,
    }),
  ] as const;
}
