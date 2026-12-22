import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiFile } from '@/shared/api/http';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { plainServerText } from './files';

/**
 * Enterprise documents (FE-INT-07-B). Contract 1.0.0-p12-002, handoff api/documents.md (AENIX 99ffc21).
 * Source: backend/src/Aenix.Modules/Documents/Endpoints/DocumentEndpoints.cs (DE), Application/
 * DocumentDtosAndInterfaces.cs (DD), DocumentGenerationAndExportService.cs (DGS), DocumentAdminService.cs
 * (DAS); POST /generation-jobs in Automation/Endpoints/AutomationEndpoints.cs:291.
 * Permission codes are the literals the handlers check; they only shape the UI.
 */
export const DOCS = '/api/v1/documents';
const enc = encodeURIComponent;

export const PERM = {
  historyView: 'documents.history.view',
  download: 'documents.download',
  generate: 'documents.generate',
  generateAsync: 'documents.generation_jobs.create',
  preview: 'documents.preview',
  reprint: 'documents.reprint',
  share: 'documents.share',
  shareRevoke: 'documents.share.revoke',
  deliver: 'documents.delivery.request',
  attachmentUpload: 'documents.attachment.upload',
  attachmentView: 'documents.attachment.view',
  attachmentRevoke: 'documents.attachment.revoke',
  exportXlsx: 'documents.export.xlsx',
  exportCsv: 'documents.export.csv',
  typeView: 'documents.type.view',
  typeManage: 'documents.type.manage',
  brandingView: 'documents.branding.view',
  brandingManage: 'documents.branding.manage',
  templateView: 'documents.template.view',
  templateCreate: 'documents.template.create',
  templateEdit: 'documents.template.edit',
  templateActivate: 'documents.template.activate',
  financialPrint: 'documents.financial_report.print',
} as const;

/** Any permission that opens the settings screen. */
export const SETTINGS_PERMS = [PERM.typeView, PERM.brandingView, PERM.templateView] as const;

export function useDocCan() {
  const { principal } = useSession();
  return (code: string) => hasPermission(principal, code);
}

// ---------------- DTOs (DD) ----------------
export interface Paged<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface DocumentArtifact {
  id: string;
  documentTypeCode: string;
  sourceResourceType: string;
  sourceResourceId: string;
  sourceDocumentNumber: string | null;
  sourceVersion: number;
  audience: string;
  templateId: string | null;
  templateVersionId: string | null;
  templateVersionNumber: number;
  outputFormat: string;
  language: string;
  isDraft: boolean;
  isReprint: boolean;
  reprintOfArtifactId: string | null;
  status: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sha256Hash: string | null;
  storageProvider: string;
  generatedByUserId: string;
  generatedAtUtc: string | null;
  createdAtUtc: string;
}

export interface DocumentTypeConfig {
  id: string;
  code: string;
  name: string;
  module: string;
  sourceResourceType: string;
  allowedSourceStates: string[];
  supportedAudiences: string[];
  requiredPermissionCode: string;
  templateFamily: string;
  numberingDocumentType: string | null;
  supportedFormats: string[];
  retentionClass: string;
  isShareableExternally: boolean;
  isActive: boolean;
  concurrencyStamp: string;
}

export interface BrandingProfile {
  id: string;
  code: string;
  name: string;
  logoFileName: string | null;
  logoContentType: string | null;
  logoWidthPx: number | null;
  logoHeightPx: number | null;
  headerText: string | null;
  footerText: string | null;
  arabicHeaderText: string | null;
  arabicFooterText: string | null;
  paymentInstructions: string | null;
  defaultTermsAndConditions: string | null;
  isDefault: boolean;
  isActive: boolean;
  concurrencyStamp: string;
  updatedAtUtc: string;
}

export interface DocumentTemplate {
  id: string;
  code: string;
  name: string;
  documentTypeCode: string;
  audience: string;
  language: string;
  pageSize: string;
  orientation: string;
  activeVersionId: string | null;
  currentVersionNumber: number;
  status: string;
  isDefault: boolean;
  concurrencyStamp: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface TemplateVersion {
  id: string;
  templateId: string;
  versionNumber: number;
  status: string;
  layoutConfigJson: string;
  headerConfigJson: string | null;
  footerConfigJson: string | null;
  permittedFields: string[];
  watermarkText: string | null;
  brandingProfileId: string | null;
  validationHash: string;
  publishedByUserId: string | null;
  publishedAtUtc: string | null;
  createdAtUtc: string;
}

export interface DocumentAttachment {
  id: string;
  sourceResourceType: string;
  sourceResourceId: string;
  attachmentVersion: number;
  documentCategory: string;
  safeDisplayFileName: string;
  contentType: string;
  sizeBytes: number;
  sha256Hash: string;
  allowedAudience: string;
  verificationStatus: string;
  status: string;
  uploadedByUserId: string;
  uploadedAtUtc: string;
}

export interface ExportJob {
  id: string;
  exportType: string;
  outputFormat: string;
  audience: string;
  partyType: string | null;
  partyId: string | null;
  rowCount: number;
  totalAmount: number | null;
  status: string;
  artifactId: string | null;
  fileName: string | null;
  sha256Hash: string | null;
  failureReason: string | null;
  requestedAtUtc: string;
  durationMs: number;
  currencyTotals?: Record<string, number> | null;
}

export interface DeliveryRequest {
  id: string;
  artifactId: string | null;
  sourceResourceType: string;
  sourceResourceId: string;
  intendedRecipientEmail: string;
  deliveryChannel: string;
  deliveryStatus: string;
  attemptCount: number;
  outboxMessageId: string | null;
  requestedAtUtc: string;
  /** BE-071 (WORKER-OPS-001 R1). */
  failureReason?: string | null;
  providerReference?: string | null;
  lastAttemptAtUtc?: string | null;
  normalizedStatus?: string | null;
}

/** GenerateDocumentRequest (DD) — also the body of POST /preview. */
export interface GenerateRequest {
  documentTypeCode: string;
  sourceResourceId: string;
  audience: string;
  outputFormat: 'PDF';
  language: string;
  templateId: string | null;
  isDraftPreview: boolean;
  idempotencyKey: string | null;
  /** BE-150: omit the discount column and discount totals (net prices only). Default false. */
  showNetPricesOnly?: boolean;
}

// ---------------- fixed server values ----------------
/** ValidateGenerationRequest (DGS:1209) and CreateTemplate (DAS:301). */
export const AUDIENCES = ['Internal', 'Customer', 'Vendor'] as const;
export const AUDIENCE_LABEL: Record<string, string> = {
  Internal: 'Internal (staff only)',
  Customer: 'Customer copy',
  Vendor: 'Vendor copy',
};
/** CreateDocumentTemplateRequest comments (DD) and DAS:303-305. */
export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'Arabic' },
  { value: 'en-ar', label: 'English and Arabic' },
] as const;
export const languageLabel = (v: string) => LANGUAGES.find((l) => l.value === v)?.label ?? v;
export const PAGE_SIZES = ['A4', 'Letter'] as const;
export const ORIENTATIONS = ['Portrait', 'Landscape'] as const;
/** Template field allowlist (DAS:19-28); the server rejects anything else. */
export const TEMPLATE_FIELDS = [
  'CompanyLegalName',
  'CompanyTradeName',
  'CompanyTrn',
  'CompanyTradeLicense',
  'CompanyAddress',
  'CompanyPhone',
  'CompanyEmail',
  'CompanyWebsite',
  'DocumentTitle',
  'DocumentNumber',
  'IssueDate',
  'SupplyDate',
  'DueDate',
  'CurrencyCode',
  'SourceStatus',
  'SourceVersion',
  'PartyCode',
  'PartyName',
  'PartyAddress',
  'PartyTrn',
  'LineNumber',
  'SkuCode',
  'Description',
  'Quantity',
  'UnitOfMeasure',
  'UnitPrice',
  'DiscountAmount',
  'NetAmount',
  'TaxAmount',
  'GrossAmount',
  'SubTotal',
  'TotalAmount',
  'HeaderText',
  'FooterText',
  'PaymentInstructions',
  'TermsAndConditions',
  'Notes',
] as const;
/** Export types the service implements (DGS:892) and the filters each one reads. */
export const EXPORT_TYPES = [
  { value: 'SalesInvoices', label: 'Sales invoices', party: 'Customer', dates: true },
  { value: 'PurchaseOrders', label: 'Purchase orders', party: 'Vendor', dates: true },
  { value: 'TrialBalance', label: 'Trial balance', party: null, dates: true },
  { value: 'StockStatement', label: 'Stock statement', party: 'Customer', dates: false },
] as const;
export const exportLabel = (v: string) => EXPORT_TYPES.find((t) => t.value === v)?.label ?? words(v);
/** Retention classes are free text on the server; this is the default (DD). */
export const DEFAULT_RETENTION = 'Standard7Years';

/** "SALES_INVOICE" → "Sales invoice"; "SalesOrder" → "Sales order". */
export function words(v: string | null | undefined): string {
  if (!v) return '—';
  const s = v.includes('_') || /^[A-Z0-9]+$/.test(v) ? v.toLowerCase().replace(/_/g, ' ') : v;
  const spaced = s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// ---------------- errors ----------------
/**
 * Blocked or unavailable generated files (BE-159, INVOICE-001-R2..R4): the server refuses to download,
 * reprint or share an archived invoice whose storage annexure fails its safety check, or a file that is not
 * generated yet. Returns a plain sentence for those codes, otherwise undefined.
 */
export function blockedArtifactMessage(error: unknown): string | undefined {
  if (!isProblemDetailsError(error)) return undefined;
  const detail = `${error.problem.detail ?? ''} ${error.problem.title ?? ''}`;
  if (/UnsafeAnnexureArtifact/.test(detail))
    return /share/i.test(detail)
      ? 'This invoice copy cannot be shared: its storage annexure could not be verified. Print a new copy and share that one instead.'
      : 'This saved invoice copy is blocked because its storage annexure could not be verified. Print the invoice again to get a new, checked copy. The original file is kept unchanged.';
  if (/ArtifactUnavailable/.test(detail))
    return 'This file is not ready to download yet. Try again in a moment, or print the document again.';
  return undefined;
}

/** Plain message for a documents call: server sentences without their machine code; 403 stays generic. */
export function docMessage(error: unknown): string {
  const blocked = blockedArtifactMessage(error);
  if (blocked) return blocked;
  if (isProblemDetailsError(error) && (error.status === 400 || error.status === 409)) {
    return plainServerText(error.problem.detail) ?? userMessageFor(error);
  }
  return userMessageFor(error);
}

// ---------------- reads ----------------
export const docKeys = {
  all: ['documents'] as const,
  artifacts: (q: Record<string, unknown>) => ['documents', 'artifacts', q] as const,
  artifact: (id: string) => ['documents', 'artifact', id] as const,
  exports: (q: Record<string, unknown>) => ['documents', 'exports', q] as const,
  types: ['documents', 'types'] as const,
  branding: ['documents', 'branding'] as const,
  templates: (q: Record<string, unknown>) => ['documents', 'templates', q] as const,
  template: (id: string) => ['documents', 'template', id] as const,
};

const qs = (q: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const PAGE_SIZE = 25;

export function useArtifacts(
  q: {
    documentTypeCode?: string;
    sourceResourceType?: string;
    sourceResourceId?: string;
    page: number;
    pageSize?: number;
  },
  enabled = true,
) {
  return useQuery<Paged<DocumentArtifact>>({
    queryKey: docKeys.artifacts(q),
    enabled,
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) =>
      api.get<Paged<DocumentArtifact>>(
        `${DOCS}/artifacts${qs({ ...q, pageSize: q.pageSize ?? PAGE_SIZE })}`,
        { signal },
      ),
  });
}

export function useArtifact(id: string, enabled = true) {
  return useQuery({
    queryKey: docKeys.artifact(id),
    enabled: enabled && !!id,
    queryFn: ({ signal }) => api.get<DocumentArtifact>(`${DOCS}/artifacts/${enc(id)}`, { signal }),
  });
}

export function useExportHistory(q: { exportType?: string; page: number }, enabled = true) {
  return useQuery<Paged<ExportJob>>({
    queryKey: docKeys.exports(q),
    enabled,
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) =>
      api.get<Paged<ExportJob>>(`${DOCS}/exports/history${qs({ ...q, pageSize: PAGE_SIZE })}`, { signal }),
  });
}

export function useDocumentTypes(enabled = true) {
  return useQuery({
    queryKey: docKeys.types,
    enabled,
    queryFn: ({ signal }) => api.get<DocumentTypeConfig[]>(`${DOCS}/types`, { signal }),
  });
}

export function useBranding(enabled = true) {
  return useQuery({
    queryKey: docKeys.branding,
    enabled,
    queryFn: ({ signal }) => api.get<BrandingProfile[]>(`${DOCS}/branding`, { signal }),
  });
}

export function useTemplates(
  q: { documentTypeCode?: string; audience?: string; status?: string; page: number; pageSize?: number },
  enabled = true,
) {
  return useQuery<Paged<DocumentTemplate>>({
    queryKey: docKeys.templates(q),
    enabled,
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) =>
      api.get<Paged<DocumentTemplate>>(
        `${DOCS}/templates${qs({ ...q, pageSize: q.pageSize ?? PAGE_SIZE })}`,
        {
          signal,
        },
      ),
  });
}

export function useTemplate(id: string, enabled = true) {
  return useQuery({
    queryKey: docKeys.template(id),
    enabled: enabled && !!id,
    queryFn: ({ signal }) =>
      api.get<{ template: DocumentTemplate; versions: TemplateVersion[] }>(`${DOCS}/templates/${enc(id)}`, {
        signal,
      }),
  });
}

// ---------------- writes ----------------
/** Any documents write; every write reloads the documents area (stamps and lists change). */
export function useDocWrite<T = unknown>() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { method: 'post' | 'put'; path: string; body: unknown }) =>
      v.method === 'post' ? api.post<T>(v.path, v.body) : api.put<T>(v.path, v.body),
    onSettled: () => qc.invalidateQueries({ queryKey: docKeys.all }),
  });
}

export const docPaths = {
  generate: `${DOCS}/generate`,
  preview: `${DOCS}/preview`,
  generationJobs: `${DOCS}/generation-jobs`,
  artifactDownload: (id: string) => `${DOCS}/artifacts/${enc(id)}/download`,
  reprint: (id: string) => `${DOCS}/artifacts/${enc(id)}/reprint`,
  share: (id: string) => `${DOCS}/artifacts/${enc(id)}/share`,
  revokeShare: (id: string) => `${DOCS}/artifacts/${enc(id)}/revoke-share`,
  deliver: (id: string) => `${DOCS}/artifacts/${enc(id)}/deliver`,
  attachments: `${DOCS}/attachments`,
  attachmentDownload: (id: string) => `${DOCS}/attachments/${enc(id)}/download`,
  attachmentRevoke: (id: string) => `${DOCS}/attachments/${enc(id)}/revoke`,
  exports: `${DOCS}/exports`,
  types: `${DOCS}/types`,
  branding: `${DOCS}/branding`,
  templates: `${DOCS}/templates`,
  templateVersion: (id: string, n: number) => `${DOCS}/templates/${enc(id)}/versions/${n}`,
  templateActivate: (id: string) => `${DOCS}/templates/${enc(id)}/activate`,
  templatePreview: (id: string) => `${DOCS}/templates/${enc(id)}/preview`,
};

export const fetchFile = {
  artifact: (id: string) => apiFile(docPaths.artifactDownload(id)),
  attachment: (id: string) => apiFile(docPaths.attachmentDownload(id)),
  preview: (body: GenerateRequest) => apiFile(docPaths.preview, { method: 'POST', body }),
  templatePreview: (id: string, sourceResourceId?: string) =>
    apiFile(docPaths.templatePreview(id), { query: { sourceResourceId } }),
  exportFile: (body: Record<string, unknown>) => apiFile(docPaths.exports, { method: 'POST', body }),
};

/** One idempotency key per open dialog, so a repeated click never makes a second document. */
export const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
