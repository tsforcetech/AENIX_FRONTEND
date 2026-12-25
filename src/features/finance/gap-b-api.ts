import { FIN } from './finance-api';

/**
 * GAP-B finance (2026-12-25): read-only settlement reports, revenue recognition lists, tax facts, pro-forma
 * invoices and the non-posting cheque steps. Shapes are the published OpenAPI schemas (AENIX contracts/openapi,
 * API 1.0.0-p12-002). Permission codes are the ones the endpoints check (AENIX main: CustomerSettlementEndpoints,
 * VendorSettlementEndpoints, FinanceEndpoints); the OpenAPI document does not name them.
 *
 * FIN-001: none of these calls posts to the ledger. Pro-forma create stores an un-posted document with an
 * estimated tax; cheque custody / present / handover only change the cheque's status and add a history event.
 * Not wired here (they post, recognise revenue or convert to an invoice): received/issued cheque clear, bounce,
 * replace, cancel; pro-forma convert; revenue-recognition recognize and deferred/earn.
 */

/** Amounts arrive as number or decimal string (OpenAPI `["number","string"]`). */
export type Dec = number | string;

export const GAP_PERM = {
  collections: 'finance.collection.view',
  advanceBalances: 'finance.advance.view',
  realizedFx: 'finance.collection.view',
  reconciliation: 'finance.reconciliation.view',
  apSettlement: 'finance.ap_settlement.view',
  revenue: 'finance.revenue.review',
  tax: 'finance.tax.review',
  proFormaManage: 'finance.proforma.manage',
  proFormaView: 'finance.sales_invoice.view',
  receivedCustody: 'finance.pdc.custody',
  receivedPresent: 'finance.pdc.present',
  issuedHandover: 'finance.issued_pdc.handover',
  issuedPresent: 'finance.issued_pdc.present',
} as const;

export const GAP_PATH = {
  collections: `${FIN}/reports/customer-collections`,
  advanceBalances: `${FIN}/reports/advance-balances`,
  realizedFx: `${FIN}/reports/realized-fx`,
  arRevenueRec: `${FIN}/reports/ar-revenue-reconciliation`,
  customerSettlementRec: `${FIN}/reports/customer-settlement-reconciliation`,
  apSettlementRec: `${FIN}/reports/ap-settlement-reconciliation`,
  unbilled: `${FIN}/revenue-recognition/unbilled`,
  deferred: `${FIN}/revenue-recognition/deferred`,
  salesFacts: `${FIN}/tax/sales-facts`,
  purchaseFacts: `${FIN}/tax/purchase-facts`,
  proForma: `${FIN}/pro-forma`,
} as const;

/** CustomerCollectionSummaryDto. */
export interface CustomerCollectionRow {
  customerId: string;
  currencyCode: string;
  postedReceiptGross: Dec;
  clearedCashBankAmount: Dec;
  pendingPdcAmount: Dec;
  merchantClearingAmount: Dec;
  invoiceSettlementAmount: Dec;
  advanceReceived: Dec;
  advanceApplied: Dec;
  unallocatedReceipt: Dec;
  customerRefunds: Dec;
  receiptReversals: Dec;
  realizedFxGainLossAed: Dec;
  remainingArAed: Dec;
}

/** AdvanceBalanceReportRowDto. */
export interface AdvanceBalanceRow {
  advanceId: string;
  customerId: string;
  receiptDocumentId: string;
  advanceType: string;
  restrictionScopeType: string;
  restrictionScopeId: string | null;
  currencyCode: string;
  originalGrossAmount: Dec;
  netAdvanceLiability: Dec;
  outputVatRecognized: Dec;
  appliedAmount: Dec;
  refundedAmount: Dec;
  reversedAmount: Dec;
  remainingAmount: Dec;
  remainingAedAmount: Dec;
  priorTaxConsumed: Dec;
  priorTaxRemaining: Dec;
  status: string;
  effectiveDate: string;
}

/** RealizedFxReportRowDto. */
export interface RealizedFxRow {
  factId: string;
  sourceDocumentId: string;
  targetOpenItemId: string;
  invoiceCurrencyCode: string;
  receiptCurrencyCode: string;
  foreignAmountSettled: Dec;
  targetCarryingAedCleared: Dec;
  fundingAedAmount: Dec;
  settlementFxRate: Dec;
  realizedFxGainLossAed: Dec;
  fxEffectiveDate: string;
  status: string;
}

/** ArAndRevenueReconciliationDto. */
export interface ArRevenueRec {
  companyId: string;
  asOfDate: string;
  arSubledgerAed: Dec;
  arControlGlAed: Dec;
  arDifferenceAed: Dec;
  unbilledSourceAed: Dec;
  unbilledGlAed: Dec;
  unbilledDifferenceAed: Dec;
  deferredSourceAed: Dec;
  deferredGlAed: Dec;
  deferredDifferenceAed: Dec;
  outputVatFactsAed: Dec;
  outputVatGlAed: Dec;
  outputVatDifferenceAed: Dec;
  isReconciled: boolean;
}

/** SettlementControlDiscrepancyDto. */
export interface SettlementDiscrepancy {
  controlArea: string;
  accountRole: string;
  customerId: string | null;
  currencyCode: string;
  subledgerAmountAed: Dec;
  glAmountAed: Dec;
  differenceAed: Dec;
}

/** CustomerSettlementReconciliationDto. */
export interface CustomerSettlementRec {
  companyId: string;
  asOfDate: string;
  isReconciled: boolean;
  arSubledgerAed: Dec;
  arGlAed: Dec;
  advanceSubledgerAed: Dec;
  advanceGlAed: Dec;
  customerCreditSubledgerAed: Dec;
  recognizedPdcSubledgerAed: Dec;
  recognizedPdcGlAed: Dec;
  realizedFxSubledgerAed: Dec;
  realizedFxGlAed: Dec;
  discrepancies: SettlementDiscrepancy[];
}

/** ApSettlementReconciliationDto. */
export interface ApSettlementRec {
  asOfDate: string;
  apOpenItemsAedTotal: Dec;
  apControlGlAedBalance: Dec;
  apControlVarianceAed: Dec;
  vendorAdvancesAedTotal: Dec;
  vendorAdvanceGlAedBalance: Dec;
  vendorAdvanceVarianceAed: Dec;
  supplierCreditBalancesAedTotal: Dec;
  issuedPdcOutstandingAedTotal: Dec;
  bankAndCashFundingOutflowAedTotal: Dec;
  realizedFxNetAed: Dec;
  reversedSettlementsAedTotal: Dec;
  unallocatedPaymentsAedTotal: Dec;
  orphanedReferenceCount: number | string;
  isReconciled: boolean;
}

/** CustomerRevenueRecognitionRecord (the fields the list shows). */
export interface UnbilledRow {
  id: string;
  customerId: string;
  chargeId?: string | null;
  jobId?: string | null;
  recognitionPolicyCode?: string;
  recognitionDate?: string;
  currencyCode?: string;
  originalRecognizedAmount?: Dec;
  clearedAmount?: Dec;
  remainingAmount?: Dec;
  remainingAedAmount?: Dec;
  status?: string;
}

/** DeferredRevenueRecord (the fields the list shows). */
export interface DeferredRow {
  id: string;
  customerId: string;
  financialDocumentId?: string;
  jobId?: string | null;
  currencyCode?: string;
  originalDeferredAmount?: Dec;
  earnedAmount?: Dec;
  remainingAmount?: Dec;
  remainingAedAmount?: Dec;
  status?: string;
  createdAtUtc?: string;
}

/** FinancialTaxFact (the fields the list shows). */
export interface TaxFact {
  id: string;
  sourceDocumentId?: string;
  partyType?: string;
  partyId?: string;
  supplierInvoiceRef?: string | null;
  taxDirection?: string;
  taxTreatment?: string;
  taxBaseAmount?: Dec;
  taxRatePercentage?: Dec;
  taxAmount?: Dec;
  transactionCurrencyCode?: string;
  taxAmountAed?: Dec;
  recoverableAmountAed?: Dec;
  dateOfSupply?: string;
  claimEligibilityStatus?: string;
  taxPeriodCode?: string | null;
  filingStatus?: string;
}

/** SalesInvoiceLineInput, the fields the pro-forma form sends (the rest default on the server). */
export interface ProFormaLineInput {
  serviceId: string | null;
  description: string;
  quantity: number;
  uomCode: string;
  unitRate: number;
  discountAmount: number;
  vatTypeId: string | null;
  vatRateId: string | null;
}

/** CreateProFormaRequest. */
export interface CreateProForma {
  customerId: string;
  billToCustomerId: string | null;
  issueDate: string;
  validUntilDate: string | null;
  currencyCode: string;
  paymentTermsId: string | null;
  sourceEvidenceRef: string | null;
  notes: string | null;
  lines: ProFormaLineInput[];
}

/** ProFormaInvoice. */
export interface ProFormaHeader {
  id: string;
  proFormaNumber: string;
  customerId: string;
  billToCustomerId?: string | null;
  currencyCode: string;
  paymentTermsSnapshot?: string | null;
  issueDate: string;
  validUntilDate?: string | null;
  netAmount: Dec;
  estimatedTaxAmount: Dec;
  grossAmount: Dec;
  status: string;
  convertedSalesInvoiceId?: string | null;
  sourceEvidenceRef?: string | null;
  notes?: string | null;
  createdAtUtc?: string;
}

/** ProFormaInvoiceLine. */
export interface ProFormaLine {
  id: string;
  lineNumber: number | string;
  description: string;
  quantity: Dec;
  uomCode: string;
  unitRate: Dec;
  discountAmount: Dec;
  netAmount: Dec;
  estimatedTaxAmount: Dec;
  grossAmount: Dec;
}

/** ProFormaDetailDto. */
export interface ProFormaDetail {
  header: ProFormaHeader;
  lines: ProFormaLine[];
}

/** Only one of the two pro-forma dates checks: valid-until must not be before the issue date. */
export const proFormaDateProblem = (issue: string, until: string) =>
  issue && until && until < issue ? 'Valid until is before the issue date.' : undefined;

/** Cheque status steps that do not post (service state guards, AENIX ReceivedChequeService / IssuedChequeService). */
export const RECEIVED_CUSTODY_FROM = ['Received', 'Held'] as const;
export const RECEIVED_PRESENT_FROM = ['Received', 'Held'] as const;
export const ISSUED_HANDOVER_FROM = ['Issued', 'HandedOver'] as const;
export const ISSUED_PRESENT_FROM = ['Issued', 'HandedOver'] as const;

export const canStep = (from: readonly string[], status: unknown) => from.includes(String(status));
