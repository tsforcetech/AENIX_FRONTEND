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

/** "defaultPaymentTermsId" → "Default payment terms", "trn" → "TRN". */
export function humanize(name: string): string {
  const ACR: Record<string, string> = {
    trn: 'TRN',
    vat: 'VAT',
    uom: 'UOM',
    url: 'URL',
    id: 'ID',
    iso: 'ISO',
    sla: 'SLA',
    utc: 'UTC',
    gps: 'GPS',
    po: 'PO',
  };
  const words = name
    .replace(/Id$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(' ')
    .filter(Boolean)
    .map((w) => ACR[w.toLowerCase()] ?? w.toLowerCase());
  const s = words.join(' ');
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
