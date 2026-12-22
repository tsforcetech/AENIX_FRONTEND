import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import type { Tone } from '@/shared/ui/Badge';
import { useOpsWrite, type Row } from '@/features/ops-shared/ops-ui';
import { available } from './charge-results';

/**
 * Billing workbench (OP011) — FE-INT-03-E. Source (backend 6b001de):
 *   backend/src/Aenix.Modules/Billing/Endpoints/BillingEndpoints.cs (group /api/v1/operations/billing)
 *   Billing/Application/BillingDtos.cs, BillingWorkbenchService.cs, BillableChargeLedgerService.cs; Domain/BillingModels.cs
 * Operational billable-charge ledger only: obligations → charges → reservations. Nothing here posts to
 * the general ledger or creates an invoice (FIN-001); invoices are created from a reserved preparation in
 * Accounts after accountant sign-off. Every success is 200; responses are whole records (API-ISS-008).
 */
export const BILL = '/api/v1/operations/billing';
export const BILL_PERM = (p: string) => `operations.billing.${p}`;
export const billKey = ['ops', 'billing'] as const;

export const useBillCan = () => {
  const { principal } = useSession();
  return (p: string) => hasPermission(principal, BILL_PERM(p));
};

export const withQuery = (path: string, q: Record<string, string | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v != null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `${path}?${s}` : path;
};

export { BILLING_DIRECTIONS as DIRECTIONS } from './charge-results';
/** Charge states (BillingModels.cs; selectable for preparation: the first three). */
export const ELIGIBILITY = [
  'Eligible',
  'PartiallyReserved',
  'PartiallyAllocated',
  'Reserved',
  'Allocated',
  'Superseded',
] as const;
export const SELECTABLE = ['Eligible', 'PartiallyReserved', 'PartiallyAllocated'];
/** Partial selection is refused for these pricing dimensions (BillingWorkbenchService.cs). */
export const WHOLE_ONLY = ['FixedMonthly', 'MinimumCharge', 'Package'];

/** BillableCharge (BillingModels.cs L47–L106), the fields the screens use. */
export interface Charge extends Row {
  id: string;
  chargeNumber: string;
  direction: string;
  chargeSourceModule: string;
  customerId: string | null;
  vendorId: string | null;
  warehouseId: string | null;
  contractId: string | null;
  jobId: string | null;
  chargeTypeCode: string | null;
  pricingDimension: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  eligibleQuantity: number;
  uomCode: string | null;
  unitRate: number;
  currencyCode: string;
  eligibleAmount: number;
  reservedQuantity: number;
  reservedAmount: number;
  allocatedQuantity: number;
  allocatedAmount: number;
  taxReadinessStatus: string | null;
  eligibilityState: string;
  reviewState?: string | null;
  availableQuantity?: number | string | null;
  availableAmount?: number | string | null;
  isHistoricallyUnresolved: boolean;
  concurrencyStamp: string;
  createdAtUtc: string;
}

export interface ChargePage {
  items: Charge[];
  totalCount: number;
  page: number;
  pageSize: number;
}

/** BillableChargeDetailDto (BillingDtos.cs L114–L119). */
export interface ChargeDetail {
  charge: Charge;
  sourceLinks: Row[];
  adjustments: Row[];
  reservations: Row[];
  allocations: Row[];
}

/** InvoicePreparationDetailDto (BillingDtos.cs L154–L159). */
export interface Preparation {
  session: Row & { id: string; concurrencyStamp: string; status: string; preparationFingerprint?: string };
  lines: Row[];
  reservations: Row[];
  warnings: string[];
  canReserve: boolean;
  /** BE-010: invoices that took (some of) the reserved charges. */
  linkedInvoices?: LinkedInvoice[] | null;
}

/** LinkedInvoiceSummaryDto (WORKBENCH-001 BE-010/052/053). */
export interface LinkedInvoice {
  invoiceDocumentId: string;
  invoiceNumber: string;
  invoiceType: string;
  invoiceStatus: string;
  allocatedAmount: number | string;
  currencyCode: string;
}

/** BillingPreparationSummaryDto / BillingPreparationsListResponse (BE-052). */
export interface PreparationSummary {
  session: Row & {
    id: string;
    preparationNumber: string;
    direction: string;
    customerId: string | null;
    vendorId: string | null;
    currencyCode: string;
    requestedBillingDate: string;
    operationalSubtotal: number | string;
    status: string;
    createdAtUtc: string;
  };
  reservationCount: number | string;
  linkedInvoices: LinkedInvoice[];
}
export interface PreparationList {
  items: PreparationSummary[];
  totalCount: number | string;
  page: number | string;
  pageSize: number | string;
}

/** BillingExceptionRecord (BE-052 assign / resolve). */
export interface BillingException extends Row {
  id: string;
  exceptionCode: string;
  reason: string;
  customerId: string | null;
  chargeId: string | null;
  responsibleUserId: string | null;
  status: string;
  resolutionNotes: string | null;
  createdAtUtc: string;
  concurrencyStamp: string;
}

/** BillingLedgerSummaryDto (BE-053). Cost and margin are null without profitability rights — not zero. */
export interface LedgerSummary {
  currencyCode: string;
  billableAmount: number | string;
  reservedAmount: number | string;
  draftInvoicedAmount: number | string;
  postedInvoicedAmount: number | string;
  remainingAmount: number | string;
  billingLedgerAvailable: boolean;
  chargeCount: number | string;
  estimatedCostAmount?: number | string | null;
  committedCostAmount?: number | string | null;
  verifiedCostAmount?: number | string | null;
  estimatedMargin?: number | string | null;
  actualMargin?: number | string | null;
}

/**
 * In-app address of a linked invoice, or undefined when there is no screen for that kind (e.g. an
 * external invoice). Sales and purchase invoices open in Accounts.
 */
export function linkedInvoiceHref(inv: Pick<LinkedInvoice, 'invoiceType'>): string | undefined {
  const t = inv.invoiceType.toLowerCase();
  if (t.includes('credit')) return undefined;
  if (t === 'salesinvoice' || t === 'sales invoice') return 'sales-invoices';
  if (t === 'purchaseinvoice' || t === 'purchase invoice') return 'purchase-invoices';
  return undefined;
}

/** Billing exception statuses the server can resolve (Open / Assigned). */
export const exceptionOpen = (status: string) => status !== 'Resolved' && status !== 'Closed';

/**
 * Unbilled (available) quantity and amount: the server's availableQuantity/availableAmount when sent
 * (handoff v1.7 §6.2 — preserve server values), else eligible − allocated − reserved (the server's rule).
 */
export const availableQty = (c: Charge) => available(c).quantity;
export const availableAmt = (c: Charge) => available(c).amount;

export const money = (v: unknown, cur?: unknown) =>
  v == null || v === ''
    ? '—'
    : `${cur ? `${String(cur)} ` : ''}${Number(v).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
export const num = (v: unknown) =>
  v == null || v === '' ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 4 });
export const words = (s: unknown) => String(s ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');

const TONES: Record<string, Tone> = {
  Eligible: 'success',
  PartiallyReserved: 'warning',
  Reserved: 'brand',
  PartiallyAllocated: 'warning',
  Allocated: 'neutral',
  Superseded: 'neutral',
  Active: 'success',
  Cancelled: 'neutral',
  Preview: 'info',
  Released: 'neutral',
  Open: 'danger',
  Resolved: 'success',
  Applied: 'success',
  Assigned: 'info',
  Prepared: 'warning',
  PendingFin001: 'warning',
  ProfileSnapshotOnly: 'info',
};
export const billTone = (s: unknown): Tone => TONES[String(s)] ?? 'neutral';

export function useBillGet<T>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [...billKey, path],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

export const useBillWrite = () => useOpsWrite(billKey);

/**
 * There is no list of preparations (API-ISS-014): each browser keeps the numbers of the ones its user
 * reserved or opened. Ids and numbers only — never tokens or amounts.
 */
const KEY = 'aenix.billing.preparations';
export interface RecentPrep {
  id: string;
  number: string;
  at: string;
}
export function readRecentPreps(): RecentPrep[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(list)
      ? list.filter((x): x is RecentPrep => !!x && typeof (x as RecentPrep).id === 'string')
      : [];
  } catch {
    return [];
  }
}
export function rememberPrep(id: string, number: unknown) {
  try {
    const next = [
      {
        id,
        number: typeof number === 'string' && number ? number : id.slice(0, 8),
        at: new Date().toISOString(),
      },
      ...readRecentPreps().filter((p) => p.id !== id),
    ].slice(0, 30);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: the list stays empty.
  }
}
