import { isProblemDetailsError } from '@/shared/api/problem-details';

/**
 * Central exceptions register (BE-039, WORKBENCH-001 / V000043). Source: WarehouseEndpoints.cs group
 * /api/v1/operations/exceptions — list and detail need operations.warehouse.outbound_view, assign needs
 * operations.warehouse.discrepancy_resolve (both checked again by the server with customer / warehouse
 * scope).
 *
 * R3-OPS (backend 38d52f3, BE-039 / C6): POST {id}/resolve (ResolveCentralExceptionRequest) resolves an
 * exception here only when the server marks it `canResolveIndependently` (today: Billing). Its
 * permission is conditional on the source (x-permission conditionalRules): Billing needs
 * operations.billing.exception_manage — the assign permission does not grant it. Other sources
 * (warehouse discrepancies, purchase variances, portal submissions) answer 409 and stay resolved on
 * their own screen, reached from the source link.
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
  /** Resolution metadata (additive, backend 38d52f3). */
  canResolveIndependently?: boolean;
  resolutionMode?: 'Independent' | 'SourceWorkflowRequired' | 'AlreadyResolved' | string;
  requiredResolutionRoute?: string | null;
  requiredResolutionPermission?: string | null;
  resolutionGuidance?: string | null;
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

/** x-permission conditionalRules of POST /operations/exceptions/{id}/resolve, by source domain. */
export const RESOLVE_PERM: Record<string, string> = {
  Billing: 'operations.billing.exception_manage',
  WarehouseInbound: 'operations.warehouse.discrepancy_dispose',
  WarehouseOutbound: 'operations.warehouse.discrepancy_dispose',
  Procurement: 'finance.invoice.variance_review',
  Portal: 'portal.admin.submissions.review',
};

/** The permission resolving needs: the server's `requiredResolutionPermission`, else the contract's rule. */
export const resolvePermission = (
  e: Pick<CentralException, 'sourceDomain'> & Partial<Pick<CentralException, 'requiredResolutionPermission'>>,
): string | undefined => e.requiredResolutionPermission?.trim() || RESOLVE_PERM[e.sourceDomain];

/** CentralExceptionItemDto.resolutionMode in plain words. */
export function resolutionModeLabel(mode: string | null | undefined): string {
  switch (mode) {
    case 'Independent':
      return 'Can be resolved here';
    case 'SourceWorkflowRequired':
      return 'Must be resolved on the source screen';
    case 'AlreadyResolved':
      return 'Already resolved';
    default:
      return mode ? mode.replace(/([a-z])([A-Z])/g, '$1 $2') : 'Not stated by the server';
  }
}

/**
 * 409 from resolve because the exception belongs to a source workflow (WarehouseService: "cannot be
 * resolved directly from the general register. Use the authoritative source workflow …"), as opposed to a
 * stale stamp or an exception someone already resolved.
 */
export const isSourceWorkflowConflict = (error: unknown) =>
  isProblemDetailsError(error) &&
  error.status === 409 &&
  /source workflow|cannot be resolved directly/i.test(error.problem.detail ?? '');

const isClosed = (status: string) => /resolved|closed|cancel/i.test(status);

/**
 * Resolve is offered here only when the server says this exception can be resolved independently,
 * it is still open with a stamp, and the user holds the permission its source needs.
 */
export function canResolveHere(
  e: Pick<
    CentralException,
    'status' | 'concurrencyStamp' | 'sourceDomain' | 'canResolveIndependently' | 'resolutionMode'
  > &
    Partial<Pick<CentralException, 'requiredResolutionPermission'>>,
  has: (permission: string) => boolean,
) {
  const perm = resolvePermission(e);
  return (
    e.canResolveIndependently === true &&
    e.resolutionMode !== 'AlreadyResolved' &&
    !!e.concurrencyStamp &&
    !isClosed(e.status) &&
    !!perm &&
    has(perm)
  );
}

/** An open exception the server says must be resolved in its own area (source screen). */
export const resolvedOnSource = (
  e: Pick<CentralException, 'status' | 'canResolveIndependently' | 'resolutionMode'>,
) => !isClosed(e.status) && e.resolutionMode !== 'AlreadyResolved' && e.canResolveIndependently !== true;

export interface ResolveForm {
  reason: string;
  resolutionNotes: string;
  evidenceReference: string;
}

/** The server needs a reason or resolution notes (one is enough). */
export const resolveProblem = (f: ResolveForm) =>
  !f.reason.trim() && !f.resolutionNotes.trim() ? 'Give the reason or the resolution notes.' : undefined;

/** ResolveCentralExceptionRequest. */
export function resolveBody(e: Pick<CentralException, 'concurrencyStamp'>, f: ResolveForm) {
  return {
    concurrencyStamp: e.concurrencyStamp ?? '',
    reason: f.reason.trim() || null,
    resolutionNotes: f.resolutionNotes.trim() || null,
    evidenceReference: f.evidenceReference.trim() || null,
  };
}
export const resolvePath = (id: string) => `${EXC}/${encodeURIComponent(id)}/resolve`;
