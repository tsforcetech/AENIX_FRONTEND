import contract from './schemas.json';

/**
 * Canonical AENIX contract subset (scripts/sync-contract.mjs). Forms are generated from the
 * published request schemas so field names, types and nullability match the server exactly.
 */
export const CONTRACT_VERSION: string = contract.contractVersion;
export const CONTRACT_SHA256: string = contract.sha256;

interface JsonSchema {
  type?: string | string[];
  format?: string;
  required?: string[];
  properties?: Record<string, JsonSchema>;
  default?: unknown;
  pattern?: string;
  items?: JsonSchema;
  $ref?: string;
  oneOf?: JsonSchema[];
}

const SCHEMAS = contract.schemas as Record<string, JsonSchema>;

export type FieldKind = 'text' | 'number' | 'integer' | 'boolean' | 'date' | 'datetime' | 'uuid' | 'json';

export interface ContractField {
  name: string;
  kind: FieldKind;
  /** The value may be null on the wire. */
  nullable: boolean;
  /** Must be filled in by the user: present in `required` and not nullable (booleans never). */
  mustFill: boolean;
  default?: unknown;
}

function types(s: JsonSchema): string[] {
  if (s.oneOf) return s.oneOf.flatMap(types);
  if (s.$ref) return ['object'];
  return Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
}

function kindOf(s: JsonSchema): FieldKind {
  const t = types(s).filter((x) => x !== 'null');
  if (t.includes('boolean')) return 'boolean';
  if (t.includes('integer')) return 'integer';
  if (t.includes('number')) return 'number';
  if (t.includes('object') || t.includes('array')) return 'json';
  if (s.format === 'uuid') return 'uuid';
  if (s.format === 'date') return 'date';
  if (s.format === 'date-time') return 'datetime';
  return 'text';
}

export function hasSchema(name: string): boolean {
  return !!SCHEMAS[name];
}

/** Fields of a contract schema, in contract order. Throws for an unknown schema (never guess). */
export function contractFields(name: string): ContractField[] {
  const s = SCHEMAS[name];
  if (!s?.properties) throw new Error(`Contract schema ${name} not found`);
  const req = new Set(s.required ?? []);
  return Object.entries(s.properties).map(([field, p]) => {
    const kind = kindOf(p);
    const nullable = types(p).includes('null');
    return {
      name: field,
      kind,
      nullable,
      mustFill: kind !== 'boolean' && req.has(field) && !nullable,
      default: p.default,
    };
  });
}

const ACRONYMS: Record<string, string> = {
  trn: 'TRN',
  vat: 'VAT',
  uom: 'UOM',
  url: 'URL',
  uri: 'URI',
  id: 'ID',
  iso: 'ISO',
  sla: 'SLA',
  gps: 'GPS',
  po: 'PO',
  pod: 'POD',
  grn: 'GRN',
  asn: 'ASN',
  sku: 'SKU',
  skus: 'SKUs',
  hs: 'HS',
  un: 'UN',
  locode: 'LOCODE',
  gl: 'GL',
  fx: 'FX',
  ap: 'AP',
  ar: 'AR',
  aed: 'AED',
  mfa: 'MFA',
  iban: 'IBAN',
  swift: 'SWIFT',
  bic: 'BIC',
  cbm: 'CBM',
  kpi: 'KPI',
  kpis: 'KPIs',
  csv: 'CSV',
  qr: 'QR',
  sql: 'SQL',
  pdc: 'PDC',
};
const UNITS: Record<string, string> = { kg: 'kg', km: 'km', cm: 'cm', sqm: 'sqm', ms: 'ms', px: 'px' };

/**
 * Plain-language label for a contract field name. DTO plumbing (Id, Utc, Json, Masked) is dropped,
 * "is" flags read as the flag, acronyms are upper-cased, units stay lower-case:
 * "defaultPaymentTermsId" → "Default payment terms", "trn" → "TRN", "isActive" → "Active",
 * "plannedDepartureUtc" → "Planned departure", "roleIds" → "Roles", "surchargePct" → "Surcharge %",
 * "PENDING_APPROVAL" / "pending_approval" → "Pending approval".
 */
export function humanize(name: string): string {
  let n = name.trim();
  if (!n) return '';
  // Short codes ("FCL", "AE") are already readable.
  if (/^[A-Z0-9]{1,3}$/.test(n)) return n;
  // snake_case, kebab-case and SCREAMING_CASE values (statuses, enum codes).
  if (/[_-]/.test(n) || /^[A-Z0-9]+$/.test(n)) n = n.toLowerCase().replace(/[_-]+/g, ' ');
  n = n
    .replace(/Ids$/, 's')
    .replace(/Id$/, '')
    .replace(/Json$/, '')
    .replace(/Masked$/, '')
    .replace(/Utc$/, '')
    .replace(/Utc(?=[A-Z])/g, '')
    .replace(/^is(?=[A-Z])/, '')
    .replace(/WhatsApp/g, 'Whatsapp')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([a-z])(\d)$/, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  const words = n
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const l = w.toLowerCase();
      if (l === 'pct') return '%';
      if (l === 'whatsapp') return 'WhatsApp';
      return ACRONYMS[l] ?? UNITS[l] ?? l;
    });
  // "categorys" from "categoryIds" → "categories".
  const last = words.length - 1;
  if (last >= 0 && /[^aeiou]ys$/.test(words[last]!)) words[last] = words[last]!.replace(/ys$/, 'ies');
  const s = words.join(' ').replace(/ %$/, ' %');
  if (!s) return name;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export type FormValues = Record<string, string | boolean>;

/** Initial form state: from an existing row (edit) or schema defaults (create). */
export function initialValues(fields: ContractField[], row?: Record<string, unknown>): FormValues {
  const v: FormValues = {};
  for (const f of fields) {
    const cur = row?.[f.name];
    if (f.kind === 'boolean') v[f.name] = typeof cur === 'boolean' ? cur : f.default === true;
    else if (f.kind === 'json') v[f.name] = cur == null ? '' : JSON.stringify(cur);
    else if (f.kind === 'date' && typeof cur === 'string') v[f.name] = cur.slice(0, 10);
    else if (f.kind === 'datetime' && typeof cur === 'string') v[f.name] = cur.slice(0, 16);
    else if (cur == null && !row && (typeof f.default === 'string' || typeof f.default === 'number'))
      v[f.name] = String(f.default);
    else v[f.name] = cur == null ? '' : String(cur);
  }
  return v;
}

/** Client checks only for what the contract states; the server stays the authority. */
export function validate(fields: ContractField[], v: FormValues): Record<string, string> {
  const errs: Record<string, string> = {};
  for (const f of fields) {
    const raw = v[f.name];
    if (typeof raw === 'boolean') continue;
    const s = (raw ?? '').trim();
    if (!s) {
      if (f.mustFill) errs[f.name] = `Enter ${humanize(f.name).toLowerCase()}`;
      continue;
    }
    if ((f.kind === 'number' || f.kind === 'integer') && !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s))
      errs[f.name] = 'Enter a number';
    else if (f.kind === 'integer' && s.includes('.')) errs[f.name] = 'Enter a whole number';
    else if (f.kind === 'json') {
      try {
        JSON.parse(s);
      } catch {
        errs[f.name] = 'Enter valid JSON';
      }
    }
  }
  return errs;
}

/**
 * Request body: trimmed strings; empty optional values → null (never "" or 0); numbers keep the
 * typed decimal string so no precision is lost (the contract accepts number or string).
 */
export function toRequestBody(
  fields: ContractField[],
  v: FormValues,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.name in extra) continue;
    const raw = v[f.name];
    if (f.kind === 'boolean') {
      body[f.name] = raw === true;
      continue;
    }
    const s = typeof raw === 'string' ? raw.trim() : '';
    if (!s) {
      body[f.name] = null;
      continue;
    }
    if (f.kind === 'integer') body[f.name] = Number(s);
    else if (f.kind === 'json') body[f.name] = JSON.parse(s) as unknown;
    else if (f.kind === 'datetime') body[f.name] = new Date(s).toISOString();
    else body[f.name] = s;
  }
  return { ...body, ...extra };
}

/**
 * DELTA-1221: the contract added optional reference fields (customer project, warehouse, planned vendor,
 * bank account…) to many requests. Without a lookup they would render as a box asking for a raw record
 * reference, so they are hidden until a screen wires a picker. Their value still round-trips from the
 * loaded record, so an edit keeps what is saved.
 */
export const isOrphanReference = (f: ContractField, lookups?: Record<string, unknown>) =>
  f.kind === 'uuid' && !f.mustFill && !lookups?.[f.name];
