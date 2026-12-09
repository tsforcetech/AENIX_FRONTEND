import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import type { Tone } from '@/shared/ui/Badge';
import { useOpsWrite, type Row } from '@/features/ops-shared/ops-ui';

/**
 * Accounts (FE-INT-05-A): set-up and read-only views over /api/v1/accounts. Source (backend 6b001de):
 *   Aenix.Modules/Finance/Endpoints/FinanceEndpoints.cs (FE), GeneralLedgerEndpoints.cs (GLE),
 *   AdvancedFinanceEndpoints.cs (AFE); Application/FinanceCoreServices.cs (FCS), FxAndClosingService.cs (FXS);
 *   DTOs FinanceDtos.cs (FD), GeneralLedgerDtos.cs (GLD), AdvancedFinanceDtos.cs (AFD); Domain FinanceModels.cs (FM).
 * OpenAPI declares no response schema for most of these paths, so the shapes below are hand-typed from source
 * and provisional (API-ISS-017). Nothing on these screens posts to the ledger or moves money (FIN-001).
 */
export const FIN = '/api/v1/accounts';
export const finKey = ['finance'] as const;

export const useFinCan = () => {
  const { principal } = useSession();
  return (code: string) => hasPermission(principal, code);
};

export function useFinGet<T>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [...finKey, path],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

export const useFinWrite = () => useOpsWrite(finKey);

export const finPath = (kind: string, id: string, sub = '') =>
  `${FIN}/${kind}/${encodeURIComponent(id)}${sub}`;

/** FinancialYear (FM:7-24). Status written by code: Open | HardClosed. */
export interface FinancialYear extends Row {
  id: string;
  yearCode: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  closedAtUtc?: string | null;
  concurrencyStamp: string;
}

/** FinancialPeriod (FM:26-46). */
export interface FinancialPeriod extends Row {
  id: string;
  financialYearId: string;
  periodNumber: number;
  periodCode: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  apControlStatus?: string | null;
  arControlStatus?: string | null;
  glControlStatus?: string | null;
  closedAtUtc?: string | null;
  reopenedAtUtc?: string | null;
  reopenReason?: string | null;
  concurrencyStamp: string;
}

/** PeriodClosingPreviewDto (GLD:64-82). */
export interface ClosingPreview {
  periodCode: string;
  currentStatus: string;
  canClose: boolean;
  periodDebitAed: number;
  periodCreditAed: number;
  isTrialBalanceBalanced: boolean;
  isControlReconciled: boolean;
  exceptions: { category: string; severity: string; code: string; message: string; count: number }[];
}

/** PeriodClosingReadinessDto (AFD:234-248). */
export interface ClosingReadiness {
  canClose: boolean;
  blockerCount: number;
  warningCount: number;
  findings: { code: string; severity: string; area: string; message: string; count: number }[];
}

/** FinanceDashboardSummaryDto (FD:377-385). Counts are payables-centred (FRS:260-280). */
export interface FinanceDashboard {
  draftInvoicesCount: number;
  submittedAwaitingApprovalCount: number;
  approvedAwaitingPostingCount: number;
  pendingVarianceCount: number;
  openPayableItemsCount: number;
  totalOpenPayableAed: number;
  totalRemainingAccruedVendorCostAed: number;
  financialExceptionsCount: number;
}

/** AccountingJournal (FM:350-375). */
export interface Journal extends Row {
  id: string;
  journalNumber: string;
  sourceEventType: string;
  sourceDocumentId?: string | null;
  accountingDate: string;
  financialPeriodId?: string | null;
  functionalCurrencyCode?: string | null;
  sourceCurrencyCode?: string | null;
  totalDebitAed: number;
  totalCreditAed: number;
  reversalOfJournalId?: string | null;
  reversedByJournalId?: string | null;
  description?: string | null;
  approvalReference?: string | null;
  postedAtUtc: string;
}

/** AccountingJournalLine (FM:377-403). */
export interface JournalLine extends Row {
  id: string;
  lineNumber: number;
  glAccountId: string;
  accountRole?: string | null;
  debitAed: number;
  creditAed: number;
  transactionCurrencyCode?: string | null;
  originalCurrencyAmount?: number | null;
  fxRate?: number | null;
  partyType?: string | null;
  partyId?: string | null;
  costCentreId?: string | null;
  jobId?: string | null;
  description?: string | null;
}

/** Chart-of-accounts row, as much as the journal screens use. */
export interface GlAccount extends Row {
  id: string;
  accountCode: string;
  name: string;
}

/** Period statuses (FM:35; validated case-sensitively at FCS:342). */
export const PERIOD_STATUSES = ['Open', 'SoftClosed', 'HardClosed', 'Reopened'] as const;

/**
 * Moves the screen offers from each period status. The server allows any move except HardClosed → Reopened
 * (FCS:356-370), including HardClosed → Open without a reason (API-ISS-017 A2); the screen does not offer
 * that bypass. Reopening needs finance.period.reopen and a reason (FE:78, FCS:378).
 */
export const PERIOD_MOVES: Record<string, readonly string[]> = {
  Open: ['SoftClosed', 'HardClosed'],
  SoftClosed: ['HardClosed', 'Reopened'],
  Reopened: ['SoftClosed', 'HardClosed'],
  HardClosed: [],
};

const TONES: Record<string, Tone> = {
  Open: 'info',
  Reopened: 'warning',
  SoftClosed: 'brand',
  HardClosed: 'neutral',
  Closed: 'neutral',
  Blocker: 'danger',
  Warning: 'warning',
  Informational: 'info',
  NotApplicable: 'neutral',
};
export const finTone = (s: unknown): Tone => TONES[String(s)] ?? 'neutral';

export const words = (s: unknown) =>
  String(s ?? '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2');

export const aed = (v: unknown) =>
  v == null || v === ''
    ? '—'
    : Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Day after an ISO date (yyyy-mm-dd). */
export const nextDay = (iso: string) => {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
};

/** Last day of the month that starts on the given date. */
export const monthEnd = (iso: string) => {
  const dt = new Date(`${iso}T00:00:00Z`);
  return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
};
