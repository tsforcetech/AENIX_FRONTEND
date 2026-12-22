import { api, getBlob } from '@/shared/api/http';

/**
 * Shared operational import centre (FE-INT-07-D). Source: AENIX `99ffc21` handoff
 * `api/imports.md` + `source/OperationalImportEndpoints.md` + `source/dto-ImportModelsAndDtos.md`
 * (OperationalImportEndpoints.cs / OperationalImportService.cs / ImportModelsAndDtos.cs). The OpenAPI
 * declares no success schemas for these 21 operations (API-ISS-024 item 1); the shapes below are the
 * C# records and entities serialised with the default camelCase policy. JSON held in string columns
 * (`rawValuesJson`, `structuredErrorsJson`, `columnMappingsJson`) is PascalCase — see the parsers.
 *
 * Files travel as JSON (`base64FileContent` for XLSX, `csvContent` for CSV); there is no multipart.
 */
const IMP = '/api/v1/imports';

/** Permission codes literally checked by the endpoints (UX only; the server decides). */
export const PERM = {
  view: 'operations.imports.view',
  stage: 'operations.imports.stage',
  validate: 'operations.imports.validate',
  resolve: 'operations.imports.resolve',
  confirm: 'operations.imports.confirm',
  partialConfirm: 'operations.imports.partial_confirm',
  cancel: 'operations.imports.cancel',
  evidence: 'operations.imports.evidence_download',
  errorExport: 'operations.imports.error_export',
  mappingsView: 'master.import_mappings.view',
  mappingsManage: 'master.import_mappings.manage',
  mappingsActivate: 'master.import_mappings.activate',
} as const;

/** Domain authority the confirm endpoint also requires per document type (E:273-280). */
export const DOC_PERM: Record<string, string> = {
  ProductList: 'operations.warehouse.pl_manage',
  GRN: 'operations.warehouse.grn_manage',
  OutboundRequest: 'operations.warehouse.outbound_manage',
  POD: 'operations.warehouse.pod_manage',
};
export const OUTBOUND_APPROVE = 'operations.warehouse.outbound_approve';

// ---------------------------------------------------------------- DTOs

export interface ImportLimits {
  maxFileBytes: number;
  maxDecompressedBytes: number;
  maxCompressionRatio: number;
  maxSheets: number;
  maxRows: number;
  maxColumns: number;
  maxCellLength: number;
  parseTimeoutMs: number;
  maxValidationBatchSize: number;
}
export interface Capabilities {
  supportedDocumentTypes: string[];
  supportedFileFormats: string[];
  limits: ImportLimits;
  transformationWhitelist: string[];
  /** Dictionary keys are not camel-cased by the server: "ProductList", "GRN", … */
  requiredFieldsByDocumentType: Record<string, string[]>;
  supportedColumnsByDocumentType: Record<string, string[]>;
}

export interface SheetInfo {
  sheetIndex: number;
  sheetName: string;
  isHidden: boolean;
  totalRows: number;
  totalColumns: number;
  candidateHeaderRows: number[];
  headers: string[];
  duplicateHeaders: string[];
  emptyHeaderColumns: number[];
  sampleRows: Record<string, string>[];
}
export interface Inspection {
  actualFileFormat: string;
  sizeBytes: number;
  sha256Hash: string;
  uses1904DateSystem: boolean;
  sheets: SheetInfo[];
}

export interface MappingRule {
  targetField: string;
  sourceHeader?: string | null;
  sourceColumnIndex?: number | null;
  aliases?: string[] | null;
  transformation?: string | null;
  defaultValue?: string | null;
  required?: boolean;
}

export interface MappingProfile {
  id: string;
  code: string;
  name: string;
  documentType: string;
  partyType: string | null;
  partyId: string | null;
  fileFormat: string;
  headerRowIndex: number;
  columnMappingsJson: string;
  version: number;
  isActive: boolean;
  concurrencyStamp: string;
  createdAtUtc: string;
  updatedAtUtc: string;
  description: string | null;
  warehouseId: string | null;
  activeVersionId: string | null;
  status: string; // Draft | Active | Deactivated
  deactivatedAtUtc: string | null;
}
export interface MappingVersion {
  id: string;
  mappingProfileId: string;
  versionNumber: number;
  fileFormat: string;
  sheetName: string | null;
  headerRowIndex: number;
  firstDataRowIndex: number;
  columnMappingsJson: string;
  dateFormat: string | null;
  decimalFormat: string | null;
  status: string; // Draft | Active | Superseded | Deactivated
  concurrencyStamp: string;
  createdAtUtc: string;
  activatedAtUtc: string | null;
  updatedAtUtc: string;
}
export interface MappingDetail {
  profile: MappingProfile;
  activeVersion: MappingVersion | null;
  versions: MappingVersion[];
}
export interface MappingValidation {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface ImportBatch {
  id: string;
  customerId: string;
  warehouseId: string;
  vendorId: string | null;
  documentType: string;
  sourceFileName: string;
  sourceDocumentRef: string | null;
  sheetName: string | null;
  headerRowIndex: number;
  firstDataRowIndex: number;
  mappingProfileId: string | null;
  mappingProfileVersion: number | null;
  mappingProfileVersionId: string | null;
  validationStatus: string; // Staged | Validated | ValidationFailed | ResolutionRequired | RevalidationRequired
  confirmationStatus: string; // Pending | Confirmed | PartiallyConfirmed | Cancelled
  totalRows: number;
  validRows: number;
  errorRows: number;
  warningRows: number;
  duplicateRows: number;
  ambiguousRows: number;
  newSkuCount: number;
  acceptedRows: number;
  rejectedRows: number;
  createdEntityId: string | null;
  sourceDispatchId: string | null;
  fileFormat: string | null;
  validationRevision: number;
  validationFingerprint: string | null;
  concurrencyStamp: string;
  createdAtUtc: string;
  updatedAtUtc: string;
  confirmedAtUtc: string | null;
  cancelledAtUtc: string | null;
  cancelReason: string | null;
  originalEvidenceAttachmentId: string | null;
  attachmentId: string | null;
}
export interface ImportRow {
  id: string;
  rowNumber: number;
  rawValuesJson: string;
  normalizedSku: string | null;
  rawSku: string | null;
  description: string | null;
  quantity: number | null;
  goodQuantity: number | null;
  damagedQuantity: number | null;
  otherConditionQuantity: number | null;
  rejectedQuantity: number | null;
  sourceUomCode: string | null;
  baseQuantity: number | null;
  batchLotNumber: string | null;
  expiryDate: string | null;
  serialNumber: string | null;
  barcode: string | null;
  externalLineRef: string | null;
  isNewSku: boolean;
  isValid: boolean;
  errorsJson: string | null;
  warningsJson: string | null;
  structuredErrorsJson: string | null;
  structuredWarningsJson: string | null;
  sourceMatchStatus: string | null; // NotApplicable | Matched | Ambiguous | Unmatched
  resolvedSourceLineId: string | null;
  acceptedStatus: string;
}
export interface BatchSummary {
  batchId: string;
  documentType: string;
  validationStatus: string;
  confirmationStatus: string;
  totalRows: number;
  recognizedDataRows: number;
  validRows: number;
  errorRows: number;
  warningRows: number;
  duplicateRows: number;
  existingSkuCount: number;
  newSkuCount: number;
  ambiguousRows: number;
  validationRevision: number;
  validationFingerprint: string | null;
  canConfirmAtomic: boolean;
  canConfirmPartial: boolean;
}
export interface BatchPreview {
  batch: ImportBatch;
  summary: BatchSummary;
  rows: ImportRow[];
  page: number;
  pageSize: number;
  totalRowCount: number;
}
export interface BatchList {
  items: ImportBatch[];
  totalCount: number;
  page: number;
  pageSize: number;
}
export interface SourceCandidate {
  id: string;
  lineNumber: number;
  releaseOrderLineId: string | null;
  productId: string;
  batchLot: string | null;
  serialNumber: string | null;
  dispatchedBaseQuantity: number;
  deliveredBaseQuantity: number;
  remainingDeliverableBaseQuantity: number;
}
export interface ConfirmResult {
  batchId: string;
  documentType: string;
  status: string;
  createdDocumentId: string | null;
  createdDocumentNumber: string | null;
  acceptedRowCount: number;
  rejectedRowCount: number;
  createdProductCount: number;
  confirmationFingerprint: string;
}

export interface FilePayload {
  sourceFileName: string;
  fileFormat: 'XLSX' | 'CSV';
  base64FileContent: string | null;
  csvContent: string | null;
}
export interface StageBody extends FilePayload {
  documentType: string;
  customerId: string;
  warehouseId: string;
  vendorId: string | null;
  /** Vendor daily pallet statements only (StageImportV2Request.customerProjectId, BE-185). */
  customerProjectId?: string | null;
  sourceDispatchId: string | null;
  sourceDocumentRef: string | null;
  sheetName: string | null;
  headerRowIndex: number;
  firstDataRowIndex: number;
  mappingProfileId: string | null;
  mappingProfileVersionId: string | null;
  idempotencyKey: string;
}
export interface ValidateBody {
  mappingProfileId?: string | null;
  mappingProfileVersionId?: string | null;
  /** TargetField → source header (ValidateImportV2Request.ColumnMappings). */
  columnMappings?: Record<string, string> | null;
  sheetName?: string | null;
  headerRowIndex?: number | null;
  firstDataRowIndex?: number | null;
}
export interface CorrectBody {
  concurrencyStamp: string;
  normalizedSku: string | null;
  quantity: number | null;
  sourceUomCode: string | null;
  batchLotNumber: string | null;
  expiryDate: string | null;
  serialNumber: string | null;
  description: string | null;
  goodQuantity: number | null;
  damagedQuantity: number | null;
  otherConditionQuantity: number | null;
  reason: string;
}
export interface ResolveBody {
  concurrencyStamp: string;
  selectedSourceLineId: string | null;
  allocations: { sourceLineId: string; allocatedQuantity: number }[] | null;
  resolutionNotes: string | null;
}
export interface ConfirmBody {
  concurrencyStamp: string;
  expectedValidationFingerprint: string | null;
  partialAcceptance: boolean;
  acceptedRowIds: string[] | null;
  submitImmediately: boolean;
  approveImmediately: boolean;
  jobId: null;
  jobServiceLineId: null;
  vendorGrnReference: string | null;
  receiptDateUtc: string | null;
  deliveryDateUtc: string | null;
  recipientName: string | null;
  idempotencyKey: string;
  /** Stock statements (BE-182): the date the statement was taken; the server defaults to now. */
  statementAsOfUtc?: string | null;
}
export interface CreateMappingBody {
  code: string;
  name: string;
  documentType: string;
  fileFormat: string;
  partyType: string | null;
  partyId: string | null;
  warehouseId: string | null;
  description: string | null;
  sheetName: string | null;
  headerRowIndex: number;
  firstDataRowIndex: number;
  columnMappings: MappingRule[];
  activateImmediately: boolean;
}
export interface UpdateDraftBody {
  concurrencyStamp: string;
  name: string | null;
  description: string | null;
  sheetName: string | null;
  headerRowIndex: number | null;
  firstDataRowIndex: number | null;
  columnMappings: MappingRule[];
}
export interface HistoryFilter {
  documentType?: string;
  customerId?: string;
  warehouseId?: string;
  confirmationStatus?: string;
  validationStatus?: string;
  filename?: string;
  page: number;
  pageSize: number;
}

const id = (v: string) => encodeURIComponent(v);

export const importsKey = ['imports'] as const;

export const importsApi = {
  capabilities: (signal?: AbortSignal) => api.get<Capabilities>(`${IMP}/capabilities`, { signal }),
  inspect: (body: FilePayload & { sheetName: string | null; headerRowIndex: number | null }) =>
    api.post<Inspection>(`${IMP}/inspect`, body),

  listMappings: (q: { documentType?: string; status?: string }, signal?: AbortSignal) =>
    api.get<MappingProfile[]>(`${IMP}/mappings`, { query: q, signal }),
  mapping: (profileId: string, signal?: AbortSignal) =>
    api.get<MappingDetail>(`${IMP}/mappings/${id(profileId)}`, { signal }),
  createMapping: (body: CreateMappingBody) => api.post<MappingDetail>(`${IMP}/mappings`, body),
  updateDraft: (profileId: string, versionId: string, body: UpdateDraftBody) =>
    api.put<MappingDetail>(`${IMP}/mappings/${id(profileId)}/versions/${id(versionId)}`, body),
  validateVersion: (profileId: string, versionId: string) =>
    api.post<MappingValidation>(`${IMP}/mappings/${id(profileId)}/versions/${id(versionId)}/validate`),
  /** Stamp is a query parameter (minimal-API simple-type binding), not a body field. */
  activateVersion: (profileId: string, versionId: string, concurrencyStamp: string) =>
    api.post<MappingDetail>(
      `${IMP}/mappings/${id(profileId)}/versions/${id(versionId)}/activate`,
      undefined,
      {
        query: { concurrencyStamp },
      },
    ),
  cloneVersion: (profileId: string, versionId: string, concurrencyStamp: string) =>
    api.post<MappingDetail>(`${IMP}/mappings/${id(profileId)}/versions/${id(versionId)}/clone`, undefined, {
      query: { concurrencyStamp },
    }),
  deactivateMapping: (profileId: string, concurrencyStamp: string) =>
    api.post<MappingDetail>(`${IMP}/mappings/${id(profileId)}/deactivate`, undefined, {
      query: { concurrencyStamp },
    }),

  listBatches: (f: HistoryFilter, signal?: AbortSignal) =>
    api.get<BatchList>(`${IMP}/batches`, { query: { ...f }, signal }),
  batch: (
    batchId: string,
    q: { page: number; pageSize: number; errorsOnly: boolean },
    signal?: AbortSignal,
  ) => api.get<BatchPreview>(`${IMP}/batches/${id(batchId)}`, { query: q, signal }),
  stage: (body: StageBody) => api.post<BatchPreview>(`${IMP}/batches`, body),
  validate: (batchId: string, body: ValidateBody) =>
    api.post<BatchPreview>(`${IMP}/batches/${id(batchId)}/validate`, body),
  candidates: (batchId: string, rowId: string, signal?: AbortSignal) =>
    api.get<SourceCandidate[]>(`${IMP}/batches/${id(batchId)}/rows/${id(rowId)}/candidates`, { signal }),
  resolveSource: (batchId: string, rowId: string, body: ResolveBody) =>
    api.post<BatchPreview>(`${IMP}/batches/${id(batchId)}/rows/${id(rowId)}/resolve-source`, body),
  correct: (batchId: string, rowId: string, body: CorrectBody) =>
    api.post<BatchPreview>(`${IMP}/batches/${id(batchId)}/rows/${id(rowId)}/correct`, body),
  confirm: (batchId: string, body: ConfirmBody) =>
    api.post<ConfirmResult>(`${IMP}/batches/${id(batchId)}/confirm`, body),
  /** Stamp and reason are query parameters (E:368-369). */
  cancel: (batchId: string, concurrencyStamp: string, reason: string) =>
    api.post<ImportBatch>(`${IMP}/batches/${id(batchId)}/cancel`, undefined, {
      query: { concurrencyStamp, reason },
    }),
  exportErrors: (batchId: string, format: 'CSV' | 'XLSX') =>
    getBlob(`${IMP}/batches/${id(batchId)}/errors/export`, { query: { format } }),
  evidence: (batchId: string) => getBlob(`${IMP}/batches/${id(batchId)}/evidence`),
};

// ---------------------------------------------------------------- plain-language vocabulary

export const DOC_TYPES: Record<string, { label: string; blurb: string; creates: string }> = {
  ProductList: {
    label: 'Product list',
    blurb: 'Expected items from a customer before goods arrive.',
    creates: 'a product list',
  },
  GRN: {
    label: 'Goods receipt (GRN)',
    blurb: 'What was actually received into the warehouse.',
    creates: 'a draft goods receipt',
  },
  OutboundRequest: {
    label: 'Outbound request',
    blurb: 'Items a customer wants shipped out.',
    creates: 'an outbound request',
  },
  POD: {
    label: 'Proof of delivery (POD)',
    blurb: 'Delivered, rejected and damaged quantities for a dispatch.',
    creates: 'a proof of delivery',
  },
  VendorStockStatement: {
    label: 'Vendor stock statement',
    blurb: "A warehouse vendor's stock list, compared line by line with our stock. Stock is never adjusted.",
    creates: 'a stock reconciliation',
  },
  CustomerStockStatement: {
    label: 'Customer stock statement',
    blurb: "The customer's own stock list, compared line by line with our stock. Stock is never adjusted.",
    creates: 'a stock reconciliation',
  },
  VendorDailyPalletStatement: {
    label: 'Vendor daily pallet statement',
    blurb: 'Opening, in, out and closing pallets per day from a warehouse vendor, used for storage billing.',
    creates: 'daily pallet records for storage billing',
  },
};
export const docLabel = (t: string) => DOC_TYPES[t]?.label ?? readable(t);

/**
 * FIN-001 guard. Confirm is offered only for document types reviewed to create operational
 * documents with no finance posting (WarehouseImportAdapters.cs: product list, GRN, outbound
 * request, POD — none touch the ledger). A type the server adds later stays unconfirmable here
 * until it is reviewed (API-ISS-024 item 9). DELTA-1221 reviewed: vendor/customer stock statements create
 * a reconciliation run only (no stock adjustment, BE-182); vendor daily pallet statements store daily
 * pallet evidence for the storage calculation (no charge, invoice or posting, BE-185).
 */
export const OPERATIONAL_ONLY_TYPES: ReadonlySet<string> = new Set([
  'ProductList',
  'GRN',
  'OutboundRequest',
  'POD',
  'VendorStockStatement',
  'CustomerStockStatement',
  'VendorDailyPalletStatement',
]);
export const canConfirmType = (t: string) => OPERATIONAL_ONLY_TYPES.has(t);

/** Where the created document opens (existing live warehouse pages). */
export const CREATED_ROUTE: Record<string, string> = {
  ProductList: '/ops/warehouse/product-lists/$id',
  GRN: '/ops/warehouse/grns/$id',
  OutboundRequest: '/ops/warehouse/outbound/$id',
  POD: '/ops/warehouse/pods/$id',
  VendorStockStatement: '/ops/warehouse/reconciliations/$id',
  CustomerStockStatement: '/ops/warehouse/reconciliations/$id',
};

const FIELD_LABELS: Record<string, string> = {
  SKU: 'SKU / item code',
  Description: 'Description',
  Quantity: 'Quantity',
  UOM: 'Unit',
  BatchLot: 'Batch / lot',
  ExpiryDate: 'Expiry date',
  Barcode: 'Barcode',
  ExternalLineRef: 'Line reference',
  GoodQuantity: 'Good quantity',
  DamagedQuantity: 'Damaged quantity',
  OtherConditionQuantity: 'Other condition quantity',
  SerialNumber: 'Serial number',
  RejectedQuantity: 'Rejected quantity',
  DeliveryException: 'Delivery exception',
  EvidenceReference: 'Evidence reference',
  CustomerCode: 'Customer code',
  WarehouseCode: 'Warehouse code',
};
export const fieldLabel = (f: string) => FIELD_LABELS[f] ?? readable(f);

const TRANSFORM_LABELS: Record<string, string> = {
  Trim: 'Trim spaces',
  PreserveText: 'Keep exactly as typed',
  UpperCase: 'UPPER CASE',
  LowerCase: 'lower case',
  ParseDecimal: 'Read as a number',
  ParseDate: 'Read as a date',
  NormalizeBoolean: 'Read as yes / no',
  MapUomAlias: 'Translate unit names',
  MapConditionAlias: 'Translate condition names',
  FixedDefault: 'Use the default value',
};
export const transformLabel = (t: string) => TRANSFORM_LABELS[t] ?? readable(t);

export function readable(s: string): string {
  const w = String(s ?? '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : '';
}

/** Validation status as staff would say it. */
export function checkLabel(s: string): string {
  return (
    {
      Staged: 'Not checked yet',
      Validated: 'Ready',
      ValidationFailed: 'Has errors',
      ResolutionRequired: 'Needs matching',
      RevalidationRequired: 'Check again',
    }[s] ?? readable(s)
  );
}
export function statusLabel(s: string): string {
  return (
    {
      Pending: 'Not confirmed',
      Confirmed: 'Imported',
      PartiallyConfirmed: 'Partly imported',
      Cancelled: 'Cancelled',
    }[s] ?? readable(s)
  );
}

// ---------------------------------------------------------------- pure helpers

/**
 * Header aliases the server already recognises without a mapping (OperationalImportService.cs
 * ResolveField). Used to pre-fill the column matcher so the suggestion equals what the server would do.
 */
const ALIASES: Record<string, string[]> = {
  SKU: ['SKU', 'CustomerSku', 'ItemCode', 'ProductCode', 'Item'],
  Quantity: ['Quantity', 'Qty', 'RequestedQuantity', 'DeliveredQuantity', 'ExpectedQuantity'],
  UOM: ['UOM', 'UomCode', 'SourceUomCode', 'Unit'],
  BatchLot: ['BatchLot', 'Batch', 'Lot', 'BatchNumber'],
  ExpiryDate: ['ExpiryDate', 'Expiry'],
  Description: ['Description', 'ItemDescription'],
  Barcode: ['Barcode', 'EAN', 'UPC'],
  SerialNumber: ['SerialNumber', 'Serial', 'SerialNo'],
  ExternalLineRef: ['ExternalLineRef', 'DispatchLineRef', 'SourceLineRef', 'LineRef'],
  GoodQuantity: ['GoodQuantity', 'GoodQty'],
  DamagedQuantity: ['DamagedQuantity', 'DamagedQty'],
  OtherConditionQuantity: ['OtherConditionQuantity', 'HeldQty'],
  RejectedQuantity: ['RejectedQuantity', 'RejectedQty'],
  DeliveryException: ['DeliveryException', 'DeliveryExceptionCode', 'ExceptionCode'],
  EvidenceReference: ['EvidenceReference', 'PodReference', 'EvidenceRef'],
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Source header → target field ('' = not imported). Each target is used at most once. */
export type ColumnChoice = Record<string, string>;

export function autoMatch(headers: string[], targets: string[]): ColumnChoice {
  const out: ColumnChoice = {};
  const used = new Set<string>();
  for (const h of headers) {
    const n = norm(h);
    const hit = targets.find(
      (t) => !used.has(t) && (norm(t) === n || (ALIASES[t] ?? []).some((a) => norm(a) === n)),
    );
    out[h] = hit ?? '';
    if (hit) used.add(hit);
  }
  return out;
}

/** Choice → TargetField → SourceHeader dictionary for ValidateImportV2Request.columnMappings. */
export function toColumnMappings(choice: ColumnChoice): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [header, target] of Object.entries(choice)) if (target) out[target] = header;
  return out;
}

/** Choice (+ optional clean-up per header) → ImportColumnMappingRule[] for a mapping profile. */
export function toRules(
  choice: ColumnChoice,
  required: string[],
  transforms: Record<string, string> = {},
): MappingRule[] {
  return Object.entries(choice)
    .filter(([, t]) => !!t)
    .map(([header, t]) => ({
      targetField: t,
      sourceHeader: header,
      transformation: transforms[header] || null,
      required: required.includes(t),
    }));
}

/** Rules (either PascalCase JSON array or legacy `{target: header}` object) → choice + clean-ups. */
export function fromRulesJson(json: string | null | undefined): {
  choice: ColumnChoice;
  transforms: Record<string, string>;
} {
  const choice: ColumnChoice = {};
  const transforms: Record<string, string> = {};
  if (!json) return { choice, transforms };
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { choice, transforms };
  }
  if (Array.isArray(parsed)) {
    for (const r of parsed as Record<string, unknown>[]) {
      const t = String(r.TargetField ?? r.targetField ?? '');
      const h = r.SourceHeader ?? r.sourceHeader;
      if (!t || typeof h !== 'string' || !h) continue;
      choice[h] = t;
      const tr = r.Transformation ?? r.transformation;
      if (typeof tr === 'string' && tr) transforms[h] = tr;
    }
  } else if (parsed && typeof parsed === 'object') {
    for (const [t, h] of Object.entries(parsed as Record<string, unknown>))
      if (typeof h === 'string' && h) choice[h] = t;
  }
  return { choice, transforms };
}

/** Problems with a choice: required targets not matched and targets matched twice. */
export function choiceProblems(choice: ColumnChoice, required: string[]) {
  const counts = new Map<string, number>();
  for (const t of Object.values(choice)) if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
  return {
    missing: required.filter((r) => !counts.has(r)),
    duplicates: [...counts].filter(([, n]) => n > 1).map(([t]) => t),
  };
}

export interface Issue {
  code: string;
  severity: string;
  message: string;
  field: string | null;
  suggestion: string | null;
}
/** `structuredErrorsJson` (List<StructuredImportIssueDto>, PascalCase) with `errorsJson` as fallback. */
export function rowIssues(structured: string | null | undefined, plain?: string | null): Issue[] {
  const parse = (s: string | null | undefined): unknown => {
    if (!s) return undefined;
    try {
      return JSON.parse(s);
    } catch {
      return s;
    }
  };
  const x = parse(structured);
  if (Array.isArray(x) && x.length)
    return (x as Record<string, unknown>[]).map((i) => ({
      code: String(i.Code ?? i.code ?? ''),
      severity: String(i.Severity ?? i.severity ?? 'Error'),
      message: String(i.Message ?? i.message ?? ''),
      field: (i.Field ?? i.field ?? null) as string | null,
      suggestion: (i.SuggestedResolution ?? i.suggestedResolution ?? null) as string | null,
    }));
  const y = parse(plain);
  const list = Array.isArray(y) ? y : y == null ? [] : [y];
  return list.map((m) => ({
    code: '',
    severity: 'Error',
    message: typeof m === 'string' ? m : String((m as Record<string, unknown>)?.message ?? ''),
    field: null,
    suggestion: null,
  }));
}

/** Original cell values of a staged row (`{"Values":{…},"Meta":{…}}` or a flat object). */
export function rawValues(json: string | null | undefined): Record<string, string> {
  if (!json) return {};
  try {
    const x = JSON.parse(json) as Record<string, unknown>;
    const vals = (x.Values ?? x.values ?? x) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(vals)
        .filter(([k]) => k !== 'Meta' && k !== 'meta')
        .map(([k, v]) => [k, v == null ? '' : String(v)]),
    );
  } catch {
    return {};
  }
}

/** Short safe code from a name ("Acme GRN layout" → "ACME-GRN-LAYOUT-4F2A"); not a document number. */
export function profileCode(name: string, suffix = Math.random().toString(16).slice(2, 6)): string {
  const base = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return `${base || 'MAP'}-${suffix.toUpperCase()}`;
}

/** A file name safe to save: no path parts, control or reserved characters; keeps the extension. */
export function safeFileName(name: string | null | undefined, fallback: string): string {
  const raw = String(name ?? '')
    .split(/[\\/]/)
    .pop()!
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*]+/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);
  return raw || fallback;
}

/** Read an uploaded file into the JSON wire form (base64 for XLSX, text for CSV). */
export function readImportFile(file: File): Promise<FilePayload> {
  const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv';
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('The file could not be read.'));
    r.onload = () => {
      const s = String(r.result ?? '');
      resolve({
        sourceFileName: file.name,
        fileFormat: isCsv ? 'CSV' : 'XLSX',
        base64FileContent: isCsv ? null : s.slice(s.indexOf(',') + 1),
        csvContent: isCsv ? s : null,
      });
    };
    if (isCsv) r.readAsText(file);
    else r.readAsDataURL(file);
  });
}

/** Save a downloaded file. The object URL is revoked right after the click. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/** "Excel (.xlsx) or CSV, up to 5 MB and 5,000 rows. …" */
export function fileHint(maxBytes?: number, maxRows?: number): string {
  const mb = Math.round(((maxBytes ?? 5 * 1024 * 1024) / 1024 / 1024) * 10) / 10;
  const rows = (maxRows ?? 5000).toLocaleString('en-US');
  return `Excel (.xlsx) or CSV, up to ${mb} MB and ${rows} rows. Files with macros or unsafe content are refused.`;
}

export const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
