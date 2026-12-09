import {
  ArrowLeftRight,
  BookMarked,
  CalendarClock,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  Scale,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { Row } from '@/features/ops-shared/ops-ui';
import { FIN } from './finance-api';
import type { Approval, FinDoc } from './docs-api';

/**
 * Accounts part 4 (FE-INT-05-D): contra vouchers, opening balances, customer and vendor refunds, vendor bank
 * accounts, bank statements and reconciliation (up to approval / close), plus read-only cheque and advance
 * registers. Source: AENIX backend 433978c — GeneralLedgerEndpoints.cs (GLE), VendorSettlementEndpoints.cs (VSE),
 * CustomerSettlementEndpoints.cs (CSE), AdvancedFinanceEndpoints.cs (AFE); services CVS, OBS, CRS, VRS, VBP, BRS,
 * RCS, ICS, CAS, VAS. OpenAPI types none of these responses except bank reconciliation, so the shapes below are
 * hand-typed from source and provisional (API-ISS-020).
 *
 * FIN-001: nothing here calls a `/post`, `/reverse`, bank `adjustments`, advance `allocate`, prior-tax `consume`
 * or `transfer-restriction` endpoint, nor any cheque action — they post journals, move AR/AP or tax facts, or are
 * single-step self-approved, and wait for accountant sign-off.
 */

/** Permission codes exactly as the endpoints check them (file:line in the spec, accounts-d.md). */
export const PERM = {
  contra: {
    view: 'finance.contra.view',
    prepare: 'finance.contra.prepare',
    approve: 'finance.contra.approve',
  },
  opening: {
    view: 'finance.opening_balance.view',
    prepare: 'finance.opening_balance.prepare',
    approve: 'finance.opening_balance.approve',
  },
  customerRefund: {
    view: 'finance.refund.view',
    prepare: 'finance.refund.prepare',
    approve: 'finance.refund.approve',
  },
  vendorRefund: {
    view: 'finance.vendor_refund.view',
    prepare: 'finance.vendor_refund.prepare',
    approve: 'finance.vendor_refund.approve',
  },
  /** The list is gated by the vendor payment view code (VSE:18-25), not a bank-account code. */
  vendorBank: {
    view: 'finance.vendor_payment.view',
    manage: 'finance.vendor_bank.manage',
    verify: 'finance.vendor_bank.verify',
  },
  bankRec: {
    view: 'finance.bank_rec.view',
    import: 'finance.bank_statement.import',
    match: 'finance.bank_rec.match',
    reverse: 'finance.bank_rec.reverse',
    close: 'finance.bank_rec.close',
    reopen: 'finance.bank_rec.reopen',
  },
  receivedCheque: 'finance.pdc.view',
  issuedCheque: 'finance.issued_pdc.view',
  customerAdvance: 'finance.advance.view',
  vendorAdvance: 'finance.vendor_advance.view',
  fundingAccounts: 'finance.funding_account.select',
  customerCredits: 'finance.ar.view',
  supplierCredits: 'finance.vendor_payment.view',
  journals: 'finance.journal.view',
  ledgerSetup: 'finance.invoice.view',
} as const;

/** One screen of this package: route, menu label, workbench text and the permission that shows it. */
export interface AreaSpec {
  to: string;
  label: string;
  text: string;
  icon: LucideIcon;
  permission: string;
}

export const ACCOUNTS_D_AREAS: readonly AreaSpec[] = [
  {
    to: '/finance/contra-vouchers',
    label: 'Contra vouchers',
    text: 'Move money between your own bank and cash accounts.',
    icon: ArrowLeftRight,
    permission: PERM.contra.view,
  },
  {
    to: '/finance/bank-statements',
    label: 'Bank statements',
    text: 'Import bank statements and see which lines are still unmatched.',
    icon: FileSpreadsheet,
    permission: PERM.bankRec.view,
  },
  {
    to: '/finance/bank-reconciliation',
    label: 'Bank reconciliation',
    text: 'Match statement lines to the ledger, then approve and close the reconciliation.',
    icon: Scale,
    permission: PERM.bankRec.view,
  },
  {
    to: '/finance/vendor-bank-accounts',
    label: 'Vendor bank accounts',
    text: 'Vendor bank details, checked by a second person before payments use them.',
    icon: Landmark,
    permission: PERM.vendorBank.view,
  },
  {
    to: '/finance/received-cheques',
    label: 'Cheques received',
    text: 'Post-dated and current cheques from customers, with their history. Read only.',
    icon: CalendarClock,
    permission: PERM.receivedCheque,
  },
  {
    to: '/finance/issued-cheques',
    label: 'Cheques issued',
    text: 'Cheques written to vendors, with their history. Read only.',
    icon: CalendarClock,
    permission: PERM.issuedCheque,
  },
  {
    to: '/finance/customer-refunds',
    label: 'Customer refunds',
    text: 'Prepare and approve refunds of customer advances and credit balances.',
    icon: Undo2,
    permission: PERM.customerRefund.view,
  },
  {
    to: '/finance/vendor-refunds',
    label: 'Vendor refunds',
    text: 'Record money a vendor is returning from an advance or a credit balance.',
    icon: Undo2,
    permission: PERM.vendorRefund.view,
  },
  {
    to: '/finance/customer-advances',
    label: 'Customer advances',
    text: 'Money received in advance from customers and what is left of it. Read only.',
    icon: HandCoins,
    permission: PERM.customerAdvance,
  },
  {
    to: '/finance/vendor-advances',
    label: 'Vendor advances',
    text: 'Advances paid to vendors and what is left of them. Read only.',
    icon: HandCoins,
    permission: PERM.vendorAdvance,
  },
  {
    to: '/finance/opening-balances',
    label: 'Opening balances',
    text: 'Bring in balances from the previous system, line by line, for approval.',
    icon: BookMarked,
    permission: PERM.opening.view,
  },
];

export const P = {
  contra: `${FIN}/contra-vouchers`,
  opening: `${FIN}/opening-balances`,
  customerRefunds: `${FIN}/refunds`,
  vendorRefunds: `${FIN}/vendor-refunds`,
  vendorBanks: `${FIN}/vendor-bank-accounts`,
  bankRec: `${FIN}/bank-reconciliation`,
  receivedCheques: `${FIN}/received-cheques`,
  issuedCheques: `${FIN}/issued-cheques`,
  customerAdvances: `${FIN}/advances`,
  vendorAdvances: `${FIN}/vendor-advances`,
} as const;

/** Query string from non-blank values. */
export const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && String(v).trim()) p.set(k, String(v).trim());
  return p.toString();
};

/** Money comparison in cents, so 0.1 + 0.2 equals 0.3. */
export const cents = (v: unknown) => Math.round(Number(v || 0) * 100);

/* ---------------- Shared reference rows ---------------- */

/** CompanyBankAccount, as far as these screens use it (CSE:17-24, activeOnly defaults to true). */
export interface CompanyBank extends Row {
  id: string;
  accountCode: string;
  accountName: string;
  accountType?: string;
  currencyCode?: string;
  glAccountId?: string | null;
  isActive?: boolean;
}

export const bankLabel = (b: CompanyBank) =>
  `${b.accountCode} · ${b.accountName}${b.currencyCode ? ` (${b.currencyCode})` : ''}`;

/* ---------------- Contra vouchers (GLE:348-431) ---------------- */

/** ContraTransferRecord (GLM:59-87). */
export interface ContraTransfer {
  id: string;
  financialDocumentId: string;
  transferType: string;
  sourceCompanyBankAccountId: string;
  destinationCompanyBankAccountId: string;
  paymentMethodId?: string | null;
  transferDate: string;
  sourceCurrencyCode: string;
  destinationCurrencyCode: string;
  sourceAmount: number;
  destinationAmount: number;
  exchangeRate: number;
  exchangeRateSource?: string | null;
  sourceAedAmount: number;
  destinationAedAmount: number;
  feeAmount: number;
  feeGlAccountId?: string | null;
  fxDifferenceAed?: number;
  referenceNumber?: string | null;
  evidenceReference?: string | null;
  status: string;
  createdByUserId?: string;
  createdAtUtc?: string;
}

/** ContraVoucherDetailDto (GLD:257-259). The path id is the document id; the stamp is the document's. */
export interface ContraDetail extends Row {
  document: FinDoc & { createdByUserId?: string };
  transfer: ContraTransfer;
}

/* ---------------- Opening balances (GLE:141-234) ---------------- */

/** OpeningBalanceBatch (GLM:3-31). */
export interface OpeningBatch extends Row {
  id: string;
  batchNumber?: string | null;
  draftReference: string;
  commencementDate: string;
  financialYearId: string;
  financialPeriodId: string;
  offsetGlAccountId?: string | null;
  status: string;
  totalDebitAed: number;
  totalCreditAed: number;
  evidenceReference?: string | null;
  notes?: string | null;
  concurrencyStamp: string;
  createdByUserId: string;
  createdAtUtc: string;
  approvedAtUtc?: string | null;
}

/** OpeningBalanceLine (GLM:33-57). */
export interface OpeningLine extends Row {
  id: string;
  lineNumber: number;
  entryType: string;
  glAccountId: string;
  partyType?: string | null;
  partyId?: string | null;
  originalReference?: string | null;
  dueDate?: string | null;
  currencyCode: string;
  exchangeRate: number;
  originalAmount: number;
  debitAed: number;
  creditAed: number;
  costCentreId?: string | null;
  description?: string | null;
}

export interface OpeningDetail {
  batch: OpeningBatch;
  lines: OpeningLine[];
}

export const ENTRY_TYPES = [
  { value: 'GlAccount', label: 'Ledger account' },
  { value: 'BankCash', label: 'Bank or cash' },
  { value: 'CustomerOpenItem', label: 'Customer invoice' },
  { value: 'VendorOpenItem', label: 'Vendor invoice' },
  { value: 'CustomerAdvance', label: 'Customer advance' },
  { value: 'VendorAdvance', label: 'Vendor advance' },
] as const;

export const partyKindOf = (entryType: string): 'customer' | 'vendor' | null =>
  entryType.startsWith('Customer') ? 'customer' : entryType.startsWith('Vendor') ? 'vendor' : null;

/* ---------------- Refunds (CSE:258-316, VSE:252-313) ---------------- */

/** CustomerRefundAllocation (CSM:177-202) / VendorRefundAllocation (VSM:128-153) — the list rows. */
export interface RefundRow extends Row {
  id: string;
  refundDocumentId: string;
  sourceType: string;
  sourceRecordId: string;
  customerId?: string;
  vendorId?: string;
  beneficiaryName?: string;
  beneficiaryAccountMasked?: string;
  payerName?: string;
  payerAccountMasked?: string;
  companyBankAccountId: string;
  paymentMethodId: string;
  currencyCode: string;
  refundNetAmount: number;
  refundVatAmount: number;
  refundGrossAmount: number;
  refundAedAmount: number;
  status: string;
  createdByUserId?: string;
  createdAtUtc: string;
}

/** CustomerRefundDetailDto {document, allocation, approvals} or VendorRefundDetailDto {document, refundAllocation}. */
export interface RefundDetail {
  document: FinDoc & { createdByUserId?: string };
  allocation: RefundRow;
  approvals: Approval[];
}

export const normaliseRefund = (raw: Record<string, unknown>): RefundDetail => ({
  document: raw.document as RefundDetail['document'],
  allocation: (raw.allocation ?? raw.refundAllocation) as RefundRow,
  approvals: (raw.approvals as Approval[] | undefined) ?? [],
});

/** CustomerAdvanceRecord (CSM:61-92) / VendorAdvanceRecord (VSM:57-88). */
export interface AdvanceRow extends Row {
  id: string;
  customerId?: string;
  vendorId?: string;
  advanceType: string;
  restrictionScopeType: string;
  restrictionScopeId?: string | null;
  currencyCode: string;
  originalGrossAmount: number;
  appliedAmount: number;
  refundedAmount: number;
  reversedAmount?: number;
  remainingAmount: number;
  remainingAedAmount?: number;
  isTaxableAdvance?: boolean;
  status: string;
  effectiveDate: string;
}

/** PartyCreditBalance (FM:751-771). */
export interface PartyCredit extends Row {
  id: string;
  partyId: string;
  sourceDocumentType: string;
  currencyCode: string;
  originalCreditAmount: number;
  remainingCreditAmount: number;
  status: string;
  effectiveDate: string;
}

/* ---------------- Vendor bank accounts (VSE:18-68) ---------------- */

/** VendorBankAccount (VSM:3-27). No GET-by-id exists: screens work from the list row. */
export interface VendorBank extends Row {
  id: string;
  vendorId: string;
  bankId?: string | null;
  bankName: string;
  accountHolderName: string;
  maskedAccountNumber: string;
  ibanMasked?: string | null;
  swiftBic?: string | null;
  currencyCode: string;
  isVerified: boolean;
  verificationEvidenceRef?: string | null;
  verifiedAtUtc?: string | null;
  isDefault: boolean;
  isActive: boolean;
  concurrencyStamp: string;
  createdByUserId?: string;
  updatedByUserId?: string | null;
  updatedAtUtc?: string;
}

/* ---------------- Bank reconciliation (AFE:171-355) ---------------- */

/** BankStatementLine (AFM:107-129). Direction Credit = money in, Debit = money out. */
export interface StatementLine extends Row {
  id: string;
  statementImportId: string;
  companyBankAccountId: string;
  rowNumber: number;
  transactionDate: string;
  valueDate?: string | null;
  bankReference?: string | null;
  description?: string | null;
  direction: string;
  amount: number;
  currencyCode: string;
  matchedAmount: number;
  remainingAmount: number;
  matchStatus: string;
}

/** BankReconciliationSession (AFM:131-163). */
export interface RecSession extends Row {
  id: string;
  companyBankAccountId: string;
  sessionNumber: string;
  asOfDate: string;
  periodFrom: string;
  periodTo: string;
  status: string;
  statementOpeningBalance: number;
  statementClosingBalance: number;
  ledgerOpeningBalance: number;
  ledgerClosingBalance: number;
  matchedAmount: number;
  outstandingDeposits: number;
  outstandingCheques: number;
  unexplainedDifference: number;
  approvedAtUtc?: string | null;
  closedAtUtc?: string | null;
  reopenedAtUtc?: string | null;
  reopenReason?: string | null;
  concurrencyStamp: string;
  createdByUserId: string;
  createdAtUtc: string;
}

/** BankReconciliationMatch (AFM:165-185). */
export interface RecMatch extends Row {
  id: string;
  bankStatementLineId: string;
  journalId: string;
  journalLineId: string;
  matchType: string;
  matchedAmount: number;
  effectiveDate: string;
  evidenceRef?: string | null;
  reason?: string | null;
  isReversed: boolean;
}

/** BankReconciliationMatchSuggestion (AFM:187-201). confidenceScore is 95 or 80. */
export interface RecSuggestion extends Row {
  id: string;
  bankStatementLineId: string;
  journalLineId: string;
  suggestedAmount: number;
  confidenceScore: number;
  matchReason: string;
  status: string;
}

export interface RecDetail {
  session: RecSession;
  unmatchedStatementLines: StatementLine[];
  activeMatches: RecMatch[];
  suggestions: RecSuggestion[];
}

/** Session statuses that still accept matches (BRS:389, 466). */
export const REC_OPEN = ['Draft', 'InProgress', 'Review', 'Reopened'];

/* ---------------- Cheques (read only) ---------------- */

export interface ChequeEvent extends Row {
  id: string;
  eventType: string;
  eventDate: string;
  bankReference?: string | null;
  custodyLocation?: string | null;
  notes?: string | null;
  createdAtUtc: string;
}

/** ReceivedChequeInstrument (CSM:204-245) / IssuedChequeInstrument (VSM:155-194). */
export interface Cheque extends Row {
  id: string;
  customerId?: string;
  vendorId?: string;
  drawerName?: string;
  drawerBankName?: string;
  maskedBankAccountRef?: string;
  payeeName?: string;
  companyBankAccountId?: string;
  depositBankAccountId?: string | null;
  chequeNumber: string;
  issueDate: string;
  receiptDate?: string;
  handoverDate?: string | null;
  maturityDate: string;
  currencyCode: string;
  faceAmount: number;
  aedAmount: number;
  custodyLocation?: string | null;
  recognitionModel: string;
  clearedAtDate?: string | null;
  bounceReason?: string | null;
  status: string;
  createdAtUtc: string;
}

export interface ChequeDetail {
  instrument: Cheque;
  events: ChequeEvent[];
}

/* ---------------- Device-remembered reconciliation sessions ---------------- */

/**
 * The server has no list of reconciliation sessions (API-ISS-020 item 9). Sessions created or opened on this
 * device are remembered locally (ids and labels only, no amounts or credentials) so people can find them again.
 */
export interface RememberedSession {
  id: string;
  sessionNumber: string;
  companyBankAccountId: string;
  periodFrom: string;
  periodTo: string;
  status: string;
}

const REC_KEY = 'aenix.bank-rec.sessions';

export function rememberedSessions(): RememberedSession[] {
  try {
    const raw = window.localStorage.getItem(REC_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(v) ? (v as RememberedSession[]).filter((s) => typeof s?.id === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberSession(s: RecSession) {
  try {
    const entry: RememberedSession = {
      id: s.id,
      sessionNumber: s.sessionNumber,
      companyBankAccountId: s.companyBankAccountId,
      periodFrom: s.periodFrom,
      periodTo: s.periodTo,
      status: s.status,
    };
    const rest = rememberedSessions().filter((x) => x.id !== s.id);
    window.localStorage.setItem(REC_KEY, JSON.stringify([entry, ...rest].slice(0, 50)));
  } catch {
    /* storage unavailable (private window): the list simply stays empty */
  }
}

export function forgetSession(id: string) {
  try {
    window.localStorage.setItem(REC_KEY, JSON.stringify(rememberedSessions().filter((x) => x.id !== id)));
  } catch {
    /* ignore */
  }
}
