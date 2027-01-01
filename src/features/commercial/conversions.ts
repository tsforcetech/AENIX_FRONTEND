import { newIdempotencyKey } from '@/features/ops-shared/ops-ui';
import { COM } from './commercial-api';

/**
 * GAP-A conversions — request bodies for the three conversion endpoints published in AENIX
 * contracts/openapi (schemas CreateJobFromSalesOrderRequest, CreateJobFromContractRequest,
 * PrepareSalesOrderFromContractRequest). Every required key is sent; values the user does not choose are
 * null so the server applies its own defaults (owner = order/contract owner, quantities = remaining).
 * Server rules (JobService / SalesOrderService): the sales order must be Confirmed; the contract must be
 * Active and the effective service date inside its validity; at least one contract line with a positive
 * quantity. Permissions: operations.job.convert (+ operations.job.allocate for a sales order) and
 * commercial.sales_order.convert.
 */
export const JOBS_FROM_SALES_ORDER = '/api/v1/operations/jobs/from-sales-order';
export const JOBS_FROM_CONTRACT = '/api/v1/operations/jobs/from-contract';
export const SALES_ORDERS_FROM_CONTRACT = `${COM}/sales-orders/from-contract`;

/**
 * R3-OPS (backend 38d52f3, C7): both job conversions answer JobDto with `wasExistingConversion` — true when
 * the same idempotency key was already converted and the server returns that job instead of a new one.
 */
export const JOB_REPLAY_MESSAGE = 'This job was already created — opening it.';
export const jobReplayMessage = (r: { wasExistingConversion?: unknown } | null | undefined) =>
  r?.wasExistingConversion === true ? JOB_REPLAY_MESSAGE : undefined;

/**
 * DEC30-CHK (handoff FE-07): one idempotency key per intended conversion, kept until the server confirms
 * it. Closing and reopening the dialog after a lost answer, a timeout or a refusal resends the SAME key, so
 * the server replays the job it may already have created instead of making a second one. The key is
 * dropped only after success, or when the user explicitly starts a separate conversion after the server
 * reports the key was used with different details — never automatically. Memory only (not web storage).
 */
const pendingKeys = new Map<string, string>();
export const conversionScope = (kind: 'so-job' | 'contract-job' | 'contract-so', sourceId: string) =>
  `${kind}:${sourceId}`;
export function conversionKey(scope: string): string {
  let key = pendingKeys.get(scope);
  if (!key) {
    key = newIdempotencyKey();
    pendingKeys.set(scope, key);
  }
  return key;
}
/** The server created (or replayed) the record: the next conversion gets a new key. */
export function settleConversion(scope: string): void {
  pendingKeys.delete(scope);
}
/** The user chose to start a separate conversion: a new key, on request only. */
export function restartConversion(scope: string): string {
  pendingKeys.delete(scope);
  return conversionKey(scope);
}
export const START_SEPARATE_CONVERSION = 'Start a separate conversion';

/** Permission codes the server checks for each conversion (shape the UI only). */
export const PERM_JOB_CONVERT = 'operations.job.convert';
export const PERM_JOB_ALLOCATE = 'operations.job.allocate';

/** Extra keys for CreateJobFromSalesOrderRequest besides the fields the dialog shows. */
export function jobFromSalesOrderExtra(salesOrderId: string, idempotencyKey: string) {
  return {
    salesOrderId,
    ownerUserId: null,
    assignedEmployeeIds: null,
    idempotencyKey,
    // null: the server allocates the remaining quantity of every active line.
    lineAllocations: null,
  };
}

export interface ConvertLineInput {
  contractLineId: string;
  /** What the user typed; blank or 0 leaves the line out. */
  quantity: string;
}

/** Parses the per-line quantities: returns the selected lines or an error message. */
export function contractSelections(
  lines: ConvertLineInput[],
): { ok: true; lines: { contractLineId: string; orderedQuantity: number }[] } | { ok: false; error: string } {
  const out: { contractLineId: string; orderedQuantity: number }[] = [];
  for (const [i, l] of lines.entries()) {
    const t = l.quantity.trim();
    if (!t) continue;
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0) return { ok: false, error: `Line ${i + 1}: enter a valid quantity.` };
    if (n === 0) continue;
    out.push({ contractLineId: l.contractLineId, orderedQuantity: n });
  }
  if (!out.length) return { ok: false, error: 'Enter a quantity for at least one service.' };
  return { ok: true, lines: out };
}

/** The effective service date to suggest: today, kept inside the contract's validity. */
export function defaultServiceDate(today: string, from: string, to: string) {
  return today < from ? from : today > to ? to : today;
}

export interface ContractConvertInput {
  contractId: string;
  number: string;
  date: string;
  effectiveServiceDate: string;
  idempotencyKey: string;
  lines: { contractLineId: string; orderedQuantity: number }[];
}

/** CreateJobFromContractRequest. */
export function jobFromContractBody(i: ContractConvertInput) {
  return {
    contractId: i.contractId,
    jobNumber: i.number,
    jobDate: i.date || null,
    effectiveServiceDate: i.effectiveServiceDate || null,
    projectId: null,
    ownerUserId: null,
    assignedEmployeeIds: null,
    plannedStartUtc: null,
    plannedCompletionUtc: null,
    priority: null,
    customerReference: null,
    remarks: null,
    idempotencyKey: i.idempotencyKey,
    lines: i.lines.map((l) => ({
      contractLineId: l.contractLineId,
      orderedQuantity: l.orderedQuantity,
      executionMethodCode: null,
      serviceOwnerUserId: null,
      scheduledStartUtc: null,
      scheduledEndUtc: null,
      transportMode: null,
      pickupLocation: null,
      deliveryLocation: null,
      warehouseId: null,
      remarks: null,
    })),
  };
}

/** PrepareSalesOrderFromContractRequest. */
export function salesOrderFromContractBody(i: ContractConvertInput) {
  return {
    contractId: i.contractId,
    orderNumber: i.number,
    orderDate: i.date || null,
    effectiveServiceDate: i.effectiveServiceDate || null,
    projectId: null,
    customerPoRef: null,
    customerExternalRef: null,
    originLocation: null,
    destinationLocation: null,
    notes: null,
    idempotencyKey: i.idempotencyKey,
    lines: i.lines.map((l) => ({
      contractLineId: l.contractLineId,
      orderedQuantity: l.orderedQuantity,
      expectedServiceDate: i.effectiveServiceDate || null,
      transportMode: null,
      remarks: null,
    })),
  };
}
