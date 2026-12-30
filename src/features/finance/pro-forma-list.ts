import { GAP_PATH, type Dec } from './gap-b-api';

/**
 * C3 pro-forma register (BACKEND-FE-DEC28-CONTRACT-001/R1–R3, AENIX main 38d52f3):
 *   GET /api/v1/accounts/pro-forma — finance.sales_invoice.view, Company + Customer scope.
 * Query: customerId, status (Draft | Issued | Converted | Cancelled), dateFrom/dateTo (yyyy-mm-dd, on the issue
 * date), search, sortBy, sortDir (asc | desc), page (1-based), pageSize (1..200). The server filters, sorts and
 * pages. Read only: no ledger, AR or VAT effect, and converting a pro-forma stays unavailable (FIN-001).
 */

export const PRO_FORMA_STATUSES = ['Draft', 'Issued', 'Converted', 'Cancelled'] as const;

/** Sort keys the endpoint accepts, with the label the screen shows. */
export const PRO_FORMA_SORTS = [
  { value: 'issueDate', label: 'Issue date' },
  { value: 'proFormaNumber', label: 'Number' },
  { value: 'validUntilDate', label: 'Valid until' },
  { value: 'status', label: 'Status' },
  { value: 'grossAmount', label: 'Total' },
  { value: 'customerName', label: 'Customer' },
] as const;

/** ProFormaListItemDto. */
export interface ProFormaListItem {
  id: string;
  proFormaNumber: string;
  issueDate: string;
  validUntilDate: string | null;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  billToCustomerId: string | null;
  status: string;
  currencyCode: string;
  subTotal: Dec;
  discountAmount: Dec;
  netAmount: Dec;
  estimatedTaxAmount: Dec;
  grossAmount: Dec;
  convertedSalesInvoiceId: string | null;
  sourceEvidenceRef: string | null;
  /** Singular source ids: set only when every line points at the same one; null = none or several. */
  salesOrderId: string | null;
  contractId: string | null;
  jobId: string | null;
  customerProjectId: string | null;
  notes: string | null;
  concurrencyStamp: string;
  createdByUserId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

/** ProFormaListResponse. */
export interface ProFormaListResponse {
  items: ProFormaListItem[];
  totalCount: number | string;
  page: number | string;
  pageSize: number | string;
}

export interface ProFormaFilter {
  customerId?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc' | '';
  page: number;
  pageSize: number;
}

/** GET path of the register for a filter; empty values are left out so the server defaults apply. */
export function proFormaListPath(f: ProFormaFilter): string {
  const p = new URLSearchParams();
  const put = (k: string, v: string | undefined) => {
    const t = v?.trim();
    if (t) p.set(k, t);
  };
  put('customerId', f.customerId);
  put('status', f.status);
  put('dateFrom', f.dateFrom);
  put('dateTo', f.dateTo);
  put('search', f.search);
  put('sortBy', f.sortBy);
  if (f.sortBy) put('sortDir', f.sortDir || 'desc');
  p.set('page', String(Math.max(1, Math.floor(f.page))));
  p.set('pageSize', String(Math.min(200, Math.max(1, Math.floor(f.pageSize)))));
  return `${GAP_PATH.proForma}?${p.toString()}`;
}

/** The dates check the list can make before asking: "to" must not be before "from". */
export const proFormaRangeProblem = (from: string, to: string) =>
  from && to && to < from ? 'The "to" date is before the "from" date.' : undefined;

/**
 * Source column text. A singular id is set only when all lines share it, so no id means "none or several" — the
 * detail page shows the line-level sources. Never claims a pro-forma is unlinked.
 */
export function proFormaSource(
  r: Pick<ProFormaListItem, 'salesOrderId' | 'contractId' | 'jobId' | 'customerProjectId'>,
): string {
  const kinds = [
    r.salesOrderId ? 'Sales order' : '',
    r.contractId ? 'Contract' : '',
    r.jobId ? 'Job' : '',
    r.customerProjectId ? 'Project' : '',
  ].filter(Boolean);
  return kinds.length ? kinds.join(' · ') : 'See detail';
}
