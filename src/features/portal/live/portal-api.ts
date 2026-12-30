import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { api, apiDownload } from '@/shared/api/http';
import { isProblemDetailsError } from '@/shared/api/problem-details';
import { useSession } from '@/shared/auth/session';
import type { Row, WriteVars } from '@/features/ops-shared/ops-ui';
import {
  bytesToBase64,
  contentTypeFor,
  partyHeaders,
  partyKey,
  safeFileName,
  type PartySelection,
} from './portal-logic';

/**
 * Live customer/vendor portal transport (FE-INT-07-E) over /api/v1/portal (PortalEndpoints.cs,
 * contract 1.0.0-p12-002). Party scope comes from the server: GET /portal/me returns the caller's
 * memberships and the active one; nothing here ever sends a party id the server did not return.
 * Every portal query is cached under ['portal', <user>:<party>] and the cache is dropped on a
 * party switch; sign-out already clears every query.
 */
export const PORTAL = '/api/v1/portal';
export type Num = number | string;

// ---------------------------------------------------------------- DTOs (PortalDtosAndInterfaces.cs)
export interface Paged<T> {
  items: T[];
  totalCount: Num;
  page: Num;
  pageSize: Num;
}

export interface PortalMembership {
  id: string;
  userId: string;
  userEmail: string;
  userFullName: string;
  companyId: string;
  partyType: string;
  partyId: string;
  partyCode: string;
  partyName: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
  isPrimary: boolean;
  effectiveFromUtc: string;
  effectiveToUtc: string | null;
  createdAtUtc: string;
  revokedAtUtc: string | null;
  revokeReason: string | null;
}

export interface PortalMe {
  userId: string;
  email: string;
  fullName: string;
  userCategory: string;
  isExternal: boolean;
  activeMembership: PortalMembership | null;
  memberships: PortalMembership[];
  permissions: string[];
}

export interface PortalSubmission {
  id: string;
  partyType: string;
  partyId: string;
  submissionType: string;
  sourceEntityType: string;
  sourceEntityId: string;
  sourceVersion: Num;
  status: string;
  submittedAtUtc: string;
}

export interface SharedDocument {
  id: string;
  sourceEntityType: string;
  sourceEntityId: string;
  documentId: string;
  documentVersion: Num;
  partyType: string;
  partyId: string;
  audience: string;
  title: string;
  category: string;
  fileName: string;
  contentType: string;
  sizeBytes: Num;
  sharingState: string;
  sharedAtUtc: string;
  expiresAtUtc: string | null;
  downloadCount: Num;
}

export interface Thread {
  id: string;
  resourceType: string;
  resourceId: string;
  partyType: string;
  partyId: string;
  subject: string;
  status: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ThreadMessage {
  id: string;
  threadId: string;
  senderUserId: string;
  senderType: string;
  visibility: string;
  body: string;
  attachmentDocumentId: string | null;
  isReadByParty: boolean;
  isReadByInternal: boolean;
  createdAtUtc: string;
}

/** GET /collaboration/threads/{id} returns `new { thread, messages }` (source; schema undeclared). */
export interface ThreadDetail {
  thread: Thread;
  messages: ThreadMessage[];
}

export interface PortalNotification {
  id: string;
  partyType: string;
  partyId: string;
  eventType: string;
  resourceType: string;
  resourceId: string;
  title: string;
  summary: string;
  isRead: boolean;
  readAtUtc: string | null;
  createdAtUtc: string;
}

export interface CustomerDashboard {
  customerId: string;
  customerName: string;
  activeQuotationsCount: Num;
  pendingCustomerActionsCount: Num;
  activeContractsCount: Num;
  activeProjectsCount: Num;
  serviceOrdersCount: Num;
  jobsInProgressCount: Num;
  completedJobsCount: Num;
  openExceptionsCount: Num;
  totalPhysicalStockUnits: Num;
  totalAvailableStockUnits: Num;
  outstandingInvoicesCount: Num;
  outstandingBalanceAed: Num;
  unreadNotificationsCount: Num;
}

export interface Enquiry {
  id: string;
  enquiryNumber: string;
  status: string;
  subject: string | null;
  description: string | null;
  requestedServiceDate: string | null;
  serviceLocation: string | null;
  createdAtUtc: string;
}

export interface QuotationLine {
  id: string;
  lineNumber: Num;
  description: string;
  quantity: Num;
  uomCode: string;
  unitSellingPrice: Num;
  lineNetAmount: Num;
  lineTaxAmount: Num;
  lineGrossAmount: Num;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  currentRevisionNumber: Num;
  status: string;
  currencyCode: string;
  netAmount: Num;
  taxAmount: Num;
  grossAmount: Num;
  validUntilDate: string | null;
  customerTerms: string | null;
  createdAtUtc: string;
  lines: QuotationLine[];
}

export interface Contract {
  id: string;
  contractNumber: string;
  currentVersionNumber: Num;
  status: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  currencyCode: string;
  commercialTerms: string | null;
  createdAtUtc: string;
}

export interface Project {
  id: string;
  projectCode: string;
  projectName: string;
  status: string;
  startDate: string | null;
  targetEndDate: string | null;
}

export interface ServiceOrder {
  id: string;
  orderNumber: string;
  status: string;
  orderDate: string;
  requestedDeliveryDate: string | null;
  currencyCode: string;
  totalAmount: Num;
}

export interface CustomerJob {
  id: string;
  jobNumber: string;
  salesOrderId: string | null;
  customerSafeStatus: string;
  scheduledDate: string | null;
  completedDate: string | null;
  serviceSummary: string | null;
  createdAtUtc: string;
}

export interface StockItem {
  warehouseId: string;
  warehouseName: string;
  skuCode: string;
  description: string;
  uomCode: string;
  lotNumber: string | null;
  physicalQuantity: Num;
  reservedQuantity: Num;
  heldQuantity: Num;
  availableQuantity: Num;
}

export interface CustomerInvoice {
  id: string;
  invoiceNumber: string;
  documentType: string;
  invoiceDate: string;
  dueDate: string | null;
  currencyCode: string;
  netAmount: Num;
  taxAmount: Num;
  grossAmount: Num;
  remainingAmount: Num;
  remainingAedCarryingAmount: Num;
  financialState: string;
}

export interface StatementLine {
  accountingDate: string;
  documentType: string;
  documentNumber: string;
  currencyCode: string;
  debitAmount: Num;
  creditAmount: Num;
  runningBalance: Num;
}

export interface Statement {
  fromDate: string;
  toDate: string;
  currencyCode: string;
  openingBalance: Num;
  closingBalance: Num;
  lines: StatementLine[];
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  receiptDate: string;
  currencyCode: string;
  amount: Num;
  status: string;
}

export interface VendorDashboard {
  vendorId: string;
  vendorName: string;
  pendingPurchaseOrdersCount: Num;
  activeAssignmentsCount: Num;
  completedJobsCount: Num;
  submittedInvoicesCount: Num;
  openExceptionsCount: Num;
  outstandingPayableAed: Num;
  unreadNotificationsCount: Num;
}

export interface PoLine {
  id: string;
  lineNumber: Num;
  description: string;
  quantity: Num;
  uomCode: string;
  unitCost: Num;
  lineNetAmount: Num;
}

export interface VendorPo {
  id: string;
  poNumber: string;
  versionNumber: Num;
  status: string;
  orderDate: string;
  expectedDeliveryDate: string | null;
  currencyCode: string;
  netAmount: Num;
  taxAmount: Num;
  grossAmount: Num;
  vendorTerms: string | null;
  lines: PoLine[];
}

export interface VendorJob {
  id: string;
  jobNumber: string;
  purchaseOrderId: string | null;
  vendorSafeStatus: string;
  scheduledDate: string | null;
  serviceScopeSummary: string | null;
  /** Set only when the job has one active warehouse; null for multi-warehouse jobs (R1). */
  warehouseId?: string | null;
  warehouseName?: string | null;
}

/** VendorAuthorizedWarehouseDto — GET /portal/vendor/warehouse/authorized-warehouses (R2/R3). */
export interface VendorAuthorizedWarehouse {
  id: string;
  code: string;
  name: string;
  /** WarehouseOperator | ReleaseOrderOperator | GrnOperator | AssignedJob. */
  sourceRelation: string;
  /** true: authorised only through an assigned job, so a job must be chosen for a GRN upload. */
  requiresJobId: boolean;
}

export interface ReleaseOrder {
  id: string;
  releaseNumber: string;
  warehouseName: string;
  status: string;
  expectedDispatchDate: string | null;
  /** Added by CONTRACT-001; null on legacy rows. */
  warehouseId?: string | null;
}

export interface VendorPayment {
  id: string;
  paymentNumber: string;
  paymentDate: string;
  currencyCode: string;
  amount: Num;
  status: string;
}

// ---------------------------------------------------------------- permissions (V000033 seed)
export const PP = {
  documentsView: 'portal.documents.view',
  documentsUpload: 'portal.documents.upload',
  documentsDownload: 'portal.documents.download',
  messagesView: 'portal.collaboration.view',
  messagesPost: 'portal.collaboration.post',
  notifications: 'portal.notifications.view',
  c: {
    dashboard: 'portal.customer.dashboard.view',
    enquiryView: 'portal.customer.enquiry.view',
    enquiryCreate: 'portal.customer.enquiry.create',
    quotationView: 'portal.customer.quotation.view',
    quotationRespond: 'portal.customer.quotation.respond',
    contract: 'portal.customer.contract.view',
    project: 'portal.customer.project.view',
    serviceOrder: 'portal.customer.service_order.view',
    job: 'portal.customer.job.view',
    warehouseView: 'portal.customer.warehouse.view',
    warehouseRequest: 'portal.customer.warehouse.request',
    invoice: 'portal.customer.invoice.view',
    /** Statement, receipts AND payment evidence (PortalEndpoints.cs L199–L216). */
    statement: 'portal.customer.statement.view',
    exception: 'portal.customer.exception.submit',
  },
  v: {
    dashboard: 'portal.vendor.dashboard.view',
    poView: 'portal.vendor.po.view',
    poAcknowledge: 'portal.vendor.po.acknowledge',
    job: 'portal.vendor.job.view',
    completion: 'portal.vendor.completion.submit',
    warehouse: 'portal.vendor.warehouse.view',
    grn: 'portal.vendor.grn.upload',
    pod: 'portal.vendor.pod.upload',
    invoice: 'portal.vendor.invoice.submit',
    payment: 'portal.vendor.payment.view',
    statement: 'portal.vendor.statement.view',
    exception: 'portal.vendor.exception.submit',
  },
} as const;

// ---------------------------------------------------------------- party selection (memory only)
let selection: PartySelection | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
function setSelection(s: PartySelection | null) {
  selection = s;
  listeners.forEach((l) => l());
}
/** Test seam / sign-out: forget the chosen party. Never persisted (no web storage). */
export function resetPartySelection() {
  setSelection(null);
}

function usePartySelection(): PartySelection | null {
  return useSyncExternalStore(
    subscribe,
    () => selection,
    () => null,
  );
}

/** Who is signed in, which party they act for, and the headers that bind that party. */
export function usePortalContext() {
  const { principal } = useSession();
  const userId = principal?.userId;
  const sel = usePartySelection();
  const key = partyKey(userId, sel);
  const qc = useQueryClient();
  // The membership list is only known after /me; it is read from the cache of the primary context.
  const primaryMe = qc.getQueryData<PortalMe>(['portal', partyKey(userId, null), 'me']);
  const headers = partyHeaders(sel, userId, primaryMe?.memberships);
  return { userId, key, headers, selection: sel };
}

/** GET /api/v1/portal/me — memberships, active party and the active membership's permissions. */
export function usePortalMe() {
  const { key, headers, userId } = usePortalContext();
  return useQuery({
    queryKey: ['portal', key, 'me'],
    enabled: !!userId,
    retry: false,
    staleTime: 60_000,
    queryFn: ({ signal }) => api.get<PortalMe>(`${PORTAL}/me`, { signal, headers }),
  });
}

/** Switch to another of the caller's own memberships and drop every cached portal response. */
export function useSwitchParty() {
  const qc = useQueryClient();
  const { userId } = usePortalContext();
  return (m: Pick<PortalMembership, 'partyType' | 'partyId'> | null) => {
    if (!userId) return;
    // Keep only the primary /me (the membership list); everything party-scoped is refetched.
    const primary = ['portal', partyKey(userId, null), 'me'];
    qc.removeQueries({
      queryKey: ['portal'],
      predicate: (q) => JSON.stringify(q.queryKey) !== JSON.stringify(primary),
    });
    setSelection(m ? { userId, partyType: m.partyType, partyId: m.partyId } : null);
  };
}

/** Permission check against the ACTIVE membership's permissions (/portal/me), deny by default. */
export function usePortalCan() {
  const me = usePortalMe();
  const perms = new Set((me.data?.permissions ?? []).map((p) => p.toLowerCase()));
  return (code: string) => perms.has(code.toLowerCase());
}

export const isForbidden = (e: unknown) => isProblemDetailsError(e) && e.status === 403;

/** GET a portal resource in the current party's cache partition. */
export function usePortalGet<T>(path: string, enabled = true) {
  const { key, headers, userId } = usePortalContext();
  const q = useQuery({
    queryKey: ['portal', key, path],
    enabled: enabled && !!userId,
    retry: false,
    queryFn: ({ signal }) => api.get<T>(path, { signal, headers }),
  });
  // A 403 shows nothing: rows from an earlier successful answer are never exposed after a denial.
  if (isForbidden(q.error)) return { ...q, data: undefined };
  return q;
}

/** Any portal write, with the party headers; reloads the party's data afterwards. */
export function usePortalWrite() {
  const { key, headers } = usePortalContext();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: WriteVars) =>
      v.method === 'put'
        ? api.put<Row>(v.path, v.body, { headers })
        : api.post<Row>(v.path, v.body, { headers }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['portal', key] }),
  });
}

/** Read a chosen file as base64 for the JSON upload contract (UploadPortalDocumentRequest). */
export async function readFileBase64(file: File): Promise<string> {
  return bytesToBase64(new Uint8Array(await file.arrayBuffer()));
}

/** POST /portal/documents/upload — returns the shared document (its id is the attachment id). */
export function usePortalUpload() {
  const { key, headers } = usePortalContext();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      file: File;
      sourceEntityType: string;
      sourceEntityId: string;
      title: string;
      category: string;
    }) =>
      api.post<SharedDocument>(
        `${PORTAL}/documents/upload`,
        {
          sourceEntityType: v.sourceEntityType,
          sourceEntityId: v.sourceEntityId,
          title: v.title,
          category: v.category,
          fileName: safeFileName(v.file.name, 'upload'),
          contentType: contentTypeFor(v.file),
          base64Content: await readFileBase64(v.file),
        },
        { headers },
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: ['portal', key] }),
  });
}

/** Save a blob under a sanitised name; the object URL is revoked right after the click. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/** Download a file through the API with the party headers (blob with the server's content type). */
export function usePortalDownload() {
  const { headers } = usePortalContext();
  return useMutation({
    mutationFn: async (v: { path: string; query?: Record<string, string>; fallbackName: string }) => {
      const f = await apiDownload(v.path, { headers, query: v.query });
      saveBlob(
        f.blob.type ? f.blob : new Blob([f.blob], { type: f.contentType }),
        safeFileName(f.fileName, v.fallbackName),
      );
      return f;
    },
  });
}

/** Query string for list endpoints (page, pageSize, filters); empty values are dropped. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}
