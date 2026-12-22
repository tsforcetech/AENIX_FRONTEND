/**
 * Central exceptions register (BE-039, WORKBENCH-001 / V000043). Source: WarehouseEndpoints.cs group
 * /api/v1/operations/exceptions — list and detail need operations.warehouse.outbound_view, assign needs
 * operations.warehouse.discrepancy_resolve (both checked again by the server with customer / warehouse
 * scope). The contract has no resolve endpoint for this register: an exception is resolved in its own
 * area (warehouse discrepancy, billing exception, purchase variance), reached from its source link.
 */
export const EXC = '/api/v1/operations/exceptions';
export const EXC_PERM = {
  view: 'operations.warehouse.outbound_view',
  assign: 'operations.warehouse.discrepancy_resolve',
} as const;

export interface CentralException {
  id: string;
  sourceDomain: string;
  exceptionType: string;
  sourceResourceType: string;
  sourceResourceId: string | null;
  sourceReference: string | null;
  severity: string;
  status: string;
  ownerUserId: string | null;
  dueDateUtc: string | null;
  description: string | null;
  concurrencyStamp: string | null;
  createdAtUtc: string;
}
export interface ExceptionPage {
  items: CentralException[];
  totalCount: number | string;
  page: number | string;
  pageSize: number | string;
}

/** Source domains written by CentralExceptionsUnionSql. */
export const DOMAINS: Record<string, string> = {
  WarehouseInbound: 'Warehouse receiving',
  WarehouseOutbound: 'Warehouse dispatch',
  Procurement: 'Purchases',
  Billing: 'Billing',
  Portal: 'Portal',
};
export const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const domainLabel = (d: string) => DOMAINS[d] ?? d.replace(/([a-z])([A-Z])/g, '$1 $2');

/** Where the source record opens in this app, or undefined when it has no screen here. */
export function sourceLink(
  e: Pick<CentralException, 'sourceResourceType' | 'sourceResourceId'>,
): { to: string; params: Record<string, string> } | undefined {
  const id = e.sourceResourceId;
  if (!id) return undefined;
  switch (e.sourceResourceType) {
    case 'GoodsReceiptNote':
      return { to: '/ops/warehouse/grns/$id', params: { id } };
    case 'WarehousePod':
      return { to: '/ops/warehouse/pods/$id', params: { id } };
    case 'WarehouseDispatch':
      return { to: '/ops/warehouse/dispatches/$id', params: { id } };
    case 'OutboundRequest':
      return { to: '/ops/warehouse/outbound/$id', params: { id } };
    case 'BillableCharge':
      return { to: '/ops/billing/charges/$id', params: { id } };
    case 'Job':
      return { to: '/ops/jobs/$jobId', params: { jobId: id } };
    case 'PurchaseInvoice':
      return { to: '/finance/docs/$kind/$id', params: { kind: 'purchase-invoices', id } };
    default:
      return undefined;
  }
}

/** Assign is offered for open exceptions that carry a concurrency stamp (the server needs it). */
export const canAssign = (e: Pick<CentralException, 'status' | 'concurrencyStamp'>) =>
  !!e.concurrencyStamp && !/resolved|closed|cancel/i.test(e.status);
