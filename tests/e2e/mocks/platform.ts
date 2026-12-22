import type { Request } from '@playwright/test';

/**
 * Test harness only (DELTA-1221 platform): simulated endpoints for BE-008/010/039/052/053/071/086/087/088,
 * following the backend rules at 5d7d4cf (BillingEndpoints.cs, WarehouseEndpoints.cs central exceptions,
 * DocumentEndpoints.cs deliveries, AutomationEndpoints.cs handlers/outbox/run, NotificationEndpoints.cs
 * catalogue/retry, PortalEndpoints.cs invitations). Served only when a spec seeds `state.platform`.
 */
type Rec = Record<string, unknown>;
export interface PlatformMock {
  exceptions: Rec[];
  preparations: Rec[];
  preparationDetail: Rec;
  history: Rec[];
  billingExceptions: Rec[];
  ledger: Rec;
  deliveries: Rec[];
  outbox: Rec[];
  handlers: Rec[];
  jobs: Rec[];
  /** Job codes with an active run (a second run answers 409). */
  activeRuns: string[];
  notifDeliveries: Rec[];
  catalogue: Rec;
  invitations: Rec[];
  /** Every write: method + path + body. */
  writes: { method: string; path: string; body: unknown }[];
  /** Query strings seen on list GETs, by path. */
  queries: string[];
}

export interface PlatformReply {
  status: number;
  body: unknown;
}

const has = (perms: string[], p: string) => perms.includes(p);
const forbidden: PlatformReply = {
  status: 403,
  body: { title: 'Forbidden', status: 403, detail: 'Access denied.' },
};
const conflict = (detail: string): PlatformReply => ({
  status: 409,
  body: { title: 'Conflict', status: 409, detail },
});
const ok = (body: unknown): PlatformReply => ({ status: 200, body });
const page = (items: Rec[], url: URL, size = 50) => {
  const p = Number(url.searchParams.get('page') ?? url.searchParams.get('Page') ?? 1);
  const ps = Number(url.searchParams.get('pageSize') ?? url.searchParams.get('PageSize') ?? size);
  return { items: items.slice((p - 1) * ps, p * ps), totalCount: items.length, page: p, pageSize: ps };
};

export function handlePlatform(
  s: PlatformMock,
  req: Request,
  url: URL,
  method: string,
  perms: string[],
): PlatformReply | undefined {
  const path = url.pathname;
  const body = method === 'GET' ? undefined : (req.postDataJSON() as unknown);
  if (method !== 'GET') s.writes.push({ method, path, body });
  if (method === 'GET' && url.search) s.queries.push(`${path}${url.search}`);

  // ---- BE-039 central exceptions
  if (path === '/api/v1/operations/exceptions' && method === 'GET') {
    if (!has(perms, 'operations.warehouse.outbound_view')) return forbidden;
    const dom = url.searchParams.get('domain') ?? url.searchParams.get('Domain');
    return ok(
      page(
        s.exceptions.filter((e) => !dom || e.sourceDomain === dom),
        url,
        25,
      ),
    );
  }
  const ea = path.match(/^\/api\/v1\/operations\/exceptions\/([^/]+)\/assign$/);
  if (ea && method === 'POST') {
    if (!has(perms, 'operations.warehouse.discrepancy_resolve')) return forbidden;
    const e = s.exceptions.find((x) => x.id === ea[1]);
    const b = body as Rec;
    if (!e) return { status: 404, body: { title: 'Not Found', status: 404 } };
    if (b.concurrencyStamp !== e.concurrencyStamp) return conflict('The exception was changed; reload.');
    Object.assign(e, { ownerUserId: b.ownerUserId, concurrencyStamp: `${String(e.concurrencyStamp)}-x` });
    return ok(e);
  }

  // ---- billing (BE-010/052/053)
  if (path.startsWith('/api/v1/operations/billing/')) {
    const sub = path.slice('/api/v1/operations/billing'.length);
    if (sub === '/preparations' && method === 'GET') return ok(page(s.preparations, url, 25));
    if (/^\/preparations\/[^/]+$/.test(sub) && method === 'GET') return ok(s.preparationDetail);
    if (sub === '/history' && method === 'GET') return ok(s.history);
    if (sub === '/ledger-summary' && method === 'GET') return ok(s.ledger);
    if (sub === '/exceptions' && method === 'GET') {
      const st = url.searchParams.get('status');
      return ok(s.billingExceptions.filter((e) => !st || e.status === st));
    }
    const be = sub.match(/^\/exceptions\/([^/]+)\/(assign|resolve)$/);
    if (be && method === 'POST') {
      const e = s.billingExceptions.find((x) => x.id === be[1]);
      if (!e) return { status: 404, body: { title: 'Not Found', status: 404 } };
      if (e.status === 'Resolved') return conflict('BillingException is already Resolved.');
      const b = body as Rec;
      if (be[2] === 'resolve') Object.assign(e, { status: 'Resolved', resolutionNotes: b.resolutionNotes });
      else Object.assign(e, { responsibleUserId: b.responsibleUserId });
      return ok(e);
    }
    if (method === 'GET') {
      if (sub === '/charges') return ok({ items: [], totalCount: 0, page: 1, pageSize: 25 });
      return ok([]);
    }
    return undefined;
  }

  // ---- BE-071 document deliveries
  if (path === '/api/v1/documents/deliveries' && method === 'GET') {
    const a = url.searchParams.get('artifactId');
    return ok(
      page(
        s.deliveries.filter((d) => !a || d.artifactId === a),
        url,
      ),
    );
  }
  const dr = path.match(/^\/api\/v1\/documents\/deliveries\/([^/]+)\/retry$/);
  if (dr && method === 'POST') {
    if (!has(perms, 'documents.delivery.request')) return forbidden;
    const d = s.deliveries.find((x) => x.id === dr[1]);
    if (!d) return { status: 404, body: { title: 'Not Found', status: 404 } };
    if (d.normalizedStatus !== 'Failed') return conflict(`Delivery is '${String(d.normalizedStatus)}'.`);
    Object.assign(d, { normalizedStatus: 'Queued', deliveryStatus: 'Queued' });
    return ok(d);
  }

  // ---- BE-086 / BE-088 automation
  if (path === '/api/v1/automation/handlers' && method === 'GET') {
    if (!has(perms, 'automation.jobs.view')) return forbidden;
    return ok(s.handlers);
  }
  if (path === '/api/v1/automation/outbox' && method === 'GET') {
    if (!has(perms, 'automation.executions.view')) return forbidden;
    const st = url.searchParams.get('status');
    return ok(s.outbox.filter((m) => !st || m.status === st));
  }
  const or = path.match(/^\/api\/v1\/automation\/outbox\/([^/]+)\/retry$/);
  if (or && method === 'POST') {
    if (!has(perms, 'automation.executions.retry')) return forbidden;
    const m = s.outbox.find((x) => x.id === or[1]);
    if (!m) return { status: 404, body: { title: 'Not Found', status: 404 } };
    if (m.status === 'Processed' || m.status === 'Processing')
      return conflict(`OutboxMessage is '${String(m.status)}'.`);
    Object.assign(m, { status: 'Pending', retryCount: 0, lastError: null });
    return ok(m);
  }
  if (path === '/api/v1/automation/jobs' && method === 'GET') return ok(s.jobs);
  const jr = path.match(/^\/api\/v1\/automation\/jobs\/([^/]+)\/run$/);
  if (jr && method === 'POST') {
    const code = decodeURIComponent(jr[1]!);
    if (s.activeRuns.includes(code)) return conflict('An active execution already exists for this job.');
    s.activeRuns.push(code);
    return { status: 202, body: { id: 'run-1', jobCode: code, status: 'Queued' } };
  }
  if (path.startsWith('/api/v1/automation/') && method === 'GET') {
    if (path.endsWith('/health'))
      return ok({
        overallStatus: 'Healthy',
        sqlConnected: true,
        queueAccessible: true,
        activeWorkers: 1,
        staleWorkers: 0,
        queuedCount: 0,
        runningCount: 0,
        retryScheduledCount: 0,
        deadLetterCount: 0,
        outboxPendingCount: 0,
        oldestPendingAgeSeconds: null,
        subsystems: {},
        checkedAtUtc: '2026-12-21T06:00:00Z',
      });
    return ok([]);
  }

  // ---- BE-087 notifications
  if (path === '/api/v1/notifications/preferences/catalogue' && method === 'GET') return ok(s.catalogue);
  if (path === '/api/v1/notifications/deliveries' && method === 'GET') return ok(s.notifDeliveries);
  if ((path === '/api/v1/notifications/preferences' || path === '/api/v1/notifications') && method === 'GET')
    return ok([]);
  const nr = path.match(/^\/api\/v1\/notifications\/deliveries\/([^/]+)\/retry$/);
  if (nr && method === 'POST') {
    if (!has(perms, 'notifications.deliveries.reconcile')) return forbidden;
    const d = s.notifDeliveries.find((x) => x.id === nr[1]);
    if (!d) return { status: 404, body: { title: 'Not Found', status: 404 } };
    if (d.deliveryStatus !== 'Failed') return conflict('Delivery cannot be retried.');
    Object.assign(d, { deliveryStatus: 'Queued' });
    return ok(d);
  }

  // ---- BE-008 portal invitations
  if (path === '/api/v1/portal/admin/invitations' && method === 'GET')
    return ok(page(s.invitations, url, 25));
  const ir = path.match(/^\/api\/v1\/portal\/admin\/invitations\/([^/]+)\/resend$/);
  if (ir && method === 'POST') {
    const i = s.invitations.find((x) => x.id === ir[1]);
    if (!i) return { status: 404, body: { title: 'Not Found', status: 404 } };
    if (i.deliveryOutcome === 'Ambiguous') return conflict('Invitation delivery outcome is Ambiguous.');
    Object.assign(i, { deliveryOutcome: 'Queued', resentCount: Number(i.resentCount) + 1 });
    return ok(i);
  }
  return undefined;
}
