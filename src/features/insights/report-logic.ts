import type { ReportColumn, ReportFilter, ReportFilterMetadata, ReportRow } from './reporting-api';

/**
 * Pure helpers for the report runner and dashboards (unit tested). The catalogue declares each
 * report's filters by their ReportFilterRequest name (PascalCase, e.g. "CustomerId"); the form is
 * generated from that list. Nothing here computes a business total: totals come from the server.
 */

export type FilterKind = 'date' | 'lookup' | 'text' | 'choice';

export interface FilterSpec {
  /** Catalogue name, e.g. "CustomerId". */
  name: string;
  /** ReportFilterRequest property on the wire, e.g. "customerId". */
  prop: keyof ReportFilter;
  label: string;
  kind: FilterKind;
  /** Where the choices come from (see lookups.tsx). */
  lookup?: string;
  hint?: string;
  /** 'choice': the only values the server accepts (BE-075 enumValues). */
  options?: string[];
  /** The server requires this filter (BE-075). */
  required?: boolean;
}

const SPECS: Record<string, Omit<FilterSpec, 'name' | 'prop'>> = {
  FromDate: { label: 'From', kind: 'date' },
  ToDate: { label: 'To', kind: 'date' },
  AsOfDate: { label: 'As of', kind: 'date' },
  ComparisonFromDate: { label: 'Compare from', kind: 'date' },
  ComparisonToDate: { label: 'Compare to', kind: 'date' },
  CustomerId: { label: 'Customer', kind: 'lookup', lookup: 'customers' },
  VendorId: { label: 'Vendor', kind: 'lookup', lookup: 'vendors' },
  EmployeeId: { label: 'Employee', kind: 'lookup', lookup: 'employees' },
  ServiceId: { label: 'Service', kind: 'lookup', lookup: 'services' },
  ServiceCategoryId: { label: 'Service category', kind: 'lookup', lookup: 'service-categories' },
  CustomerCategoryId: { label: 'Customer category', kind: 'lookup', lookup: 'customer-categories' },
  DivisionId: { label: 'Division', kind: 'lookup', lookup: 'divisions' },
  BranchId: { label: 'Branch', kind: 'lookup', lookup: 'branches' },
  CostCentreId: { label: 'Cost centre', kind: 'lookup', lookup: 'cost-centres' },
  WarehouseId: { label: 'Warehouse', kind: 'lookup', lookup: 'warehouses' },
  VehicleId: { label: 'Vehicle', kind: 'lookup', lookup: 'vehicles' },
  DriverId: { label: 'Driver', kind: 'lookup', lookup: 'drivers' },
  CurrencyCode: { label: 'Currency', kind: 'lookup', lookup: 'currencies' },
  ContractId: { label: 'Contract', kind: 'lookup', lookup: 'contracts' },
  ProjectId: { label: 'Project', kind: 'lookup', lookup: 'projects' },
  JobId: { label: 'Job', kind: 'lookup', lookup: 'jobs' },
  FinancialYearId: { label: 'Financial year', kind: 'lookup', lookup: 'financial-years' },
  ProductId: { label: 'Product', kind: 'lookup', lookup: 'products' },
  Status: { label: 'Status', kind: 'text', hint: 'Exactly as shown in the Status column, e.g. Open.' },
};

const camel = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Form fields for a report's declared filters, dates first. A declared id filter with no known
 * picker is left out (ids are never typed by hand); unknown non-id filters become text fields.
 */
export function filterSpecs(supported: readonly string[]): { fields: FilterSpec[]; skipped: string[] } {
  const fields: FilterSpec[] = [];
  const skipped: string[] = [];
  for (const name of supported) {
    const s = SPECS[name];
    if (s) fields.push({ name, prop: camel(name) as keyof ReportFilter, ...s });
    else if (/Id$/.test(name)) skipped.push(name);
    else fields.push({ name, prop: camel(name) as keyof ReportFilter, label: humanize(name), kind: 'text' });
  }
  const rank = (f: FilterSpec) => (f.kind === 'date' ? 0 : f.kind === 'lookup' ? 1 : 2);
  return { fields: fields.sort((a, b) => rank(a) - rank(b)), skipped };
}

/**
 * BE-075: form fields from the catalogue's typed filter metadata. Known filters keep their picker;
 * enumerated values become a choice list; dates are date fields; an id filter with no picker is left
 * out (ids are never typed). Without metadata the older name list is used (filterSpecs).
 */
export function filterSpecsFor(def: {
  supportedFilters: readonly string[];
  filterMetadata?: readonly ReportFilterMetadata[] | null;
}): { fields: FilterSpec[]; skipped: string[] } {
  const meta = def.filterMetadata?.filter((m) => m?.name);
  if (!meta?.length) return filterSpecs(def.supportedFilters);
  const fields: FilterSpec[] = [];
  const skipped: string[] = [];
  for (const m of meta) {
    const name = m.name.charAt(0).toUpperCase() + m.name.slice(1);
    const prop = camel(name) as keyof ReportFilter;
    const base = SPECS[name];
    const type = m.dataType.toLowerCase();
    const required = !!m.required;
    if (m.enumValues?.length)
      fields.push({
        name,
        prop,
        label: base?.label ?? humanize(name),
        kind: 'choice',
        options: [...m.enumValues],
        required,
      });
    else if (base)
      fields.push({ name, prop, ...base, hint: base.kind === 'text' ? undefined : base.hint, required });
    else if (/date/.test(type)) fields.push({ name, prop, label: humanize(name), kind: 'date', required });
    else if (/guid|uuid/.test(type) || /Id$/.test(name)) skipped.push(name);
    else fields.push({ name, prop, label: humanize(name), kind: 'text', required });
  }
  const rank = (f: FilterSpec) =>
    f.kind === 'date' ? 0 : f.kind === 'lookup' ? 1 : f.kind === 'choice' ? 2 : 3;
  return { fields: fields.sort((a, b) => rank(a) - rank(b)), skipped };
}

/** First required filter left empty, as a message, or undefined. */
export function missingRequired(values: FilterValues, fields: readonly FilterSpec[]): string | undefined {
  const f = fields.find((x) => x.required && !values[x.name]?.trim());
  return f ? `Fill in “${f.label}” to run this report.` : undefined;
}

/**
 * BE-075 drill-through: a result row that names its source record (resourceType + resourceId) opens
 * that record's screen. Only record kinds with a screen here are linked.
 */
export function rowRecordLink(row: ReportRow): { to: string; params: Record<string, string> } | undefined {
  const type = cellValue(row, 'resourceType');
  const id = cellValue(row, 'resourceId');
  if (typeof type !== 'string' || typeof id !== 'string' || !id) return undefined;
  switch (type) {
    case 'Enquiry':
      return { to: '/crm/enquiries/$id', params: { id } };
    case 'Quotation':
      return { to: '/crm/quotations/$id', params: { id } };
    case 'SalesOrder':
      return { to: '/crm/sales-orders/$id', params: { id } };
    case 'Contract':
      return { to: '/crm/contracts/$id', params: { id } };
    case 'CustomerProject':
      return { to: '/crm/projects/$id', params: { id } };
    case 'Job':
      return { to: '/ops/jobs/$jobId', params: { jobId: id } };
    case 'PurchaseOrder':
      return { to: '/ops/purchase-orders/$poId', params: { poId: id } };
    case 'BillableCharge':
      return { to: '/ops/billing/charges/$id', params: { id } };
    default:
      return undefined;
  }
}

export function humanize(s: string): string {
  const w = s
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim();
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : s;
}

export type FilterValues = Record<string, string>;

/** Form values → request body: only declared filters, blanks dropped, plus paging. */
export function toRequest(
  values: FilterValues,
  fields: readonly FilterSpec[],
  page = 1,
  pageSize = 50,
): ReportFilter {
  const body: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name]?.trim();
    if (v) body[f.prop] = v;
  }
  return { ...(body as ReportFilter), page, pageSize };
}

/** Client-side form check: the server also rejects From after To. */
export function validateFilters(values: FilterValues): string | undefined {
  const pairs: [string, string][] = [
    ['FromDate', 'ToDate'],
    ['ComparisonFromDate', 'ComparisonToDate'],
  ];
  for (const [a, b] of pairs) {
    const from = values[a];
    const to = values[b];
    if (from && to && from > to) return 'The start date must be on or before the end date.';
  }
  return undefined;
}

/** Saved-filter payload: the form values, as JSON. Unknown or non-string entries are ignored on read. */
export const toPayload = (values: FilterValues) =>
  JSON.stringify(Object.fromEntries(Object.entries(values).filter(([, v]) => v?.trim())));

export function fromPayload(json: string, fields: readonly FilterSpec[]): FilterValues {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: FilterValues = {};
  const obj = parsed as Record<string, unknown>;
  for (const f of fields) {
    // Accept both the catalogue name and the wire name (payloads saved by other clients).
    const v = obj[f.name] ?? obj[f.prop];
    if (typeof v === 'string' && v.trim()) out[f.name] = v.trim().slice(0, 200);
  }
  return out;
}

// ---------- cells ----------
/** Row value for a column key; rows normally keep the column's PascalCase key, camelCase tolerated. */
export function cellValue(row: ReportRow, key: string): unknown {
  if (key in row) return row[key];
  const c = camel(key);
  return c in row ? row[c] : undefined;
}

/** Number from a JSON number or numeric string; anything else is null (never NaN). */
export function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  return null;
}

// ---------- drill-down ----------
/**
 * Row-level drill-down: when a row carries ids for filters the report supports (e.g. CustomerId),
 * narrow the drill-down to them. Returns null when the row carries none (report-level only).
 */
export function rowDrillValues(row: ReportRow, supported: readonly string[]): FilterValues | null {
  const out: FilterValues = {};
  for (const name of supported) {
    if (!/Id$/.test(name)) continue;
    const v = cellValue(row, name);
    if (typeof v === 'string' && v) out[name] = v;
  }
  return Object.keys(out).length ? out : null;
}

// ---------- schedules ----------
export type ScheduleType = 'Daily' | 'Weekly' | 'Monthly' | 'OneTime';
export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export interface ScheduleInput {
  type: ScheduleType;
  /** HH:mm (24h) in the schedule's time zone. */
  time: string;
  weekday?: string;
  /** "1"…"31" or "END" (last day of the month). */
  monthDay?: string;
  /** yyyy-MM-ddTHH:mm for a one-time run. */
  onceAt?: string;
}

/** ScheduleExpression in the grammar SchedulerService.ComputeNextOccurrenceUtc accepts; undefined if incomplete. */
export function scheduleExpression(s: ScheduleInput): string | undefined {
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (s.type === 'OneTime')
    return s.onceAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s.onceAt) ? `ONCE:${s.onceAt}` : undefined;
  if (!hhmm.test(s.time)) return undefined;
  if (s.type === 'Daily') return `DAILY:${s.time}`;
  if (s.type === 'Weekly')
    return s.weekday && (WEEKDAYS as readonly string[]).includes(s.weekday)
      ? `WEEKLY:${s.weekday}@${s.time}`
      : undefined;
  const d = s.monthDay ?? '';
  if (d === 'END' || (/^\d{1,2}$/.test(d) && Number(d) >= 1 && Number(d) <= 31))
    return `MONTHLY:${d}@${s.time}`;
  return undefined;
}

/** "WEEKLY:Monday@07:00" → "Every Monday at 07:00". */
export function describeSchedule(type: string, expr: string): string {
  const [, rest = ''] = /^[A-Z]+:(.*)$/i.exec(expr) ?? [];
  const [a = '', b = ''] = rest.split('@');
  switch (type.toLowerCase()) {
    case 'daily':
      return `Every day at ${rest}`;
    case 'weekly':
      return `Every ${a} at ${b}`;
    case 'monthly':
      return a.toUpperCase() === 'END' ? `Last day of each month at ${b}` : `Day ${a} of each month at ${b}`;
    case 'onetime':
      return `Once, ${rest.replace('T', ' at ')}`;
    case 'interval':
      return `Every ${rest} minutes`;
    default:
      return expr;
  }
}

/** Period modes ScheduledReportAndExportService.ResolvePeriod understands. */
export const PERIOD_MODES = [
  { value: 'PreviousDay', label: 'Previous day' },
  { value: 'PreviousWeek', label: 'Previous 7 days' },
  { value: 'PreviousMonth', label: 'Previous month' },
  { value: 'CurrentMonth', label: 'Month to date' },
] as const;

// ---------- dashboards ----------
/**
 * Date-range presets stored in the dashboard preference. The server stores the text and never
 * interprets it, so the frontend turns it into From/To (API-ISS-023 item 3).
 */
export const DATE_PRESETS = [
  { value: 'CurrentMonth', label: 'This month' },
  { value: 'PreviousMonth', label: 'Last month' },
  { value: 'YearToDate', label: 'Year to date' },
] as const;
export const COMPARISON_PRESETS = [
  { value: 'PreviousPeriod', label: 'Previous period' },
  { value: 'PreviousMonth', label: 'Same days last month' },
  { value: 'PreviousYear', label: 'Same period last year' },
  { value: 'None', label: 'No comparison' },
] as const;

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** From/To for a preset, as calendar dates relative to `today` (yyyy-MM-dd). */
export function presetRange(preset: string, today: string): { fromDate: string; toDate: string } {
  const [y, m] = today.split('-').map(Number) as [number, number];
  if (preset === 'PreviousMonth') {
    const first = new Date(Date.UTC(y, m - 2, 1));
    const last = new Date(Date.UTC(y, m - 1, 0));
    return { fromDate: iso(first), toDate: iso(last) };
  }
  if (preset === 'YearToDate') return { fromDate: `${y}-01-01`, toDate: today };
  return { fromDate: `${today.slice(0, 7)}-01`, toDate: today };
}

/** Layout preference (frontend-owned JSON in layoutConfigJson): which KPI cards are hidden. */
export interface DashboardLayout {
  hiddenKpis: string[];
}
export function parseLayout(json: string | null | undefined): DashboardLayout {
  try {
    const v = JSON.parse(json ?? '{}') as { hiddenKpis?: unknown };
    return {
      hiddenKpis: Array.isArray(v.hiddenKpis) ? v.hiddenKpis.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return { hiddenKpis: [] };
  }
}

/** Whether a KPI movement is good news, given its favourable direction (Up/Down/Neutral). */
export function movementTone(direction: string | null, favorable: string): 'good' | 'bad' | 'neutral' {
  if (!direction || direction === 'Flat' || direction === 'Unavailable') return 'neutral';
  if (favorable !== 'Up' && favorable !== 'Down') return 'neutral';
  return direction === favorable ? 'good' : 'bad';
}

// ---------- exceptions ----------
/**
 * Exception and KPI action routes are backend-shaped (e.g. "/operations/jobs/{id}"). Map the ones
 * that have a live screen; anything else gets no link (API-ISS-023 item 4).
 */
export function frontendRoute(actionRoute: string | null | undefined): string | undefined {
  if (!actionRoute || !actionRoute.startsWith('/') || actionRoute.startsWith('//')) return undefined;
  const rules: [RegExp, (m: RegExpExecArray) => string][] = [
    [/^\/operations\/jobs\/([\w-]+)$/, (m) => `/ops/jobs/${m[1]}`],
    [/^\/operations\/jobs\/?$/, () => '/ops/jobs'],
    [/^\/warehouse(\/.*)?$/, () => '/ops/warehouse'],
    [/^\/commercial\/quotations\/([\w-]+)$/, (m) => `/crm/quotations/${m[1]}`],
    [/^\/reports\/(RPT-[\w-]+)$/, (m) => `/reports/${m[1]}`],
  ];
  for (const [re, to] of rules) {
    const m = re.exec(actionRoute);
    if (m) return to(m);
  }
  return undefined;
}

export const SEVERITY_ORDER = ['Critical', 'High', 'Medium', 'Low', 'Warning', 'Informational'] as const;

/** Safe download name: letters, digits, dot, dash, underscore; extension from the content type. */
export function safeFileName(name: string | undefined, fallbackBase: string, contentType: string): string {
  const ext = /pdf/i.test(contentType)
    ? 'pdf'
    : /spreadsheetml|excel/i.test(contentType)
      ? 'xlsx'
      : /csv/i.test(contentType)
        ? 'csv'
        : 'bin';
  const base = (name ?? '').split(/[\\/]/).pop() ?? '';
  const clean = base
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, 120);
  if (clean && /\.[A-Za-z0-9]{2,5}$/.test(clean)) return clean;
  const fb = fallbackBase.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 100) || 'report';
  return `${fb}.${ext}`;
}

export type { ReportColumn };

/**
 * Executive/module dashboard messages (FE-03, handoff v1.7 §6.4): an empty dashboard is explained as
 * hidden by the user, restricted for their access, or simply no data — never as an error.
 */
export interface DashboardNotice {
  kind: 'empty' | 'denied';
  title: string;
  description: string;
}

export function restrictedNotice(restricted: readonly string[]): string | undefined {
  if (!restricted.length) return undefined;
  return `Some sections are not included for your access: ${restricted.join(', ')}. Ask your administrator if you need them.`;
}

export function dashboardEmptyState(o: {
  /** KPIs the server returned. */
  total: number;
  /** KPIs left after the user's hidden list. */
  visible: number;
  restricted: readonly string[];
}): DashboardNotice | undefined {
  if (o.visible > 0) return undefined;
  if (o.total > 0)
    return {
      kind: 'empty',
      title: 'All key figures are hidden',
      description: 'Use Customise to show the figures you hid.',
    };
  if (o.restricted.length)
    return {
      kind: 'denied',
      title: 'No key figures available with your access',
      description:
        'The sections of this dashboard are restricted for you. Ask your administrator for access.',
    };
  return {
    kind: 'empty',
    title: 'No figures for this period yet',
    description: 'Nothing was recorded in the selected period. Try a longer period.',
  };
}
