import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { COM, type Paged } from './commercial-api';

/**
 * Structured proposal on a quotation (COMMERCIAL-006, BE-133…BE-142; COMMERCIAL-001 BE-199). Shapes are
 * the contract's (contracts/openapi/openapi-v1.json, backend 5d7d4cf):
 *   QuotationProposalDetailsDto, QuotationRequiredDocumentInput/Dto, QuotationCommercialTermClauseInput/Dto,
 *   QuotationBankAccountDto, QuotationTemplateDto {template, lines}, CompanyBankAccount (masked list),
 *   PartyDocumentRequirement, DocumentTypeMaster, CommercialTermsMaster.
 * Every list is read with the server's own permission (UX gate only; the server authorises each call).
 */

/** QuotationProposalDetailsDto. */
export interface ProposalDetailsDto {
  expectedServiceStartDate?: string | null;
  serviceStartNote?: string | null;
  cargoType?: string | null;
  estimatedVolume?: number | string | null;
  estimatedVolumeUnit?: string | null;
  storageCondition?: string | null;
  expectedDuration?: string | null;
  facilityNotes?: string | null;
  scopeInclusions?: string[] | null;
  scopeExclusions?: string[] | null;
  minimumBillingNote?: string | null;
  invoiceCycleNote?: string | null;
  goodsReleaseCondition?: string | null;
  additionalNotes?: string | null;
  offeredWarehouseId?: string | null;
  offeredWarehouseName?: string | null;
  storageType?: string | null;
  handlingResponsibility?: string | null;
  palletSpecification?: string | null;
  minimumBillingAmount?: number | string | null;
  minimumBillingPeriod?: string | null;
  invoiceCycle?: string | null;
}

/** QuotationRequiredDocumentInput (request) / QuotationRequiredDocumentDto (response). */
export interface RequiredDocumentDto {
  partyDocumentRequirementId?: string | null;
  documentTypeId?: string | null;
  documentCode?: string | null;
  documentName?: string | null;
  applicableStage?: string | null;
  isRequired?: boolean;
  notes?: string | null;
  displayOrder?: number | string | null;
}

/** QuotationCommercialTermClauseInput (request) / QuotationCommercialTermClauseDto (response). */
export interface TermClauseDto {
  commercialTermsId?: string | null;
  code?: string | null;
  title?: string | null;
  formattedText?: string | null;
  displayOrder?: number | string | null;
  version?: number | string | null;
}

/** QuotationBankAccountDto — the customer-safe, masked remittance snapshot on a quotation. */
export interface RemittanceBankDto {
  bankAccountId: string;
  accountCode: string;
  accountName: string;
  maskedAccountNumber?: string | null;
  currencyCode: string;
  accountType: string;
  bankName?: string | null;
  bankCode?: string | null;
  swiftBic?: string | null;
}

/** The structured fields of QuotationDto that this feature reads. */
export interface StructuredQuotation {
  proposalDetails?: ProposalDetailsDto | null;
  requiredDocuments?: RequiredDocumentDto[] | null;
  commercialTermClauses?: TermClauseDto[] | null;
  commercialTermsId?: string | null;
  warehouseId?: string | null;
  remittanceBankAccountId?: string | null;
  remittanceBankAccount?: RemittanceBankDto | null;
  templateId?: string | null;
  acceptedByName?: string | null;
  acceptedByDesignation?: string | null;
  acceptedDate?: string | null;
  acceptedAtUtc?: string | null;
  acceptanceEvidence?: string | null;
}

/** QuotationTemplate + QuotationTemplateLine (GET /commercial/quotation-templates → QuotationTemplateDto[]). */
export interface TemplateHeader {
  id: string;
  code: string;
  name: string;
  divisionId?: string | null;
  defaultValidityDays: number | string;
  commercialTermsId?: string | null;
  printFormatId?: string | null;
  warehouseId?: string | null;
  remittanceBankAccountId?: string | null;
  proposalDefaultsJson?: string | null;
  commercialTermClausesJson?: string | null;
  requiredDocumentsJson?: string | null;
  isActive: boolean;
  concurrencyStamp: string;
}
export interface TemplateLine {
  id?: string;
  lineOrder?: number | string;
  serviceId?: string | null;
  servicePackageId?: string | null;
  defaultQuantity: number | string;
  uomCode: string;
  chargeKind?: string | null;
  rateDisplayText?: string | null;
  minimumCharge?: number | string | null;
  chargingPeriod?: string | null;
  remarks?: string | null;
}
export interface QuotationTemplateDto {
  template: TemplateHeader;
  lines: TemplateLine[];
}

/** CompanyBankAccount as the masked list returns it. Only the masked number is ever shown. */
export interface BankAccountRow {
  id: string;
  accountCode: string;
  accountName: string;
  maskedAccountNumber?: string | null;
  currencyCode: string;
  accountType: string;
  isActive: boolean;
  isDefaultRemittance?: boolean;
  bankNameOverride?: string | null;
}

export interface DocRequirementRow {
  id: string;
  partyType: string;
  partyCategoryCode?: string | null;
  documentTypeId: string;
  isRequired: boolean;
  applicableStage: string;
  isActive: boolean;
}
export interface DocTypeRow {
  id: string;
  code: string;
  name: string;
  isActive?: boolean;
}
export interface TermsRow {
  id: string;
  code: string;
  title: string;
  formattedText?: string | null;
  documentType?: string | null;
  isActive: boolean;
  version?: number;
}
export interface WarehouseRow {
  id: string;
  code?: string;
  name: string;
  status?: string;
}

/** Line charge kinds (BE-136; CreateQuotationLineRequest.chargeKind). */
export const CHARGE_KINDS = ['Recurring', 'OneTime', 'RefundableDeposit', 'IfRequired', 'OnRequest'] as const;
export const CHARGE_KIND_LABEL: Record<string, string> = {
  Recurring: 'Recurring',
  OneTime: 'One-time',
  RefundableDeposit: 'Refundable deposit',
  IfRequired: 'If required',
  OnRequest: 'On request',
};
export const chargeKindLabel = (k: string | null | undefined) => (k ? (CHARGE_KIND_LABEL[k] ?? k) : '');

/** Line charge metadata sent with a quotation line (BE-136). */
export interface ChargeMeta {
  chargeKind?: string | null;
  rateDisplayText?: string | null;
  minimumCharge?: number | null;
  chargingPeriod?: string | null;
}

const list = <T>(r: Paged<T> | T[] | null | undefined): T[] => (Array.isArray(r) ? r : (r?.items ?? []));

function usePerm(code: string) {
  const principal = useSession().principal;
  return !!principal && hasPermission(principal, code);
}

function useList<T>(key: string, path: string, enabled: boolean) {
  return useQuery({
    queryKey: ['commercial', 'proposal', key],
    enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }) => list(await api.get<Paged<T> | T[]>(path, { signal })),
  });
}

/** Server quotation templates (commercial.config.view). Active ones are offered in the editors. */
export function useQuotationTemplates(enabled = true) {
  const may = usePerm('commercial.config.view');
  const q = useList<QuotationTemplateDto>('templates', `${COM}/quotation-templates`, enabled && may);
  return { ...q, allowed: may, data: q.data };
}

/** Company bank accounts for remittance: the masked list (finance.funding_account.select), banks only. */
export function useRemittanceBanks(enabled = true) {
  const may = usePerm('finance.funding_account.select');
  const q = useList<BankAccountRow>(
    'banks',
    '/api/v1/accounts/company-bank-accounts?activeOnly=true',
    enabled && may,
  );
  return {
    allowed: may,
    isPending: may && enabled && q.isPending,
    error: q.error,
    data: (q.data ?? []).filter((b) => b.isActive !== false && b.accountType === 'Bank'),
  };
}

/** A bank account as people read it: name, masked number, currency. Never the full number. */
export const bankLabel = (b: {
  accountName: string;
  maskedAccountNumber?: string | null;
  currencyCode?: string | null;
  bankName?: string | null;
}) =>
  [b.accountName, b.bankName, b.maskedAccountNumber, b.currencyCode]
    .filter((x) => x != null && String(x).trim())
    .join(' · ');

/** Customer document requirements with their document-type names (document.config.view). */
export function useCustomerDocuments(enabled = true) {
  const may = usePerm('document.config.view');
  const reqs = useList<DocRequirementRow>(
    'doc-requirements',
    '/api/v1/master/party-document-requirements?partyType=Customer',
    enabled && may,
  );
  const types = useList<DocTypeRow>('doc-types', '/api/v1/master/document-types', enabled && may);
  const names = new Map((types.data ?? []).map((t) => [t.id, t.name]));
  return {
    allowed: may,
    isPending: may && enabled && (reqs.isPending || types.isPending),
    error: reqs.error ?? types.error,
    requirements: (reqs.data ?? [])
      .filter((r) => r.isActive !== false && r.partyType.toLowerCase() === 'customer')
      .map((r) => ({ ...r, name: names.get(r.documentTypeId) ?? '' }))
      .filter((r) => r.name),
    types: (types.data ?? []).filter((t) => t.isActive !== false),
  };
}

/** The commercial terms library (commercial.config.view): active clauses to add to a quotation. */
export function useTermsLibrary(enabled = true) {
  const may = usePerm('commercial.config.view');
  const q = useList<TermsRow>('terms', `${COM}/commercial-terms`, enabled && may);
  return { allowed: may, data: (q.data ?? []).filter((t) => t.isActive !== false), error: q.error };
}

/** Active warehouses for the offered facility (master.warehouse.view). */
export function useWarehouseList(enabled = true) {
  const may = usePerm('master.warehouse.view');
  const q = useList<WarehouseRow>(
    'warehouses',
    '/api/v1/master/warehouses?page=1&pageSize=100',
    enabled && may,
  );
  return {
    allowed: may,
    data: (q.data ?? []).filter((w) => !w.status || w.status === 'Active'),
  };
}
