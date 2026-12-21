import type { Row } from '@/features/ops-shared/ops-ui';
import { FIN } from './finance-api';

/**
 * Financial documents (FE-INT-05-C): sales invoices, purchase invoices, customer receipts, vendor payments,
 * journal vouchers — create, edit, submit, approve, cancel and posting preview. Source (backend 6b001de):
 * FinanceEndpoints.cs (FE:243-364, 613-717), CustomerSettlementEndpoints.cs (CSE:58-150),
 * VendorSettlementEndpoints.cs (VSE:74-166), GeneralLedgerEndpoints.cs (GLE:239-333); services SIS, PIS, RCS, VPS, JVS.
 * `/post` and `/reverse` are never called: approve does not touch the ledger, posting is FIN-001 (API-ISS-017 item 13).
 */
export type DocKind =
  'sales-invoices' | 'purchase-invoices' | 'receipts' | 'vendor-payments' | 'journal-vouchers';

/** FinancialDocument (FM:176-279), the fields the screens use. */
export interface FinDoc extends Row {
  id: string;
  documentType: string;
  draftReference: string;
  internalDocumentNumber?: string | null;
  customerId?: string | null;
  vendorId?: string | null;
  supplierExternalInvoiceRef?: string | null;
  supplierInvoiceDate?: string | null;
  receivedDate?: string | null;
  accountingDate: string;
  taxDate?: string | null;
  dateOfSupply?: string | null;
  dueDate?: string | null;
  transactionCurrencyCode: string;
  documentStatus: string;
  approvalStatus: string;
  postingStatus: string;
  settlementStatus?: string | null;
  matchingStatus?: string | null;
  taxStatus?: string | null;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  grossAmountAed: number;
  isTaxInclusive?: boolean;
  isReverseCharge?: boolean;
  isNonPoDirectExpense?: boolean;
  directExpenseReason?: string | null;
  originalEvidenceFileName?: string | null;
  contractId?: string | null;
  salesOrderId?: string | null;
  jobId?: string | null;
  varianceAmount?: number;
  concurrencyStamp: string;
  createdAtUtc: string;
}

/** FinancialDocumentLine (FM:281-348). */
export interface FinLine extends Row {
  id: string;
  lineNumber: number;
  classification?: string | null;
  serviceId?: string | null;
  description: string;
  quantity: number;
  uomCode: string;
  unitRate: number;
  discountAmount: number;
  netAmount: number;
  vatTypeId?: string | null;
  vatRateId?: string | null;
  taxClassification?: string | null;
  taxRatePercentage?: number;
  taxAmount: number;
  grossAmount: number;
  costCentreId?: string | null;
  glAccountId?: string | null;
  debitAmount?: number | null;
  creditAmount?: number | null;
  debitAed?: number | null;
  creditAed?: number | null;
  currencyCode?: string | null;
  fxRate?: number | null;
  priorTaxEventId?: string | null;
  originalDocumentLineId?: string | null;
  externalSupplierLineRef?: string | null;
  recoverabilityPercentage?: number;
}

export interface FundingLine extends Row {
  id: string;
  lineNumber: number;
  paymentMethodId: string;
  paymentMethodCode?: string;
  companyBankAccountId: string;
  currencyCode?: string;
  originalAmount: number;
  valueDate: string;
  paymentReference?: string | null;
  vendorBankAccountId?: string | null;
}

export interface Approval {
  id: string;
  approvalStage: string;
  action: string;
  reason?: string | null;
  createdAtUtc: string;
}

/** Normalised detail: PI uses `header`, the others `document` (API-ISS-017 item 13). */
export interface DocDetail {
  document: FinDoc;
  lines: FinLine[];
  fundingLines: FundingLine[];
  allocations: { targetOpenItemId?: string; targetApOpenItemId?: string; allocatedAmount?: number }[];
  approvals: Approval[];
  permittedActions?: string[];
}

export function normalise(raw: Record<string, unknown>): DocDetail {
  const document = (raw.document ?? raw.header) as FinDoc;
  return {
    document,
    lines: (raw.lines as FinLine[] | undefined) ?? [],
    fundingLines: (raw.fundingLines as FundingLine[] | undefined) ?? [],
    allocations: (raw.allocations as DocDetail['allocations'] | undefined) ?? [],
    approvals: (raw.approvals as Approval[] | undefined) ?? [],
    permittedActions: raw.permittedActions as string[] | undefined,
  };
}

/** Posting preview, union of the four preview DTOs (FD:225-245, CSD:126-142, VSD:148-164, GLD:197-204). */
export interface Preview {
  isReadyToPost?: boolean;
  isBalanced?: boolean;
  totalDebitAed?: number;
  totalCreditAed?: number;
  proposedJournalLines?: {
    lineNumber?: number;
    accountCode?: string;
    accountName?: string;
    glAccountId: string;
    accountRole?: string;
    debitAed: number;
    creditAed: number;
  }[];
  proposedLines?: { glAccountId: string; accountRole?: string; debitAed: number; creditAed: number }[];
  warnings?: string[];
  blockers?: string[];
}

export interface KindSpec {
  kind: DocKind;
  title: string;
  one: string;
  path: string;
  party: 'customer' | 'vendor' | null;
  perm: {
    view: string;
    create: string;
    edit: string;
    submit: string;
    approve: string;
    cancel: string;
  };
  /** Statuses an action may start from (SIS/PIS/RCS/VPS/JVS; spec C §6). */
  from: { edit: string[]; submit: string[]; approve: string[]; cancel: string[] };
  cancelReason: boolean;
  /** Creator cannot approve their own document (VPS:720-724, JVS:280-283). */
  sod: boolean;
}

const OPEN = ['Draft', 'Submitted', 'UnderReview', 'Approved', 'Rejected'];

export const KINDS: Record<DocKind, KindSpec> = {
  'sales-invoices': {
    kind: 'sales-invoices',
    title: 'Sales invoices',
    one: 'Sales invoice',
    path: `${FIN}/sales-invoices`,
    party: 'customer',
    perm: {
      view: 'finance.sales_invoice.view',
      create: 'finance.sales_invoice.direct',
      edit: 'finance.sales_invoice.prepare',
      submit: 'finance.sales_invoice.submit',
      approve: 'finance.sales_invoice.approve',
      cancel: 'finance.sales_invoice.cancel',
    },
    from: {
      edit: OPEN,
      submit: ['Draft', 'Rejected'],
      approve: ['Draft', 'Submitted', 'UnderReview'],
      cancel: OPEN,
    },
    cancelReason: true,
    sod: false,
  },
  'purchase-invoices': {
    kind: 'purchase-invoices',
    title: 'Purchase invoices',
    one: 'Purchase invoice',
    path: `${FIN}/purchase-invoices`,
    party: 'vendor',
    perm: {
      view: 'finance.invoice.view',
      create: 'finance.invoice.intake',
      edit: 'finance.invoice.edit',
      submit: 'finance.invoice.submit',
      approve: 'finance.invoice.approve',
      cancel: 'finance.invoice.cancel',
    },
    from: {
      edit: OPEN,
      submit: ['Draft', 'Rejected'],
      approve: ['Draft', 'Submitted', 'UnderReview'],
      cancel: OPEN,
    },
    cancelReason: true,
    sod: false,
  },
  receipts: {
    kind: 'receipts',
    title: 'Customer receipts',
    one: 'Receipt',
    path: `${FIN}/receipts`,
    party: 'customer',
    perm: {
      view: 'finance.receipt.view',
      create: 'finance.receipt.prepare',
      edit: 'finance.receipt.prepare',
      submit: 'finance.receipt.submit',
      approve: 'finance.receipt.approve',
      cancel: 'finance.receipt.cancel',
    },
    from: { edit: OPEN, submit: ['Draft', 'Rejected'], approve: ['Draft', 'Submitted'], cancel: OPEN },
    cancelReason: false,
    sod: false,
  },
  'vendor-payments': {
    kind: 'vendor-payments',
    title: 'Vendor payments',
    one: 'Vendor payment',
    path: `${FIN}/vendor-payments`,
    party: 'vendor',
    perm: {
      view: 'finance.vendor_payment.view',
      create: 'finance.vendor_payment.prepare',
      edit: 'finance.vendor_payment.prepare',
      submit: 'finance.vendor_payment.submit',
      approve: 'finance.vendor_payment.approve',
      cancel: 'finance.vendor_payment.cancel',
    },
    from: { edit: ['Draft'], submit: ['Draft'], approve: ['Submitted'], cancel: ['Draft', 'Submitted'] },
    cancelReason: false,
    sod: true,
  },
  'journal-vouchers': {
    kind: 'journal-vouchers',
    title: 'Journal vouchers',
    one: 'Journal voucher',
    path: `${FIN}/journal-vouchers`,
    party: null,
    perm: {
      view: 'finance.journal_voucher.view',
      create: 'finance.journal_voucher.prepare',
      edit: 'finance.journal_voucher.prepare',
      submit: 'finance.journal_voucher.prepare',
      approve: 'finance.journal_voucher.approve',
      cancel: 'finance.journal_voucher.prepare',
    },
    from: {
      edit: ['Draft', 'Submitted', 'Approved'],
      submit: ['Draft'],
      approve: ['Submitted'],
      cancel: ['Draft', 'Submitted', 'Approved'],
    },
    cancelReason: false,
    sod: true,
  },
};

export const isKind = (k: unknown): k is DocKind => typeof k === 'string' && k in KINDS;

export const docNo = (d: FinDoc) => d.internalDocumentNumber || d.draftReference;

/**
 * Server documents for a finance document (FE-INT-07-F, DocumentSourceResolver.cs). Invoices resolve by the
 * document id; a journal voucher prints its posted journal (AccountingJournals id). Receipts and vendor
 * payments are not printable by id yet (resolver reads other tables — API-ISS-026).
 */
export function finDocPrint(
  kind: DocKind | undefined,
  doc: FinDoc,
): { documents: { code: string; label: string }[]; sourceId: string | null } {
  if (kind === 'sales-invoices') {
    if (doc.documentType === 'CreditNote')
      return { documents: [{ code: 'CREDIT_NOTE', label: 'Credit note' }], sourceId: doc.id };
    return {
      documents: [
        { code: 'SALES_INVOICE', label: 'Sales invoice' },
        // BE-160: a tax invoice exists only once the invoice is posted (the server also checks the TRN).
        ...(Number(doc.taxAmount) > 0 && doc.postingStatus === 'Posted'
          ? [{ code: 'TAX_INVOICE', label: 'Tax invoice' }]
          : []),
      ],
      sourceId: doc.id,
    };
  }
  if (kind === 'purchase-invoices')
    return { documents: [{ code: 'PURCHASE_INVOICE', label: 'Purchase invoice' }], sourceId: doc.id };
  if (kind === 'journal-vouchers' && typeof doc.journalId === 'string' && doc.journalId)
    return { documents: [{ code: 'JOURNAL_VOUCHER', label: 'Journal voucher' }], sourceId: doc.journalId };
  return { documents: [], sourceId: null };
}
