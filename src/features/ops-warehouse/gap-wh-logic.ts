/**
 * GAP-C warehouse helpers (contract openapi-v1.json, AENIX main):
 *   CustomerGrnOutput        — GET /operations/warehouse/customer-outputs/{outputId}
 *   CustomerDeliveryOutput   — GET /operations/warehouse/delivery-outputs/{outputId}
 *   VendorSafeReleaseOrderDto — GET /operations/warehouse/release-orders/{releaseId}/vendor-view
 *   ReconstructOccupancyRequest / OccupancyReconstructionResultDto — POST /operations/warehouse/occupancy/reconstruct
 * Shapes follow the contract schemas named on each type. Nothing here calculates usage or money.
 */

/** CustomerGrnOutput. */
export interface CustomerGrnOutput {
  id: string;
  customerGrnNumber?: string;
  outputVersion?: number | string;
  grnId?: string;
  grnVersion?: number | string;
  customerId?: string;
  warehouseId?: string;
  payloadSnapshotJson?: string;
  verificationEventIdsJson?: string;
  movementIdsJson?: string;
  pdfRenderingStatus?: string;
  generatedByUserId?: string;
  generatedAtUtc?: string;
}

/** CustomerDeliveryOutput. */
export interface CustomerDeliveryOutput {
  id: string;
  deliveryConfirmationNumber?: string;
  outputVersion?: number | string;
  outboundRequestId?: string;
  dispatchId?: string;
  podId?: string;
  customerId?: string;
  warehouseId?: string;
  payloadSnapshotJson?: string;
  pdfRenderingStatus?: string;
  generatedByUserId?: string;
  generatedAtUtc?: string;
}

export type OutputKind = 'customer-grn' | 'delivery';

/** GET path of a saved output; the id comes from the generate response (POST …/customer-output). */
export const outputPath = (kind: OutputKind, id: string) =>
  `/api/v1/operations/warehouse/${kind === 'customer-grn' ? 'customer-outputs' : 'delivery-outputs'}/${encodeURIComponent(id)}`;

/**
 * C4 stored output history (CONTRACT-001/R1–R3, AENIX main 38d52f3):
 *   GET /operations/warehouse/grns/{grnId}/customer-outputs → CustomerGrnOutputSummaryDto[]
 *     (operations.warehouse.customer_grn_output)
 *   GET /operations/warehouse/pods/{podId}/customer-outputs → CustomerDeliveryOutputSummaryDto[]
 *     (operations.warehouse.delivery_output)
 * Listing never generates, enqueues or changes anything. The stored artifact is JSON (`contentType`); the screen
 * never offers a PDF download from these rows.
 */
export interface OutputSummary {
  id: string;
  grnId?: string;
  podId?: string;
  outboundRequestId?: string;
  dispatchId?: string;
  documentNumber: string;
  documentType: string;
  fileName: string;
  contentType: string;
  outputVersion: number | string;
  /** GRN outputs only. */
  grnVersion?: number | string;
  customerId: string;
  warehouseId: string;
  pdfRenderingStatus: string;
  generatedByUserId: string;
  generatedAtUtc: string;
  retrievalPath: string;
}

/** GET path of the output history of one GRN or POD. */
export const outputsListPath = (kind: OutputKind, sourceId: string) =>
  `/api/v1/operations/warehouse/${kind === 'customer-grn' ? 'grns' : 'pods'}/${encodeURIComponent(sourceId)}/customer-outputs`;

/**
 * Where to reopen a saved output. The server's `retrievalPath` is used when it is the read-back route of this
 * kind for this id; anything else (another host, another route) falls back to the known route by id.
 */
export function outputReadPath(kind: OutputKind, id: string, retrievalPath?: unknown): string {
  const known = outputPath(kind, id);
  if (typeof retrievalPath !== 'string') return known;
  const base = `/api/v1/operations/warehouse/${kind === 'customer-grn' ? 'customer-outputs' : 'delivery-outputs'}/`;
  if (!retrievalPath.startsWith(base)) return known;
  const tail = retrievalPath.slice(base.length);
  return /^[0-9A-Za-z-]+$/.test(tail) && tail.toLowerCase() === id.toLowerCase() ? retrievalPath : known;
}

/** Count of ids in a JSON array column (verificationEventIdsJson, movementIdsJson); unreadable → null. */
export function jsonListCount(json: unknown): number | null {
  if (typeof json !== 'string' || !json.trim()) return 0;
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.length : null;
  } catch {
    return null;
  }
}

/**
 * Top-level fields of the frozen payload snapshot, as label/value pairs for display. Nested objects and
 * arrays are summarised (never re-calculated); an unreadable snapshot returns null so the screen says so.
 */
export function snapshotEntries(json: unknown): { label: string; value: string }[] | null {
  if (typeof json !== 'string' || !json.trim()) return [];
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  return Object.entries(v as Record<string, unknown>).map(([k, x]) => ({
    label: k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()),
    value:
      x == null || x === ''
        ? '—'
        : Array.isArray(x)
          ? `${x.length} item${x.length === 1 ? '' : 's'}`
          : typeof x === 'object'
            ? `${Object.keys(x).length} field${Object.keys(x).length === 1 ? '' : 's'}`
            : String(x),
  }));
}

/** VendorSafeReleaseLineDto. */
export interface VendorSafeReleaseLine {
  lineNumber: number | string;
  customerSku: string;
  batchLot: string | null;
  expiryDate: string | null;
  serialNumber: string | null;
  warehouseLocationId: string | null;
  approvedReleaseQuantity: number | string;
  baseUomCode: string;
  requiredEvidence: string | null;
}

/** VendorSafeReleaseOrderDto — what a warehouse vendor is allowed to see (no prices, no customer terms). */
export interface VendorSafeReleaseOrder {
  releaseOrderId: string;
  releaseNumber: string;
  customerId: string;
  warehouseId: string;
  operatorVendorId: string | null;
  deliveryDestination: string | null;
  recipientName: string | null;
  deliveryInstructions: string | null;
  plannedReleaseDateUtc: string | null;
  status: string;
  lines: VendorSafeReleaseLine[];
}

/** GET path of the vendor view; vendorId (optional query) narrows it to that vendor. */
export function vendorViewPath(releaseId: string, vendorId?: string | null) {
  const base = `/api/v1/operations/warehouse/release-orders/${encodeURIComponent(releaseId)}/vendor-view`;
  return vendorId ? `${base}?vendorId=${encodeURIComponent(vendorId)}` : base;
}

/** Contract default of ReconstructOccupancyRequest.measurementDimension. */
export const DEFAULT_DIMENSION = 'ActualPalletPosition';

export interface ReconstructForm {
  warehouseId: string;
  customerId: string;
  fromDate: string;
  toDate: string;
  measurementDimension: string;
  /** false (contract default) = preview only; true = also save the daily snapshots. */
  persistSnapshots: boolean;
}

/** Problems that stop a reconstruction being sent; empty = ready. */
export function reconstructProblems(f: ReconstructForm): string[] {
  const out: string[] = [];
  if (!f.warehouseId) out.push('Choose a warehouse.');
  if (!f.fromDate || !f.toDate) out.push('Enter the period.');
  else if (f.toDate < f.fromDate) out.push('The period ends before it starts.');
  return out;
}

/** ReconstructOccupancyRequest body. Unknown optional ids are sent as null, never guessed. */
export function reconstructBody(f: ReconstructForm) {
  return {
    warehouseId: f.warehouseId,
    customerId: f.customerId || null,
    fromDate: f.fromDate,
    toDate: f.toDate,
    measurementDimension: f.measurementDimension || DEFAULT_DIMENSION,
    measurementRuleVersionId: null,
    persistSnapshots: f.persistSnapshots,
    customerProjectId: null,
    vendorId: null,
  };
}

/** DailyOccupancyPointDto (fields the screen shows). */
export interface DailyOccupancyPoint {
  businessDate: string;
  customerId: string;
  measurementDimension: string;
  uomCode: string;
  openingPhysical: number | string;
  increase: number | string;
  decrease: number | string;
  closingPhysical: number | string;
  billableUsage: number | string;
  heldUsage: number | string;
  damagedUsage: number | string;
  sourceMovementIds: string[];
}

/** OccupancyReconstructionResultDto. */
export interface OccupancyReconstruction {
  warehouseId: string;
  customerId: string | null;
  fromDate: string;
  toDate: string;
  measurementDimension: string;
  measurementRuleVersionId: string | null;
  dailyPoints: DailyOccupancyPoint[];
  segments: Record<string, unknown>[];
  limitations: string[];
}
