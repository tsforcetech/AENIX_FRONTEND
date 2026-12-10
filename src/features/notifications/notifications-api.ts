import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { liveRouteFor } from '@/app/live';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';

/**
 * Notifications & delivery (FE-INT-07-A). Paths, shapes and permission codes from AENIX handoff
 * `api/notifications.md`, `source/NotificationEndpoints.md` and NotificationDtosAndInterfaces.cs /
 * NotificationModels.cs (contract 1.0.0-p12-002). Fixed value lists below are the server's own
 * validation sets (NotificationService.cs, ExternalDeliveryService.cs), not frontend inventions.
 */
export const NOTIF = '/api/v1/notifications';

export const PERM = {
  view: 'notifications.view',
  manage: 'notifications.manage',
  templatesView: 'notifications.templates.view',
  templatesManage: 'notifications.templates.manage',
  deliveriesView: 'notifications.deliveries.view',
  deliveriesReconcile: 'notifications.deliveries.reconcile',
} as const;

export interface InternalNotification {
  id: string;
  notificationType: string;
  category: string;
  relatedResourceType: string | null;
  relatedResourceId: string | null;
  title: string;
  message: string;
  priority: string;
  actionTarget: string | null;
  isRead: boolean;
  readAtUtc: string | null;
  expiresAtUtc: string | null;
  createdAtUtc: string;
}

export interface NotificationPreference {
  id: string;
  category: string;
  channel: string;
  isEnabled: boolean;
  isMandatory: boolean;
  language: string;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  updatedAtUtc: string;
}

export interface UpsertPreference {
  category: string;
  channel: string;
  isEnabled: boolean;
  language: string;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

export interface NotificationTemplate {
  id: string;
  templateCode: string;
  category: string;
  channel: string;
  audience: string;
  language: string;
  subjectTemplate: string;
  bodyTemplate: string;
  allowedVariablesJson: string;
  versionNumber: number;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface NotificationRule {
  id: string;
  ruleCode: string;
  eventType: string;
  templateCode: string;
  recipientRoleOrParty: string;
  channel: string;
  timingMode: string;
  isMandatory: boolean;
  isEnabled: boolean;
  thresholdValue: number | null;
  thresholdUnit: string | null;
  effectiveFromUtc: string | null;
  effectiveToUtc: string | null;
  updatedAtUtc: string;
}

/** Delivery log row. `encryptedBody`, lease and idempotency fields are deliberately not typed or shown. */
export interface NotificationDelivery {
  id: string;
  channel: string;
  providerCode: string;
  recipientAddress: string;
  templateCode: string | null;
  subject: string;
  safeSummary: string;
  sourceEntityType: string | null;
  deliveryStatus: string;
  providerReference: string | null;
  attemptCount: number;
  lastError: string | null;
  createdAtUtc: string;
  lastAttemptAtUtc: string | null;
  completedAtUtc: string | null;
  reconciledAtUtc: string | null;
  reconciliationNotes: string | null;
}

export interface RenderedPreview {
  subject: string;
  body: string;
  versionNumber: number;
}

/** NotificationService.AllowedChannels. */
export const CHANNELS = ['Internal', 'Email', 'Portal', 'Sms', 'WhatsApp'] as const;
/** NotificationService.AllowedAudiences. */
export const AUDIENCES = ['Internal', 'Customer', 'Vendor'] as const;
/** NotificationService.MandatoryCategories: the server refuses to switch these off. */
export const MANDATORY_CATEGORIES = ['Security', 'MandatorySystem', 'LegalNotice'] as const;
/** NotificationDeliveryRequest.DeliveryStatus values written by ExternalDeliveryService. */
export const DELIVERY_STATUSES = [
  'Queued',
  'Dispatching',
  'Delivered',
  'AcceptedByProvider',
  'Ambiguous',
  'Failed',
  'Cancelled',
] as const;
/** ReconcileAmbiguousDeliveryAsync accepts only these outcomes. */
export const RECONCILE_OUTCOMES = ['Delivered', 'AcceptedByProvider', 'Failed'] as const;
/** Event types the workflow-reminder job reads from rules (AutomationHandlersAndEngine.cs AUTO-R10). */
export const REMINDER_EVENTS: Record<string, { label: string; unit: string; defaultValue: number }> = {
  ExpiringQuotation: { label: 'Quotation about to expire', unit: 'days before expiry', defaultValue: 3 },
  ExpiringContract: { label: 'Contract about to expire', unit: 'days before expiry', defaultValue: 30 },
};
export const DEFAULT_TIMING_MODE = 'ImmediatePostCommit';

export const CHANNEL_LABEL: Record<string, string> = {
  Internal: 'In the app',
  Email: 'Email',
  Portal: 'Portal',
  Sms: 'SMS',
  WhatsApp: 'WhatsApp',
};
export const channelLabel = (c: string) => CHANNEL_LABEL[c] ?? c;

/** "MandatorySystem" → "Mandatory system"; "Reporting" stays. */
export const words = (s: string | null | undefined) =>
  String(s ?? '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());

export const isMandatoryCategory = (category: string) =>
  MANDATORY_CATEGORIES.some((m) => m.toLowerCase() === category.trim().toLowerCase());

/**
 * Where a notification can take the user inside this application, or undefined. Only an in-app path
 * that is a connected (live) screen is used; server API paths (e.g. a document download address in
 * `actionTarget`) and external URLs are never followed from here.
 */
export function notificationHref(n: Pick<InternalNotification, 'actionTarget'>): string | undefined {
  const t = n.actionTarget?.trim();
  if (!t || !t.startsWith('/') || t.startsWith('//') || t.startsWith('/api/')) return undefined;
  if (/[\s\\]/.test(t) || /^\/[^/]*:/.test(t)) return undefined;
  return liveRouteFor(t.split(/[?#]/)[0]!) ? t : undefined;
}

/** `{{ name }}` placeholders used in a template text, in order of first use. */
export function placeholdersIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) if (!out.includes(m[1]!)) out.push(m[1]!);
  return out;
}

/** Splits "customerName, jobNumber" into clean variable names. */
export const parseVariables = (s: string) =>
  [...new Set(s.split(/[\s,;]+/).map((v) => v.trim()))].filter(Boolean);

/** Same checks as CreateTemplateVersionAsync, so the user sees the problem before sending. */
export function templateProblems(subject: string, body: string, variables: string[]): string | undefined {
  const forbidden = variables.find((v) => /password|secret|apikey|connectionstring/i.test(v));
  if (forbidden) return `“${forbidden}” cannot be used in a message (it could expose a secret).`;
  const bad = variables.find((v) => !/^[a-zA-Z0-9_]+$/.test(v));
  if (bad) return `“${bad}” is not a valid field name. Use letters, numbers and underscores only.`;
  const allowed = new Set(variables.map((v) => v.toLowerCase()));
  const missing = [...placeholdersIn(subject), ...placeholdersIn(body)].find(
    (p) => !allowed.has(p.toLowerCase()),
  );
  return missing ? `{{${missing}}} is used in the text but is not in the list of fields.` : undefined;
}

export function allowedVariables(t: Pick<NotificationTemplate, 'allowedVariablesJson'>): string[] {
  try {
    const v: unknown = JSON.parse(t.allowedVariablesJson);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** True when the preview body is markup that needs the sandboxed frame rather than plain text. */
export const looksLikeHtml = (s: string) => /<\/?[a-z][\s\S]*>/i.test(s);

// ---------- preferences grid ----------

export type PrefKey = `${string}|${string}`;
export const prefKey = (category: string, channel: string): PrefKey => `${category}|${channel}`;

export interface PrefCell {
  category: string;
  channel: string;
  enabled: boolean;
  locked: boolean;
  /** The stored row, when the user has saved a choice for this cell before. */
  row?: NotificationPreference;
}

/**
 * Rows of the preference grid: every category the user has a saved choice for or has received a
 * notification in. A cell with no saved choice is "on" (IsChannelEnabledForUserAsync defaults to
 * enabled); mandatory categories are locked on.
 */
export function preferenceGrid(
  prefs: NotificationPreference[],
  seenCategories: string[],
): { categories: string[]; cell: (category: string, channel: string) => PrefCell } {
  const byKey = new Map(prefs.map((p) => [prefKey(p.category, p.channel), p]));
  const categories = [...new Set([...prefs.map((p) => p.category), ...seenCategories].filter(Boolean))].sort(
    (a, b) => Number(isMandatoryCategory(a)) - Number(isMandatoryCategory(b)) || a.localeCompare(b),
  );
  return {
    categories,
    cell: (category, channel) => {
      const row = byKey.get(prefKey(category, channel));
      const locked = !!row?.isMandatory || isMandatoryCategory(category);
      return { category, channel, row, locked, enabled: locked || !row || row.isEnabled };
    },
  };
}

// ---------- queries ----------

export const NOTIF_KEY = ['notifications'] as const;
export const UNREAD_KEY = [...NOTIF_KEY, 'unread-count'] as const;

export function useCan() {
  const { principal } = useSession();
  return (code: string) => hasPermission(principal, code);
}

export function useNotifGet<T>(
  path: string,
  enabled = true,
  query?: Record<string, string | number | boolean | undefined>,
) {
  return useQuery<T>({
    queryKey: [...NOTIF_KEY, path, query ?? {}],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get<T>(path, { signal, query }),
  });
}

/** Unread count for the bell: modest polling (60 s) and on window focus, never in the background. */
export function useUnreadCount(enabled: boolean) {
  return useQuery<{ unreadCount: number }>({
    queryKey: UNREAD_KEY,
    enabled,
    retry: false,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: ({ signal }) => api.get<{ unreadCount: number }>(`${NOTIF}/unread-count`, { signal }),
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<void>(`${NOTIF}/${encodeURIComponent(id)}/read`),
    onSettled: () => qc.invalidateQueries({ queryKey: NOTIF_KEY }),
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ markedCount: number }>(`${NOTIF}/read-all`),
    onSettled: () => qc.invalidateQueries({ queryKey: NOTIF_KEY }),
  });
}
