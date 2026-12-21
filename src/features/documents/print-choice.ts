import { AUDIENCES, LANGUAGES, newKey, type DocumentTemplate, type GenerateRequest } from './documents-api';

/**
 * The Print dialog's choices (UX-005): layout, language and copy. The last choice per document type is
 * remembered on this device so the next print is "Print → Enter". Only these three plain values are
 * stored (no record data, no tokens); they are checked against what is available when read back.
 */
export interface PrintChoice {
  /** A layout id; null = the company default layout for the copy and language. */
  templateId: string | null;
  language: string;
  audience: string;
  /** BE-150: print net prices only (no discount column). Not remembered; asked per print. */
  netPricesOnly?: boolean;
}

/** Document types whose printout can hide discounts (DocumentSourceResolver showNetPricesOnly, BE-150). */
export const NET_PRICE_DOCS = [
  'QUOTATION',
  'CONTRACT',
  'SALES_ORDER',
  'SERVICE_ORDER',
  'SALES_INVOICE',
  'TAX_INVOICE',
];
export const offersNetPrices = (code: string) => NET_PRICE_DOCS.includes(code.toUpperCase());

export const printChoiceKey = (documentTypeCode: string) => `aenix.print.${documentTypeCode.toUpperCase()}`;

const SAFE_ID = /^[A-Za-z0-9_.:-]{1,100}$/;
const isLanguage = (v: unknown): v is string => LANGUAGES.some((l) => l.value === v);
const isAudience = (v: unknown): v is string => (AUDIENCES as readonly unknown[]).includes(v);

function storage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** The remembered choice for a document type, or undefined when there is none (or it is unreadable). */
export function readPrintChoice(
  documentTypeCode: string,
  store: Storage | undefined = storage(),
): Partial<PrintChoice> | undefined {
  try {
    const raw = store?.getItem(printChoiceKey(documentTypeCode));
    if (!raw) return undefined;
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object') return undefined;
    const o = v as Record<string, unknown>;
    const out: Partial<PrintChoice> = {};
    if (o.templateId === null || (typeof o.templateId === 'string' && SAFE_ID.test(o.templateId)))
      out.templateId = o.templateId;
    if (isLanguage(o.language)) out.language = o.language;
    if (isAudience(o.audience)) out.audience = o.audience;
    return Object.keys(out).length ? out : undefined;
  } catch {
    return undefined;
  }
}

/** Remember the choice for next time. Failures (private mode, full storage) are ignored. */
export function writePrintChoice(
  documentTypeCode: string,
  choice: PrintChoice,
  store: Storage | undefined = storage(),
): void {
  try {
    const value: PrintChoice = {
      templateId: choice.templateId && SAFE_ID.test(choice.templateId) ? choice.templateId : null,
      language: isLanguage(choice.language) ? choice.language : 'en',
      audience: isAudience(choice.audience) ? choice.audience : 'Internal',
    };
    store?.setItem(printChoiceKey(documentTypeCode), JSON.stringify(value));
  } catch {
    // Not remembering is fine.
  }
}

/** The starting language and copy: the remembered ones when still offered, else English and `fallbackAudience`. */
export function initialChoice(
  saved: Partial<PrintChoice> | undefined,
  audiences: readonly string[],
  fallbackAudience: string,
): { language: string; audience: string } {
  return {
    language: saved?.language && isLanguage(saved.language) ? saved.language : 'en',
    audience: saved?.audience && audiences.includes(saved.audience) ? saved.audience : fallbackAudience,
  };
}

export interface LayoutOption {
  /** '' = the company default layout (sent as templateId null). */
  value: string;
  label: string;
}

/**
 * Layouts for one copy and language: the company default first (named after the default layout when the
 * company has marked one), then the other active layouts.
 */
export function layoutOptions(templates: readonly DocumentTemplate[], language: string): LayoutOption[] {
  const active = templates.filter((t) => t.status === 'Active' && t.language === language);
  const def = active.find((t) => t.isDefault);
  return [
    { value: '', label: def ? `${def.name} (default)` : 'Company default layout' },
    ...active
      .filter((t) => t !== def)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => ({ value: t.id, label: t.name })),
  ];
}

/** The layout to show selected: the chosen one when it is still offered, else the company default. */
export function effectiveLayout(choice: string | null | undefined, options: readonly LayoutOption[]): string {
  return choice && options.some((o) => o.value === choice) ? choice : '';
}

/** The generate / preview request for a record. A fresh idempotency key per final print. */
export function printRequest(
  target: { documentTypeCode: string; sourceResourceId: string },
  choice: PrintChoice,
  draft: boolean,
  key: string = newKey(),
): GenerateRequest {
  return {
    documentTypeCode: target.documentTypeCode,
    sourceResourceId: target.sourceResourceId,
    audience: choice.audience,
    outputFormat: 'PDF',
    language: choice.language,
    templateId: choice.templateId || null,
    isDraftPreview: draft,
    idempotencyKey: draft ? null : key,
    ...(choice.netPricesOnly && offersNetPrices(target.documentTypeCode) ? { showNetPricesOnly: true } : {}),
  };
}
