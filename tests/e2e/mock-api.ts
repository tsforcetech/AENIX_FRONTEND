import type { Locator, Page, Request, Route } from '@playwright/test';
import { handleDocuments, type DocsMock } from './mock-documents';
import { handlePortal, type PortalMockState } from './mock-portal';
import { handlePlatform, type PlatformMock } from './mocks/platform';
import { checkGrant, checkRevoke, checkRoleList, checkRolePermissions, type Actor } from './mocks/admin-002';
import { handlePricingDelta, type PricingDeltaMock } from './mocks/pricing';
import { handleFinanceDelta, type FinanceDeltaHost } from './mocks/finance-delta';
import { handleFinanceGap, type FinanceGapHost } from './mocks/finance-gap';
import { handleWhOps, type WhOpsMock } from './mocks/wh-ops';
import { handleWhStock } from './mocks/wh-stock';
import { handleGapC, type GapCMock } from './mocks/gap-c';
import { handleR3Con, type R3ConMock } from './mocks/r3-con';

import { handleOpsR3, type OpsR3Mock } from './mocks/ops-billing-r3';
import { handleProposal, type ProposalMockState } from './mocks/proposal';

/**
 * Test harness only: simulates the AENIX identity + M012 endpoints at the network layer so the
 * real production bundle can be exercised without touching the live server. Shapes follow the
 * pinned backend source (IdentityEndpoints.cs, ExtendedMasterEndpoints.cs). Never used by the app.
 */
export const API = 'https://aenix.flowb.io';

export interface MockUser {
  userCategory: 'Internal' | 'CustomerPortal' | 'VendorPortal' | 'System';
  permissions: string[];
  mfa: 'none' | 'challenge' | 'enroll';
}

export interface MockState extends FinanceDeltaHost, FinanceGapHost, ProposalMockState {
  authenticated: boolean;
  /** DELTA-1221 pricing (overrides, discount suggestion, buying lookup); served only when seeded. */
  pricingDelta?: PricingDeltaMock;
  /** Services the customer has no agreed rate for (select-rate returns no match). */
  noAgreedRate?: string[];
  csrfHeadersSeen: (string | null)[];
  categories: Record<string, unknown>[];
  posts: { url: string; body: unknown; csrf: string | null }[];
  deactivateConflict: boolean;
  updateConflict: boolean;
  /** Generic master tables keyed by resource (FE-INT-02-A). */
  masters: Record<string, Record<string, unknown>[]>;
  company: Record<string, unknown>;
  /** Query strings seen on GET customer-categories (server-side filter). */
  listQueries: string[];
  /** Independent approvers the server would count for a new privilege request (handoff v1.6 §4.5). */
  eligibleApprovers?: number;
  /** Own MFA authenticator devices (FE-INT-01-C); served only when seeded. */
  mfaDevices?: Record<string, unknown>[];
  /** FE-INT-07-A: notifications + automation; served only when seeded. */
  notifAuto?: {
    notifications: Record<string, unknown>[];
    preferences: Record<string, unknown>[];
    templates: Record<string, unknown>[];
    rules: Record<string, unknown>[];
    deliveries: Record<string, unknown>[];
    jobs: Record<string, unknown>[];
    schedules: Record<string, unknown>[];
    executions: Record<string, unknown>[];
    attempts: Record<string, unknown>[];
    misfires: Record<string, unknown>[];
    deadLetters: Record<string, unknown>[];
    workers: Record<string, unknown>[];
    health: Record<string, unknown>;
    /** Query strings seen on GET list endpoints. */
    queries: string[];
  };
  /** Reports and dashboards (FE-INT-07-C); served only when seeded. */
  reporting?: ReportingMock;
  /** Documents output, settings and attachments (FE-INT-07-B); served only when seeded. */
  documents?: DocsMock;
  /** Shared operational imports (FE-INT-07-D); served only when seeded. */
  imports?: {
    seq: number;
    batches: Record<string, unknown>[];
    rows: Record<string, Record<string, unknown>[]>;
    mappings: Record<string, unknown>[];
    versions: Record<string, unknown>[];
    candidates: Record<string, Record<string, unknown>[]>;
  };
  /** Portal API (FE-INT-07-E); served only when seeded. */
  portal?: PortalMockState;
  /** UX-006 row actions: buying rate card header edit (PUT) and deactivate; served only when set. */
  rowActions?: boolean;
  /** FE-INT-07-G line edit/remove; `rejectNext` makes the next line PUT/DELETE fail with that detail. */
  lineEdit?: { rejectNext?: string };
  /** ENQ-EDIT-1: POST enquiry requirements for this service id answers 400. */
  enquiryRejectService?: string;
  /** UX-002-A: setup-readiness report to serve instead of the default one. */
  setupReadiness?: Record<string, unknown>;
  /**
   * FE-INT-08 (handoff v1.7): reference masters, credit policies and the completed-job charge check;
   * served only when seeded. `revisionsFail` makes GET quotations/{id}/revisions answer 500 (LIVE-042).
   */
  v17?: {
    refs: Record<string, Record<string, unknown>[]>;
    creditPolicies: Record<string, unknown>[];
    reconciliation: Record<string, unknown>;
    revisionsFail?: boolean;
    /** Counts of GET quotations/{id}/revisions calls (retry storm check). */
    revisionCalls: number;
  };
}

type Rec = Record<string, unknown>;
export interface ReportingMock {
  catalogue: Rec[];
  kpis: Rec[];
  columns: Rec[];
  rows: Rec[];
  applied: Rec;
  exceptions: Rec;
  savedFilters: Rec[];
  schedules: Rec[];
  runs: Record<string, Rec[]>;
  dashboard: Rec;
  dashboardRequests: Rec[];
  preferences: Record<string, Rec>;
}

// Simulates a backend whose Cors:AllowedOrigins lists the test origin exactly (credentials allowed).
const ORIGIN = `http://localhost:${Number(process.env.PW_PORT_BASE ?? 4173)}`;
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  Vary: 'Origin',
};
/** Next free number for a line id like `ql-3` (ids stay unique after a line is removed). */
const nextLineNo = (lines: Record<string, unknown>[], prefix: string) =>
  lines.reduce((n, l) => {
    const m = String(l.id).startsWith(prefix) ? Number(String(l.id).slice(prefix.length)) : NaN;
    return Number.isFinite(m) && m >= n ? m + 1 : n;
  }, lines.length + 1);

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });

/** DELTA-1221 warehouse operations mock (tests/e2e/mocks/wh-ops.ts); served only when seeded. */
export interface WhOpsMockState {
  whOps?: WhOpsMock;
}

export async function mockApi(
  page: Page,
  user: MockUser,
  init: Partial<MockState & WhOpsMockState> = {},
): Promise<MockState & WhOpsMockState> {
  const state: MockState = {
    authenticated: false,
    csrfHeadersSeen: [],
    categories: [
      {
        id: '11111111-1111-1111-1111-111111111111',
        companyId: 'c',
        code: 'RETAIL',
        name: 'Retail',
        defaultPriceListId: null,
        serviceClassification: 'B2B',
        defaultPaymentTermsId: null,
        postingProfileCode: 'AR-STD',
        documentPolicyCode: null,
        isActive: true,
        concurrencyStamp: 'stamp-1',
      },
      {
        id: '22222222-2222-2222-2222-222222222222',
        companyId: 'c',
        code: 'OLD',
        name: 'Legacy',
        defaultPriceListId: null,
        serviceClassification: null,
        defaultPaymentTermsId: null,
        postingProfileCode: null,
        documentPolicyCode: null,
        isActive: false,
        concurrencyStamp: 'stamp-2',
      },
    ],
    posts: [],
    deactivateConflict: false,
    updateConflict: false,
    listQueries: [],
    masters: {
      branches: [
        {
          id: 'b-1',
          companyId: 'c',
          code: 'DXB',
          name: 'Dubai',
          city: 'Dubai',
          addressLine1: null,
          phone: null,
          email: null,
          status: 'Active',
          concurrencyStamp: 'bs-1',
        },
      ],
      designations: [
        {
          id: 'd-1',
          companyId: 'c',
          code: 'OPS',
          name: 'Operations executive',
          description: null,
          status: 'Active',
          concurrencyStamp: 'ds-1',
        },
      ],
      employees: [],
      divisions: [],
      departments: [],
    },
    company: {
      id: 'c',
      code: 'DEFAULT',
      legalName: 'Default Company',
      tradeName: null,
      tagline: null,
      website: null,
      trn: '1234****',
      addressLine1: null,
      addressLine2: null,
      city: null,
      state: null,
      countryCode: 'AE',
      postalCode: null,
      phone: null,
      email: null,
      tradeLicenseNumber: null,
      currencyCode: 'AED',
      status: 'Active',
      concurrencyStamp: 'cs-1',
      createdAtUtc: '2026-12-01T00:00:00Z',
      updatedAtUtc: '2026-12-01T00:00:00Z',
    },
    ...init,
  };
  // Block any other outside host so a test can never reach a real server by accident.
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) =>
    route.request().url().startsWith(API) ? route.fallback() : route.abort(),
  );
  const me = () => ({
    id: '9a1b2c3d-0000-0000-0000-000000000001',
    userName: 'tester',
    email: 'tester@example.com',
    firstName: 'Test',
    lastName: 'User',
    userCategory: user.userCategory,
    isActive: true,
    twoFactorEnabled: user.mfa !== 'enroll',
    roles: ['Test role'],
    permissions: user.permissions,
    scopes: [{ scopeType: 'Company', scopeValue: 'DEFAULT', isAllowed: true }],
  });
  await page.route(`${API}/**`, async (route: Route, req: Request) => {
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    if (method === 'OPTIONS')
      return route.fulfill({
        status: 204,
        headers: {
          ...cors,
          'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE',
          'Access-Control-Allow-Headers': req.headers()['access-control-request-headers'] ?? '*',
        },
      });
    const csrf = req.headers()['x-xsrf-token'] ?? null;
    if (method !== 'GET') state.csrfHeadersSeen.push(csrf);
    if (method !== 'GET' && csrf !== 'tok')
      return json(route, 400, { title: 'Antiforgery token validation failed', status: 400 });
    if (path === '/api/v1/identity/auth/csrf')
      return json(route, 200, { headerName: 'X-XSRF-TOKEN', requestToken: 'tok' });
    if (path === '/api/v1/meta/version')
      return json(route, 200, {
        application: 'AENIX ERP API',
        version: 'test',
        commit: '38d52f336afb936d04990dddaace968de00f8b06',
        environment: 'Test',
        timestampUtc: '2026-12-05T00:00:00Z',
      });
    // R3-OPS billing preview, exception resolve, conversion replay (only when `opsR3` is seeded).
    const opsR3 = (state as MockState & { opsR3?: OpsR3Mock }).opsR3;
    const r3 = state.authenticated ? handleOpsR3(opsR3, req, url, method, user.permissions) : undefined;
    if (r3) return json(route, r3.status, r3.body);
    // DELTA-1221 platform (served only when a spec seeds `platform`; see mocks/platform.ts).
    const platform = (state as MockState & { platform?: PlatformMock }).platform;
    const pr = platform && handlePlatform(platform, req, url, method, user.permissions);
    if (pr) return json(route, pr.status, pr.body);
    if (path === '/api/v1/identity/auth/login') {
      const body = req.postDataJSON() as { userNameOrEmail: string; password: string };
      if (body.password !== 'correct-password') return json(route, 401, { error: 'Invalid credentials.' });
      if (user.mfa === 'none') {
        state.authenticated = true;
        return json(route, 200, {
          success: true,
          requiresMfa: false,
          user: me(),
          message: 'Login successful.',
          mfaState: null,
        });
      }
      return json(route, 200, {
        success: true,
        requiresMfa: true,
        user: null,
        message: 'MFA',
        mfaState: user.mfa === 'enroll' ? 'EnrollmentRequired' : 'ChallengeRequired',
      });
    }
    if (path === '/api/v1/identity/auth/mfa/challenge') {
      const b = req.postDataJSON() as { code: string | null; recoveryCode: string | null };
      if (b.code !== '123456' && b.recoveryCode !== 'RC-1')
        return json(route, 401, { error: 'Invalid MFA verification code or recovery code.' });
      state.authenticated = true;
      return json(route, 200, { success: true, user: me(), message: 'MFA verification successful.' });
    }
    if (path === '/api/v1/identity/auth/mfa/setup')
      return json(route, 200, {
        key: 'ABCDEF',
        formattedKey: 'abcd ef',
        qrCodeUri: 'otpauth://totp/AENIX%20ERP:tester?secret=ABCDEF&issuer=AENIX%20ERP',
      });
    if (path === '/api/v1/identity/auth/mfa/verify') {
      const b = req.postDataJSON() as { code: string };
      if (b.code !== '654321')
        return json(route, 400, {
          error: "Invalid verification code. Code='000000', StoredKeyNull=False, User='tester@example.com'",
        });
      state.authenticated = true;
      return json(route, 200, { success: true, recoveryCodes: ['RC-1', 'RC-2'], message: 'ok' });
    }
    if (path === '/api/v1/identity/auth/logout') {
      state.authenticated = false;
      return json(route, 200, { message: 'Logged out successfully.' });
    }
    // R3-CON pro-forma register, output history, vendor GRN upload (see mocks/r3-con.ts).
    const r3con = (state as MockState & { r3con?: R3ConMock }).r3con;
    if (r3con && state.authenticated) {
      const r = handleR3Con(r3con, req, url, method, user.permissions, state.portal?.permissions);
      if (r?.abort) return route.abort('connectionreset');
      if (r) return json(route, r.status, r.body);
    }
    // GAP-C warehouse outputs, vendor view, occupancy rebuild, billing runs (see mocks/gap-c.ts).
    const gapC = (state as MockState & { gapC?: GapCMock }).gapC;
    if (gapC && state.authenticated) {
      const g = handleGapC(gapC, req, url, method, user.permissions);
      if (g) return json(route, g.status, g.body);
    }
    {
      const fdx = handleFinanceDelta(state, req, url, method);
      if (fdx) return json(route, fdx.status, fdx.body);
      const fgx = state.authenticated ? handleFinanceGap(state, req, url, method) : undefined;
      if (fgx) return json(route, fgx.status, fgx.body);
    }
    // DELTA-1221 warehouse operations (served only when state.whOps is seeded).
    if ((state as WhOpsMockState).whOps && state.authenticated) {
      const r = handleWhOps(
        (state as WhOpsMockState).whOps,
        req,
        url,
        method,
        user.permissions,
        state.portal?.permissions,
      );
      if (r?.raw)
        return route.fulfill({
          status: r.status,
          contentType: r.raw.contentType,
          headers: {
            ...cors,
            'Access-Control-Expose-Headers': 'Content-Disposition',
            'Content-Disposition': `attachment; filename="${r.raw.fileName}"`,
          },
          body: r.raw.body,
        });
      if (r) return json(route, r.status, r.body);
    }
    // DELTA-1221 warehouse products and stock (see mocks/wh-stock.ts).
    const whs = handleWhStock(state, req, url, method, user.permissions);
    if (whs) return json(route, whs.status, whs.body);
    // FE-INT-07-E: customer/vendor portals + portal admin (served only when seeded; see mock-portal.ts).
    if (state.portal) {
      const handled = handlePortal(state.portal, {
        route,
        req,
        path,
        url,
        method,
        csrf,
        authenticated: state.authenticated,
        userCategory: user.userCategory,
        posts: state.posts,
        json,
        cors,
      });
      if (handled) return handled;
    }
    if (!state.authenticated) return route.fulfill({ status: 401, headers: cors, body: '' });
    if (path === '/api/v1/identity/auth/me') return json(route, 200, me());
    const pd =
      state.pricingDelta &&
      handlePricingDelta(state.pricingDelta, req, url, method, user.permissions, (u, b) =>
        state.posts.push({ url: u, body: b, csrf }),
      );
    if (pd) return json(route, pd.status, pd.body);
    const prop = handleProposal(state, req, url, method, user.permissions, csrf);
    if (prop) return json(route, prop.status, prop.body);
    // FE-INT-07-C: reports and dashboards (ReportingEndpoints.cs + reporting automation); served only when seeded.
    const rp = state.reporting;
    if (rp && /^\/api\/v1\/(reports|dashboards)(\/|$)/.test(path)) {
      const can = (p: string) => user.permissions.includes(p);
      const deny = (detail: string, title = 'Forbidden') => json(route, 403, { title, status: 403, detail });
      const body =
        method === 'GET' || method === 'DELETE' ? null : (req.postDataJSON() as Record<string, unknown>);
      if (method !== 'GET') state.posts.push({ url: `${path}${url.search}`, body, csrf });
      const def = (code: string) => rp.catalogue.find((r) => r.reportCode === code);
      if (path === '/api/v1/reports/catalogue' || path === '/api/v1/reports/kpis') {
        if (!can('reports.catalogue.view'))
          return deny("Missing required permission 'reports.catalogue.view'.");
        return json(route, 200, path.endsWith('kpis') ? rp.kpis : rp.catalogue);
      }
      if (path === '/api/v1/reports/exceptions') {
        if (!can('reports.exceptions.view'))
          return deny("Missing required permission 'reports.exceptions.view'.");
        return json(route, 200, rp.exceptions);
      }
      if (path === '/api/v1/reports/saved-filters') {
        if (method === 'GET')
          return json(
            route,
            200,
            rp.savedFilters.filter((f) => f.reportCode === url.searchParams.get('reportCode')),
          );
        const b = body as { reportCode: string; filterName: string; isDefault?: boolean };
        if (b.isDefault)
          for (const x of rp.savedFilters) if (x.reportCode === b.reportCode) x.isDefault = false;
        let f = rp.savedFilters.find((x) => x.reportCode === b.reportCode && x.filterName === b.filterName);
        if (f) Object.assign(f, body);
        else {
          f = { ...body, id: `sf-${rp.savedFilters.length + 1}`, updatedAtUtc: '2026-12-10T08:00:00Z' };
          rp.savedFilters.push(f);
        }
        return json(route, 200, f);
      }
      const sfd = path.match(/^\/api\/v1\/reports\/saved-filters\/([^/]+)$/);
      if (sfd && method === 'DELETE') {
        rp.savedFilters = rp.savedFilters.filter((x) => x.id !== sfd[1]);
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      if (path === '/api/v1/reports/schedules') {
        if (method === 'GET') {
          if (!can('reports.schedules.view'))
            return deny("Missing required permission 'reports.schedules.view'.");
          return json(route, 200, rp.schedules);
        }
        if (!can('reports.schedules.manage'))
          return deny("Missing required permission 'reports.schedules.manage'.");
        const created = {
          ...body,
          id: `sch-${rp.schedules.length + 1}`,
          filtersJson: JSON.stringify(body?.filters ?? {}),
          status: 'Active',
          lastError: null,
          nextExecutionUtc: '2027-01-01T03:00:00Z',
          lastExecutedAtUtc: null,
          createdAtUtc: '2026-12-10T08:00:00Z',
        };
        rp.schedules.push(created);
        return json(route, 201, created);
      }
      const runs = path.match(/^\/api\/v1\/reports\/schedules\/([^/]+)\/runs$/);
      if (runs) return json(route, 200, rp.runs[runs[1]!] ?? []);
      if (path === '/api/v1/reports/export-jobs') {
        if (!can('reports.export_jobs.create'))
          return deny("Missing required permission 'reports.export_jobs.create'.");
        return json(route, 202, {
          id: 'job-1',
          jobCode: 'reports.export_async',
          status: 'Queued',
          availableAtUtc: '2026-12-10T08:00:00Z',
        });
      }
      const rr = path.match(/^\/api\/v1\/reports\/([^/]+)\/(execute|drilldown|export)$/);
      if (rr) {
        const d = def(rr[1]!);
        if (!d) return json(route, 404, { title: 'Not Found', status: 404, detail: 'Report not found.' });
        if (d.isRestricted) return deny(String(d.restrictionReason), 'Restricted Functionality');
        if (!can(String(d.requiredPermission)))
          return deny(`Missing required permission '${String(d.requiredPermission)}'.`);
        const f = (body ?? {}) as Record<string, string>;
        if (f.fromDate && f.toDate && f.fromDate > f.toDate)
          return json(route, 400, {
            title: 'Validation Failed',
            status: 400,
            detail: 'InvalidDateRange: FromDate cannot be after ToDate.',
          });
        const rows = rp.rows.filter((r) => !f.customerId || r.CustomerId === f.customerId);
        if (rr[2] === 'export') {
          const fmt = url.searchParams.get('format');
          if (!can('reports.export'))
            return deny("Missing export permission ('reports.export' or 'documents.export.csv').");
          return route.fulfill({
            status: 200,
            headers: {
              ...cors,
              'Content-Type': fmt === 'CSV' ? 'text/csv; charset=utf-8' : 'application/pdf',
              'Content-Disposition': `attachment; filename="${String(d.reportCode)}-20261210.${fmt === 'CSV' ? 'csv' : 'pdf'}"`,
              'Access-Control-Expose-Headers': 'Content-Disposition',
            },
            body: 'Job No,Customer\nJOB-1,Acme\n',
          });
        }
        if (rr[2] === 'drilldown')
          return json(route, 200, {
            kpiOrReportCode: d.reportCode,
            appliedFilters: rp.applied,
            drillDownRoute: `/reports/${String(d.reportCode)}`,
            expectedTotalBasis: 'Operational',
            expectedTotal: rows.length * 100,
            actualDrillDownTotal: rows.length * 100,
            columns: rp.columns,
            records: rows,
            totalCount: rows.length,
            page: 1,
            pageSize: 50,
            reconciliationDifference: 0,
            reconciliationStatus: 'Reconciled',
          });
        return json(route, 200, {
          reportCode: d.reportCode,
          reportName: d.displayName,
          module: d.module,
          reportingBasis: d.basis,
          appliedFilters: {
            ...rp.applied,
            fromDate: f.fromDate ?? '2026-12-01',
            toDate: f.toDate ?? '2026-12-10',
          },
          columns: rp.columns,
          rows,
          currencyTotals: { AED: '12345.50' },
          grandTotals: { TotalAed: 12345.5 },
          comparisonTotals: null,
          totalCount: rows.length,
          page: 1,
          pageSize: 50,
          reconciliationDifference: null,
          restrictedOrUnavailableFields: [],
          generatedAtUtc: '2026-12-10T08:00:00Z',
          supportedExportFormats: d.supportedFormats,
        });
      }
      const pref = path.match(/^\/api\/v1\/dashboards\/preferences(?:\/([^/]+))?$/);
      if (pref) {
        if (method === 'GET') {
          // v1.7 (LIVE-027): a first visit returns the defaults with 200, never 404.
          const p = rp.preferences[pref[1]!] ?? {
            dashboardCode: pref[1],
            layoutConfigJson: '{}',
            preferredDateRangePreset: 'CurrentMonth',
            preferredComparisonPreset: 'PreviousPeriod',
            updatedAtUtc: '0001-01-01T00:00:00Z',
          };
          return json(route, 200, p);
        }
        const saved = { ...body, updatedAtUtc: '2026-12-10T08:00:00Z' };
        rp.preferences[String(body?.dashboardCode)] = saved;
        return json(route, 200, saved);
      }
      const db = path.match(/^\/api\/v1\/dashboards\/([^/]+)$/);
      if (db && method === 'POST') {
        const code = db[1]!.toLowerCase();
        if (!can(`dashboards.${code}.view`))
          return deny(`Missing required permission 'dashboards.${code}.view'.`);
        rp.dashboardRequests.push(body ?? {});
        return json(route, 200, { ...rp.dashboard, dashboardCode: code.toUpperCase() });
      }
      return json(route, 404, { title: 'Not Found', status: 404 });
    }
    // FE-INT-07-B: documents (and the job/customer pickers its screens use), see mock-documents.ts.
    if (
      state.documents &&
      (await handleDocuments(route, req, state.documents, user.permissions, json, cors, (u, b) =>
        state.posts.push({ url: u, body: b, csrf }),
      ))
    )
      return;
    // FE-INT-01-C: multiple MFA authenticator devices + recovery codes (BACKEND-MFA-MULTIDEVICE-001/002).
    const md = path.match(
      /^\/api\/v1\/identity\/auth\/mfa\/(devices|recovery-codes\/regenerate)(?:\/([^/]+))?(?:\/(verify|cancel|revoke))?$/,
    );
    if (md && state.mfaDevices) {
      const devs = state.mfaDevices;
      const [, kind, id, act] = md;
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: path, body, csrf });
      const stepOk = (b: Record<string, unknown> | null) =>
        b?.currentMfaCode === '123456' || b?.currentRecoveryCode === 'RC-1';
      const stepFail = () =>
        json(route, 403, {
          error: 'Step-up MFA verification failed. Provide a fresh, unused authenticator code.',
          code: 'StepUpVerificationFailed',
        });
      const active = () => devs.filter((d) => d.status === 'Active').length;
      if (kind === 'recovery-codes/regenerate') {
        if (!stepOk(body)) return stepFail();
        return json(route, 200, {
          success: true,
          recoveryCodes: ['NEW-1', 'NEW-2', 'NEW-3', 'NEW-4'],
          message: 'ok',
        });
      }
      if (method === 'GET' && !id)
        return json(route, 200, {
          activeCount: active(),
          pendingCount: devs.filter((d) => d.status === 'Pending').length,
          maxActiveDevices: 5,
          maxPendingDevices: 3,
          devices: devs,
        });
      if (id === 'setup') {
        if (!stepOk(body)) return stepFail();
        const dev = {
          id: `dev-${devs.length + 1}`,
          deviceName: body!.deviceName,
          status: 'Pending',
          createdAtUtc: '2026-12-09T10:00:00Z',
          verifiedAtUtc: null,
          lastUsedAtUtc: null,
          enrollmentExpiresAtUtc: '2026-12-09T10:10:00Z',
          revokedAtUtc: null,
          canRevoke: false,
        };
        devs.push(dev);
        return json(route, 200, {
          deviceId: dev.id,
          deviceName: dev.deviceName,
          key: 'NEWKEY',
          formattedKey: 'newk ey',
          qrCodeUri: 'otpauth://totp/AENIX%20ERP:tester?secret=NEWKEY&issuer=AENIX%20ERP',
          expiresAtUtc: dev.enrollmentExpiresAtUtc,
        });
      }
      const dev = devs.find((d) => d.id === id);
      if (!dev)
        return json(route, 404, { error: 'Authenticator device was not found.', code: 'DeviceNotFound' });
      if (act === 'verify') {
        if (body!.code !== '654321')
          return json(route, 400, {
            error: 'Invalid verification code.',
            code: 'InvalidMfaVerificationCode',
          });
        Object.assign(dev, { status: 'Active', verifiedAtUtc: '2026-12-09T10:01:00Z', canRevoke: true });
        return json(route, 200, { success: true, deviceId: id, status: 'Active', message: 'ok' });
      }
      if (act === 'cancel') {
        dev.status = 'Cancelled';
        return json(route, 200, { success: true, message: 'Pending authenticator enrollment cancelled.' });
      }
      if (act === 'revoke') {
        if (!stepOk(body)) return stepFail();
        if (active() <= 1)
          return json(route, 409, {
            error: 'The last active device cannot be revoked.',
            code: 'LastActiveDeviceCannotBeRevoked',
          });
        Object.assign(dev, { status: 'Revoked', revokedAtUtc: '2026-12-09T11:00:00Z', canRevoke: false });
        return json(route, 200, { success: true, message: 'Authenticator device revoked successfully.' });
      }
      if (method === 'PUT') {
        dev.deviceName = body!.deviceName;
        return json(route, 200, dev);
      }
    }
    // FE-INT-07-D: shared operational imports (OperationalImportEndpoints.cs); served only when seeded.
    const imp = path.match(
      /^\/api\/v1\/imports\/(capabilities|inspect|mappings|batches)(?:\/([^/]+))?(\/.*)?$/,
    );
    if (imp && state.imports) {
      const S = state.imports;
      const [, area, id, sub = ''] = imp;
      const P = (p: string) => user.permissions.includes(p);
      const forbid = () => json(route, 403, { title: 'Forbidden', status: 403, detail: 'Access denied.' });
      const problem = (status: number, detail: string) =>
        json(route, status, { title: status === 409 ? 'Conflict' : 'Validation Error', status, detail });
      const body =
        method === 'GET'
          ? null
          : ((req.postData() ? req.postDataJSON() : null) as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: `${path}${url.search}`, body, csrf });
      const stamp = () => `st-${++S.seq}`;
      const csvRows = (csv: string) => {
        const lines = csv
          .trim()
          .split(/\r?\n/)
          .map((l) => l.split(','));
        const headers = lines[0] ?? [];
        return {
          headers,
          rows: lines.slice(1).map((l) => Object.fromEntries(headers.map((h, i) => [h, l[i] ?? '']))),
        };
      };
      if (area === 'capabilities')
        return json(route, 200, {
          supportedDocumentTypes: ['GRN', 'OutboundRequest', 'POD', 'ProductList'],
          supportedFileFormats: ['XLSX', 'CSV', 'Grid', 'Manual'],
          limits: { maxFileBytes: 5242880, maxRows: 5000, maxColumns: 100, maxSheets: 20 },
          transformationWhitelist: ['ParseDecimal', 'Trim', 'UpperCase'],
          requiredFieldsByDocumentType: {
            GRN: ['SKU', 'Quantity', 'UOM'],
            OutboundRequest: ['SKU', 'Quantity', 'UOM'],
            POD: ['SKU', 'Quantity', 'UOM'],
            ProductList: ['SKU', 'Quantity', 'UOM'],
          },
          supportedColumnsByDocumentType: {
            GRN: [
              'SKU',
              'Description',
              'Quantity',
              'GoodQuantity',
              'DamagedQuantity',
              'UOM',
              'BatchLot',
              'ExpiryDate',
            ],
            OutboundRequest: ['SKU', 'Description', 'Quantity', 'UOM', 'BatchLot'],
            POD: ['SKU', 'Quantity', 'UOM', 'RejectedQuantity', 'DamagedQuantity'],
            ProductList: ['SKU', 'Description', 'Quantity', 'UOM', 'BatchLot', 'ExpiryDate'],
          },
        });
      if (area === 'inspect') {
        if (!P('operations.imports.stage')) return forbid();
        const { headers, rows } = csvRows(String(body?.csvContent ?? 'SKU'));
        return json(route, 200, {
          actualFileFormat: 'CSV',
          sizeBytes: 100,
          sha256Hash: 'abc',
          uses1904DateSystem: false,
          sheets: [
            {
              sheetIndex: 0,
              sheetName: 'Sheet1',
              isHidden: false,
              totalRows: rows.length,
              totalColumns: headers.length,
              candidateHeaderRows: [1],
              headers,
              duplicateHeaders: [],
              emptyHeaderColumns: [],
              sampleRows: rows.slice(0, 5),
            },
          ],
        });
      }
      if (area === 'mappings') {
        const detail = (p: Record<string, unknown>) => {
          const versions = S.versions.filter((v) => v.mappingProfileId === p.id);
          return { profile: p, activeVersion: versions.find((v) => v.status === 'Active') ?? null, versions };
        };
        const toJson = (rules: unknown) =>
          JSON.stringify(
            (rules as Record<string, unknown>[]).map((r) => ({
              TargetField: r.targetField,
              SourceHeader: r.sourceHeader,
              Transformation: r.transformation,
            })),
          );
        if (method === 'GET' && !id) {
          if (!P('master.import_mappings.view')) return forbid();
          const dt = url.searchParams.get('documentType');
          const st = url.searchParams.get('status');
          return json(
            route,
            200,
            S.mappings.filter((m) => (!dt || m.documentType === dt) && (!st || m.status === st)),
          );
        }
        if (method === 'POST' && !id) {
          if (!P('master.import_mappings.manage')) return forbid();
          if (body!.activateImmediately && !P('master.import_mappings.activate')) return forbid();
          const pid = `map-${++S.seq}`;
          const active = !!body!.activateImmediately;
          const vid = `ver-${++S.seq}`;
          const prof = {
            id: pid,
            code: body!.code,
            name: body!.name,
            documentType: body!.documentType,
            partyType: body!.partyType,
            partyId: body!.partyId,
            warehouseId: body!.warehouseId,
            description: body!.description,
            fileFormat: 'XLSX',
            headerRowIndex: 1,
            columnMappingsJson: '[]',
            version: 1,
            isActive: true,
            concurrencyStamp: stamp(),
            createdAtUtc: '2026-12-10T08:00:00Z',
            updatedAtUtc: '2026-12-10T08:00:00Z',
            activeVersionId: active ? vid : null,
            status: active ? 'Active' : 'Draft',
            deactivatedAtUtc: null,
          };
          S.mappings.push(prof);
          S.versions.push({
            id: vid,
            mappingProfileId: pid,
            versionNumber: 1,
            status: active ? 'Active' : 'Draft',
            columnMappingsJson: toJson(body!.columnMappings),
            concurrencyStamp: stamp(),
            createdAtUtc: '2026-12-10T08:00:00Z',
            activatedAtUtc: active ? '2026-12-10T08:00:00Z' : null,
            updatedAtUtc: '2026-12-10T08:00:00Z',
          });
          return json(route, 200, detail(prof));
        }
        const prof = S.mappings.find((m) => m.id === id);
        if (!prof) return route.fulfill({ status: 404, headers: cors, body: '' });
        if (method === 'GET') {
          if (!P('master.import_mappings.view')) return forbid();
          return json(route, 200, detail(prof));
        }
        const qStamp = url.searchParams.get('concurrencyStamp');
        if (sub === '/deactivate') {
          if (!P('master.import_mappings.manage')) return forbid();
          if (qStamp !== prof.concurrencyStamp)
            return problem(409, 'Mapping profile was modified concurrently.');
          Object.assign(prof, { status: 'Deactivated', isActive: false, concurrencyStamp: stamp() });
          for (const v of S.versions)
            if (v.mappingProfileId === id && v.status === 'Active') v.status = 'Deactivated';
          return json(route, 200, detail(prof));
        }
        const vm = sub.match(/^\/versions\/([^/]+)(?:\/(validate|activate|clone))?$/);
        const ver = vm ? S.versions.find((v) => v.id === vm[1]) : undefined;
        if (!vm || !ver) return route.fulfill({ status: 404, headers: cors, body: '' });
        const check = (v: Record<string, unknown>) => {
          const mapped = new Set(
            (JSON.parse(String(v.columnMappingsJson)) as { TargetField: string }[]).map((r) => r.TargetField),
          );
          const errors = ['SKU', 'Quantity', 'UOM']
            .filter((f) => !mapped.has(f))
            .map((f) => `Required field '${f}' for '${String(prof.documentType)}' is not mapped.`);
          return { isValid: errors.length === 0, errors, warnings: [] as string[] };
        };
        if (method === 'PUT') {
          if (!P('master.import_mappings.manage')) return forbid();
          if (body!.concurrencyStamp !== ver.concurrencyStamp)
            return problem(409, 'Mapping version was modified concurrently.');
          ver.columnMappingsJson = toJson(body!.columnMappings);
          ver.concurrencyStamp = stamp();
          return json(route, 200, detail(prof));
        }
        if (vm[2] === 'validate') return json(route, 200, check(ver));
        if (vm[2] === 'activate') {
          if (!P('master.import_mappings.activate')) return forbid();
          if (qStamp !== ver.concurrencyStamp)
            return problem(409, 'Mapping version was modified concurrently.');
          const c = check(ver);
          if (!c.isValid)
            return problem(400, `Cannot activate invalid mapping version: ${c.errors.join('; ')}`);
          for (const v of S.versions)
            if (v.mappingProfileId === id && v.status === 'Active') v.status = 'Superseded';
          Object.assign(ver, {
            status: 'Active',
            concurrencyStamp: stamp(),
            activatedAtUtc: '2026-12-10T09:00:00Z',
          });
          Object.assign(prof, { status: 'Active', activeVersionId: ver.id, version: ver.versionNumber });
          return json(route, 200, detail(prof));
        }
        if (vm[2] === 'clone') {
          if (!P('master.import_mappings.manage')) return forbid();
          if (qStamp !== ver.concurrencyStamp)
            return problem(409, 'Mapping version was modified concurrently.');
          const n = Math.max(
            ...S.versions.filter((v) => v.mappingProfileId === id).map((v) => Number(v.versionNumber)),
          );
          S.versions.push({
            ...ver,
            id: `ver-${++S.seq}`,
            versionNumber: n + 1,
            status: 'Draft',
            concurrencyStamp: stamp(),
            activatedAtUtc: null,
          });
          return json(route, 200, detail(prof));
        }
      }
      if (area === 'batches') {
        const preview = (b: Record<string, unknown>, page = 1, pageSize = 50, errorsOnly = false) => {
          const all = (S.rows[String(b.id)] ?? []).filter((r) => !errorsOnly || !r.isValid);
          return {
            batch: b,
            summary: {
              batchId: b.id,
              documentType: b.documentType,
              validationStatus: b.validationStatus,
              confirmationStatus: b.confirmationStatus,
              totalRows: b.totalRows,
              recognizedDataRows: b.totalRows,
              validRows: b.validRows,
              errorRows: b.errorRows,
              warningRows: b.warningRows ?? 0,
              duplicateRows: 0,
              existingSkuCount: b.validRows,
              newSkuCount: b.newSkuCount ?? 0,
              ambiguousRows: b.ambiguousRows ?? 0,
              validationRevision: b.validationRevision ?? 0,
              validationFingerprint: b.validationFingerprint ?? null,
              canConfirmAtomic:
                b.errorRows === 0 &&
                !b.ambiguousRows &&
                b.validationStatus === 'Validated' &&
                b.confirmationStatus === 'Pending',
              canConfirmPartial:
                b.documentType === 'OutboundRequest' &&
                Number(b.validRows) > 0 &&
                b.confirmationStatus === 'Pending',
            },
            rows: all.slice((page - 1) * pageSize, page * pageSize),
            page,
            pageSize,
            totalRowCount: all.length,
          };
        };
        if (!id) {
          if (method === 'GET') {
            if (!P('operations.imports.view')) return forbid();
            const st = url.searchParams.get('confirmationStatus');
            const fn = url.searchParams.get('filename');
            const items = S.batches.filter(
              (b) =>
                (!st || b.confirmationStatus === st) &&
                (!fn || String(b.sourceFileName).toLowerCase().includes(fn.toLowerCase())),
            );
            return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
          }
          if (!P('operations.imports.stage')) return forbid();
          const { rows } = csvRows(String(body!.csvContent ?? ''));
          const bid = `batch-${++S.seq}`;
          const b = {
            id: bid,
            customerId: body!.customerId,
            warehouseId: body!.warehouseId,
            vendorId: body!.vendorId,
            documentType: body!.documentType,
            sourceFileName: body!.sourceFileName,
            sourceDocumentRef: body!.sourceDocumentRef,
            mappingProfileVersion: null,
            validationStatus: 'Staged',
            confirmationStatus: 'Pending',
            totalRows: rows.length,
            validRows: 0,
            errorRows: 0,
            acceptedRows: 0,
            rejectedRows: 0,
            validationRevision: 0,
            validationFingerprint: null,
            concurrencyStamp: stamp(),
            createdAtUtc: '2026-12-10T08:30:00Z',
            confirmedAtUtc: null,
            cancelledAtUtc: null,
            cancelReason: null,
          };
          S.batches.unshift(b);
          S.rows[bid] = rows.map((r, i) => ({
            id: `${bid}-r${i + 1}`,
            rowNumber: i + 2,
            rawValuesJson: JSON.stringify({ Values: r, Meta: {} }),
            normalizedSku: null,
            rawSku: null,
            quantity: null,
            sourceUomCode: null,
            isValid: false,
            isNewSku: false,
            structuredErrorsJson: null,
            errorsJson: null,
            sourceMatchStatus: 'NotApplicable',
            acceptedStatus: 'Pending',
          }));
          return json(route, 200, preview(b));
        }
        const b = S.batches.find((x) => x.id === id);
        if (!b) return route.fulfill({ status: 404, headers: cors, body: '' });
        const rows = S.rows[String(id)] ?? [];
        if (method === 'GET' && !sub) {
          if (!P('operations.imports.view')) return forbid();
          return json(
            route,
            200,
            preview(
              b,
              Number(url.searchParams.get('page') ?? 1),
              Number(url.searchParams.get('pageSize') ?? 50),
              url.searchParams.get('errorsOnly') === 'true',
            ),
          );
        }
        if (sub === '/validate') {
          if (!P('operations.imports.validate')) return forbid();
          const map = (body?.columnMappings ?? {}) as Record<string, string>;
          let valid = 0;
          for (const r of rows) {
            const raw = (JSON.parse(String(r.rawValuesJson)) as { Values: Record<string, string> }).Values;
            const get = (f: string) => raw[map[f] ?? f] ?? '';
            r.normalizedSku ??= get('SKU') || null;
            r.quantity ??= get('Quantity') === '' ? null : Number(get('Quantity'));
            r.sourceUomCode ??= get('UOM') || null;
            const errs: Record<string, string>[] = [];
            if (!(Number(r.quantity) > 0))
              errs.push({
                Code: 'InvalidQuantity',
                Severity: 'Error',
                Message: 'Quantity must be greater than zero.',
                Field: 'Quantity',
              });
            if (!['CTN', 'PCS'].includes(String(r.sourceUomCode)))
              errs.push({
                Code: 'InvalidUom',
                Severity: 'Error',
                Message: `Unit '${String(r.sourceUomCode)}' is not known.`,
                Field: 'UOM',
              });
            r.isValid = errs.length === 0;
            r.structuredErrorsJson = errs.length ? JSON.stringify(errs) : null;
            if (r.isValid) valid++;
          }
          Object.assign(b, {
            validRows: valid,
            errorRows: rows.length - valid,
            validationStatus: valid === rows.length ? 'Validated' : 'ValidationFailed',
            validationRevision: Number(b.validationRevision) + 1,
            validationFingerprint: `fp-${++S.seq}`,
            concurrencyStamp: stamp(),
          });
          return json(route, 200, preview(b));
        }
        const rm = sub.match(/^\/rows\/([^/]+)\/(candidates|resolve-source|correct)$/);
        if (rm) {
          const row = rows.find((r) => r.id === rm[1]);
          if (!row) return route.fulfill({ status: 404, headers: cors, body: '' });
          if (rm[2] === 'candidates') return json(route, 200, S.candidates[String(row.id)] ?? []);
          if (body!.concurrencyStamp !== b.concurrencyStamp)
            return problem(409, 'Import batch was modified concurrently.');
          if (rm[2] === 'correct') {
            if (!P('operations.imports.validate')) return forbid();
            for (const k of ['normalizedSku', 'quantity', 'sourceUomCode', 'batchLotNumber', 'description'])
              if (body![k] != null) row[k] = body![k];
          } else {
            if (!P('operations.imports.resolve')) return forbid();
            Object.assign(row, {
              sourceMatchStatus: 'Matched',
              resolvedSourceLineId: body!.selectedSourceLineId,
              isValid: true,
              structuredErrorsJson: null,
            });
            b.ambiguousRows = 0;
          }
          Object.assign(b, {
            validationStatus: 'RevalidationRequired',
            validationFingerprint: null,
            concurrencyStamp: stamp(),
          });
          return json(route, 200, preview(b));
        }
        if (sub === '/confirm') {
          if (!P('operations.imports.confirm')) return forbid();
          if (body!.concurrencyStamp !== b.concurrencyStamp)
            return problem(409, 'Import batch was modified concurrently.');
          if (body!.expectedValidationFingerprint !== b.validationFingerprint)
            return problem(
              409,
              'StaleValidation: Validation fingerprint has changed; revalidate before confirming.',
            );
          Object.assign(b, {
            confirmationStatus: 'Confirmed',
            acceptedRows: b.validRows,
            createdEntityId: 'grn-77',
            confirmedAtUtc: '2026-12-10T09:30:00Z',
            concurrencyStamp: stamp(),
          });
          return json(route, 200, {
            batchId: b.id,
            documentType: b.documentType,
            status: 'Confirmed',
            createdDocumentId: 'grn-77',
            createdDocumentNumber: 'GRN-000077',
            acceptedRowCount: b.validRows,
            rejectedRowCount: 0,
            createdProductCount: 0,
            confirmationFingerprint: 'cf',
          });
        }
        if (sub === '/cancel') {
          if (!P('operations.imports.cancel')) return forbid();
          if (url.searchParams.get('concurrencyStamp') !== b.concurrencyStamp)
            return problem(409, 'Import batch was modified concurrently.');
          if (!url.searchParams.get('reason')) return problem(400, 'Cancellation Reason is required.');
          Object.assign(b, {
            confirmationStatus: 'Cancelled',
            cancelReason: url.searchParams.get('reason'),
            cancelledAtUtc: '2026-12-10T09:45:00Z',
          });
          return json(route, 200, b);
        }
        if (sub === '/errors/export' || sub === '/evidence') {
          const ev = sub === '/evidence';
          if (!P(ev ? 'operations.imports.evidence_download' : 'operations.imports.error_export'))
            return forbid();
          return route.fulfill({
            status: 200,
            contentType: 'text/csv',
            headers: {
              ...cors,
              'Access-Control-Expose-Headers': 'Content-Disposition',
              'Content-Disposition': `attachment; filename="${ev ? String(b.sourceFileName) : 'import-errors.csv'}"`,
            },
            body: ev ? 'SKU,Qty,Unit\n' : 'RowNumber,Errors\n3,Quantity must be greater than zero.\n',
          });
        }
      }
    }
    // FE-INT-02-C: identity administration (users, roles, permissions, approvals, bindings, audit).
    const im = path.match(
      /^\/api\/v1\/identity\/(users|roles|permissions|privilege-requests|party-bindings|resource-assignments|bound-grants|audit)(?:\/([^/]+))?(\/.*)?$/,
    );
    if (im) {
      const [, area, id, sub = ''] = im;
      const P = (p: string) => user.permissions.includes(p);
      const forbid = () => json(route, 403, { title: 'Forbidden', status: 403 });
      const users = (state.masters['id-users'] ??= []);
      const roles = (state.masters['id-roles'] ??= []);
      const perms = state.masters['id-permissions'] ?? [];
      const reqs = (state.masters['id-requests'] ??= []);
      const binds = (state.masters['id-bindings'] ??= []);
      const assigns = (state.masters['id-assignments'] ??= []);
      const grants = (state.masters['id-grants'] ??= []);
      const body =
        method === 'GET' || method === 'DELETE'
          ? null
          : ((req.postDataJSON() ?? {}) as Record<string, unknown>);
      if (method !== 'GET') state.posts.push({ url: path, body, csrf });
      // DEC30-ADM: direct-save rules of backend 1121f58 (mocks/admin-002.ts).
      const actor: Actor = { id: me().id, permissions: user.permissions, roles: me().roles };
      const refused = (r: { status: number; body: unknown } | undefined) =>
        r ? json(route, r.status, r.body) : undefined;
      if (area === 'permissions') return json(route, 200, perms);
      if (area === 'audit') {
        if (!P('identity.audit.view')) return forbid();
        state.listQueries.push(`audit${url.search}`);
        const items = state.masters['id-audit'] ?? [];
        return json(route, 200, { totalCount: items.length, page: 1, pageSize: 25, items });
      }
      if (area === 'users') {
        if (!id && method === 'GET') {
          if (!P('identity.users.view')) return forbid();
          state.listQueries.push(`users${url.search}`);
          const cat = url.searchParams.get('category');
          const items = users.filter((u) => !cat || u.userCategory === cat);
          return json(route, 200, { totalCount: items.length, page: 1, pageSize: 25, items });
        }
        if (!id && method === 'POST') {
          const no = refused(checkRoleList(actor, body!, body!.roles as string[] | null, roles));
          if (no) return no;
          const u = {
            ...body,
            password: undefined,
            id: `usr-${users.length + 1}`,
            isActive: true,
            twoFactorEnabled: false,
            roles: (body!.roles as string[] | null) ?? [],
            scopes: [],
            createdAtUtc: '2026-12-08T10:00:00Z',
          };
          users.push(u);
          return json(route, 201, u);
        }
        if (id === 'invite') {
          const no = refused(checkRoleList(actor, body!, body!.roles as string[] | null, roles));
          if (no) return no;
          const u = {
            ...body,
            id: `usr-${users.length + 1}`,
            isActive: true,
            twoFactorEnabled: false,
            roles: (body!.roles as string[] | null) ?? [],
            scopes: [],
            createdAtUtc: '2026-12-08T10:00:00Z',
          };
          users.push(u);
          return json(route, 200, {
            userId: u.id,
            email: (u as Record<string, unknown>).email,
            deliveryStatus: 'Disabled',
            message: 'Invitation created.',
          });
        }
        const u = users.find((x) => x.id === id);
        if (!u) return json(route, 404, { title: 'NotFound', status: 404 });
        if (method === 'GET' && !sub) return json(route, 200, u);
        if (sub === '/roles') {
          const names = body!.roleNames as string[];
          const no = refused(checkRoleList(actor, u, names, roles));
          if (no) return no;
          u.roles = names;
          return json(route, 200, { message: 'Roles assigned.' });
        }
        if (sub === '/scopes') {
          if (id === '9a1b2c3d-0000-0000-0000-000000000001')
            return json(route, 403, {
              error: 'Users cannot modify their own data scopes.',
              code: 'SelfEscalationForbidden',
            });
          u.scopes = (body!.scopes as Record<string, unknown>[]).map((s) => ({
            ...s,
            assignedAtUtc: '2026-12-08T10:00:00Z',
            assignedBy: 'tester',
          }));
          return json(route, 200, { message: 'Scopes assigned.' });
        }
        if (sub === '/deactivate' || sub === '/activate') {
          u.isActive = sub === '/activate';
          return json(route, 200, { message: 'ok' });
        }
        if (sub === '/revoke-sessions') return json(route, 200, { message: 'ok' });
        if (sub === '/resource-assignments') {
          if (method === 'GET')
            return json(
              route,
              200,
              assigns.filter((a) => a.userId === id),
            );
          const a = {
            ...body,
            id: `ra-${assigns.length + 1}`,
            userId: id,
            isActive: true,
            assignedAtUtc: '2026-12-08T10:00:00Z',
            assignedBy: 'tester',
          };
          assigns.push(a);
          return json(route, 201, a);
        }
        if (sub === '/bound-grants' || sub === '/bound-grants/batch') {
          if (method === 'GET')
            return json(
              route,
              200,
              grants.filter((g) => g.userId === id),
            );
          // BoundGrantService rules used by the screens (handoff v1.6 §2, §5).
          const grant = (b: Record<string, unknown>): { status: number; body: Record<string, unknown> } => {
            const code = String(b.permissionCode);
            if (!perms.some((x) => x.code === code))
              return {
                status: 404,
                body: { error: `Permission '${code}' not found.`, code: 'PermissionNotFound' },
              };
            const no = checkGrant(actor, u, b);
            if (no) return no;
            const g = {
              ...b,
              id: `bg-${grants.length + 1}`,
              userId: id,
              roleName: null,
              isActive: true,
              grantedAtUtc: '2026-12-08T10:00:00Z',
              grantedBy: 'tester',
              revokedAtUtc: null,
              revokeReason: null,
            };
            grants.push(g);
            return { status: 201, body: g };
          };
          if (sub === '/bound-grants') {
            const r = grant(body!);
            return json(route, r.status, r.body);
          }
          const items = (body!.grants as Record<string, unknown>[] | undefined) ?? [];
          if (!items.length)
            return json(route, 400, {
              error: 'At least one bound grant item is required.',
              code: 'EmptyBatch',
            });
          const created: Record<string, unknown>[] = [];
          for (const it of items) {
            const r = grant(it);
            if (r.status !== 201)
              return json(route, r.status, {
                ...r.body,
                createdCount: created.length,
                createdGrants: created,
              });
            created.push(r.body);
          }
          return json(route, 200, { createdCount: created.length, grants: created });
        }
        if (method === 'PUT') {
          Object.assign(u, body);
          return json(route, 200, { message: 'Updated.' });
        }
      }
      if (area === 'roles') {
        if (!P('identity.roles.view')) return forbid();
        if (!id && method === 'GET')
          return json(
            route,
            200,
            roles.map((r) => ({ id: r.id, name: r.name, description: r.description, isSystem: r.isSystem })),
          );
        if (!id && method === 'POST') {
          if (roles.some((r) => r.name === body!.name))
            return json(route, 409, { error: `Role '${String(body!.name)}' already exists.` });
          const r = {
            id: `role-${roles.length + 1}`,
            name: body!.name,
            description: body!.description ?? null,
            isSystem: false,
            codes: [],
          };
          roles.push(r);
          return json(route, 201, { id: r.id, name: r.name, description: r.description, isSystem: false });
        }
        const r = roles.find((x) => x.id === id);
        if (!r) return json(route, 404, { title: 'NotFound', status: 404 });
        if (sub === '/permissions') {
          if (method === 'GET') return json(route, 200, r.codes);
          const no = refused(checkRolePermissions(actor, r, body!.permissionCodes as string[], perms));
          if (no) return no;
          r.codes = body!.permissionCodes;
          return json(route, 200, { message: 'Permissions updated.' });
        }
        if (method === 'GET')
          return json(route, 200, {
            id: r.id,
            name: r.name,
            description: r.description,
            isSystem: r.isSystem,
          });
        if (method === 'DELETE') {
          if (users.some((u) => (u.roles as string[]).includes(String(r.name))))
            return json(route, 409, {
              error: 'Cannot delete role because it is currently assigned to one or more active users.',
            });
          roles.splice(roles.indexOf(r), 1);
          return route.fulfill({
            status: 204,
            headers: {
              'Access-Control-Allow-Origin': ORIGIN,
              'Access-Control-Allow-Credentials': 'true',
            },
          });
        }
        Object.assign(r, body);
        return json(route, 200, { id: r.id, name: r.name, description: r.description, isSystem: r.isSystem });
      }
      if (area === 'privilege-requests') {
        if (!id && method === 'GET')
          return P('identity.approvals.manage') ? json(route, 200, reqs) : forbid();
        if (!id) {
          const target = users.find((u) => u.id === body!.targetUserId)!;
          const role = roles.find((r) => r.id === body!.roleId);
          const r = {
            id: `pr-${reqs.length + 1}`,
            requesterUserId: '9a1b2c3d-0000-0000-0000-000000000001',
            requesterUserName: 'tester',
            targetUserId: target.id,
            targetUserName: target.userName,
            roleId: body!.roleId,
            roleName: role?.name ?? null,
            permissionCode: body!.permissionCode,
            scopeType: body!.scopeType,
            scopeValue: body!.scopeValue,
            requestType: body!.requestType,
            status: 'Pending',
            requestedAtUtc: '2026-12-08T10:00:00Z',
            reviewedAtUtc: null,
            reviewNotes: null,
          };
          reqs.push(r);
          const eligible = state.eligibleApprovers ?? 1;
          return json(route, 201, {
            id: r.id,
            status: 'Pending',
            fingerprint: 'f',
            eligibleIndependentApproverCount: eligible,
            bootstrapRequired: eligible === 0,
          });
        }
        const r = reqs.find((x) => x.id === id)!;
        if (r.status !== 'Pending')
          return json(route, 409, {
            error: `Privilege request is already '${String(r.status)}'.`,
            code: 'RequestAlreadyProcessed',
          });
        if (sub === '/cancel') {
          r.status = 'Cancelled';
          r.reviewNotes = body?.notes ?? null;
          return json(route, 200, {
            id: r.id,
            status: 'Cancelled',
            message: 'Privilege approval request cancelled successfully.',
          });
        }
        r.status = body!.approve ? 'Approved' : 'Rejected';
        r.reviewNotes = body!.notes;
        if (body!.approve && r.roleName) {
          const t = users.find((u) => u.id === r.targetUserId)!;
          t.roles = [...(t.roles as string[]), r.roleName];
        }
        return json(route, 200, { message: 'Decision recorded.' });
      }
      if (area === 'party-bindings') {
        if (!id && method === 'GET')
          return json(route, 200, { totalCount: binds.length, page: 1, pageSize: 100, items: binds });
        if (!id) {
          const u = users.find((x) => x.id === body!.userId)!;
          const b = {
            ...body,
            id: `pb-${binds.length + 1}`,
            userName: u.userName,
            isActive: true,
            boundAtUtc: '2026-12-08T10:00:00Z',
            boundBy: 'tester',
            revokedAtUtc: null,
            revokeReason: null,
          };
          binds.push(b);
          return json(route, 201, b);
        }
        const b = binds.find((x) => x.id === id)!;
        Object.assign(b, {
          isActive: false,
          revokedAtUtc: '2026-12-08T11:00:00Z',
          revokeReason: body!.reason,
        });
        return json(route, 200, { message: 'Revoked.' });
      }
      if (area === 'resource-assignments' || area === 'bound-grants') {
        const list = area === 'resource-assignments' ? assigns : grants;
        const x = list.find((y) => y.id === id)!;
        if (area === 'bound-grants') {
          const no = refused(
            checkRevoke(
              actor,
              x,
              users.find((y) => y.id === x?.userId),
            ),
          );
          if (no) return no;
        }
        Object.assign(x, {
          isActive: false,
          revokedAtUtc: '2026-12-08T11:00:00Z',
          revokeReason: body!.reason,
        });
        return json(route, 200, { message: 'Revoked.' });
      }
      return json(route, 404, { title: 'NotFound', status: 404 });
    }
    // FE-INT-08 (handoff v1.7, openapi-v1.json @ AENIX 94aa4aa). Reference masters: GET (array) + POST
    // only; Incoterms read-only; AR credit policies; completed-job charge check (preview + dry run).
    if (state.v17) {
      const v = state.v17;
      const has = (p: string) => user.permissions.includes(p);
      const read = () => {
        const b = req.postDataJSON() as Rec;
        state.posts.push({ url: path, body: b, csrf });
        return b;
      };
      const ref = path.match(
        /^\/api\/v1\/master\/(fuel-types|maintenance-types|vehicle-types|equipment-types|lost-reasons|packaging-types|product-categories|banks)$/,
      );
      if (ref) {
        const res = ref[1];
        const perm = res === 'maintenance-types' ? 'master.fleet' : 'master.reference';
        const list = (v.refs[res] ??= []);
        if (method === 'GET') {
          if (!has(`${perm}.view`)) return json(route, 403, { title: 'Forbidden', status: 403 });
          return json(route, 200, list);
        }
        if (method === 'POST') {
          const body = read();
          if (!has(`${perm}.manage`)) return json(route, 403, { title: 'Forbidden', status: 403 });
          if (list.some((r) => r.code === body.code))
            return json(route, 409, { title: 'Conflict', status: 409, detail: 'Code already exists.' });
          const created = { ...body, id: `${res}-${list.length + 1}`, isActive: true };
          list.push(created);
          return json(route, 201, created);
        }
      }
      if (path === '/api/v1/commercial/incoterms' && method === 'GET')
        return has('commercial.config.view')
          ? json(route, 200, v.refs.incoterms ?? [])
          : json(route, 403, { title: 'Forbidden', status: 403 });
      if (path === '/api/v1/accounts/ar/credit-policies' && method === 'GET') {
        if (!has('finance.ar.view')) return json(route, 403, { title: 'Forbidden', status: 403 });
        state.listQueries.push(`credit-policies${url.search}`);
        const cid = url.searchParams.get('customerId');
        const st = url.searchParams.get('status');
        return json(
          route,
          200,
          v.creditPolicies.filter((p) => (!cid || p.customerId === cid) && (!st || p.status === st)),
        );
      }
      const RC = '/api/v1/operations/billing/reconciliation/job-charges';
      if (path === `${RC}/preview` && method === 'GET') {
        if (!has('operations.billing.view')) return json(route, 403, { title: 'Forbidden', status: 403 });
        state.listQueries.push(`reconciliation${url.search}`);
        const jobId = url.searchParams.get('jobId');
        const items = (v.reconciliation.items as Record<string, unknown>[]).filter(
          (i) => !jobId || i.jobId === jobId,
        );
        return json(route, 200, { ...v.reconciliation, isDryRun: true, items });
      }
      if (path === `${RC}/execute` && method === 'POST') {
        const body = read();
        if (!has('operations.billing.prepare')) return json(route, 403, { title: 'Forbidden', status: 403 });
        // The frontend must only ever ask for a dry run; anything else is a test failure.
        if (body.dryRun !== true)
          return json(route, 400, {
            title: 'Bad Request',
            status: 400,
            detail: 'Only dry runs are allowed here.',
          });
        return json(route, 200, {
          ...v.reconciliation,
          isDryRun: true,
          materializedCount: 0,
          materializedCharges: [],
        });
      }
    }
    if (path === '/api/v1/master/company') {
      if (method === 'GET') return json(route, 200, state.company);
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (body.concurrencyStamp !== state.company.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409, detail: 'Company concurrency conflict.' });
      const { trn, ...rest } = body;
      Object.assign(state.company, rest, trn ? { trn } : {}, { concurrencyStamp: 'cs-2' });
      return json(route, 200, state.company);
    }
    // UX-002-A: a spec may seed its own readiness report (Home "Getting started").
    if (path === '/api/v1/master/setup-readiness' && state.setupReadiness)
      return json(route, 200, state.setupReadiness);
    if (path === '/api/v1/master/setup-readiness')
      return json(route, 200, {
        checkedAtUtc: '2026-12-08T10:00:00Z',
        company: {},
        counts: {},
        steps: [
          {
            key: 'company_profile',
            category: 'organization',
            label: 'Company profile',
            status: 'Pending',
            isMandatory: true,
            count: 1,
            notes: 'Placeholder legal name',
          },
          {
            key: 'branches',
            category: 'organization',
            label: 'Branches',
            status: 'Completed',
            isMandatory: false,
            count: 1,
            notes: null,
          },
        ],
        authorizedCategories: ['organization'],
        restrictedCategories: ['finance'],
        administratorReadiness: null,
        financialReadiness: null,
      });
    // FE-INT-03-B: purchase orders, buying rate cards, vendors (lookup), variances, invoice matching.
    if (path === '/api/v1/master/vendors' && method === 'GET') {
      const items = state.masters.vendors ?? [];
      return json(route, 200, { items, totalCount: items.length, pageNumber: 1, pageSize: 100 });
    }
    // FE-INT-07-G line edit / remove: job service PUT, PO line PUT, and a one-shot server refusal for
    // any line PUT/DELETE. Served only when state.lineEdit is seeded.
    if (state.lineEdit && (method === 'PUT' || method === 'DELETE')) {
      const le = state.lineEdit;
      const lineRoute =
        /^\/api\/v1\/(commercial\/sales-orders\/[^/]+\/lines|operations\/purchase-orders\/[^/]+\/lines|operations\/jobs\/[^/]+\/services)\/[^/]+$/.test(
          path,
        ) ||
        /^\/api\/v1\/commercial\/(sales-orders|quotations)\/[^/]+\/full$/.test(path) ||
        /^\/api\/v1\/accounts\/(sales-invoices|purchase-invoices|journal-vouchers)\/[^/]+$/.test(path);
      if (lineRoute && le.rejectNext) {
        const detail = le.rejectNext;
        le.rejectNext = undefined;
        state.posts.push({
          url: `${path}${url.search}`,
          body: method === 'PUT' ? req.postDataJSON() : null,
          csrf,
        });
        return json(route, 400, { title: 'BadRequest', status: 400, detail });
      }
      const js = path.match(/^\/api\/v1\/operations\/jobs\/([^/]+)\/services\/([^/]+)$/);
      if (js && method === 'PUT') {
        const body = req.postDataJSON() as Record<string, unknown>;
        state.posts.push({ url: path, body, csrf });
        const job = (state.masters.jobs ?? []).find((j) => j.id === js[1]);
        const line = ((job?.services as Record<string, unknown>[] | undefined) ?? []).find(
          (l) => l.id === js[2],
        );
        if (!job || !line) return json(route, 404, { title: 'NotFound', status: 404 });
        if (body.concurrencyStamp !== line.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409, detail: 'Modified concurrently.' });
        if (['Completed', 'Cancelled'].includes(String(line.operationalStatus)))
          return json(route, 400, {
            title: 'BadRequest',
            status: 400,
            detail: `Cannot edit a ${String(line.operationalStatus)} service line.`,
          });
        const { concurrencyStamp: _c, ...rest } = body;
        void _c;
        Object.assign(line, rest, { concurrencyStamp: `${String(line.concurrencyStamp)}+` });
        return json(route, 200, line);
      }
      const pl = path.match(/^\/api\/v1\/operations\/purchase-orders\/([^/]+)\/lines\/([^/]+)$/);
      if (pl && method === 'PUT') {
        const body = req.postDataJSON() as Record<string, unknown>;
        state.posts.push({ url: path, body, csrf });
        const po = (state.masters['purchase-orders'] ?? []).find((p) => p.id === pl[1]);
        const line = ((po?.lines as Record<string, unknown>[] | undefined) ?? []).find((l) => l.id === pl[2]);
        if (!po || !line) return json(route, 404, { title: 'NotFound', status: 404 });
        if (po.commercialStatus !== 'Draft')
          return json(route, 400, {
            title: 'BadRequest',
            status: 400,
            detail: 'Only draft lines can change.',
          });
        if (body.concurrencyStamp !== line.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409, detail: 'Modified concurrently.' });
        const { concurrencyStamp: _c, ...rest } = body;
        void _c;
        const amount = Number(rest.orderedQuantity) * Number(rest.agreedUnitBuyingCost);
        Object.assign(line, rest, {
          agreedCommercialAmount: String(amount),
          concurrencyStamp: `${String(line.concurrencyStamp)}+`,
        });
        po.concurrencyStamp = `${String(po.concurrencyStamp)}+`;
        return json(route, 200, po);
      }
    }
    // FE-INT-04-A commercial: config masters, pipelines, enquiries (enhanced), quotations.
    const cm = path.match(
      /^\/api\/v1\/commercial\/(enquiry-pipelines|enquiry-sources|enquiry-types|activity-types|commercial-terms|payment-terms|contract-types|contract-amendment-types|project-types)(?:\/([^/]+))?(?:\/(activate|deactivate))?$/,
    );
    if (cm && (cm[1] !== 'payment-terms' || state.masters['payment-terms'] || method !== 'GET')) {
      const [, res, id, act] = cm;
      const table = (state.masters[res] ??= []);
      const head = (r: Record<string, unknown>) =>
        res === 'enquiry-pipelines' ? (r.pipeline as Record<string, unknown>) : r;
      if (method === 'GET' && !id) return json(route, 200, table);
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (method === 'POST' && !id) {
        const n = table.length + 1;
        const stages = ((body.stages as Record<string, unknown>[] | undefined) ?? []).map((x, i) => ({
          ...x,
          id: `stage-${n}-${i + 1}`,
          pipelineId: `${res}-${n}`,
          isActive: true,
        }));
        const { stages: _st, ...rest } = body;
        void _st;
        const row = {
          ...rest,
          id: `${res}-${n}`,
          code: String(body.code).toUpperCase(),
          isActive: true,
          concurrencyStamp: 'cm-1',
        };
        const created = res === 'enquiry-pipelines' ? { pipeline: row, stages } : row;
        table.push(created);
        return json(route, 201, created);
      }
      const cur = table.find((r) => head(r).id === id);
      if (!cur || body.concurrencyStamp !== head(cur).concurrencyStamp)
        return json(route, 409, {
          title: 'Conflict',
          status: 409,
          detail: 'Not found or concurrency conflict.',
        });
      if (act) {
        head(cur).isActive = act === 'activate';
        head(cur).concurrencyStamp = `${String(head(cur).concurrencyStamp)}+`;
        return json(route, 200, { id, status: act === 'activate' ? 'Active' : 'Inactive' });
      }
      const { concurrencyStamp: _c, stages, ...rest } = body;
      void _c;
      Object.assign(head(cur), rest, { concurrencyStamp: `${String(head(cur).concurrencyStamp)}+` });
      if (res === 'enquiry-pipelines')
        cur.stages = (stages as Record<string, unknown>[]).map((x, i) => ({
          ...x,
          id: `${String(id)}-v-${i}`,
          pipelineId: id,
          isActive: true,
        }));
      return json(route, 200, cur);
    }
    if (path === '/api/v1/commercial/lost-enquiry-reasons')
      return json(route, 200, [
        {
          id: 'lr-1',
          category: 'LostEnquiryReasons',
          code: 'PRICE',
          name: 'Price too high',
          displayOrder: 1,
          isActive: true,
        },
      ]);
    const enq = path.match(/^\/api\/v1\/commercial\/enquiries(?:\/(enhanced)|\/([^/]+)(\/.*)?)?$/);
    if (enq) {
      const enquiries = (state.masters.enquiries ??= []);
      const acts = (state.masters['enq-activities'] ??= []);
      const moves = (state.masters['enq-moves'] ??= []);
      const [, listAll, id, sub = ''] = enq;
      if (listAll && method === 'GET') {
        state.listQueries.push(`enquiries${url.search}`);
        const s = (url.searchParams.get('search') ?? '').toLowerCase();
        const pid = url.searchParams.get('pipelineId');
        const items = enquiries.filter(
          (e) =>
            (!s || `${String(e.enquiryNumber)} ${String(e.subject)}`.toLowerCase().includes(s)) &&
            (!pid || e.pipelineId === pid),
        );
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: `${path}${url.search}`, body, csrf });
      const pipes = state.masters['enquiry-pipelines'] ?? [];
      const stagesOf = (pid: unknown) =>
        (pipes.find((p) => (p.pipeline as Record<string, unknown>).id === pid)?.stages ?? []) as Record<
          string,
          unknown
        >[];
      if (listAll && method === 'POST') {
        const first = stagesOf(body!.pipelineId)[0];
        const cust = (state.masters.customers ?? []).find((c) => c.id === body!.customerId);
        const created = {
          ...body,
          id: `enq-${enquiries.length + 1}`,
          enquiryNumber: String(body!.enquiryNumber).toUpperCase(),
          customerName: cust?.name ?? null,
          currentStageId: first?.id ?? null,
          currentStageName: first?.stageName ?? null,
          currentStageType: first?.stageType ?? null,
          probability: first?.probability ?? null,
          status: 'Open',
          convertedQuotationId: null,
          lostReasonCode: null,
          concurrencyStamp: 'en-1',
          requirements: ((body!.requirements as Record<string, unknown>[] | null) ?? []).map((r, i) => ({
            ...r,
            id: `req-${i + 1}`,
            serviceCode: 'STOR',
            serviceName: 'Storage',
          })),
        };
        enquiries.push(created);
        return json(route, 201, created);
      }
      const e = enquiries.find((x) => x.id === id);
      if (!e) return json(route, 404, { title: 'NotFound', status: 404 });
      const bump = () => (e.concurrencyStamp = `${String(e.concurrencyStamp)}+`);
      if (method === 'GET' && sub === '/enhanced') return json(route, 200, e);
      if (method === 'GET' && sub === '/activities')
        return json(
          route,
          200,
          acts.filter((a) => a.enquiryId === id),
        );
      if (method === 'GET' && sub === '/stage-history')
        return json(
          route,
          200,
          moves.filter((a) => a.enquiryId === id),
        );
      if (sub === '/activities') {
        const a = {
          ...body,
          id: `act-${acts.length + 1}`,
          enquiryId: id,
          createdAtUtc: '2026-12-09T08:00:00Z',
        };
        acts.push(a);
        return json(route, 201, a);
      }
      if (sub === '/activities/schedule') {
        const a = {
          ...body,
          id: `act-${acts.length + 1}`,
          enquiryId: id,
          status: 'Scheduled',
          createdAtUtc: '2026-12-09T08:00:00Z',
        };
        acts.push(a);
        if (body!.nextDueDate) e.nextFollowUpDate = body!.nextDueDate;
        return json(route, 201, a);
      }
      const done = sub.match(/^\/activities\/([^/]+)\/complete$/);
      if (done) {
        const a = acts.find((x) => x.id === done[1])!;
        if (!body!.outcome)
          return json(route, 400, {
            title: 'BadRequest',
            status: 400,
            detail: 'Outcome is required when completing an activity.',
          });
        Object.assign(a, { status: 'Completed', outcome: body!.outcome });
        return json(route, 200, a);
      }
      if (sub === '/stage-transition') {
        if (body!.concurrencyStamp !== e.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409 });
        const st = stagesOf(e.pipelineId).find((x) => x.id === body!.targetStageId)!;
        if (st.stageType === 'Lost' && !body!.lostReasonCode)
          return json(route, 400, { title: 'BadRequest', status: 400, detail: 'Lost reason is required.' });
        moves.push({
          id: `mv-${moves.length + 1}`,
          enquiryId: id,
          fromStageId: e.currentStageId,
          toStageId: st.id,
          fromStatus: e.status,
          toStatus: st.stageType === 'Lost' ? 'Closed' : 'In_Progress',
          notes: body!.notes,
          createdAtUtc: '2026-12-09T09:00:00Z',
        });
        Object.assign(e, {
          currentStageId: st.id,
          currentStageName: st.stageName,
          probability: st.probability,
          status: st.stageType === 'Lost' ? 'Closed' : 'In_Progress',
          lostReasonCode: body!.lostReasonCode,
        });
        bump();
        return json(route, 200, e);
      }
      if (sub === '/requirements') {
        if (url.searchParams.get('concurrencyStamp') !== e.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409 });
        if (state.enquiryRejectService && body!.serviceId === state.enquiryRejectService)
          return json(route, 400, {
            title: 'BadRequest',
            status: 400,
            detail: 'This service cannot be requested on this enquiry.',
          });
        const svc = (state.masters.services ?? []).find((x) => x.id === body!.serviceId);
        const r = {
          ...body,
          id: `req-${(e.requirements as unknown[]).length + 1}`,
          serviceCode: svc?.code ?? 'STOR',
          serviceName: svc?.name ?? 'Storage',
        };
        (e.requirements as unknown[]).push(r);
        bump();
        return json(route, 201, r);
      }
      if (sub === '/convert-to-quotation') {
        const quotes = (state.masters.quotations ??= []);
        const qn = {
          id: `qt-${quotes.length + 1}`,
          quotationNumber: String(body!.quotationNumber).toUpperCase(),
          quotationDate: body!.quotationDate,
          customerId: e.customerId,
          customerName: e.customerName,
          enquiryId: id,
          enquiryNumber: e.enquiryNumber,
          currency: body!.currency,
          validFrom: body!.validFrom,
          validUntil: body!.validUntil,
          paymentTermsDays: 30,
          currentRevisionNumber: 1,
          status: 'Draft',
          subtotalAmount: 0,
          concurrencyStamp: 'qs-1',
          contentFingerprint: 'f'.repeat(64),
          lines: (e.requirements as Record<string, unknown>[]).map((r, i) => ({
            id: `ql-${i + 1}`,
            revisionNumber: 1,
            serviceId: r.serviceId,
            serviceCode: 'STOR',
            serviceName: 'Storage',
            description: r.requirementDescription ?? 'Storage',
            quantity: r.estimatedQuantity,
            unitOfMeasure: r.unitOfMeasure,
            currency: body!.currency,
            unitSellingPrice: 0,
            lineAmount: 0,
            rateSourceType: 'UnpricedDraft',
            isUnpriced: true,
          })),
        };
        quotes.push(qn);
        Object.assign(e, { convertedQuotationId: qn.id, status: 'Quoted' });
        return json(route, 200, {
          quotationId: qn.id,
          quotationNumber: qn.quotationNumber,
          wasExistingConversion: false,
          enquiryId: id,
        });
      }
      if (sub === '/status') {
        e.status = body!.targetStatus;
        bump();
        return json(route, 200, e);
      }
      const linkedQuote = () =>
        (state.masters.quotations ?? []).find((x) => x.id === e.convertedQuotationId || x.enquiryId === id);
      if (method === 'DELETE' && !sub) {
        // ENQ-FULL-1: soft delete; refused while a quotation is linked (CommercialRepository).
        if (url.searchParams.get('concurrencyStamp') !== e.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
        const linked = linkedQuote();
        if (linked || e.convertedQuotationId)
          return json(route, 409, {
            title: 'Conflict',
            status: 409,
            detail: `Cannot delete enquiry: it is linked to quotation ${String(linked?.quotationNumber ?? e.convertedQuotationId)}.`,
          });
        enquiries.splice(enquiries.indexOf(e), 1);
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      if (method === 'PUT') {
        // ENQ-FULL-1: UpdateEnquiryAsync — header, owner, pipeline and full requirement reconciliation.
        const { concurrencyStamp: c, requirements, ...rest } = body!;
        if (c !== undefined && c !== e.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
        if (e.convertedQuotationId || ['Closed', 'Cancelled', 'Quoted'].includes(String(e.status)))
          return json(route, 409, {
            title: 'Conflict',
            status: 409,
            detail: `Cannot edit enquiry in '${String(e.status)}' state.`,
          });
        // null keeps the saved value for these (the server's "omitted = unchanged").
        for (const k of [
          'customerId',
          'isProspect',
          'prospectName',
          'companyName',
          'sourceId',
          'enquiryTypeId',
          'pipelineId',
          'nextAction',
          'nextFollowUpDate',
        ])
          if (rest[k] === null || rest[k] === undefined) delete rest[k];
        if ('pipelineId' in rest && rest.pipelineId !== e.pipelineId) {
          if (e.pipelineId && moves.some((m) => m.enquiryId === id))
            return json(route, 409, {
              title: 'Conflict',
              status: 409,
              detail: 'Cannot change pipeline after stage transition history has been recorded.',
            });
          const first = stagesOf(rest.pipelineId)[0];
          Object.assign(e, {
            currentStageId: first?.id ?? null,
            currentStageName: first?.stageName ?? null,
            currentStageType: first?.stageType ?? null,
            probability: first?.probability ?? null,
          });
        }
        let reqs = e.requirements as Record<string, unknown>[];
        if (Array.isArray(requirements)) {
          const saved = new Map(reqs.map((r) => [r.id, r]));
          const svcs = state.masters.services ?? [];
          let n = reqs.reduce((m, r) => Math.max(m, Number(String(r.id).replace(/\D/g, '')) || 0), 0);
          const next: Record<string, unknown>[] = [];
          for (const r of requirements as Record<string, unknown>[]) {
            if (r.id && !saved.has(r.id))
              return json(route, 400, {
                title: 'BadRequest',
                status: 400,
                detail: `Requirement ${String(r.id)} does not belong to this enquiry.`,
              });
            if (state.enquiryRejectService && r.serviceId === state.enquiryRejectService)
              return json(route, 400, {
                title: 'BadRequest',
                status: 400,
                detail: 'This service cannot be requested on this enquiry.',
              });
            const svc = svcs.find((x) => x.id === r.serviceId);
            next.push({
              ...r,
              id: r.id ?? `req-${++n}`,
              serviceCode: svc?.code ?? 'STOR',
              serviceName: svc?.name ?? 'Storage',
            });
          }
          reqs = next;
        }
        if (rest.customerId) {
          const cust = (state.masters.customers ?? []).find((x) => x.id === rest.customerId);
          Object.assign(e, { customerCode: cust?.code ?? null, customerName: cust?.name ?? null });
        } else if (rest.isProspect === true)
          Object.assign(e, { customerId: null, customerCode: null, customerName: null });
        Object.assign(e, rest, { requirements: reqs });
        bump();
        return json(route, 200, e);
      }
    }
    const qm = path.match(/^\/api\/v1\/commercial\/quotations(?:\/([^/]+))?(\/.*)?$/);
    if (qm) {
      const quotes = (state.masters.quotations ??= []);
      const [, id, sub = ''] = qm;
      if (id === 'select-rate') {
        const body = req.postDataJSON() as Record<string, unknown>;
        state.posts.push({ url: path, body, csrf });
        if (state.noAgreedRate?.includes(String(body.serviceId)))
          return json(route, 200, { isMatch: false, unitRate: 0, candidates: [], errorMessage: 'No rate' });
        return json(route, 200, {
          isMatch: true,
          rateSourceType: 'SellingNegotiated',
          rateCardId: 'rc-1',
          rateLineId: 'rl-1',
          rateVersion: 2,
          unitRate: 12.5,
          currency: body.currency,
          unitOfMeasure: body.unitOfMeasure,
          errorMessage: null,
          candidates: null,
        });
      }
      if (method === 'GET' && !id) {
        const items = quotes.filter(
          (x) => !url.searchParams.get('status') || x.status === url.searchParams.get('status'),
        );
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: `${path}${url.search}`, body, csrf });
      if (method === 'POST' && !id) {
        const inline = ((body?.lines as Record<string, unknown>[] | null) ?? []).map((l, i) => ({
          ...l,
          id: `ql-${i + 1}`,
          revisionNumber: 1,
          serviceCode: 'STOR',
          serviceName: 'Storage',
          lineAmount: Number(l.quantity) * Number(l.unitSellingPrice),
        }));
        const created = {
          ...body,
          id: `qt-${quotes.length + 1}`,
          lines: inline,
          status: 'Draft',
          currentRevisionNumber: 1,
          subtotalAmount: inline.reduce((t, r) => t + r.lineAmount, 0),
          concurrencyStamp: 'qs-1',
          contentFingerprint: 'f'.repeat(64),
        };
        quotes.push(created);
        return json(route, 201, created);
      }
      const x = quotes.find((r) => r.id === id);
      if (!x) return json(route, 404, { message: 'Quotation not found.' });
      const lines = x.lines as Record<string, unknown>[];
      if (method === 'GET' && !sub) return json(route, 200, x);
      if (method === 'GET' && sub === '/revisions' && state.v17) {
        state.v17.revisionCalls += 1;
        if (state.v17.revisionsFail)
          return json(route, 500, { title: 'Internal Server Error', status: 500, detail: 'LIVE-042' });
      }
      if (method === 'GET' && (sub === '/revisions' || sub === '/approvals' || sub === '/status-history'))
        return json(route, 200, state.masters[`qt${sub}`] ?? []);
      if (method === 'GET' && sub === '/preview')
        return json(route, 200, {
          quotationId: id,
          quotationNumber: x.quotationNumber,
          revisionNumber: 1,
          quotationDate: x.quotationDate,
          validFrom: x.validFrom,
          validUntil: x.validUntil,
          isExpired: false,
          status: x.status,
          companyName: 'Aenix Logistics',
          customerCode: 'ACME',
          customerName: 'Acme Trading',
          currency: x.currency,
          paymentTermsDays: 30,
          subtotalAmount: x.subtotalAmount,
          taxStatusNote: 'VAT is calculated on the tax invoice (FIN-001).',
          lines: lines.map((l) => ({ ...l, lineId: l.id })),
        });
      const stamp = url.searchParams.get('concurrencyStamp') ?? body?.concurrencyStamp;
      if (stamp !== x.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
      const bump = () => (x.concurrencyStamp = `${String(x.concurrencyStamp)}+`);
      if (method === 'DELETE' && !sub) {
        // ENQ-FULL-1: soft delete of a Draft quotation with no sales order linked.
        if (x.status !== 'Draft')
          return json(route, 409, {
            title: 'Conflict',
            status: 409,
            detail: `Only Draft quotations can be deleted; this one is ${String(x.status)}.`,
          });
        const so = (state.masters.salesOrders ?? []).find((o) => o.quotationId === id);
        if (so)
          return json(route, 409, {
            title: 'Conflict',
            status: 409,
            detail: `Cannot delete quotation: it is linked to sales order ${String(so.salesOrderNumber ?? so.id)}.`,
          });
        quotes.splice(quotes.indexOf(x), 1);
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      // R3-COM (B3): PUT /quotations/{id}/full — header + the complete line collection, all or nothing.
      if (sub === '/full' && method === 'PUT') {
        const problem = (status: number, detail: string) =>
          json(route, status, { title: status === 403 ? 'Forbidden' : 'BadRequest', status, detail });
        if (x.status !== 'Draft')
          return json(route, 422, {
            title: 'UnprocessableEntity',
            status: 422,
            detail: 'Cannot edit quotation in this status.',
          });
        const reqLines = body!.lines as Record<string, unknown>[] | null;
        if (!Array.isArray(reqLines))
          return problem(400, 'Lines collection is required for full quotation update.');
        const seen = new Set<unknown>();
        for (const l of reqLines) {
          if (l.id == null) continue;
          if (seen.has(l.id))
            return problem(400, `Duplicate quotation line ID '${String(l.id)}' in request.`);
          seen.add(l.id);
          if (!lines.some((o) => o.id === l.id))
            return problem(
              400,
              `Quotation line ${String(l.id)} does not belong to quotation ${String(id)} current draft revision.`,
            );
        }
        const svcs = state.masters.services ?? [];
        for (const l of reqLines) {
          if (svcs.length && !svcs.some((v) => v.id === l.serviceId && v.status !== 'Inactive'))
            return problem(400, `Service ${String(l.serviceId)} not found or is inactive.`);
          if (!(Number(l.quantity) > 0)) return problem(400, 'Line quantity must be greater than zero.');
          if (
            l.rateSourceType === 'Manual' &&
            !user.permissions.includes('commercial.quotation.manual_price')
          )
            return problem(403, 'Manual price requires commercial.quotation.manual_price.');
          if (
            l.costSourceType != null &&
            !['commercial.project.cost_manage', 'operations.job.cost_manage'].some((p) =>
              user.permissions.includes(p),
            )
          )
            return problem(
              403,
              'Modifying or replacing an existing cost configuration requires cost management authority.',
            );
        }
        const {
          concurrencyStamp: _c,
          lines: _l,
          clearProposalDetails: _a,
          clearCommercialTermClauses: _b,
          clearRequiredDocuments: _d,
          clearWarehouseId: _w,
          clearRemittanceBankAccount: _r,
          ...header
        } = body!;
        void [_c, _l, _a, _b, _d, _w, _r];
        for (const [k, v] of Object.entries(header)) if (v !== null || k === 'contactPerson') x[k] = v;
        let n = nextLineNo(lines, 'ql-');
        x.lines = reqLines.map((l) => {
          const was = lines.find((o) => o.id === l.id);
          const fields = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined));
          const merged: Record<string, unknown> = {
            ...(was ?? { revisionNumber: 1, serviceCode: 'STOR', serviceName: 'Storage' }),
            ...fields,
            id: was ? was.id : `ql-${n++}`,
          };
          for (const k of [
            'chargeKind',
            'rateDisplayText',
            'minimumCharge',
            'chargingPeriod',
            'plannedVendorId',
          ])
            if (l[k] === null && was) merged[k] = was[k];
            else if (l[k] === '') merged[k] = null;
          const gross = Number(merged.quantity) * Number(merged.unitSellingPrice);
          const pct = merged.discountType === 'Percent' ? Number(merged.discountValue ?? 0) : 0;
          merged.lineAmount = gross - (gross * pct) / 100;
          return merged;
        });
        x.subtotalAmount = (x.lines as Record<string, unknown>[]).reduce(
          (t, r) => t + Number(r.lineAmount),
          0,
        );
        bump();
        return json(route, 200, x);
      }
      if (sub === '/lines') {
        const l = {
          ...body,
          id: `ql-${nextLineNo(lines, 'ql-')}`,
          revisionNumber: 1,
          serviceCode: 'STOR',
          serviceName: 'Storage',
          lineAmount: Number(body!.quantity) * Number(body!.unitSellingPrice),
        };
        lines.push(l);
        x.subtotalAmount = lines.reduce((t, r) => t + Number(r.lineAmount), 0);
        bump();
        return json(route, 201, l);
      }
      // FE-INT-08 (handoff v1.7 §6.1): PUT …/lines/{lineId} → QuotationLineDto; DELETE → QuotationDto.
      const lm = sub.match(/^\/lines\/([^/]+)$/);
      if (lm && x.status !== 'Draft')
        return json(route, 422, { title: 'UnprocessableEntity', status: 422, detail: 'Not a draft.' });
      if (lm && method === 'PUT') {
        const i = lines.findIndex((l) => l.id === lm[1]);
        if (i < 0) return json(route, 404, { title: 'NotFound', status: 404 });
        if (body!.rateSourceType === 'Manual' && !String(body!.manualPriceReason ?? '').trim())
          return json(route, 400, { title: 'BadRequest', status: 400, detail: 'Manual reason required.' });
        const { concurrencyStamp: _s, ...fields } = body!;
        void _s;
        const l = {
          ...lines[i],
          ...fields,
          lineAmount: Number(body!.quantity) * Number(body!.unitSellingPrice),
        };
        lines[i] = l;
        x.subtotalAmount = lines.reduce((t, r) => t + Number(r.lineAmount), 0);
        bump();
        return json(route, 200, l);
      }
      if (lm && method === 'DELETE') {
        x.lines = lines.filter((l) => l.id !== lm[1]);
        x.subtotalAmount = (x.lines as Record<string, unknown>[]).reduce(
          (t, r) => t + Number(r.lineAmount),
          0,
        );
        bump();
        return json(route, 200, x);
      }
      if (sub === '/submit') {
        if (lines.some((l) => l.isUnpriced))
          return json(route, 400, { title: 'BadRequest', status: 400, detail: 'Unpriced lines.' });
        x.status = 'Submitted';
      } else if (sub === '/approve') {
        if (body!.contentFingerprint !== x.contentFingerprint)
          return json(route, 422, { title: 'Unprocessable', status: 422 });
        x.status = body!.decision;
      } else if (sub === '/accept') x.status = 'Accepted';
      else if (sub === '/cancel') x.status = 'Cancelled';
      else if (sub === '/revisions') {
        x.currentRevisionNumber = Number(x.currentRevisionNumber) + 1;
        x.status = 'Draft';
      } else if (method === 'PUT' && !sub) {
        const { concurrencyStamp: _c, ...rest } = body!;
        void _c;
        Object.assign(x, rest);
      }
      bump();
      return json(route, 200, x);
    }
    // FE-INT-04-C contracts (lines, status, setup, amendments, renewals, documents) and customer projects.
    const conm = path.match(/^\/api\/v1\/commercial\/contracts(?:\/([^/]+))?(\/.*)?$/);
    if (conm) {
      const cons = (state.masters.contracts ??= []);
      const [, id, sub = ''] = conm;
      if (method === 'GET' && !id) {
        const st = url.searchParams.get('status');
        const items = cons.filter((x) => !st || x.status === st);
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      if (method === 'GET' && id === 'renewals-due')
        return json(
          route,
          200,
          cons.filter((x) => x.status === 'Active'),
        );
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: `${path}${url.search}`, body, csrf });
      const mkLine = (l: Record<string, unknown>, cid: string, n: number) => ({
        id: `cl-${n}`,
        contractId: cid,
        versionNumber: 1,
        serviceCode: 'STOR',
        serviceName: 'Storage',
        ...l,
      });
      const header = (b: Record<string, unknown>) => ({
        customerCode: 'ACME',
        customerName: 'Acme Trading',
        contractDescription: null,
        sourceQuotationId: null,
        sourceQuotationNumber: null,
        paymentTermsDays: null,
        commercialTerms: null,
        remarks: null,
        fuelSurchargePct: null,
        minimumMonthlyStorage: null,
        storageFreeDays: null,
        ...b,
        id: `con-${cons.length + 1}`,
        status: 'Draft',
        currentVersionNumber: 1,
        concurrencyStamp: 'cs-1',
        lines: [] as Record<string, unknown>[],
      });
      if (method === 'POST' && !id) {
        const created = header(body!);
        cons.push(created);
        return json(route, 201, created);
      }
      if (method === 'POST' && id === 'from-quotation') {
        const q = (state.masters.quotations ?? []).find((x) => x.id === body!.quotationId);
        if (!q) return json(route, 404, { message: 'Quotation not found.' });
        const created = header({
          ...body,
          customerId: q.customerId,
          currency: q.currency,
          sourceQuotationId: q.id,
          sourceQuotationNumber: q.quotationNumber,
        });
        created.lines = (q.lines as Record<string, unknown>[]).map((l, i) =>
          mkLine(
            {
              serviceId: l.serviceId,
              description: l.description,
              unitOfMeasure: l.unitOfMeasure,
              currency: l.currency,
              agreedUnitSellingPrice: l.unitSellingPrice,
              estimatedQuantity: l.quantity,
              sourceRateType: l.rateSourceType,
            },
            created.id,
            i + 1,
          ),
        );
        cons.push(created);
        return json(route, 201, created);
      }
      const x = cons.find((r) => r.id === id);
      if (!x) return json(route, 404, { message: 'Contract not found.' });
      const lines = x.lines as Record<string, unknown>[];
      const bag = (k: string) => (state.masters[`con-${k}-${String(id)}`] ??= []);
      if (method === 'GET' && !sub) return json(route, 200, x);
      if (method === 'GET' && ['/amendments', '/renewals', '/documents'].includes(sub))
        return json(route, 200, bag(sub.slice(1)));
      if (method === 'GET' && (sub === '/versions' || sub === '/status-history'))
        return json(route, 200, bag(sub.slice(1)));
      if (method === 'GET' && sub === '/overview')
        return json(route, 200, {
          contractId: id,
          status: x.status,
          isExpired: false,
          serviceLineCount: lines.length,
          activeRateCount: x.status === 'Active' ? lines.length : 0,
          amendmentCount: bag('amendments').length,
          pendingAmendmentCount: 0,
          renewalCount: bag('renewals').length,
          documentCount: bag('documents').length,
          verifiedDocumentCount: bag('documents').filter((r) => r.verificationStatus === 'Verified').length,
          linkedProjects: (state.masters.projects ?? []).filter((p) => p.contractId === id),
          operationalJobsAvailable: true,
          billingLedgerAvailable: false,
          availabilityNote: 'Billing history appears once FIN-001 is approved.',
          linkedJobCount: 0,
          completedJobCount: 0,
        });
      const child = sub.match(
        /^\/(amendments|renewals|documents)(?:\/([^/]+))?(?:\/(submit|approve|activate|verify))?$/,
      );
      if (child) {
        const [, kind, cidd, step] = child;
        const list = bag(kind!);
        if (!cidd) {
          const n = list.length + 1;
          const created: Record<string, unknown> = {
            ...body,
            id: `${kind!.slice(0, 3)}-${n}`,
            contractId: id,
            concurrencyStamp: `${kind!.slice(0, 1)}s-1`,
          };
          if (kind === 'documents')
            Object.assign(created, {
              version: 1,
              contractVersionNumber: x.currentVersionNumber,
              verificationStatus: body!.fileReference ? 'Submitted' : 'Required',
            });
          else Object.assign(created, { status: 'Draft', baseVersionNumber: x.currentVersionNumber });
          list.push(created);
          return json(route, 201, created);
        }
        const r = list.find((a) => a.id === cidd)!;
        if (body!.concurrencyStamp !== r.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409 });
        r.concurrencyStamp = `${String(r.concurrencyStamp)}+`;
        if (step === 'submit') Object.assign(r, { status: 'Submitted', contentFingerprint: 'c'.repeat(64) });
        else if (step === 'approve') {
          if (body!.contentFingerprint !== r.contentFingerprint) return json(route, 422, { status: 422 });
          r.status = body!.decision === 'Approved' ? 'Approved' : 'Rejected';
        } else if (step === 'verify')
          r.verificationStatus = body!.decision === 'Verified' ? 'Verified' : 'Rejected';
        else if (step === 'activate') {
          r.status = 'Active';
          x.currentVersionNumber = Number(x.currentVersionNumber) + 1;
          if (kind === 'amendments') {
            const v = JSON.parse(String(r.proposedValueJson)) as Record<string, unknown>;
            const l = lines.find((q) => q.serviceId === v.serviceId);
            if (l) l.agreedUnitSellingPrice = v.agreedUnitSellingPrice;
            if (v.commercialTerms) x.commercialTerms = v.commercialTerms;
          } else x.effectiveTo = r.proposedEffectiveTo;
        } else if (method === 'PUT') {
          const { concurrencyStamp: _c, ...rest } = body!;
          void _c;
          Object.assign(r, rest, { status: 'Draft', contentFingerprint: null });
        }
        return json(route, 200, r);
      }
      const stamp = url.searchParams.get('concurrencyStamp') ?? body?.concurrencyStamp;
      if (stamp !== x.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
      x.concurrencyStamp = `${String(x.concurrencyStamp)}+`;
      if (sub === '/lines') {
        const { concurrencyStamp: _c, manualPriceReason: _m, ...rest } = body!;
        void _c;
        void _m;
        const l = mkLine(rest, x.id as string, lines.length + 1);
        lines.push(l);
        return json(route, 201, l);
      }
      if (sub === '/status') {
        if (body!.targetStatus === 'Active' && !lines.length)
          return json(route, 400, {
            title: 'BadRequest',
            status: 400,
            detail: 'Cannot activate a contract without commercial service lines.',
          });
        bag('status-history').push({
          id: `csh-${bag('status-history').length + 1}`,
          fromStatus: x.status,
          toStatus: body!.targetStatus,
          reason: body!.reason,
          effectiveDate: body!.effectiveDate,
          createdAtUtc: '2026-12-09T10:00:00Z',
        });
        x.status = body!.targetStatus;
      } else if (method === 'PUT' && !sub) {
        const { concurrencyStamp: _c, ...rest } = body!;
        void _c;
        Object.assign(x, rest);
      }
      return json(route, 200, x);
    }
    const prjm = path.match(/^\/api\/v1\/commercial\/projects(?:\/([^/]+))?(\/.*)?$/);
    if (prjm) {
      const projects = (state.masters.projects ??= []);
      const [, id, sub = ''] = prjm;
      const costView = user.permissions.includes('commercial.project.cost_view');
      const view = (p: Record<string, unknown>) =>
        costView ? p : { ...p, estimatedCost: null, estimatedMargin: null };
      if (method === 'GET' && !id) {
        const st = url.searchParams.get('status');
        const items = projects.filter((x) => !st || x.status === st).map(view);
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: path, body, csrf });
      const margin = (p: Record<string, unknown>) =>
        (p.estimatedMargin =
          p.estimatedRevenue != null && p.estimatedCost != null
            ? Number(p.estimatedRevenue) - Number(p.estimatedCost)
            : null);
      if (method === 'POST' && !id) {
        if (body!.estimatedCost != null && !user.permissions.includes('commercial.project.cost_manage'))
          return json(route, 403, { title: 'Forbidden', status: 403 });
        const con = (state.masters.contracts ?? []).find((c) => c.id === body!.contractId);
        const created: Record<string, unknown> = {
          ...body,
          id: `prj-${projects.length + 1}`,
          customerCode: 'ACME',
          customerName: 'Acme Trading',
          contractNumber: con?.contractNumber ?? null,
          status: 'Draft',
          concurrencyStamp: 'ps-1',
          milestones: [],
          history: [],
        };
        margin(created);
        projects.push(created);
        return json(route, 201, view(created));
      }
      const x = projects.find((r) => r.id === id);
      if (!x) return json(route, 404, { title: 'Not found', status: 404 });
      const ms = x.milestones as Record<string, unknown>[];
      const hist = x.history as Record<string, unknown>[];
      if (method === 'GET' && !sub) return json(route, 200, view(x));
      if (method === 'GET' && sub === '/status-history') return json(route, 200, hist);
      if (method === 'GET' && sub === '/overview')
        return json(route, 200, {
          project: view(x),
          milestones: ms,
          statusHistory: hist,
          operationalJobsAvailable: true,
          actualCostAvailable: false,
          earnedRevenueAvailable: false,
          billingLedgerAvailable: false,
          availabilityNote: 'Actual cost, earned revenue and billing appear once FIN-001 is approved.',
          linkedJobCount: 0,
          completedJobCount: 0,
        });
      if (sub === '/milestones' && method === 'POST') {
        const m = { ...body, id: `ms-${ms.length + 1}`, status: 'Planned', concurrencyStamp: 'ms-1' };
        ms.push(m);
        return json(route, 201, m);
      }
      const mm = sub.match(/^\/milestones\/([^/]+)$/);
      if (mm) {
        const m = ms.find((r) => r.id === mm[1])!;
        if (body!.concurrencyStamp !== m.concurrencyStamp) return json(route, 409, { status: 409 });
        const { concurrencyStamp: _c, ...rest } = body!;
        void _c;
        Object.assign(m, rest, { concurrencyStamp: `${String(m.concurrencyStamp)}+` });
        return json(route, 200, m);
      }
      if (body!.concurrencyStamp !== x.concurrencyStamp) return json(route, 409, { status: 409 });
      x.concurrencyStamp = `${String(x.concurrencyStamp)}+`;
      if (sub === '/status') {
        hist.push({
          id: `psh-${hist.length + 1}`,
          fromStatus: x.status,
          toStatus: body!.targetStatus,
          reason: body!.reason,
          createdAtUtc: '2026-12-09T10:00:00Z',
        });
        x.status = body!.targetStatus;
      } else {
        const { concurrencyStamp: _c, estimatedCost, ...rest } = body!;
        void _c;
        Object.assign(x, rest, estimatedCost == null ? {} : { estimatedCost });
        margin(x);
      }
      return json(route, 200, view(x));
    }
    // FE-INT-04-B sales orders: direct and from quotation, lines, confirm, amendments, execution, billing.
    const som = path.match(/^\/api\/v1\/commercial\/sales-orders(?:\/([^/]+))?(\/.*)?$/);
    if (som) {
      const sos = (state.masters.salesOrders ??= []);
      const quotes = (state.masters.quotations ??= []);
      const [, id, sub = ''] = som;
      if (method === 'GET' && id === 'quotation-availability') {
        const q = quotes.find((x) => x.id === sub.slice(1));
        return json(
          route,
          200,
          ((q?.lines as Record<string, unknown>[] | undefined) ?? []).map((l) => ({
            quotationLineId: l.id,
            originalQuantity: l.quantity,
            convertedQuantity: 0,
            remainingConvertibleQuantity: l.quantity,
            unitOfMeasure: l.unitOfMeasure,
          })),
        );
      }
      if (method === 'GET' && !id) {
        const st = url.searchParams.get('commercialStatus');
        const items = sos
          .filter((x) => !st || x.commercialStatus === st)
          .map((x) => ({ ...x, commercialAmount: x.subtotalAmount, serviceCategories: ['Warehouse'] }));
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: `${path}${url.search}`, body, csrf });
      const total = (x: Record<string, unknown>) =>
        (x.subtotalAmount = (x.lines as Record<string, unknown>[]).reduce(
          (t, r) => t + Number(r.commercialAmount),
          0,
        ));
      const mkLine = (l: Record<string, unknown>, n: number) => ({
        ...l,
        id: `sol-${n}`,
        versionNumber: 1,
        serviceCode: 'STOR',
        serviceName: 'Storage',
        serviceCategory: 'Warehouse',
        cancelledQuantity: 0,
        remainingQuantity: l.orderedQuantity,
        allocatedQuantity: null,
        completedQuantity: null,
        commercialAmount: Number(l.orderedQuantity) * Number(l.unitSellingPrice),
        sourceQuotationLineId: l.sourceQuotationLineId ?? null,
        sourceContractLineId: null,
      });
      const header = (b: Record<string, unknown>, extra: Record<string, unknown>) => ({
        customerCode: 'ACME',
        customerName: 'Acme Trading',
        quotationId: null,
        quotationNumber: null,
        contractId: null,
        contractNumber: null,
        projectCode: null,
        originLocation: null,
        destinationLocation: null,
        ...b,
        id: `so-${sos.length + 1}`,
        commercialStatus: 'Draft',
        executionStatus: 'Unavailable',
        billingStatus: 'Unavailable',
        currentVersionNumber: 0,
        confirmedAtUtc: null,
        cancelledAtUtc: null,
        cancellationReason: null,
        concurrencyStamp: 'ss-1',
        ...extra,
      });
      if (method === 'POST' && !id) {
        const inline = ((body!.lines as Record<string, unknown>[] | null) ?? []).map((l, i) =>
          mkLine(l, i + 1),
        );
        const created = header(body!, { sourceType: 'Direct', lines: inline, subtotalAmount: 0 });
        total(created);
        sos.push(created);
        return json(route, 201, created);
      }
      if (method === 'POST' && id === 'from-quotation') {
        const q = quotes.find((x) => x.id === body!.quotationId)!;
        const alloc = (body!.lineAllocations as Record<string, unknown>[] | null) ?? null;
        const lines = (q.lines as Record<string, unknown>[])
          .map((l) => ({
            l,
            n: alloc
              ? Number(alloc.find((a) => a.quotationLineId === l.id)?.quantityToConvert ?? 0)
              : Number(l.quantity),
          }))
          .filter((x) => x.n > 0)
          .map((x, i) => mkLine({ ...x.l, orderedQuantity: x.n, sourceQuotationLineId: x.l.id }, i + 1));
        const created = header(
          { ...body!, customerId: q.customerId, currency: q.currency },
          { sourceType: 'Quotation', quotationNumber: q.quotationNumber, lines, subtotalAmount: 0 },
        );
        total(created);
        sos.push(created);
        return json(route, 201, created);
      }
      if (method === 'POST' && id === 'from-contract') {
        // GAP-A: PrepareSalesOrderFromContractRequest — Active contracts only.
        const con = (state.masters.contracts ?? []).find((c) => c.id === body!.contractId);
        if (!con) return json(route, 404, { title: 'NotFound', status: 404 });
        if (con.status !== 'Active')
          return json(route, 422, { title: 'Validation', status: 422, detail: 'Contract must be Active.' });
        const cls = con.lines as Record<string, unknown>[];
        const lines = (body!.lines as Record<string, unknown>[]).map((sel, i) => {
          const cl = cls.find((l) => l.id === sel.contractLineId)!;
          return {
            ...mkLine(
              {
                ...cl,
                orderedQuantity: sel.orderedQuantity,
                unitSellingPrice: cl.agreedUnitSellingPrice,
                rateSourceType: 'Contract',
                isUnpriced: false,
              },
              i + 1,
            ),
            sourceContractLineId: cl.id,
          };
        });
        const created = header(
          { ...body!, customerId: con.customerId, currency: con.currency },
          { sourceType: 'Contract', contractNumber: con.contractNumber, lines, subtotalAmount: 0 },
        );
        total(created);
        sos.push(created);
        return json(route, 201, created);
      }
      const x = sos.find((r) => r.id === id);
      if (!x) return json(route, 404, { message: 'Sales order not found.' });
      const lines = x.lines as Record<string, unknown>[];
      const ams = (state.masters[`so-am-${String(id)}`] ??= []);
      if (method === 'GET' && !sub) return json(route, 200, x);
      if (method === 'GET' && sub === '/amendments') return json(route, 200, ams);
      if (method === 'GET' && (sub === '/versions' || sub === '/status-history'))
        return json(route, 200, state.masters[`so${sub}`] ?? []);
      if (method === 'GET' && sub === '/execution-status')
        return json(route, 200, {
          salesOrderId: id,
          executionStatus: x.executionStatus,
          availabilityMessage: 'Job allocation is shown once Operations links jobs to this order.',
          lineReferences: lines.map((l) => ({
            salesOrderLineId: l.id,
            serviceCode: l.serviceCode,
            serviceName: l.serviceName,
            orderedQuantity: l.orderedQuantity,
            unitOfMeasure: l.unitOfMeasure,
            remainingCommercialQuantity: l.remainingQuantity,
            allocatedToJobsQuantity: null,
            completedQuantity: null,
          })),
        });
      if (method === 'GET' && sub === '/billing-summary')
        return json(route, 200, {
          salesOrderId: id,
          currency: x.currency,
          commercialAmount: x.subtotalAmount,
          billingStatus: 'Unavailable',
          postedInvoiceAmount: null,
          unallocatedAdvanceAmount: null,
          outstandingInvoiceBalance: null,
          availabilityMessage: 'Invoice amounts are not available until FIN-001 is approved.',
        });
      const am = sub.match(/^\/amendments\/([^/]+)\/(submit|approve|activate)$/);
      if (am) {
        const a = ams.find((r) => r.id === am[1])!;
        if (body!.concurrencyStamp !== a.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409 });
        a.status = am[2] === 'submit' ? 'Submitted' : am[2] === 'approve' ? body!.decision : 'Active';
        a.concurrencyStamp = `${String(a.concurrencyStamp)}+`;
        if (am[2] === 'activate') {
          const v = JSON.parse(String(a.proposedValueJson)) as Record<string, unknown>;
          const l = lines.find((r) => r.id === a.affectedLineId);
          if (l && v.orderedQuantity) {
            l.orderedQuantity = v.orderedQuantity;
            l.commercialAmount = Number(v.orderedQuantity) * Number(l.unitSellingPrice);
          }
          total(x);
          x.currentVersionNumber = Number(x.currentVersionNumber) + 1;
        }
        return json(route, 200, a);
      }
      const stamp = url.searchParams.get('concurrencyStamp') ?? body?.concurrencyStamp;
      if (stamp !== x.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
      // R3-COM (B3): PUT /sales-orders/{id}/full — header + the complete line collection, all or nothing.
      if (sub === '/full' && method === 'PUT') {
        const problem = (status: number, detail: string) =>
          json(route, status, { title: status === 403 ? 'Forbidden' : 'BadRequest', status, detail });
        if (x.commercialStatus !== 'Draft')
          return problem(
            400,
            'Only Draft Sales Orders can be edited directly. Use Amendments for Confirmed orders.',
          );
        const reqLines = body!.lines as Record<string, unknown>[] | null;
        if (!Array.isArray(reqLines))
          return problem(400, 'Lines collection is required for full sales order update.');
        const seen = new Set<unknown>();
        for (const l of reqLines) {
          if (l.id == null) continue;
          if (seen.has(l.id))
            return problem(400, `Duplicate sales order line ID '${String(l.id)}' in request.`);
          seen.add(l.id);
          const was = lines.find((o) => o.id === l.id);
          if (!was)
            return problem(
              400,
              `Sales Order line ${String(l.id)} does not belong to Sales Order ${String(id)} current version.`,
            );
          if (
            (was.sourceQuotationLineId || was.sourceContractLineId) &&
            (Number(l.orderedQuantity) !== Number(was.orderedQuantity) ||
              Number(l.unitSellingPrice) !== Number(was.unitSellingPrice) ||
              l.serviceId !== was.serviceId)
          )
            return problem(
              400,
              'Quotation-sourced Sales Order lines cannot be arbitrarily edited in place; adjust conversion allocation or create a new order.',
            );
          if (l.serviceId !== was.serviceId)
            return problem(
              400,
              'Cannot change ServiceId of an existing sales order line; remove the line and add a new line instead.',
            );
        }
        for (const l of reqLines) {
          if (!(Number(l.orderedQuantity) > 0))
            return problem(400, 'Ordered quantity must be greater than zero.');
          if (
            l.rateSourceType === 'Manual' &&
            !user.permissions.includes('commercial.sales_order.manual_price')
          )
            return problem(403, 'Manual price requires commercial.sales_order.manual_price.');
        }
        const { concurrencyStamp: _c, lines: _l, ...header } = body!;
        void [_c, _l];
        // The whole save is applied only now that every line is valid.
        Object.assign(x, header);
        x.concurrencyStamp = `${String(x.concurrencyStamp)}+`;
        let n = nextLineNo(lines, 'sol-');
        x.lines = reqLines.map((l) => {
          const was = lines.find((o) => o.id === l.id);
          if (was && (was.sourceQuotationLineId || was.sourceContractLineId)) return was;
          const fields = Object.fromEntries(
            Object.entries(l).filter(([, v]) => v !== null && v !== undefined),
          );
          if (was)
            return {
              ...was,
              ...fields,
              commercialAmount: Number(l.orderedQuantity) * Number(l.unitSellingPrice),
            };
          return mkLine({ ...l }, n++);
        });
        total(x);
        return json(route, 200, x);
      }
      x.concurrencyStamp = `${String(x.concurrencyStamp)}+`;
      // Line POST/PUT answer with the line (SalesOrderLineDto), as the contract says; DELETE with the order.
      if (sub === '/lines' && method === 'POST') {
        const l = mkLine(body!.line as Record<string, unknown>, nextLineNo(lines, 'sol-'));
        lines.push(l);
        total(x);
        return json(route, 201, l);
      }
      const lm = sub.match(/^\/lines\/([^/]+)$/);
      if (lm && method === 'DELETE') x.lines = lines.filter((l) => l.id !== lm[1]);
      else if (lm && method === 'PUT') {
        const l = lines.find((r) => r.id === lm[1])!;
        const { concurrencyStamp: _c, ...rest } = body!;
        void _c;
        Object.assign(l, rest, {
          commercialAmount: Number(rest.orderedQuantity) * Number(rest.unitSellingPrice),
        });
        total(x);
        return json(route, 200, l);
      } else if (sub === '/confirm') {
        if (lines.some((l) => l.isUnpriced)) return json(route, 400, { title: 'BadRequest', status: 400 });
        Object.assign(x, {
          commercialStatus: 'Confirmed',
          executionStatus: 'NotStarted',
          currentVersionNumber: 1,
          confirmedAtUtc: '2026-12-09T10:00:00Z',
        });
      } else if (sub === '/cancel')
        Object.assign(x, {
          commercialStatus: 'Cancelled',
          cancelledAtUtc: '2026-12-09T11:00:00Z',
          cancellationReason: body!.reason,
        });
      else if (sub === '/amendments') {
        const a = {
          ...body,
          id: `am-${ams.length + 1}`,
          status: 'Draft',
          contentFingerprint: 'a'.repeat(64),
          concurrencyStamp: 'as-1',
        };
        ams.push(a);
        return json(route, 201, a);
      } else if (method === 'PUT' && !sub) {
        const { concurrencyStamp: _c, ...rest } = body!;
        void _c;
        Object.assign(x, rest);
      }
      total(x);
      return json(route, 200, x);
    }
    // FE-INT-02-B pricing: selling rate cards, price lists, history, rate lookup, override requests.
    const sc = path.match(
      /^\/api\/v1\/pricing\/(selling-rate-cards|price-lists)(?:\/([^/]+))?(?:\/(lines|deactivate|customers))?(?:\/([^/]+))?$/,
    );
    if (sc) {
      const [, res, id, sub, childId] = sc;
      const table = (state.masters[res] ??= []);
      if (method === 'GET' && !id) {
        state.listQueries.push(`${res}${url.search}`);
        const cid = url.searchParams.get('customerId');
        const st = url.searchParams.get('status');
        const items = table.filter((c) => (!cid || c.customerId === cid) && (!st || c.status === st));
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      const cur = table.find((c) => c.id === id);
      if (id && !cur) return json(route, 404, { title: 'NotFound', status: 404 });
      if (method === 'GET') return json(route, 200, cur);
      const bump = (c: Record<string, unknown>) => {
        c.concurrencyStamp = `${String(c.concurrencyStamp)}+`;
        c.version = Number(c.version) + 1;
      };
      if (method === 'DELETE' && cur && sub === 'customers') {
        state.posts.push({ url: path, body: null, csrf });
        cur.assignedCustomerIds = ((cur.assignedCustomerIds as string[]) ?? []).filter((x) => x !== childId);
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      const body = req.postDataJSON() as Record<string, unknown> | null;
      state.posts.push({ url: `${path}${url.search}`, body, csrf });
      if (method === 'POST' && !id) {
        const created = {
          ...body,
          id: `${res}-${table.length + 1}`,
          customerName: body?.customerId === 'cust-1' ? 'Acme Trading' : undefined,
          lines: [],
          assignedCustomerIds: res === 'price-lists' ? [] : undefined,
          status: 'Active',
          version: 1,
          concurrencyStamp: 'rc-1',
        };
        table.push(created);
        return json(route, 201, created);
      }
      const qStamp = url.searchParams.get('concurrencyStamp');
      if (sub === 'customers' && method === 'POST') {
        cur!.assignedCustomerIds = [
          ...((cur!.assignedCustomerIds as string[]) ?? []),
          String(body?.customerId),
        ];
        return json(route, 200, { message: 'Customer assigned to price list successfully.' });
      }
      const stamp = sub ? qStamp : body?.concurrencyStamp;
      if (stamp !== cur!.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
      if (sub === 'lines') {
        const line = {
          ...body,
          id: `line-${String((cur!.lines as unknown[]).length + 1)}`,
          serviceCode: 'STOR',
          serviceName: 'Storage',
          rateCardVersion: Number(cur!.version) + 1,
          status: 'Active',
        };
        (cur!.lines as unknown[]).push(line);
        bump(cur!);
        return json(route, 201, line);
      }
      if (sub === 'deactivate') {
        cur!.status = 'Inactive';
        bump(cur!);
        return json(route, 200, { message: 'Rate card deactivated successfully.' });
      }
      const rest = { ...body };
      delete rest.concurrencyStamp;
      Object.assign(cur!, rest);
      bump(cur!);
      return json(route, 200, cur);
    }
    const hist = path.match(/^\/api\/v1\/pricing\/rate-cards\/([^/]+)\/history$/);
    if (hist && method === 'GET') return json(route, 200, state.masters['rate-history'] ?? []);
    if (path === '/api/v1/pricing/rate-lookup' && method === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      const candidates = (state.masters['rate-candidates'] ?? []).filter(
        (c) => c.serviceId === body.serviceId,
      );
      return json(route, 200, {
        matchStatus:
          candidates.length === 0 ? 'NoMatch' : candidates.length === 1 ? 'ExactMatch' : 'MultipleMatches',
        candidates,
        notes: candidates.length > 1 ? 'Multiple applicable rates found.' : null,
      });
    }
    if (path === '/api/v1/pricing/overrides' && method === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      return json(route, 201, {
        overrideId: 'ovr-1',
        status: 'Requested',
        message: 'Override request recorded. Approval workflow is not yet available.',
      });
    }
    // UX-006: PUT buying-rate-cards/{id} and POST …/{id}/deactivate?concurrencyStamp (PricingEndpoints).
    const ra = path.match(/^\/api\/v1\/pricing\/buying-rate-cards\/([^/]+)(\/deactivate)?$/);
    if (state.rowActions && ra && method !== 'GET') {
      const card = (state.masters['buying-rate-cards'] ?? []).find((c) => c.id === ra[1]);
      if (!card) return json(route, 404, { title: 'NotFound', status: 404 });
      const body = ra[2] ? null : (req.postDataJSON() as Record<string, unknown>);
      state.posts.push({ url: `${path}${url.search}`, body, csrf });
      const stamp = ra[2] ? url.searchParams.get('concurrencyStamp') : body?.concurrencyStamp;
      if (stamp !== card.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
      if (ra[2]) card.status = 'Inactive';
      else Object.assign(card, { ...body, concurrencyStamp: undefined });
      Object.assign(card, { concurrencyStamp: `${String(stamp)}+`, version: Number(card.version) + 1 });
      return json(route, 200, ra[2] ? { message: 'Rate card deactivated successfully.' } : card);
    }
    const rc = path.match(/^\/api\/v1\/pricing\/buying-rate-cards(?:\/([^/]+))?$/);
    if (rc && method === 'GET') {
      state.listQueries.push(`buying-rate-cards${url.search}`);
      const cards = state.masters['buying-rate-cards'] ?? [];
      if (!rc[1]) {
        const v = url.searchParams.get('vendorId');
        const items = cards.filter((c) => !v || c.vendorId === v);
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 100 });
      }
      const card = cards.find((c) => c.id === rc[1]);
      return card ? json(route, 200, card) : json(route, 404, { title: 'NotFound', status: 404 });
    }
    const pm = path.match(/^\/api\/v1\/operations\/purchase-orders(?:\/([^/]+))?(\/.*)?$/);
    if (pm) {
      const [, id, sub = ''] = pm;
      const pos = (state.masters['purchase-orders'] ??= []);
      const variances = (state.masters['po-variances'] ??= []);
      const preps = (state.masters['po-matching'] ??= []);
      const allocs = (state.masters['po-allocations'] ??= []);
      if (!user.permissions.includes('operations.procurement.po_view'))
        return json(route, 403, { title: 'Forbidden', status: 403 });
      const conflict = () =>
        json(route, 409, { title: 'Conflict', status: 409, detail: 'Modified concurrently.' });
      const bump = (r: Record<string, unknown>) => (r.concurrencyStamp = `${String(r.concurrencyStamp)}+`);
      if (method === 'GET' && !id) {
        state.listQueries.push(`purchase-orders${url.search}`);
        const st = url.searchParams.get('commercialStatus');
        const v = url.searchParams.get('vendorId');
        const items = pos.filter((p) => (!st || p.commercialStatus === st) && (!v || p.vendorId === v));
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      if (method === 'DELETE') {
        state.posts.push({ url: `${path}${url.search}`, body: null, csrf });
        const po = pos.find((p) => p.id === id)!;
        if (url.searchParams.get('concurrencyStamp') !== po.concurrencyStamp) return conflict();
        const lineId = sub.split('/')[2];
        po.lines = (po.lines as Record<string, unknown>[]).filter((l) => l.id !== lineId);
        bump(po);
        return json(route, 200, po);
      }
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown>);
      if (body) state.posts.push({ url: path, body, csrf });
      // Group-level resources: variances and invoice matching.
      if (id === 'variances') {
        if (method === 'GET') return json(route, 200, variances);
        if (!sub) {
          const po = pos.find((p) => p.id === body!.purchaseOrderId)!;
          const created = {
            ...body,
            id: `var-${variances.length + 1}`,
            agreedAmount: po.agreedTotalAmount,
            varianceAmount: String(Number(body!.proposedAmount) - Number(po.agreedTotalAmount)),
            status: 'PendingReview',
            createdAtUtc: '2026-12-08T10:00:00Z',
            concurrencyStamp: 'vs-1',
          };
          variances.push(created);
          return json(route, 201, created);
        }
        const vc = variances.find((x) => x.id === sub.split('/')[1])!;
        if (body!.concurrencyStamp !== vc.concurrencyStamp) return conflict();
        vc.status = body!.approve ? 'Approved' : 'Rejected';
        bump(vc);
        return json(route, 200, vc);
      }
      if (id === 'invoice-matching') {
        if (method === 'GET' && !sub) return json(route, 200, preps);
        const prepId = sub.split('/')[1];
        if (method === 'GET')
          return json(
            route,
            200,
            allocs.filter((a) => a.matchingPreparationId === prepId),
          );
        if (!sub) {
          const created = {
            ...body,
            id: `prep-${preps.length + 1}`,
            matchingStatus: 'Unmatched',
            isDuplicateFlagged: false,
            concurrencyStamp: 'mp-1',
          };
          preps.push(created);
          return json(route, 201, created);
        }
        const prep = preps.find((x) => x.id === prepId)!;
        if (body!.concurrencyStamp !== prep.concurrencyStamp) return conflict();
        const created = {
          ...body,
          id: `al-${allocs.length + 1}`,
          matchingPreparationId: prepId,
          varianceAmount: '0',
          allocationStatus: 'Matched',
        };
        allocs.push(created);
        prep.matchingStatus = 'PartiallyMatched';
        bump(prep);
        return json(route, 200, created);
      }
      if (method === 'POST' && id === 'direct') {
        const lines = (body!.lines as Record<string, unknown>[]).map((l, i) => ({
          ...l,
          id: `pol-${i + 1}`,
          lineLineageId: `lin-${i + 1}`,
          serviceCode: 'TRK',
          description: l.description ?? 'Trucking',
          acceptedQuantity: 0,
          fulfilledQuantity: 0,
          cancelledQuantity: 0,
          remainingQuantity: l.orderedQuantity,
          agreedCommercialAmount: String(Number(l.orderedQuantity) * Number(l.agreedUnitBuyingCost)),
          lineStatus: 'Draft',
          costVisible: true,
          concurrencyStamp: `pls-${i + 1}`,
        }));
        const total = lines.reduce((s, l) => s + Number(l.agreedCommercialAmount), 0);
        const created = {
          ...body,
          id: `po-${pos.length + 1}`,
          vendorName: 'Gulf Haulage',
          sourceType: 'DirectProcurement',
          commercialStatus: 'Draft',
          vendorResponseStatus: 'NotSent',
          fulfillmentStatus: 'Unfulfilled',
          matchingStatus: 'Unmatched',
          currentVersionNumber: 1,
          agreedSubtotal: String(total),
          vatAmount: '0',
          agreedTotalAmount: String(total),
          costVisible: true,
          concurrencyStamp: 'ps-1',
          lines,
          vendorResponses: [],
          amendments: [],
          fulfillments: [],
        };
        pos.push(created);
        return json(route, 201, created);
      }
      const po = pos.find((p) => p.id === id);
      if (!po) return json(route, 404, { title: 'NotFound', status: 404 });
      const lines = po.lines as Record<string, unknown>[];
      const list = (k: string) => po[k] as Record<string, unknown>[];
      if (method === 'GET') {
        if (sub === '') return json(route, 200, po);
        if (sub === '/vendor-responses') return json(route, 200, list('vendorResponses'));
        if (sub === '/amendments') return json(route, 200, list('amendments'));
        if (sub === '/fulfillments') return json(route, 200, list('fulfillments'));
        if (sub === '/versions')
          return json(route, 200, [
            {
              id: 'ver-1',
              versionNumber: 1,
              contentFingerprint: 'abcdef0123456789ff',
              createdAtUtc: '2026-12-08T09:00:00Z',
            },
          ]);
        if (sub.startsWith('/history'))
          return json(route, 200, {
            items: [
              { id: 'ph1', eventType: 'Created', action: 'PO created', createdAtUtc: '2026-12-08T08:00:00Z' },
            ],
            totalCount: 1,
          });
        if (sub === '/cost-status')
          return json(route, 200, {
            currency: 'AED',
            originalPoAmount: po.agreedTotalAmount,
            currentAgreedPoAmount: po.agreedTotalAmount,
            acceptedCommitmentAmount: '0',
            openUnfulfilledCommitmentAmount: po.agreedTotalAmount,
            verifiedCompletedCostAmount: '0',
            completedUninvoicedAmount: '0',
            matchingPreparationAmount: '0',
            varianceUnderReviewAmount: '0',
            cancelledAmount: '0',
            postedPayableAvailable: false,
            availabilityMessage:
              'Posted Vendor Purchase Invoices, Payables, Advances, and Payments remain deferred to P7-001 / FIN-001.',
          });
        if (sub === '/vendor-preview')
          return json(route, 200, {
            poNumber: po.poNumber,
            issuedVersionNumber: 1,
            companyName: 'AENIX Demo',
            vendorCode: 'GH',
            vendorName: 'Gulf Haulage',
            agreedTotalAmount: po.agreedTotalAmount,
            lines,
          });
        return json(route, 404, { title: 'NotFound', status: 404 });
      }
      const next: Record<string, string> = {
        '/submit': 'Submitted',
        '/approve': 'Approved',
        '/issue': 'Issued',
        '/cancel-balance': 'Cancelled',
      };
      if (next[sub]) {
        if (body!.concurrencyStamp !== po.concurrencyStamp) return conflict();
        po.commercialStatus = next[sub];
        if (sub === '/issue') po.vendorResponseStatus = 'AwaitingResponse';
        bump(po);
        return json(route, 200, po);
      }
      if (sub === '/lines') {
        if (body!.concurrencyStamp !== po.concurrencyStamp) return conflict();
        const { concurrencyStamp: _c, ...l } = body!;
        void _c;
        lines.push({
          ...l,
          id: `pol-${lines.length + 1}`,
          lineLineageId: `lin-${lines.length + 1}`,
          acceptedQuantity: 0,
          fulfilledQuantity: 0,
          cancelledQuantity: 0,
          lineStatus: 'Draft',
          costVisible: true,
          concurrencyStamp: 'new',
        });
        bump(po);
        return json(route, 200, po);
      }
      if (sub === '/vendor-responses') {
        if (body!.concurrencyStamp !== po.concurrencyStamp) return conflict();
        po.vendorResponseStatus = body!.responseType;
        for (const l of lines) l.acceptedQuantity = body!.responseType === 'Accepted' ? l.orderedQuantity : 0;
        list('vendorResponses').push({ ...body, id: `vr-${list('vendorResponses').length + 1}` });
        bump(po);
        return json(route, 200, body);
      }
      if (sub === '/amendments') {
        if (body!.concurrencyStamp !== po.concurrencyStamp) return conflict();
        const a = {
          ...body,
          id: `am-${list('amendments').length + 1}`,
          amendmentNumber: list('amendments').length + 1,
          baseVersionNumber: 1,
          status: 'Draft',
          concurrencyStamp: 'as-1',
        };
        list('amendments').push(a);
        return json(route, 201, a);
      }
      const am = sub.match(/^\/amendments\/([^/]+)\/(submit|approve|activate)$/);
      if (am) {
        const a = list('amendments').find((x) => x.id === am[1])!;
        if (body!.concurrencyStamp !== a.concurrencyStamp) return conflict();
        a.status = { submit: 'Submitted', approve: 'Approved', activate: 'Activated' }[am[2]];
        bump(a);
        return json(route, 200, a);
      }
      if (sub === '/fulfillments') {
        if (body!.concurrencyStamp !== po.concurrencyStamp) return conflict();
        const f = {
          ...body,
          id: `pf-${list('fulfillments').length + 1}`,
          unitOfMeasure: 'TRIP',
          reversedQuantity: 0,
          verificationStatus: 'Pending',
          expectedCostAmount: '500',
          concurrencyStamp: 'fs-1',
        };
        list('fulfillments').push(f);
        po.fulfillmentStatus = 'PartiallyFulfilled';
        bump(po);
        return json(route, 201, f);
      }
      const fm = sub.match(/^\/fulfillments\/([^/]+)\/(verify|correct)$/);
      if (fm) {
        const f = list('fulfillments').find((x) => x.id === fm[1])!;
        if (body!.concurrencyStamp !== f.concurrencyStamp) return conflict();
        if (fm[2] === 'verify') {
          f.verificationStatus = body!.approve ? 'Verified' : 'Rejected';
          f.verifiedActualCostAmount = body!.verifiedActualCostAmount;
        }
        bump(f);
        return json(route, 200, f);
      }
      return json(route, 400, { title: 'BadRequest', status: 400 });
    }
    // FE-INT-03-E: billing workbench. Shapes follow BillingDtos.cs / BillingModels.cs (6b001de).
    const bm = path.match(/^\/api\/v1\/operations\/billing(\/.*)$/);
    if (bm) {
      const sub = bm[1];
      const B = (p: string) => user.permissions.includes(`operations.billing.${p}`);
      if (!B('view')) return json(route, 403, { title: 'Forbidden', status: 403 });
      const charges = (state.masters['bill-charges'] ??= []);
      const preps = (state.masters['bill-preps'] ??= []);
      const obligations = (state.masters['bill-obligations'] ??= []);
      const avail = (c: Record<string, unknown>) =>
        Number(c.eligibleQuantity) - Number(c.reservedQuantity ?? 0) - Number(c.allocatedQuantity ?? 0);
      const conflict = (detail = 'Modified concurrently.') =>
        json(route, 409, { title: 'Concurrency Conflict', status: 409, detail });
      const bad = (detail: string) => json(route, 400, { title: 'Validation Error', status: 400, detail });
      const detailOf = (c: Record<string, unknown>) => ({
        charge: c,
        sourceLinks: [
          {
            id: `sl-${String(c.id)}`,
            sourceType: 'Job',
            sourceReference: 'JOB-0001',
            contributedQuantity: c.eligibleQuantity,
            contributedAmount: c.eligibleAmount,
          },
        ],
        adjustments: (state.masters['bill-adjust'] ?? []).filter((a) => a.originalChargeId === c.id),
        reservations: preps.flatMap((p) =>
          (p.reservations as Record<string, unknown>[]).filter((r) => r.chargeId === c.id),
        ),
        allocations: [],
      });
      if (method === 'GET') {
        state.listQueries.push(`billing${sub}${url.search}`);
        if (sub === '/charges') {
          const st = url.searchParams.get('eligibilityState');
          const dir = url.searchParams.get('direction') || 'CustomerCharge';
          const cid = url.searchParams.get('customerId');
          const items = charges.filter(
            (c) =>
              c.direction === dir &&
              (!cid || c.customerId === cid) &&
              (st
                ? c.eligibilityState === st
                : ['Eligible', 'PartiallyReserved', 'PartiallyAllocated'].includes(
                    String(c.eligibilityState),
                  )),
          );
          return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
        }
        const cg = sub.match(/^\/charges\/([^/]+)$/);
        if (cg) {
          const c = charges.find((x) => x.id === cg[1]);
          return c ? json(route, 200, detailOf(c)) : route.fulfill({ status: 404, headers: cors, body: '' });
        }
        // BE-052: paged server list of preparations.
        if (sub === '/preparations')
          return json(route, 200, {
            items: preps.map((p) => ({ session: p.session, reservationCount: 0, linkedInvoices: [] })),
            totalCount: preps.length,
            page: 1,
            pageSize: 25,
          });
        const pg = sub.match(/^\/preparations\/([^/]+)$/);
        if (pg) {
          const p = preps.find((x) => (x.session as Record<string, unknown>).id === pg[1]);
          return p
            ? json(route, 200, {
                session: p.session,
                lines: [],
                reservations: p.reservations,
                warnings: [],
                canReserve: false,
              })
            : route.fulfill({ status: 404, headers: cors, body: '' });
        }
        if (sub === '/obligations') return json(route, 200, obligations);
        if (sub === '/history') return json(route, 200, charges.map(detailOf));
        if (sub === '/exceptions') return json(route, 200, state.masters['bill-exceptions'] ?? []);
        if (sub === '/contribution')
          return json(route, 200, {
            currencyCode: url.searchParams.get('currencyCode') ?? 'AED',
            eligibleEarnedServiceAmount: 1000,
            estimatedCostAmount: 600,
            operationalContribution: 400,
            accountingBoundaryNote:
              'Operational contribution only; statutory recognized profit and GL settlement remain gated on FIN-001.',
          });
        return json(route, 404, { title: 'NotFound', status: 404 });
      }
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      state.posts.push({ url: `${path}${url.search}`, body, csrf });
      if (sub === '/preparations') {
        const reserve = !!body.reserveImmediately;
        if (!B(reserve ? 'reserve' : 'prepare')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const sel = body.selections as { chargeId: string; selectedQuantity: number }[];
        const lines = [];
        for (const s of sel) {
          const c = charges.find((x) => x.id === s.chargeId);
          if (!c) return bad('Unknown charge.');
          if (s.selectedQuantity > avail(c))
            return json(route, 409, {
              title: 'Conflict',
              status: 409,
              detail: `InsufficientUnbilledBalance: ${String(c.chargeNumber)}`,
            });
          lines.push({
            chargeId: c.id,
            chargeNumber: c.chargeNumber,
            pricingDimension: c.pricingDimension,
            availableQuantity: avail(c),
            selectedQuantity: s.selectedQuantity,
            uomCode: c.uomCode,
            selectedAmount: s.selectedQuantity * Number(c.unitRate),
            currencyCode: c.currencyCode,
          });
        }
        const fp = `fp-${sel.map((s) => `${s.chargeId}:${s.selectedQuantity}`).join('|')}`;
        const subtotal = lines.reduce((t, l) => t + l.selectedAmount, 0);
        const session = {
          id: `prep-${preps.length + 1}`,
          preparationNumber: `PREP-20261208-00000${preps.length + 1}`,
          direction: body.direction,
          customerId: body.customerId,
          vendorId: body.vendorId,
          currencyCode: body.currencyCode,
          requestedBillingDate: body.requestedBillingDate,
          groupingDimension: body.groupingDimension,
          operationalSubtotal: subtotal,
          taxReadinessStatus: 'PendingFin001',
          preparationFingerprint: fp,
          status: reserve ? 'Reserved' : 'Preview',
          concurrencyStamp: 'ps-1',
        };
        const warnings = [
          'PendingFin001: Statutory VAT calculation and financial invoice posting remain gated on FIN-001.',
        ];
        if (!reserve)
          return json(route, 200, { session, lines, reservations: [], warnings, canReserve: true });
        if (body.expectedPreparationFingerprint !== fp)
          return json(route, 409, {
            title: 'Conflict',
            status: 409,
            detail: 'ConflictingReplay: Preparation fingerprint mismatch; re-preview before reserving.',
          });
        const reservations = lines.map((l, i) => {
          const c = charges.find((x) => x.id === l.chargeId)!;
          c.reservedQuantity = Number(c.reservedQuantity ?? 0) + l.selectedQuantity;
          c.reservedAmount = Number(c.reservedAmount ?? 0) + l.selectedAmount;
          c.eligibilityState = avail(c) > 0 ? 'PartiallyReserved' : 'Reserved';
          return {
            id: `res-${session.id}-${i}`,
            preparationSessionId: session.id,
            chargeId: c.id,
            reservedQuantity: l.selectedQuantity,
            reservedAmount: l.selectedAmount,
            consumedQuantity: 0,
            consumedAmount: 0,
            releasedQuantity: 0,
            releasedAmount: 0,
            remainingQuantity: l.selectedQuantity,
            remainingAmount: l.selectedAmount,
            currencyCode: c.currencyCode,
            status: 'Active',
          };
        });
        preps.push({ session, reservations });
        return json(route, 200, { session, lines, reservations, warnings, canReserve: false });
      }
      const pc = sub.match(/^\/preparations\/([^/]+)\/cancel$/);
      if (pc) {
        if (!B('release')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const p = preps.find((x) => (x.session as Record<string, unknown>).id === pc[1]);
        if (!p) return route.fulfill({ status: 404, headers: cors, body: '' });
        const s = p.session as Record<string, unknown>;
        if (!String(body.reason ?? '').trim()) return bad('Reason is required.');
        if (body.concurrencyStamp !== s.concurrencyStamp) return conflict();
        for (const r of p.reservations as Record<string, unknown>[]) {
          const c = charges.find((x) => x.id === r.chargeId)!;
          c.reservedQuantity = Number(c.reservedQuantity) - Number(r.remainingQuantity);
          c.reservedAmount = Number(c.reservedAmount) - Number(r.remainingAmount);
          c.eligibilityState = Number(c.reservedQuantity) > 0 ? 'PartiallyReserved' : 'Eligible';
          r.releasedQuantity = r.remainingQuantity;
          r.remainingQuantity = 0;
          r.status = 'Released';
        }
        Object.assign(s, {
          status: 'Cancelled',
          cancelReason: body.reason,
          cancelledAtUtc: '2026-12-08T10:00:00Z',
          concurrencyStamp: 'ps-2',
        });
        return json(route, 200, {
          session: s,
          lines: [],
          reservations: p.reservations,
          warnings: [],
          canReserve: false,
        });
      }
      const cc = sub.match(/^\/charges\/([^/]+)\/correct$/);
      if (cc) {
        if (!B('correct')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const c = charges.find((x) => x.id === cc[1]);
        if (!c) return route.fulfill({ status: 404, headers: cors, body: '' });
        if (body.concurrencyStamp !== c.concurrencyStamp) return conflict();
        if (Number(c.reservedQuantity ?? 0) > 0)
          return conflict('Charge is reserved; release reservation first.');
        const q = Number(body.correctedQuantity);
        const nc = {
          ...c,
          id: `${String(c.id)}-r`,
          chargeNumber: `${String(c.chargeNumber)}-R`,
          eligibleQuantity: q,
          eligibleAmount: q * Number(c.unitRate),
          parentChargeId: c.id,
          concurrencyStamp: 'cs-r',
        };
        charges.push(nc);
        c.eligibilityState = 'Superseded';
        const adj = {
          id: `adj-${String(c.id)}`,
          originalChargeId: c.id,
          adjustedChargeId: nc.id,
          originalQuantity: c.eligibleQuantity,
          correctedQuantity: q,
          originalAmount: c.eligibleAmount,
          correctedAmount: nc.eligibleAmount,
          reason: body.reason,
          status: 'Applied',
        };
        (state.masters['bill-adjust'] ??= []).push(adj);
        return json(route, 200, adj);
      }
      if (sub === '/obligations') {
        if (!B('confirm')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const o = {
          ...body,
          id: `obl-${obligations.length + 1}`,
          obligationKey: String(body.obligationKey).toUpperCase(),
          status: 'Active',
          concurrencyStamp: 'o',
        };
        obligations.push(o);
        return json(route, 200, o);
      }
      if (sub === '/recurring/generate') {
        if (!B('confirm')) return json(route, 403, { title: 'Forbidden', status: 403 });
        return json(route, 200, []);
      }
      return json(route, 404, { title: 'NotFound', status: 404 });
    }
    // FE-INT-03-D: warehouse (OP010). Shapes follow WarehouseDtos.cs / WarehouseModels.cs (6b001de).
    if (path === '/api/v1/master/warehouses' && method === 'GET') {
      const items = state.masters.warehouses ?? [];
      return json(route, 200, { items, totalCount: items.length, pageNumber: 1, pageSize: 100 });
    }
    const wget = path.match(/^\/api\/v1\/master\/warehouses\/([^/]+)$/);
    if (wget && method === 'GET') {
      const w = (state.masters.warehouses ?? []).find((x) => x.id === wget[1]);
      return w ? json(route, 200, w) : json(route, 404, { title: 'NotFound', status: 404 });
    }
    if (path === '/api/v1/master/uoms' && method === 'GET') return json(route, 200, state.masters.uoms ?? []);
    if (path === '/api/v1/master/uom-conversions') {
      const convs = (state.masters['uom-conversions'] ??= []);
      if (method === 'GET') return json(route, 200, convs);
      if (!user.permissions.includes('master.reference.manage'))
        return json(route, 403, { title: 'Forbidden', status: 403 });
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      const created = { ...body, id: `conv-${convs.length + 1}`, isActive: true };
      convs.push(created);
      return json(route, 201, created);
    }
    const wm = path.match(/^\/api\/v1\/operations\/warehouse(\/.*)$/);
    if (wm) {
      const sub = wm[1];
      const W = (p: string) => user.permissions.includes(`operations.warehouse.${p}`);
      if (!W('view')) return json(route, 403, { title: 'Forbidden', status: 403 });
      const products = (state.masters['wh-products'] ??= []);
      const pls = (state.masters['wh-pls'] ??= []);
      const grns = (state.masters['wh-grns'] ??= []);
      const outs = (state.masters['wh-outs'] ??= []);
      const stock = (state.masters['wh-stock'] ??= []);
      const moves = (state.masters['wh-moves'] ??= []);
      const conflict = () =>
        json(route, 409, { title: 'Conflict', status: 409, detail: 'Modified concurrently.' });
      const bad = (detail: string) => json(route, 400, { title: 'Validation', status: 400, detail });
      const bump = (r: Record<string, unknown>) => (r.concurrencyStamp = `${String(r.concurrencyStamp)}+`);
      type Doc = {
        header: Record<string, unknown>;
        lines: Record<string, unknown>[];
        reservations?: unknown[];
      };
      const find = (t: Record<string, unknown>[], id: string) =>
        t.find((x) => (x as unknown as Doc).header.id === id) as unknown as Doc | undefined;
      const wid = url.searchParams.get('warehouseId');
      const cid = url.searchParams.get('customerId');
      const scoped = (r: Record<string, unknown>) =>
        (!wid || r.warehouseId === wid) && (!cid || r.customerId === cid || r.stockOwnerCustomerId === cid);
      if (method === 'GET') {
        state.listQueries.push(`warehouse${sub}${url.search}`);
        if (sub === '/masters/products')
          return json(
            route,
            200,
            products.filter((p) => !cid || p.stockOwnerCustomerId === cid),
          );
        if (sub.startsWith('/masters/locations/'))
          return json(
            route,
            200,
            (state.masters['wh-locations'] ?? []).filter((l) => sub.endsWith(String(l.warehouseId))),
          );
        if (sub.startsWith('/masters/zones/') || sub === '/masters/stock-conditions')
          return json(route, 200, []);
        if (sub === '/inbound-register') {
          const items = pls
            .map((p) => (p as unknown as Doc).header)
            .filter(scoped)
            .map((h) => ({
              productListId: h.id,
              plNumber: h.plNumber,
              customerId: h.customerId,
              warehouseId: h.warehouseId,
              operatorType: null,
              jobId: null,
              shipmentReference: h.shipmentReference,
              expectedArrivalUtc: null,
              totalExpectedBaseQty: h.expectedQty,
              totalReportedBaseQty: h.receivedQty ?? 0,
              totalVerifiedBaseQty: h.receivedQty ?? 0,
              pendingBaseQty: Number(h.expectedQty) - Number(h.receivedQty ?? 0),
              receiptStatus: h.operationalStatus,
              openDiscrepancyCount: 0,
              lastActivityAtUtc: '2026-12-05T08:00:00Z',
            }));
          return json(route, 200, { items, totalCount: items.length });
        }
        if (sub === '/outbound-register') {
          const items = outs
            .map((o) => (o as unknown as Doc).header)
            .filter(scoped)
            .map((h) => ({
              outboundRequestId: h.id,
              requestNumber: h.requestNumber,
              customerId: h.customerId,
              warehouseId: h.warehouseId,
              jobId: null,
              destinationAddress: h.destinationAddress,
              totalRequestedBaseQty: h.requestedQty,
              totalApprovedBaseQty: h.approvedQty ?? 0,
              totalReservedBaseQty: h.reservedQty ?? 0,
              totalDispatchedBaseQty: 0,
              totalDeliveredBaseQty: 0,
              outstandingBaseQty: h.requestedQty,
              approvalStatus: h.approvalStatus,
              reservationStatus: h.reservationStatus,
              dispatchStatus: 'NotDispatched',
              deliveryStatus: 'NotDelivered',
              openDiscrepancyCount: 0,
              lastActivityAtUtc: '2026-12-05T08:00:00Z',
            }));
          return json(route, 200, { items, totalCount: items.length });
        }
        if (sub === '/discrepancies' || sub === '/stock/diagnostic') return json(route, 200, []);
        if (sub === '/stock/available') return json(route, 200, stock.filter(scoped));
        if (sub === '/stock/movements') return json(route, 200, moves.filter(scoped));
        if (sub === '/reconciliation' || sub.endsWith('/reconciliation'))
          return json(route, 200, {
            totalPendingBase: 0,
            grossShortageBase: 0,
            grossExcessBase: 0,
            lines: [],
          });
        const dm = sub.match(/^\/(product-lists|grns|outbound-requests)\/([^/]+)$/);
        if (dm) {
          const t = { 'product-lists': pls, grns, 'outbound-requests': outs }[dm[1]]!;
          const doc = find(t, dm[2]);
          return doc ? json(route, 200, doc) : json(route, 404, { title: 'NotFound', status: 404 });
        }
        return json(route, 404, { title: 'NotFound', status: 404 });
      }
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      state.posts.push({ url: `${path}${url.search}`, body, csrf });
      const stampOk = (h: Record<string, unknown>) =>
        (url.searchParams.get('concurrencyStamp') ?? body.concurrencyStamp) === h.concurrencyStamp;
      const lines = (body.lines ?? []) as Record<string, unknown>[];
      if (sub === '/masters/products') {
        if (!W('manage')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const existing = products.find(
          (p) => p.stockOwnerCustomerId === body.stockOwnerCustomerId && p.customerSku === body.customerSku,
        );
        if (existing) return json(route, 200, existing);
        const created = { ...body, id: `prod-${products.length + 1}`, isActive: true };
        products.push(created);
        return json(route, 200, created);
      }
      if (sub === '/imports/stage') {
        if (!W('pl_import')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const csv = String(body.csvContent ?? '')
          .trim()
          .split(/\r?\n/);
        const head = csv[0].split(',');
        const rows = csv.slice(1).map((line, i) => {
          const v = Object.fromEntries(line.split(',').map((x, j) => [head[j], x]));
          const known = products.some((p) => p.customerSku === v.SKU);
          return {
            id: `ir-${i + 1}`,
            rowNumber: i + 2,
            normalizedSku: v.SKU,
            quantity: Number(v.Quantity),
            sourceUomCode: v.UOM,
            isNewSku: !known,
            isValid: true,
            warningsJson: known ? null : JSON.stringify(['SKU is not in the product master.']),
          };
        });
        const batch = {
          id: 'ib-1',
          documentType: body.documentType,
          validationStatus: 'Validated',
          confirmationStatus: 'Pending',
          totalRows: rows.length,
          validRows: rows.length,
          errorRows: 0,
          warningRows: rows.filter((r) => r.isNewSku).length,
          newSkuCount: rows.filter((r) => r.isNewSku).length,
          concurrencyStamp: 'ib-s1',
        };
        state.masters['wh-import'] = [{ batch, rows, body }];
        return json(route, 201, { batch, rows });
      }
      const ic = sub.match(/^\/imports\/([^/]+)\/confirm$/);
      if (ic) {
        const imp = state.masters['wh-import']?.[0] as
          | { batch: Record<string, unknown>; rows: Record<string, unknown>[]; body: Record<string, unknown> }
          | undefined;
        if (!imp) return json(route, 404, { title: 'NotFound', status: 404 });
        if (body.concurrencyStamp !== imp.batch.concurrencyStamp) return conflict();
        if (Number(imp.batch.newSkuCount) > 0 && !body.autoCreateMissingSkus)
          return bad('Import has new SKUs; enable auto-create or add them first.');
        const id = `pl-${pls.length + 1}`;
        pls.push({
          header: {
            id,
            plNumber: `PL-IMP-${pls.length + 1}`,
            customerId: imp.body.customerId,
            warehouseId: imp.body.warehouseId,
            operationalStatus: 'Imported',
            currentVersion: 1,
            expectedQty: imp.rows.reduce((t, r) => t + Number(r.quantity), 0),
            concurrencyStamp: 'pl-i1',
          },
          lines: imp.rows.map((r, i) => ({
            id: `${id}-l${i + 1}`,
            lineNumber: i + 1,
            customerSku: r.normalizedSku,
            expectedQuantity: r.quantity,
            sourceUomCode: r.sourceUomCode,
          })),
        } as unknown as Record<string, unknown>);
        imp.batch.confirmationStatus = 'Confirmed';
        imp.batch.createdEntityId = id;
        return json(route, 200, { batch: imp.batch, rows: imp.rows });
      }
      if (sub === '/product-lists') {
        if (!W('pl_manage')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const id = `pl-${pls.length + 1}`;
        const doc = {
          header: {
            id,
            plNumber: body.plNumber ?? `PL-000${pls.length + 1}`,
            customerId: body.customerId,
            warehouseId: body.warehouseId,
            shipmentReference: body.shipmentReference,
            operationalStatus: body.confirmImmediately ? 'Confirmed' : 'Draft',
            currentVersion: 1,
            expectedQty: lines.reduce((s, l) => s + Number(l.expectedQuantity), 0),
            concurrencyStamp: 'pl-s1',
          },
          lines: lines.map((l, i) => ({
            ...l,
            id: `${id}-l${i + 1}`,
            lineNumber: i + 1,
            baseUomCode: l.sourceUomCode,
          })),
        };
        pls.push(doc as unknown as Record<string, unknown>);
        return json(route, 201, doc);
      }
      const pc = sub.match(/^\/product-lists\/([^/]+)\/confirm$/);
      if (pc) {
        const doc = find(pls, pc[1]);
        if (!doc) return json(route, 404, { title: 'NotFound', status: 404 });
        if (!stampOk(doc.header)) return conflict();
        doc.header.operationalStatus = 'Confirmed';
        bump(doc.header);
        return json(route, 200, doc);
      }
      if (sub === '/grns') {
        if (!W('grn_manage')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const id = `grn-${grns.length + 1}`;
        const doc = {
          header: {
            id,
            grnNumber: body.grnNumber ?? `GRN-000${grns.length + 1}`,
            customerId: body.customerId,
            warehouseId: body.warehouseId,
            receiptStatus: 'Reported',
            verificationStatus: 'Pending',
            postingStatus: 'Unposted',
            concurrencyStamp: 'grn-s1',
          },
          lines: lines.map((l, i) => ({
            ...l,
            id: `${id}-l${i + 1}`,
            lineNumber: i + 1,
            baseActualQuantity: l.reportedActualQuantity,
            verifiedQuantity: 0,
            baseUomCode: l.sourceUomCode,
          })),
        };
        grns.push(doc as unknown as Record<string, unknown>);
        return json(route, 201, doc);
      }
      const gv = sub.match(/^\/grns\/([^/]+)\/verify-and-post$/);
      if (gv) {
        if (!W('verify')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const doc = find(grns, gv[1]);
        if (!doc) return json(route, 404, { title: 'NotFound', status: 404 });
        if (!stampOk(doc.header)) return conflict();
        for (const v of lines) {
          const line = doc.lines.find((l) => l.id === v.grnLineId)!;
          line.verifiedQuantity = Number(line.verifiedQuantity) + Number(v.verifiedPhysicalQuantity);
          if (!body.postStockImmediately) continue;
          const p = products.find((x) => x.customerSku === line.customerSku)!;
          const sid = `si-${stock.length + 1}`;
          stock.push({
            stockIdentityId: sid,
            stockOwnerCustomerId: doc.header.customerId,
            customerId: doc.header.customerId,
            warehouseId: doc.header.warehouseId,
            productId: p.id,
            customerSku: line.customerSku,
            baseUomCode: line.baseUomCode,
            conditionCode: 'GOOD',
            batchLot: v.batchLot,
            expiryDate: v.expiryDate,
            serialNumber: null,
            warehouseLocationId: v.warehouseLocationId,
            physicalOnHand: v.verifiedPhysicalQuantity,
            eligibleQuantity: v.eligibleQuantity,
            reservedQuantity: 0,
            availableQuantity: v.eligibleQuantity,
            isExpired: false,
          });
          moves.push({
            id: `mv-${moves.length + 1}`,
            movementType: 'VerifiedReceipt',
            sourceDocumentId: doc.header.id,
            sourceDocumentType: 'GRN',
            verificationEventId: `ve-${moves.length + 1}`,
            stockIdentityId: sid,
            customerId: doc.header.customerId,
            warehouseId: doc.header.warehouseId,
            customerSku: line.customerSku,
            quantityDelta: v.eligibleQuantity,
            occurredAtUtc: '2026-12-05T09:00:00Z',
          });
        }
        doc.header.verificationStatus = 'Verified';
        doc.header.postingStatus = body.postStockImmediately ? 'Posted' : 'Unposted';
        bump(doc.header);
        return json(route, 200, doc);
      }
      if (sub === '/outbound-requests') {
        if (!W('outbound_manage')) return json(route, 403, { title: 'Forbidden', status: 403 });
        const id = `out-${outs.length + 1}`;
        const doc = {
          header: {
            id,
            requestNumber: body.requestNumber ?? `OUT-000${outs.length + 1}`,
            customerId: body.customerId,
            warehouseId: body.warehouseId,
            destinationAddress: body.destinationAddress,
            recipientName: body.recipientName,
            approvalStatus: body.approveImmediately
              ? 'Approved'
              : body.submitImmediately
                ? 'Submitted'
                : 'Draft',
            reservationStatus: 'Unreserved',
            dispatchStatus: 'NotDispatched',
            deliveryStatus: 'NotDelivered',
            requestedQty: lines.reduce((s, l) => s + Number(l.requestedQuantity), 0),
            concurrencyStamp: 'out-s1',
          },
          lines: lines.map((l, i) => ({
            ...l,
            id: `${id}-l${i + 1}`,
            lineNumber: i + 1,
            approvedQuantity: 0,
            reservedQuantity: 0,
          })),
          reservations: [] as Record<string, unknown>[],
        };
        outs.push(doc as unknown as Record<string, unknown>);
        return json(route, 201, doc);
      }
      const oa = sub.match(/^\/outbound-requests\/([^/]+)\/(approve|reserve)$/);
      if (oa) {
        const doc = find(outs, oa[1]);
        if (!doc) return json(route, 404, { title: 'NotFound', status: 404 });
        if (!stampOk(doc.header)) return conflict();
        if (oa[2] === 'approve') {
          if (!W('outbound_approve')) return json(route, 403, { title: 'Forbidden', status: 403 });
          for (const a of lines)
            doc.lines.find((l) => l.id === a.outboundRequestLineId)!.approvedQuantity = a.approvedQuantity;
          doc.header.approvalStatus = 'Approved';
          doc.header.approvedQty = lines.reduce((s, l) => s + Number(l.approvedQuantity), 0);
        } else {
          for (const r of lines) {
            const line = doc.lines.find((l) => l.id === r.outboundRequestLineId)!;
            const want = Number(r.quantityToReserve);
            const s = stock.find(
              (x) => x.customerSku === line.customerSku && x.warehouseId === doc.header.warehouseId,
            );
            // Stock never goes negative: refuse a reservation larger than the free quantity.
            if (!s || Number(s.availableQuantity) < want)
              return bad(`Not enough free stock for ${String(line.customerSku)}.`);
            s.availableQuantity = Number(s.availableQuantity) - want;
            s.reservedQuantity = Number(s.reservedQuantity) + want;
            line.reservedQuantity = want;
            doc.reservations!.push({
              id: `res-${doc.reservations!.length + 1}`,
              outboundRequestLineId: line.id,
              stockIdentityId: s.stockIdentityId,
              customerSku: line.customerSku,
              reservedQuantity: want,
              consumedQuantity: 0,
              status: 'Active',
            });
          }
          doc.header.reservationStatus = 'Reserved';
          doc.header.reservedQty = lines.reduce((s, l) => s + Number(l.quantityToReserve), 0);
        }
        bump(doc.header);
        return json(route, 200, doc);
      }
      return json(route, 404, { title: 'NotFound', status: 404 });
    }
    // FE-INT-03-C: fleet (vehicles/drivers lookups + /operations/fleet).
    const fv = path.match(/^\/api\/v1\/master\/(vehicles|drivers|document-types)$/);
    if (fv && method === 'GET') {
      const items = state.masters[fv[1]] ?? [];
      return json(route, 200, { items, totalCount: items.length, pageNumber: 1, pageSize: 100 });
    }
    const fm = path.match(/^\/api\/v1\/operations\/fleet(\/.*)$/);
    if (fm) {
      const sub = fm[1];
      const F = (p: string) => user.permissions.includes(`operations.fleet.${p}`);
      if (!F('trip_view') && !F('overview')) return json(route, 403, { title: 'Forbidden', status: 403 });
      const trips = (state.masters['fleet-trips'] ??= []);
      const expenses = (state.masters['fleet-expenses'] ??= []);
      const docs = (state.masters['fleet-documents'] ??= []);
      const maint = (state.masters['fleet-maintenance'] ??= []);
      const vehicles = state.masters.vehicles ?? [];
      const drivers = state.masters.drivers ?? [];
      const conflict = () =>
        json(route, 409, { title: 'Conflict', status: 409, detail: 'Modified concurrently.' });
      const bad = (detail: string) => json(route, 400, { title: 'Validation', status: 400, detail });
      const bump = (r: Record<string, unknown>) => (r.concurrencyStamp = `${String(r.concurrencyStamp)}+`);
      const detail = (t: Record<string, unknown>) => ({
        trip: t,
        legs: [],
        bookings: t.bookings ?? [],
        events: t.events ?? [],
        deliveryEvidence: t.pods ?? [],
        expenses: expenses.filter((e) => e.tripId === t.id),
        costVisible: true,
      });
      if (method === 'GET') {
        state.listQueries.push(`fleet${sub}${url.search}`);
        if (sub === '/overview')
          return json(route, 200, {
            totalVehicles: vehicles.length,
            availableVehicles: vehicles.length,
            allocatedVehicles: 0,
            vehiclesInMaintenance: 0,
            activeTrips: trips.filter(
              (t) => !['Completed', 'Cancelled', 'Draft'].includes(String(t.operationalStatus)),
            ).length,
            maintenanceDueCount: 1,
            availableDrivers: drivers.length,
            expiringDocumentsCount: 1,
            expiredDocumentsCount: 0,
            openExceptionsCount: 0,
            gpsTelemetryAvailable: false,
            availabilityMessage: 'Availability is calculated from bookings, maintenance and documents.',
          });
        if (sub === '/availability')
          return json(route, 200, {
            vehicles: vehicles.map((v) => ({
              vehicleId: v.id,
              vehicleCode: v.vehicleCode,
              registrationNumber: v.registrationNumber,
              ownershipType: 'Owned',
              operationalSafetyStatus: 'Roadworthy',
              status: 'Active',
              isAvailableInWindow: v.id !== 'veh-2',
              blockingReasons: v.id === 'veh-2' ? ['Registration expired'] : [],
              bookings: [],
              dedicatedReservations: [],
            })),
            drivers: drivers.map((d) => ({
              driverId: d.id,
              driverCode: d.driverCode,
              fullName: d.fullName,
              ownershipType: 'Employee',
              licenseExpiry: '2027-06-30',
              status: 'Active',
              isAvailableInWindow: true,
              blockingReasons: [],
              bookings: [],
            })),
          });
        if (sub === '/trips') {
          const st = url.searchParams.get('status');
          const items = trips
            .filter((t) => !st || t.operationalStatus === st)
            .map((t) => ({
              ...t,
              jobNumber: 'JOB-0001',
              customerName: 'Acme Trading',
              vehicleCode: vehicles.find((v) => v.id === t.assignedVehicleId)?.vehicleCode ?? null,
              driverName: drivers.find((d) => d.id === t.assignedDriverId)?.fullName ?? null,
            }));
          return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
        }
        const tg = sub.match(/^\/trips\/([^/]+)$/);
        if (tg) {
          const t = trips.find((x) => x.id === tg[1]);
          return t ? json(route, 200, detail(t)) : json(route, 404, { title: 'NotFound', status: 404 });
        }
        if (sub === '/expenses') return json(route, 200, expenses);
        if (sub === '/odometer') return json(route, 200, state.masters['fleet-odometer'] ?? []);
        if (sub === '/maintenance/schedules') return json(route, 200, state.masters['fleet-schedules'] ?? []);
        if (sub === '/maintenance/records') return json(route, 200, maint);
        if (sub === '/documents') return json(route, 200, url.searchParams.get('expiredOnly') ? [] : docs);
        return json(route, 404, { title: 'NotFound', status: 404 });
      }
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (sub === '/trips') {
        const t = {
          ...body,
          tripNumber: body!.tripNumber ?? `TRP-000${trips.length + 1}`,
          id: `trip-${trips.length + 1}`,
          customerId: 'cu-1',
          executionMethodCode: 'Internal',
          operationalStatus: 'Draft',
          deliveryProgressPercent: 0,
          evidenceStatus: 'None',
          assignedVehicleId: null,
          assignedDriverId: null,
          assignedEquipmentId: null,
          concurrencyStamp: 't1',
        };
        trips.push(t);
        return json(route, 201, detail(t));
      }
      const ta = sub.match(
        /^\/trips\/([^/]+)\/(schedule|allocate|dispatch|events|pod|cancel)(?:\/([^/]+)\/verify)?$/,
      );
      if (ta) {
        const t = trips.find((x) => x.id === ta[1])!;
        const act = ta[2];
        if (act === 'pod' && ta[3]) {
          const pod = (t.pods as Record<string, unknown>[]).find((p) => p.id === ta[3])!;
          if (body.concurrencyStamp !== pod.concurrencyStamp) return conflict();
          pod.verificationStatus = body.approve ? 'Verified' : 'Rejected';
          if (body.approve) {
            pod.completionRecordId = 'cmp-1';
            Object.assign(t, {
              operationalStatus: 'Completed',
              deliveryProgressPercent: 100,
              evidenceStatus: 'Verified',
            });
          }
          bump(pod);
          bump(t);
          return json(route, 200, detail(t));
        }
        if (act !== 'events' && body.concurrencyStamp !== t.concurrencyStamp) return conflict();
        if (act === 'schedule') t.operationalStatus = 'Scheduled';
        if (act === 'cancel')
          Object.assign(t, { operationalStatus: 'Cancelled', cancellationReason: body.reason });
        if (act === 'allocate') {
          Object.assign(t, {
            operationalStatus: 'Allocated',
            assignedVehicleId: body.vehicleId,
            assignedDriverId: body.driverId,
            bookings: [
              {
                id: 'bk-1',
                resourceType: 'Vehicle',
                allocationPurpose: 'Trip',
                startUtc: body.startUtc,
                endUtc: body.endUtc,
                bookingStatus: 'Reserved',
                concurrencyStamp: 'b1',
              },
            ],
          });
        }
        if (act === 'dispatch')
          Object.assign(t, { operationalStatus: 'Dispatched', openingOdometer: body.openingOdometer });
        if (act === 'events') {
          t.events = [
            ...((t.events as unknown[]) ?? []),
            { ...body, id: `ev-${Date.now()}`, sourceType: 'Manual' },
          ];
          if (body.eventType === 'LocationUpdate') t.operationalStatus = 'InTransit';
          if (body.eventType === 'Arrived') t.operationalStatus = 'Arrived';
          return json(route, 200, detail(t));
        }
        if (act === 'pod') {
          if (!body.recipientName) return bad('Recipient name is required.');
          t.pods = [
            {
              ...body,
              id: 'pod-1',
              unitOfMeasure: t.cargoUom,
              verificationStatus: 'Pending',
              attachmentVerified: false,
              concurrencyStamp: 'pd1',
            },
          ];
          t.evidenceStatus = 'Pending';
        }
        bump(t);
        return json(route, 200, detail(t));
      }
      const ea = sub.match(/^\/expenses\/([^/]+)\/(submit|approve|reject|allocate)$/);
      if (ea) {
        const e = expenses.find((x) => x.id === ea[1])!;
        if (body.concurrencyStamp !== e.concurrencyStamp) return conflict();
        e.approvalStatus = {
          submit: 'Submitted',
          approve: 'Approved',
          reject: 'Rejected',
          allocate: 'Approved',
        }[ea[2]]!;
        if (ea[2] === 'reject') e.rejectionReason = body.reason;
        if (ea[2] === 'allocate') e.allocatedAmount = body.allocatedAmount;
        bump(e);
        return json(route, 200, e);
      }
      if (sub === '/tolls/import') {
        const rows = body.rows as Record<string, unknown>[];
        const known = rows.filter((r) => vehicles.some((v) => v.vehicleCode === r.vehicleCodeOrReg));
        return json(route, 200, {
          totalRows: rows.length,
          validRows: known.length,
          duplicateRows: 0,
          unmatchedRows: rows.length - known.length,
          invalidRows: 0,
          committed: body.commit === true,
          messages:
            rows.length - known.length ? ['1 row did not match a vehicle and is kept as unmatched.'] : [],
          createdRecords: [],
        });
      }
      if (sub === '/documents') {
        const doc = {
          ...body,
          id: `doc-${docs.length + 1}`,
          verificationStatus: 'Pending',
          isCurrent: true,
          concurrencyStamp: 'd1',
        };
        docs.push(doc);
        return json(route, 201, doc);
      }
      const dv = sub.match(/^\/documents\/([^/]+)\/verify$/);
      if (dv) {
        const doc = docs.find((x) => x.id === dv[1])!;
        if (body.concurrencyStamp !== doc.concurrencyStamp) return conflict();
        doc.verificationStatus = body.approve ? 'Verified' : 'Rejected';
        bump(doc);
        return json(route, 200, doc);
      }
      const mc = sub.match(/^\/maintenance\/records\/([^/]+)\/(start|complete|close)$/);
      if (mc) {
        const m = maint.find((x) => x.id === mc[1])!;
        if (body.concurrencyStamp !== m.concurrencyStamp) return conflict();
        if (mc[2] === 'close' && body.roadworthinessVerified !== true)
          return bad('Roadworthiness must be verified.');
        m.operationalStatus = { start: 'InProgress', complete: 'Completed', close: 'Closed' }[mc[2]]!;
        bump(m);
        return json(route, 200, m);
      }
      if (sub === '/maintenance/schedules/evaluate-due')
        return json(route, 200, state.masters['fleet-schedules'] ?? []);
      return json(route, 404, { title: 'NotFound', status: 404 });
    }
    // FE-INT-03-A: jobs (work orders).
    const jm = path.match(/^\/api\/v1\/operations\/jobs(?:\/([^/]+))?(\/.*)?$/);
    if (jm) {
      const [, id, sub = ''] = jm;
      const jobs = (state.masters.jobs ??= []);
      if (!user.permissions.includes('operations.job.view'))
        return json(route, 403, { title: 'Forbidden', status: 403 });
      if (method === 'GET' && !id) {
        state.listQueries.push(`jobs${url.search}`);
        const st = url.searchParams.get('operationalStatus');
        const items = jobs.filter((j) => !st || j.operationalStatus === st);
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
      }
      const body = method === 'GET' ? null : (req.postDataJSON() as Record<string, unknown>);
      if (body) state.posts.push({ url: path, body, csrf });
      if (method === 'POST' && !id) {
        const lines = (body!.services as Record<string, unknown>[]).map((l, i) => ({
          ...l,
          id: `line-${i + 1}`,
          serviceCode: 'FCL',
          description: l.description ?? 'FCL import',
          serviceCategory: 'Transport',
          completedQuantity: 0,
          remainingQuantity: l.orderedQuantity,
          commercialAmount: '400.00',
          operationalStatus: 'Draft',
          concurrencyStamp: `ls-${i + 1}`,
        }));
        const created = {
          ...body,
          id: `job-${jobs.length + 1}`,
          customerName: 'Acme Trading',
          sourceType: 'Direct',
          operationalStatus: 'Draft',
          billingStatus: 'Unavailable',
          completionProgressPercent: 0,
          assignedEmployeeIds: [],
          concurrencyStamp: 'js-1',
          services: lines,
        };
        jobs.push(created);
        return json(route, 201, created);
      }
      if (method === 'POST' && (id === 'from-sales-order' || id === 'from-contract')) {
        // GAP-A: CreateJobFromSalesOrderRequest / CreateJobFromContractRequest.
        if (!user.permissions.includes('operations.job.convert'))
          return json(route, 403, { title: 'Forbidden', status: 403 });
        const fromSo = id === 'from-sales-order';
        const src = fromSo
          ? (state.masters.salesOrders ?? []).find((o) => o.id === body!.salesOrderId)
          : (state.masters.contracts ?? []).find((c) => c.id === body!.contractId);
        if (!src) return json(route, 404, { title: 'NotFound', status: 404 });
        const okStatus = fromSo ? src.commercialStatus === 'Confirmed' : src.status === 'Active';
        if (!okStatus)
          return json(route, 422, {
            title: 'Validation',
            status: 422,
            detail: fromSo ? 'Sales Order must be Confirmed.' : 'Contract must be Active.',
          });
        const srcLines = src.lines as Record<string, unknown>[];
        const picked = fromSo
          ? srcLines.map((l) => ({ l, q: l.remainingQuantity }))
          : (body!.lines as Record<string, unknown>[]).map((sel) => ({
              l: srcLines.find((l) => l.id === sel.contractLineId)!,
              q: sel.orderedQuantity,
            }));
        const created = {
          ...body,
          id: `job-${jobs.length + 1}`,
          jobDate: body!.jobDate ?? '2026-12-25',
          customerId: src.customerId,
          customerName: 'Acme Trading',
          sourceType: fromSo ? 'SalesOrder' : 'Contract',
          wasExistingConversion: false,
          salesOrderNumber: fromSo ? src.orderNumber : null,
          contractNumber: fromSo ? (src.contractNumber ?? null) : src.contractNumber,
          currency: src.currency ?? 'AED',
          ownerUserId: 'u-1',
          operationalStatus: 'Draft',
          billingStatus: 'Unavailable',
          completionProgressPercent: 0,
          assignedEmployeeIds: [],
          concurrencyStamp: 'js-1',
          services: picked.map(({ l, q }, i) => ({
            id: `line-${i + 1}`,
            serviceId: l.serviceId,
            serviceCode: l.serviceCode ?? 'STOR',
            serviceName: l.serviceName ?? 'Storage',
            description: l.description,
            serviceCategory: 'Warehouse',
            orderedQuantity: q,
            completedQuantity: 0,
            remainingQuantity: q,
            unitOfMeasure: l.unitOfMeasure,
            currency: l.currency ?? 'AED',
            unitSellingPrice: l.unitSellingPrice ?? l.agreedUnitSellingPrice,
            commercialAmount: '0.00',
            rateSourceType: fromSo ? 'SalesOrder' : 'Contract',
            estimatedCostAmount: null,
            executionMethodCode: 'Internal',
            operationalStatus: 'Draft',
            isAdditionalService: false,
            concurrencyStamp: `ls-${i + 1}`,
          })),
        };
        jobs.push(created);
        return json(route, 201, created);
      }
      const job = jobs.find((j) => j.id === id);
      if (!job) return json(route, 404, { title: 'NotFound', status: 404 });
      const lines = job.services as Record<string, unknown>[];
      if (method === 'GET' && sub === '') return json(route, 200, job);
      if (method === 'GET' && sub === '/overview')
        return json(route, 200, {
          totalOrderedQuantity: 2,
          totalCompletedQuantity: 0,
          totalRemainingQuantity: 2,
          completionProgressPercent: 0,
          missingRequiredDocumentCount: 1,
          activeVendorAssignmentCount: 0,
          totalEstimatedCost: null,
          totalVerifiedActualCost: null,
          costVisible: false,
          nextRequiredActions: job.operationalStatus === 'Draft' ? ['Confirm the job'] : [],
          openExceptions: [],
        });
      if (method === 'GET' && sub.startsWith('/history'))
        return json(route, 200, {
          items: [
            { id: 'h1', eventType: 'Created', action: 'Job created', createdAtUtc: '2026-12-08T08:00:00Z' },
          ],
          totalCount: 1,
          page: 1,
          pageSize: 20,
        });
      if (method === 'GET' && sub === '/documents')
        return json(route, 200, {
          requirements: [],
          documents: [],
          binaryStorageAvailable: false,
          storageMessage: 'Binary storage is not configured.',
        });
      if (method === 'GET' && sub === '/profitability')
        return json(route, 200, {
          profitabilityVisible: false,
          byCurrency: [],
          availabilityMessage: 'Cost authority required.',
        });
      if (method === 'GET')
        return json(
          route,
          200,
          sub.endsWith('-context') ? { availabilityMessage: 'Not integrated yet.' } : [],
        );
      if (sub === '/confirm' || sub === '/cancel') {
        if (body!.concurrencyStamp !== job.concurrencyStamp)
          return json(route, 409, {
            title: 'Conflict',
            status: 409,
            detail: 'Job was modified concurrently.',
          });
        job.operationalStatus = sub === '/confirm' ? 'Confirmed' : 'Cancelled';
        job.concurrencyStamp = `${String(job.concurrencyStamp)}+`;
        for (const l of lines) l.operationalStatus = job.operationalStatus;
        return json(route, 200, job);
      }
      const lm = sub.match(/^\/services\/([^/]+)\/(start|complete)$/);
      if (lm) {
        const line = lines.find((l) => l.id === lm[1])!;
        if (body!.concurrencyStamp !== line.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409 });
        line.operationalStatus = lm[2] === 'start' ? 'InProgress' : 'Completed';
        if (lm[2] === 'complete') {
          line.completedQuantity = body!.completedQuantity;
          line.remainingQuantity = 0;
        }
        line.concurrencyStamp = `${String(line.concurrencyStamp)}+`;
        return json(route, 200, line);
      }
      return json(route, 400, { title: 'BadRequest', status: 400 });
    }
    // FE-INT-02-B: customers (detail, contacts/addresses), services (masked cost, docs), packages.
    const party = path.match(
      /^\/api\/v1\/master\/customers(?:\/([^/]+))?(?:\/(contacts|addresses|deactivate))?(?:\/([^/]+))?$/,
    );
    if (party) {
      const [, id, sub, childId] = party;
      const table = (state.masters.customers ??= []);
      if (method === 'GET' && !id) {
        state.listQueries.push(`customers${url.search}`);
        const st = url.searchParams.get('status');
        const items = table.filter((r) => !st || r.status === st);
        return json(route, 200, { items, totalCount: items.length, pageNumber: 1, pageSize: 25 });
      }
      const cur = table.find((r) => r.id === id);
      if (id && !cur) return json(route, 404, { title: 'NotFound', status: 404 });
      if (method === 'GET') return json(route, 200, cur);
      if (method === 'DELETE' && cur && sub) {
        state.posts.push({ url: `${path}${url.search}`, body: null, csrf });
        if (url.searchParams.get('concurrencyStamp') !== cur.concurrencyStamp)
          return json(route, 409, { title: 'Conflict', status: 409 });
        cur[sub] = (cur[sub] as Record<string, unknown>[]).filter((c) => c.id !== childId);
        cur.concurrencyStamp = `${String(cur.concurrencyStamp)}+`;
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (method === 'POST' && !id) {
        const created = {
          ...body,
          id: `cust-${table.length + 1}`,
          status: 'Active',
          concurrencyStamp: 'cn-1',
          contacts: [],
          addresses: [],
        };
        table.push(created);
        return json(route, 201, created);
      }
      if (cur && (sub === 'contacts' || sub === 'addresses')) {
        const child = { ...body, id: `${sub}-${Date.now()}`, status: 'Active' };
        (cur[sub] as Record<string, unknown>[]).push(child);
        cur.concurrencyStamp = `${String(cur.concurrencyStamp)}+`;
        return json(route, 201, child);
      }
      if (cur && body.concurrencyStamp !== cur.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409 });
      if (cur && sub === 'deactivate') {
        cur.status = 'Inactive';
        return json(route, 200, { id, status: 'Inactive' });
      }
      const rest = { ...body };
      delete rest.concurrencyStamp;
      Object.assign(cur!, rest, { concurrencyStamp: `${String(cur!.concurrencyStamp)}+` });
      return json(route, 200, cur);
    }
    const svc = path.match(
      /^\/api\/v1\/master\/services(?:\/([^/]+))?(?:\/(readiness|documents|deactivate))?$/,
    );
    if (svc) {
      const [, id, sub] = svc;
      const table = (state.masters.services ??= []);
      const costView = user.permissions.includes('master.service.cost_view');
      const mask = (r: Record<string, unknown>) =>
        costView ? r : { ...r, standardCost: null, internalCostProfileCode: null };
      if (method === 'GET' && !id) {
        const items = table.map(mask);
        return json(route, 200, { items, totalCount: items.length, pageNumber: 1, pageSize: 25 });
      }
      const cur = table.find((r) => r.id === id);
      if (id && !cur) return json(route, 404, { title: 'NotFound', status: 404 });
      if (method === 'GET' && sub === 'readiness')
        return json(route, 200, {
          serviceId: id,
          readinessStatus: 'Incomplete',
          isReady: false,
          missingOrInvalidFields: ['VatTypeId'],
          checkedAtUtc: '2026-12-08T00:00:00Z',
        });
      const docs = (state.masters[`docs-${String(id)}`] ??= []);
      if (method === 'GET' && sub === 'documents') return json(route, 200, docs);
      if (method === 'GET') return json(route, 200, mask(cur!));
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (sub === 'documents') {
        const m = {
          ...body,
          id: `map-${docs.length + 1}`,
          serviceId: id,
          documentCode: 'BOL',
          documentName: 'Bill of lading',
          isActive: true,
          concurrencyStamp: 'm-1',
        };
        docs.push(m);
        return json(route, 201, m);
      }
      if (method === 'POST' && !id) {
        const created = {
          ...body,
          id: `svc-${table.length + 1}`,
          status: 'Active',
          concurrencyStamp: 'sv-1',
        };
        table.push(created);
        return json(route, 201, created);
      }
      return json(route, 400, { title: 'BadRequest', status: 400 });
    }
    const pkg = path.match(
      /^\/api\/v1\/master\/service-packages(?:\/([^/]+))?(?:\/(versions|expand|deactivate))?$/,
    );
    if (pkg) {
      const [, id, sub] = pkg;
      const table = (state.masters['service-packages'] ??= []);
      if (method === 'GET' && !id)
        return json(
          route,
          200,
          table.map((p) => ({ ...p, components: undefined })),
        );
      const cur = table.find((r) => r.id === id);
      if (id && !cur) return json(route, 404, { title: 'NotFound', status: 404 });
      if (method === 'GET' && sub === 'versions')
        return json(route, 200, [
          {
            id: 'v1',
            version: cur!.version,
            pricingMode: cur!.pricingMode,
            fixedPrice: cur!.fixedPrice,
            createdAtUtc: '2026-12-01T00:00:00Z',
          },
        ]);
      if (method === 'GET' && sub === 'expand') return json(route, 200, []);
      if (method === 'GET') {
        const { components, ...p } = cur!;
        return json(route, 200, { package: p, components });
      }
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (method === 'POST' && !id) {
        const created = {
          ...body,
          id: `pkg-${table.length + 1}`,
          version: 1,
          status: 'Active',
          concurrencyStamp: 'pk-1',
        };
        table.push(created);
        return json(route, 201, created);
      }
      if (body.concurrencyStamp !== cur!.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409 });
      const rest = { ...body };
      delete rest.concurrencyStamp;
      Object.assign(cur!, rest, {
        version: Number(cur!.version) + 1,
        concurrencyStamp: `${String(cur!.concurrencyStamp)}+`,
      });
      const { components, ...p } = cur!;
      return json(route, 200, { package: p, components });
    }
    // FE-INT-05-A accounts: set-up masters (plain arrays), financial years/periods, dashboard, journals.
    const am = path.match(
      /^\/api\/v1\/accounts\/(account-groups|chart-of-accounts|cost-centres|numbering-series|exchange-rates|payment-methods|company-bank-accounts)(?:\/([^/]+))?(?:\/(deactivate))?$/,
    );
    if (am) {
      const [, res, id, action] = am;
      const table = (state.masters[`acc-${res}`] ??= []);
      if (method === 'GET' && !id) return json(route, 200, table);
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (method === 'POST' && !id) {
        const created = {
          ...body,
          id: `${res}-${table.length + 1}`,
          isActive: true,
          concurrencyStamp: 'a-1',
        };
        table.push(created);
        return json(route, res === 'exchange-rates' ? 201 : 200, created);
      }
      const cur = table.find((r) => r.id === id);
      if (!cur) return route.fulfill({ status: 404, headers: cors, body: '' });
      if (body.concurrencyStamp !== cur.concurrencyStamp)
        return json(route, 409, {
          title: 'Concurrency Conflict',
          status: 409,
          detail: 'Modified concurrently.',
        });
      if (action) {
        if (!String(body.reason ?? '').trim())
          return json(route, 400, { title: 'Validation Error', status: 400, detail: 'Reason is required.' });
        Object.assign(cur, { isActive: false, concurrencyStamp: `${String(cur.concurrencyStamp)}+` });
        return json(route, 200, cur);
      }
      const { concurrencyStamp: _a, ...rest } = body;
      void _a;
      Object.assign(cur, rest, { concurrencyStamp: `${String(cur.concurrencyStamp)}+` });
      return json(route, 200, cur);
    }
    if (path === '/api/v1/accounts/dashboard' && method === 'GET')
      return json(route, 200, {
        draftInvoicesCount: 3,
        submittedAwaitingApprovalCount: 2,
        approvedAwaitingPostingCount: 1,
        pendingVarianceCount: 4,
        openPayableItemsCount: 5,
        totalOpenPayableAed: 12500.5,
        totalRemainingAccruedVendorCostAed: 800,
        financialExceptionsCount: 4,
      });
    const fy = path.match(
      /^\/api\/v1\/accounts\/financial-(years|periods)(?:\/([^/]+))?(?:\/(close|status|closing-preview|readiness))?$/,
    );
    if (fy) {
      const [, kind, id, sub] = fy;
      const table = (state.masters[`acc-${kind}`] ??= []);
      if (method === 'GET' && !id) {
        const yid = url.searchParams.get('financialYearId');
        return json(
          route,
          200,
          table.filter((r) => !yid || r.financialYearId === yid),
        );
      }
      if (method === 'GET' && sub === 'closing-preview')
        return json(route, 200, {
          periodCode: 'P',
          currentStatus: 'Open',
          canClose: false,
          periodDebitAed: 100,
          periodCreditAed: 100,
          isTrialBalanceBalanced: true,
          isControlReconciled: true,
          exceptions: [
            {
              category: 'Documents',
              severity: 'Blocker',
              code: 'UNPOSTED_FINANCIAL_DOCS',
              message: '2 unposted financial documents.',
              count: 2,
            },
          ],
        });
      if (method === 'GET' && sub === 'readiness')
        return json(route, 200, {
          canClose: true,
          blockerCount: 0,
          warningCount: 1,
          findings: [
            {
              code: 'OPEN_BANK_REC',
              severity: 'Warning',
              area: 'Bank',
              message: 'Open bank reconciliation.',
              count: 1,
            },
          ],
        });
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (method === 'POST' && !id) {
        const created = {
          ...body,
          id: `${kind}-${table.length + 1}`,
          ...(kind === 'years'
            ? { yearCode: String(body.yearCode).toUpperCase() }
            : {
                periodNumber: Number(body.periodNumber),
                apControlStatus: 'Open',
                arControlStatus: 'Open',
                glControlStatus: 'Open',
              }),
          status: 'Open',
          concurrencyStamp: 'f-1',
        };
        table.push(created);
        return json(route, 200, created);
      }
      const cur = table.find((r) => r.id === id);
      if (!cur) return route.fulfill({ status: 404, headers: cors, body: '' });
      if (body.concurrencyStamp !== cur.concurrencyStamp)
        return json(route, 409, {
          title: 'Concurrency Conflict',
          status: 409,
          detail: 'Modified concurrently.',
        });
      const stamp = `${String(cur.concurrencyStamp)}+`;
      if (sub === 'close') Object.assign(cur, { status: 'HardClosed', closedAtUtc: '2026-12-09T10:00:00Z' });
      else if (sub === 'status') {
        const closing = body.status === 'SoftClosed' || body.status === 'HardClosed';
        const ctl = (v: unknown) => (v ? String(v) : closing ? 'Closed' : 'Open');
        Object.assign(cur, {
          status: body.status,
          apControlStatus: ctl(body.apControlStatus),
          arControlStatus: ctl(body.arControlStatus),
          glControlStatus: ctl(body.glControlStatus),
        });
      } else {
        const { concurrencyStamp: _f, ...rest } = body;
        void _f;
        Object.assign(cur, rest);
      }
      cur.concurrencyStamp = stamp;
      return json(route, 200, cur);
    }
    // FE-INT-05-C financial documents: list, detail, create, edit, submit, approve, cancel, posting preview.
    if (
      /^\/api\/v1\/master\/(vat-rates|vat-types|currencies)$/.test(path) &&
      method === 'GET' &&
      state.masters[path.slice('/api/v1/master/'.length)]
    )
      return json(route, 200, state.masters[path.slice('/api/v1/master/'.length)] ?? []);
    const fd = path.match(
      /^\/api\/v1\/accounts\/(sales-invoices|purchase-invoices|receipts|vendor-payments|journal-vouchers)(?:\/([^/]+))?(?:\/(submit|approve|cancel|posting-preview|post|reverse))?$/,
    );
    if (fd) {
      const [, kind, id0, act] = fd;
      const docs = (state.masters[`fin-${kind}`] ??= []) as {
        document: Record<string, unknown>;
        lines: Record<string, unknown>[];
        fundingLines: Record<string, unknown>[];
        approvals: Record<string, unknown>[];
      }[];
      const head = kind === 'purchase-invoices' ? 'header' : 'document';
      const out = (x: (typeof docs)[number]) => ({
        [head]: x.document,
        lines: x.lines,
        fundingLines: x.fundingLines,
        approvals: x.approvals,
      });
      if (method === 'GET' && !id0) {
        state.listQueries.push(`${kind}${url.search}`);
        const st = url.searchParams.get('documentStatus');
        const items = docs.map((x) => x.document).filter((x) => !st || x.documentStatus === st);
        return json(route, 200, { items, totalCount: items.length });
      }
      const createSub = id0 === 'direct-or-milestone' || id0 === 'intake';
      const id = createSub ? undefined : id0;
      if (method === 'GET') {
        const x = docs.find((r) => r.document.id === id);
        return x ? json(route, 200, out(x)) : json(route, 404, { title: 'NotFound', status: 404 });
      }
      const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      const linesOf = (b: Record<string, unknown>) =>
        ((b.lines as Record<string, unknown>[] | undefined) ?? []).map((l, i) => {
          const net =
            kind === 'journal-vouchers'
              ? Number(l.originalAmount)
              : Number(l.quantity) * Number(l.unitRate) - Number(l.discountAmount ?? 0);
          const tax = l.vatRateId ? net * 0.05 : 0;
          return {
            ...l,
            id: `l-${i + 1}`,
            lineNumber: i + 1,
            netAmount: net,
            taxAmount: tax,
            grossAmount: net + tax,
            taxRatePercentage: l.vatRateId ? 5 : 0,
            ...(kind === 'journal-vouchers'
              ? {
                  debitAmount: l.direction === 'Debit' ? net : 0,
                  creditAmount: l.direction === 'Credit' ? net : 0,
                }
              : {}),
          };
        });
      const totals = (lines: Record<string, unknown>[], funding: Record<string, unknown>[]) => {
        if (kind === 'receipts' || kind === 'vendor-payments') {
          const t = funding.reduce((a, f) => a + Number(f.originalAmount), 0);
          return { netAmount: t, taxAmount: 0, grossAmount: t, grossAmountAed: t };
        }
        const net = lines.reduce(
          (a, l) => a + Number(kind === 'journal-vouchers' ? l.debitAmount : l.netAmount),
          0,
        );
        const tax = lines.reduce((a, l) => a + Number(l.taxAmount), 0);
        return { netAmount: net, taxAmount: tax, grossAmount: net + tax, grossAmountAed: net + tax };
      };
      const settle = (b: Record<string, unknown>) => {
        const funding = ((b.fundingLines as Record<string, unknown>[] | undefined) ?? []).map((f, i) => ({
          ...f,
          id: `f-${i + 1}`,
          lineNumber: i + 1,
        }));
        const allocs = ((b.allocations as Record<string, unknown>[] | undefined) ?? []).map((a, i) =>
          kind === 'receipts'
            ? {
                id: `a-${i + 1}`,
                lineNumber: i + 1,
                classification: 'ReceiptAllocation',
                priorTaxEventId: a.targetOpenItemId,
                netAmount: a.allocationAmount,
                description: 'Allocation',
              }
            : {
                id: `a-${i + 1}`,
                lineNumber: i + 1,
                description: 'AP_ALLOC',
                originalDocumentLineId: a.targetApOpenItemId,
                netAmount: a.allocatedAmount,
              },
        );
        return { funding, allocs };
      };
      if (method === 'POST' && !id) {
        const n = docs.length + 1;
        const s2 = settle(body);
        const lines = kind === 'receipts' || kind === 'vendor-payments' ? s2.allocs : linesOf(body);
        const doc = {
          id: `${kind}-${n}`,
          documentType: kind,
          draftReference: `DRAFT-${String(n).padStart(4, '0')}`,
          internalDocumentNumber: null,
          customerId: body.customerId ?? null,
          vendorId: body.vendorId ?? null,
          supplierExternalInvoiceRef: body.supplierExternalInvoiceRef ?? null,
          accountingDate: body.accountingDate,
          taxDate: body.taxDate ?? null,
          dueDate: body.dueDate ?? null,
          transactionCurrencyCode: body.transactionCurrencyCode ?? body.currencyCode ?? 'AED',
          documentStatus: 'Draft',
          approvalStatus: 'Pending',
          postingStatus: 'NotPosted',
          isNonPoDirectExpense: body.isNonPoDirectExpense ?? false,
          directExpenseReason: body.narration ?? body.directExpenseReason ?? body.reason ?? null,
          originalEvidenceFileName: body.originalFileName ?? body.evidenceReference ?? null,
          ...totals(lines, s2.funding),
          concurrencyStamp: 's-1',
          createdByUserId: '9a1b2c3d-0000-0000-0000-000000000001',
          createdAtUtc: '2027-01-10T08:00:00Z',
        };
        const rec = { document: doc, lines, fundingLines: s2.funding, approvals: [] };
        docs.push(rec);
        return json(route, kind === 'vendor-payments' || kind === 'journal-vouchers' ? 201 : 200, out(rec));
      }
      const x = docs.find((r) => r.document.id === id);
      if (!x) return json(route, 404, { title: 'NotFound', status: 404 });
      if (act === 'post' || act === 'reverse')
        return json(route, 500, { title: 'Must never be called (FIN-001)', status: 500 });
      if (act === 'posting-preview')
        return json(route, 200, {
          isReadyToPost: false,
          isBalanced: true,
          blockers: ['Posting is restricted until the posting rules are signed off (FIN-001).'],
          warnings: [],
          proposedJournalLines: [
            {
              lineNumber: 1,
              glAccountId: 'gl-1',
              accountCode: '1200',
              accountName: 'Trade receivables',
              accountRole: 'ArControl',
              debitAed: x.document.grossAmountAed,
              creditAed: 0,
            },
            {
              lineNumber: 2,
              glAccountId: 'gl-2',
              accountCode: '4100',
              accountName: 'Freight revenue',
              accountRole: 'Revenue',
              debitAed: 0,
              creditAed: x.document.grossAmountAed,
            },
          ],
        });
      if (body.concurrencyStamp !== x.document.concurrencyStamp)
        return json(route, 409, {
          title: 'Concurrency Conflict',
          status: 409,
          detail: 'The document was changed by someone else.',
        });
      const bump = () => (x.document.concurrencyStamp = `${String(x.document.concurrencyStamp)}+`);
      if (method === 'PUT') {
        const s2 = settle(body);
        x.lines = kind === 'receipts' || kind === 'vendor-payments' ? s2.allocs : linesOf(body);
        if (kind === 'receipts' || kind === 'vendor-payments') x.fundingLines = s2.funding;
        Object.assign(x.document, {
          accountingDate: body.accountingDate,
          documentStatus: 'Draft',
          ...totals(x.lines, x.fundingLines),
        });
        if (kind === 'journal-vouchers') x.document.directExpenseReason = body.narration;
        bump();
        return json(route, 200, out(x));
      }
      if (
        act === 'cancel' &&
        (kind === 'sales-invoices' || kind === 'purchase-invoices') &&
        !String(body.reason ?? '').trim()
      )
        return json(route, 400, {
          title: 'Validation Error',
          status: 400,
          detail: 'A cancellation reason is required.',
        });
      if (
        act === 'approve' &&
        (kind === 'vendor-payments' || kind === 'journal-vouchers') &&
        x.document.createdByUserId === '9a1b2c3d-0000-0000-0000-000000000001'
      )
        return json(route, 409, {
          title: 'SegregationOfDuties',
          status: 409,
          detail: 'The preparer cannot approve.',
        });
      const to = act === 'submit' ? 'Submitted' : act === 'approve' ? 'Approved' : 'Cancelled';
      x.document.documentStatus = to;
      x.document.approvalStatus =
        act === 'approve' ? 'Approved' : act === 'submit' ? 'Pending' : x.document.approvalStatus;
      x.approvals.push({
        id: `ap-${x.approvals.length + 1}`,
        approvalStage: 'Finance',
        action: act,
        reason: body.reason ?? null,
        createdAtUtc: '2027-01-10T09:00:00Z',
      });
      bump();
      return json(route, 200, out(x));
    }
    // FE-INT-05-D accounts part 4: contra, opening balances, refunds, vendor bank accounts, bank reconciliation,
    // cheques and advances (read). Served only when a test seeds `state.masters.accd` (production-accounts-d).
    const ad = state.masters.accd
      ? path.match(
          /^\/api\/v1\/accounts\/(contra-vouchers|opening-balances|refunds|vendor-refunds|vendor-bank-accounts|advances|vendor-advances|customer-credits|supplier-credits|received-cheques|issued-cheques|bank-reconciliation)(?:\/(.+))?$/,
        )
      : null;
    if (ad) {
      const [, res, rest = ''] = ad;
      const ME = '9a1b2c3d-0000-0000-0000-000000000001';
      const parts = rest ? rest.split('/') : [];
      const id = parts[0];
      const act = parts[1];
      const T = (k: string) => (state.masters[`accd-${k}`] ??= []);
      const body = method === 'GET' ? {} : ((req.postDataJSON() ?? {}) as Record<string, unknown>);
      if (method !== 'GET') state.posts.push({ url: `${path}${url.search}`, body, csrf });
      if (method === 'GET' && !id) state.listQueries.push(`${res}${url.search}`);
      const notFound = () => route.fulfill({ status: 404, headers: cors, body: '' });
      const problem = (status: number, title: string, detail: string) =>
        json(route, status, { type: 'about:blank', title, status, detail });
      const stale = () => problem(409, 'Concurrency Conflict', 'The record was changed by someone else.');
      if (
        parts.some((p) =>
          ['post', 'reverse', 'adjustments', 'allocate', 'consume', 'transfer-restriction'].includes(p),
        ) &&
        !(res === 'bank-reconciliation' && /^sessions\/[^/]+\/matches\/[^/]+\/reverse$/.test(rest))
      )
        return problem(500, 'Must never be called (FIN-001)', 'FIN-001');
      const bump = (o: Record<string, unknown>) => (o.concurrencyStamp = `${String(o.concurrencyStamp)}+`);
      // Plain read registers and lookups.
      if (
        ['advances', 'vendor-advances', 'customer-credits', 'supplier-credits', 'received-cheques'].includes(
          res,
        )
      ) {
        const rows = T(res);
        const pk =
          res === 'advances' || res === 'customer-credits' || res === 'received-cheques'
            ? 'customerId'
            : 'vendorId';
        const pid = url.searchParams.get(pk);
        if (!id)
          return json(
            route,
            200,
            rows.filter((r) => !pid || r[pk] === pid || r.partyId === pid),
          );
        const x = rows.find((r) => r.id === id);
        if (!x) return notFound();
        if (res === 'received-cheques') return json(route, 200, { instrument: x, events: x.events ?? [] });
        return json(route, 200, { advance: x, allocations: [], restrictions: [] });
      }
      if (res === 'issued-cheques') {
        const rows = T(res);
        if (!id) return json(route, 200, { items: rows, totalCount: rows.length, page: 1, pageSize: 25 });
        const x = rows.find((r) => r.id === id);
        return x ? json(route, 200, { instrument: x, events: x.events ?? [] }) : notFound();
      }
      // Contra vouchers: {document, transfer}; the document stamp guards every action.
      if (res === 'contra-vouchers') {
        const rows = T(res) as { document: Record<string, unknown>; transfer: Record<string, unknown> }[];
        if (method === 'GET' && !id) {
          const st = url.searchParams.get('status');
          const items = rows.filter((r) => !st || r.transfer.status === st);
          return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
        }
        if (method === 'GET') {
          const x = rows.find((r) => r.document.id === id);
          return x ? json(route, 200, x) : notFound();
        }
        if (!id) {
          if (body.sourceCompanyBankAccountId === body.destinationCompanyBankAccountId)
            return problem(
              400,
              'Validation Error',
              'SameFundingAccount: source and destination must differ.',
            );
          const n = rows.length + 1;
          const rec = {
            document: {
              id: `cv-${n}`,
              documentType: 'ContraVoucher',
              draftReference: `CNT-DFT-${String(n).padStart(4, '0')}`,
              internalDocumentNumber: null,
              accountingDate: body.transferDate,
              transactionCurrencyCode: 'AED',
              documentStatus: 'Draft',
              approvalStatus: 'Pending',
              postingStatus: 'NotPosted',
              concurrencyStamp: 'cv-s1',
              createdByUserId: ME,
              createdAtUtc: '2027-01-10T08:00:00Z',
            },
            transfer: {
              id: `ct-${n}`,
              financialDocumentId: `cv-${n}`,
              transferType: 'BankToBank',
              sourceCompanyBankAccountId: body.sourceCompanyBankAccountId,
              destinationCompanyBankAccountId: body.destinationCompanyBankAccountId,
              paymentMethodId: body.paymentMethodId ?? null,
              transferDate: body.transferDate,
              sourceCurrencyCode: 'AED',
              destinationCurrencyCode: 'AED',
              sourceAmount: body.sourceAmount,
              destinationAmount: body.destinationAmount ?? body.sourceAmount,
              exchangeRate: 1,
              sourceAedAmount: body.sourceAmount,
              destinationAedAmount: body.sourceAmount,
              feeAmount: body.feeAmount ?? 0,
              feeGlAccountId: body.feeGlAccountId ?? null,
              referenceNumber: body.referenceNumber ?? null,
              evidenceReference: body.evidenceReference ?? null,
              status: 'Draft',
              createdByUserId: ME,
            },
          };
          rows.push(rec);
          return json(route, 201, rec);
        }
        const x = rows.find((r) => r.document.id === id);
        if (!x) return notFound();
        if (body.concurrencyStamp !== x.document.concurrencyStamp) return stale();
        if (act === 'approve' && x.document.createdByUserId === ME)
          return problem(409, 'Conflict', 'SegregationOfDuties: the preparer cannot approve.');
        const to = act === 'submit' ? 'Submitted' : act === 'approve' ? 'Approved' : 'Cancelled';
        x.document.documentStatus = to;
        x.transfer.status = to;
        bump(x.document);
        return json(route, 200, x);
      }
      // Opening balances: {batch, lines}; AED lines at rate 1.
      if (res === 'opening-balances') {
        const rows = T(res) as { batch: Record<string, unknown>; lines: Record<string, unknown>[] }[];
        const linesOf = (b: Record<string, unknown>) =>
          ((b.lines as Record<string, unknown>[] | undefined) ?? []).map((l, i) => ({
            ...l,
            id: `obl-${i + 1}`,
            lineNumber: i + 1,
            exchangeRate: 1,
            debitAed: l.direction === 'Debit' ? l.originalAmount : 0,
            creditAed: l.direction === 'Credit' ? l.originalAmount : 0,
          }));
        const totals = (ls: Record<string, unknown>[]) => ({
          totalDebitAed: ls.reduce((s, l) => s + Number(l.debitAed), 0),
          totalCreditAed: ls.reduce((s, l) => s + Number(l.creditAed), 0),
        });
        if (method === 'GET' && !id) {
          const st = url.searchParams.get('status');
          return json(
            route,
            200,
            rows.map((r) => r.batch).filter((b) => !st || b.status === st),
          );
        }
        if (method === 'GET') {
          const x = rows.find((r) => r.batch.id === id);
          return x ? json(route, 200, x) : notFound();
        }
        if (!id) {
          const n = rows.length + 1;
          const ls = linesOf(body);
          const rec = {
            batch: {
              id: `ob-${n}`,
              batchNumber: null,
              draftReference: `OPB-DFT-${String(n).padStart(4, '0')}`,
              commencementDate: body.commencementDate,
              financialYearId: body.financialYearId,
              financialPeriodId: body.financialPeriodId,
              offsetGlAccountId: body.offsetGlAccountId ?? null,
              status: 'Draft',
              ...totals(ls),
              evidenceReference: body.evidenceReference ?? null,
              notes: body.notes ?? null,
              concurrencyStamp: 'ob-s1',
              createdByUserId: ME,
              createdAtUtc: '2027-01-10T08:00:00Z',
            },
            lines: ls,
          };
          rows.push(rec);
          return json(route, 201, rec);
        }
        const x = rows.find((r) => r.batch.id === id);
        if (!x) return notFound();
        if (body.concurrencyStamp !== x.batch.concurrencyStamp) return stale();
        if (method === 'PUT') {
          x.lines = linesOf(body);
          Object.assign(x.batch, {
            commencementDate: body.commencementDate,
            status: 'Draft',
            approvedAtUtc: null,
            ...totals(x.lines),
          });
          bump(x.batch);
          return json(route, 200, x);
        }
        const balanced =
          Number(x.batch.totalDebitAed) === Number(x.batch.totalCreditAed) &&
          Number(x.batch.totalDebitAed) > 0;
        if ((act === 'submit' || act === 'approve') && !balanced)
          return problem(400, 'Validation Error', 'UnbalancedOpeningBatch: debits must equal credits.');
        if (act === 'approve' && x.batch.createdByUserId === ME)
          return problem(409, 'Conflict', 'SegregationOfDuties: the preparer cannot approve.');
        x.batch.status = act === 'submit' ? 'Submitted' : act === 'approve' ? 'Approved' : 'Cancelled';
        bump(x.batch);
        return json(route, 200, x);
      }
      // Refunds: list = allocation rows; detail/actions by refund document id; document stamp.
      if (res === 'refunds' || res === 'vendor-refunds') {
        const cust = res === 'refunds';
        const rows = T(res) as {
          document: Record<string, unknown>;
          allocation: Record<string, unknown>;
          approvals: Record<string, unknown>[];
        }[];
        const out = (x: (typeof rows)[number]) =>
          cust ? x : { document: x.document, refundAllocation: x.allocation };
        if (method === 'GET' && !id) {
          const pid = url.searchParams.get(cust ? 'customerId' : 'vendorId');
          return json(
            route,
            200,
            rows.map((r) => r.allocation).filter((a) => !pid || a[cust ? 'customerId' : 'vendorId'] === pid),
          );
        }
        if (method === 'GET') {
          const x = rows.find((r) => r.document.id === id);
          return x ? json(route, 200, out(x)) : notFound();
        }
        if (!id) {
          const src = [
            ...T(cust ? 'advances' : 'vendor-advances'),
            ...T(cust ? 'customer-credits' : 'supplier-credits'),
          ].find((s) => s.id === body.sourceRecordId);
          if (!src) return notFound();
          const left = Number(src.remainingAmount ?? src.remainingCreditAmount);
          if (Number(body.requestedAmount) > left)
            return problem(409, 'Conflict', `InsufficientRefundableBalance: only ${left} left.`);
          const n = rows.length + 1;
          const docId = `${cust ? 'cr' : 'vr'}-${n}`;
          const rec = {
            document: {
              id: docId,
              documentType: cust ? 'CustomerRefund' : 'VendorRefund',
              draftReference: `${cust ? 'CRF' : 'VRF'}-DFT-${String(n).padStart(4, '0')}`,
              internalDocumentNumber: null,
              accountingDate: body.accountingDate,
              transactionCurrencyCode: 'AED',
              documentStatus: 'Draft',
              approvalStatus: cust ? 'Pending' : 'Draft',
              postingStatus: cust ? 'NotPosted' : 'Unposted',
              concurrencyStamp: 'rf-s1',
              createdByUserId: ME,
              createdAtUtc: '2027-01-10T08:00:00Z',
            },
            allocation: {
              id: `alloc-${n}`,
              refundDocumentId: docId,
              sourceType: body.sourceType,
              sourceRecordId: body.sourceRecordId,
              ...(cust
                ? {
                    customerId: body.customerId,
                    beneficiaryName: body.beneficiaryName,
                    beneficiaryAccountMasked: body.beneficiaryAccountMasked,
                  }
                : {
                    vendorId: body.vendorId,
                    payerName: body.payerName,
                    payerAccountMasked: body.payerAccountMasked,
                  }),
              companyBankAccountId: body.companyBankAccountId,
              paymentMethodId: body.paymentMethodId,
              currencyCode: 'AED',
              refundNetAmount: body.requestedAmount,
              refundVatAmount: 0,
              refundGrossAmount: body.requestedAmount,
              refundAedAmount: body.requestedAmount,
              status: 'Draft',
              concurrencyStamp: 'alloc-stamp',
              createdByUserId: ME,
              createdAtUtc: '2027-01-10T08:00:00Z',
            },
            approvals: [] as Record<string, unknown>[],
          };
          rows.push(rec);
          return json(route, cust ? 200 : 201, out(rec));
        }
        const x = rows.find((r) => r.document.id === id);
        if (!x) return notFound();
        if (body.concurrencyStamp !== x.document.concurrencyStamp) return stale();
        if (act === 'approve' && !cust && x.document.createdByUserId === ME)
          return problem(409, 'Conflict', 'SegregationOfDuties: the preparer cannot approve.');
        const to = act === 'approve' ? 'Approved' : 'Cancelled';
        x.document.documentStatus = to;
        x.allocation.status = to;
        x.approvals.push({
          id: `rap-${x.approvals.length + 1}`,
          approvalStage: 'Finance',
          action: act,
          reason: body.reason ?? null,
          createdAtUtc: '2027-01-10T09:00:00Z',
        });
        bump(x.document);
        return json(route, 200, out(x));
      }
      // Vendor bank accounts: bare rows; maker-checker on verify.
      if (res === 'vendor-bank-accounts') {
        const rows = T(res);
        if (method === 'GET') {
          const vid = url.searchParams.get('vendorId');
          const activeOnly = url.searchParams.get('activeOnly') !== 'false';
          return json(
            route,
            200,
            rows.filter((r) => (!vid || r.vendorId === vid) && (!activeOnly || r.isActive)),
          );
        }
        if (!id) {
          if (body.isDefault) return problem(409, 'Conflict', 'UnverifiedDefaultBankAccountDenied');
          const created = {
            ...body,
            id: `vba-${rows.length + 1}`,
            companyId: 'c',
            swiftBic: body.swiftBic ? String(body.swiftBic).toUpperCase() : null,
            isVerified: false,
            isDefault: false,
            isActive: true,
            concurrencyStamp: 'vb-s1',
            createdByUserId: ME,
            updatedByUserId: null,
          };
          rows.push(created);
          return json(route, 201, created);
        }
        const x = rows.find((r) => r.id === id);
        if (!x) return notFound();
        if (body.concurrencyStamp !== x.concurrencyStamp) return stale();
        if (!x.isActive) return problem(409, 'Conflict', 'Bank account is inactive.');
        if (method === 'PUT') {
          const material = ['bankName', 'accountHolderName', 'maskedAccountNumber', 'currencyCode'].some(
            (k) => body[k] !== x[k],
          );
          const { concurrencyStamp: _v, ...restBody } = body;
          void _v;
          Object.assign(x, restBody, { updatedByUserId: ME });
          if (material) Object.assign(x, { isVerified: false, isDefault: false });
        } else if (act === 'verify') {
          if (x.createdByUserId === ME || x.updatedByUserId === ME)
            return problem(
              409,
              'Conflict',
              'MakerCheckerViolation: the creator or last editor cannot verify.',
            );
          if (body.isVerified !== false && !String(body.evidenceReference ?? '').trim())
            return problem(400, 'Validation Error', 'Evidence is required.');
          Object.assign(x, {
            isVerified: body.isVerified !== false,
            isDefault: body.isVerified !== false && !!body.setAsDefault,
            verificationEvidenceRef: body.evidenceReference,
            verifiedAtUtc: '2027-01-10T09:00:00Z',
          });
        } else if (act === 'deactivate') {
          if (!String(body.reason ?? '').trim())
            return problem(400, 'Validation Error', 'Reason is required.');
          Object.assign(x, { isActive: false, isDefault: false });
        }
        bump(x);
        return json(route, 200, x);
      }
      // Bank reconciliation.
      const lines = T('bank-lines');
      const sessions = T('bank-sessions');
      const matches = T('bank-matches');
      const suggestions = T('bank-suggestions');
      if (rest === 'statements/import') {
        const ls = (body.lines as Record<string, unknown>[] | null) ?? [];
        const net = ls.reduce((s, l) => s + (l.direction === 'Credit' ? 1 : -1) * Number(l.amount), 0);
        if (
          Math.round((Number(body.openingBalance) + net) * 100) !==
          Math.round(Number(body.closingBalance) * 100)
        )
          return problem(400, 'Validation Error', 'Statement equation failed.');
        if (lines.some((l) => l.statementNumber === body.statementNumber))
          return problem(409, 'Conflict', 'DuplicateStatementImport');
        const created = ls.map((l, i) => ({
          ...l,
          id: `bl-${lines.length + i + 1}`,
          statementImportId: 'imp-1',
          statementNumber: body.statementNumber,
          companyBankAccountId: body.companyBankAccountId,
          rowNumber: i + 1,
          currencyCode: body.currencyCode,
          matchedAmount: 0,
          remainingAmount: l.amount,
          matchStatus: 'Unmatched',
        }));
        lines.push(...created);
        return json(route, 201, { import: { id: 'imp-1', rowCount: created.length }, lines: created });
      }
      if (rest === 'statement-lines') {
        const b = url.searchParams.get('companyBankAccountId');
        const m = url.searchParams.get('matchStatus');
        const items = lines.filter(
          (l) => (!b || l.companyBankAccountId === b) && (!m || l.matchStatus === m),
        );
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 50 });
      }
      // BE-058: the server now lists sessions (paged, filtered by bank account and status).
      if (rest === 'sessions' && method === 'GET') {
        const b = url.searchParams.get('companyBankAccountId');
        const st = url.searchParams.get('status');
        const items = sessions.filter(
          (s) => (!b || s.companyBankAccountId === b) && (!st || s.status === st),
        );
        return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 50 });
      }
      if (rest === 'sessions' && method === 'POST') {
        const s = {
          ...body,
          id: `bs-${sessions.length + 1}`,
          sessionNumber: `BR-${String(sessions.length + 1).padStart(4, '0')}`,
          status: 'Draft',
          ledgerOpeningBalance: body.statementOpeningBalance,
          ledgerClosingBalance: body.statementClosingBalance,
          matchedAmount: 0,
          outstandingDeposits: 0,
          outstandingCheques: 0,
          unexplainedDifference: 0,
          concurrencyStamp: 'bs-s1',
          createdByUserId: ME,
          createdAtUtc: '2027-01-10T08:00:00Z',
        };
        sessions.push(s);
        return json(route, 201, s);
      }
      const sm = rest.match(/^sessions\/([^/]+)(?:\/(.+))?$/);
      if (sm) {
        const [, sid, sub = ''] = sm;
        const s = sessions.find((x) => x.id === sid);
        if (!s) return problem(404, 'Not Found', 'Session not found.');
        if (method === 'GET')
          return json(route, 200, {
            session: s,
            unmatchedStatementLines: lines.filter(
              (l) => l.companyBankAccountId === s.companyBankAccountId && Number(l.remainingAmount) > 0,
            ),
            activeMatches: matches.filter((m) => m.sessionId === sid && !m.isReversed),
            suggestions: suggestions.filter((x) => x.sessionId === sid),
          });
        const openSession = ['Draft', 'InProgress', 'Review', 'Reopened'].includes(String(s.status));
        if (sub === 'suggestions') {
          const made = lines
            .filter((l) => l.companyBankAccountId === s.companyBankAccountId && l.matchStatus === 'Unmatched')
            .slice(0, 1)
            .map((l) => ({
              id: `sg-${suggestions.length + 1}`,
              sessionId: sid,
              bankStatementLineId: l.id,
              journalLineId: 'jl-1',
              suggestedAmount: l.remainingAmount,
              confidenceScore: 95,
              matchReason: 'Same amount, date within tolerance',
              status: 'Pending',
            }));
          suggestions.push(...made);
          return json(route, 200, made);
        }
        if (sub === 'matches') {
          if (!openSession) return problem(409, 'Conflict', 'Session is approved or closed.');
          const l = lines.find((x) => x.id === body.bankStatementLineId);
          if (!l) return problem(404, 'Not Found', 'Statement line not found.');
          if (Number(body.amountToMatch) > Number(l.remainingAmount))
            return problem(409, 'Conflict', 'OverMatch');
          const m = {
            id: `bm-${matches.length + 1}`,
            sessionId: sid,
            bankStatementLineId: l.id,
            journalId: 'j-1',
            journalLineId: body.journalLineId,
            matchType: 'Manual',
            matchedAmount: body.amountToMatch,
            effectiveDate: body.effectiveDate,
            evidenceRef: body.evidenceRef ?? null,
            reason: body.reason ?? null,
            isReversed: false,
          };
          matches.push(m);
          l.matchedAmount = Number(l.matchedAmount) + Number(body.amountToMatch);
          l.remainingAmount = Number(l.amount) - Number(l.matchedAmount);
          l.matchStatus = Number(l.remainingAmount) === 0 ? 'Matched' : 'PartiallyMatched';
          suggestions.forEach((x) => {
            if (x.bankStatementLineId === l.id) x.status = 'Accepted';
          });
          Object.assign(s, {
            status: 'InProgress',
            matchedAmount: Number(s.matchedAmount) + Number(body.amountToMatch),
          });
          bump(s);
          return json(route, 200, m);
        }
        const rm = sub.match(/^matches\/([^/]+)\/reverse$/);
        if (rm) {
          if (!String(body.reason ?? '').trim())
            return problem(400, 'Validation Error', 'Reason is required.');
          const m = matches.find((x) => x.id === rm[1]);
          if (!m) return problem(404, 'Not Found', 'Match not found.');
          m.isReversed = true;
          const l = lines.find((x) => x.id === m.bankStatementLineId);
          if (l) {
            l.matchedAmount = Number(l.matchedAmount) - Number(m.matchedAmount);
            l.remainingAmount = Number(l.amount) - Number(l.matchedAmount);
            l.matchStatus = Number(l.matchedAmount) === 0 ? 'Unmatched' : 'PartiallyMatched';
          }
          s.matchedAmount = Number(s.matchedAmount) - Number(m.matchedAmount);
          bump(s);
          return json(route, 200, m);
        }
        // BRS:599/629/665 call .Trim() on the stamp: a missing one is a 500 on the real server.
        if (body.concurrencyStamp == null)
          return problem(500, 'Internal Server Error', 'An unexpected error occurred.');
        if (body.concurrencyStamp !== s.concurrencyStamp) return stale();
        if (sub === 'approve') {
          if (s.createdByUserId === ME)
            return problem(409, 'Conflict', 'MakerChecker: the preparer cannot approve.');
          if (!openSession) return problem(409, 'Conflict', 'Invalid state.');
          s.status = 'Approved';
        } else if (sub === 'close') {
          if (s.status !== 'Approved') return problem(409, 'Conflict', 'Invalid state.');
          s.status = 'Closed';
        } else if (sub === 'reopen') {
          if (!String(body.reason ?? '').trim())
            return problem(400, 'Validation Error', 'Reason is required.');
          Object.assign(s, { status: 'Reopened', reopenReason: body.reason });
        }
        bump(s);
        return json(route, 200, s);
      }
      return problem(404, 'Not Found', 'Unknown bank reconciliation route.');
    }
    // FE-INT-05-B accounts read views: reports, receivables, payables, VAT (fixed sample answers).
    if (path.startsWith('/api/v1/accounts/') && method === 'GET') {
      const rp = path.slice('/api/v1/accounts/'.length);
      const fixed: Record<string, unknown> = {
        'reports/trial-balance/summary': {
          fromDate: url.searchParams.get('fromDate'),
          toDate: url.searchParams.get('toDate'),
          totalOpeningDebitAed: 0,
          totalOpeningCreditAed: 0,
          totalPeriodDebitAed: 500,
          totalPeriodCreditAed: 500,
          totalClosingDebitAed: 500,
          totalClosingCreditAed: 500,
          discrepancyAed: 0,
          isBalanced: true,
          rows: [
            {
              glAccountId: 'gl-1',
              accountCode: '1100',
              accountName: 'Bank — current account',
              classification: 'Asset',
              openingDebitAed: 0,
              openingCreditAed: 0,
              periodDebitAed: 500,
              periodCreditAed: 0,
              closingDebitAed: 500,
              closingCreditAed: 0,
            },
            {
              glAccountId: 'gl-2',
              accountCode: '2100',
              accountName: 'Trade payables',
              classification: 'Liability',
              openingDebitAed: 0,
              openingCreditAed: 0,
              periodDebitAed: 0,
              periodCreditAed: 500,
              closingDebitAed: 0,
              closingCreditAed: 500,
            },
          ],
        },
        'reports/profit-and-loss/summary': {
          revenueAed: 10000,
          directCostAed: 6000,
          grossProfitAed: 4000,
          operatingExpensesAed: 1500,
          otherIncomeAed: 0,
          otherExpensesAed: 0,
          realizedFxNetAed: 0,
          unrealizedFxNetAed: 0,
          netProfitAed: 2500,
          comparisonNetProfitAed: null,
          lines: [
            {
              glAccountId: 'gl-4',
              accountCode: '4100',
              accountName: 'Freight revenue',
              section: 'Revenue',
              amountAed: 10000,
            },
          ],
        },
        'reports/balance-sheet': {
          totalAssetsAed: 500,
          totalLiabilitiesAed: 500,
          equityExcludingCurrentEarningsAed: 0,
          currentYearEarningsAed: 0,
          totalEquityAed: 0,
          totalLiabilitiesAndEquityAed: 500,
          differenceAed: 0,
          isBalanced: true,
          lines: [
            {
              glAccountId: 'gl-1',
              accountCode: '1100',
              accountName: 'Bank — current account',
              classification: 'Asset',
              accountGroupName: 'Current assets',
              balanceAed: 500,
            },
          ],
        },
        'reports/control-reconciliation/comprehensive': {
          isFullyReconciled: false,
          items: [
            {
              controlName: 'Accounts Payable',
              accountRole: 'AP',
              controlGlBalanceAed: 500,
              subledgerBalanceAed: 450,
              differenceAed: 50,
              isReconciled: false,
              notes: null,
            },
          ],
        },
        'reports/vat-reconciliation': {
          outputVatGlAed: 500,
          outputVatFactsAed: 500,
          recoverableInputVatGlAed: 25,
          recoverableInputVatFactsAed: 25,
          reverseChargeOutputFactsAed: 0,
          reverseChargeInputFactsAed: 0,
          settledVatAed: 0,
          netVatPositionAed: 475,
          timingDifferenceAed: 0,
          unexplainedDifferenceAed: 0,
          isReconciled: true,
        },
        'reports/fx-reconciliation': {
          realizedFxGlNetAed: 0,
          unrealizedFxGlNetAed: 0,
          totalActiveRevaluationDeltaAed: 0,
          isReconciled: true,
        },
        'reports/cash-bank-funding': [],
        'ar/aging': [
          {
            customerId: 'cust-1',
            currencyCode: 'AED',
            totalOpenAmount: 1500,
            totalOpenAed: 1500,
            currentNotDueAed: 1000,
            days1To30Aed: 0,
            days31To60Aed: 0,
            days61To90Aed: 0,
            daysOver90Aed: 500,
          },
        ],
        'ar/open-items': [
          {
            id: 'ar-1',
            internalDocumentNumber: 'INV-0001',
            customerId: 'cust-1',
            invoiceDate: '2027-01-05',
            dueDate: '2027-02-04',
            currencyCode: 'AED',
            originalAmount: 1500,
            remainingAmount: 1500,
            remainingAedCarryingAmount: 1500,
            financialState: 'Open',
            disputeStatus: 'None',
          },
        ],
        'ar/customer-statement': {
          closingBalanceByCurrency: { AED: 1500 },
          totalClosingAedCarryingAmount: 1500,
          separateCustomerAdvanceBalanceAed: 0,
          customerCreditBalanceAed: 0,
          movements: [
            {
              accountingDate: '2027-01-05',
              documentType: 'SalesInvoice',
              internalDocumentNumber: 'INV-0001',
              currencyCode: 'AED',
              debitAmount: 1500,
              creditAmount: 0,
              runningBalance: 1500,
            },
          ],
          openItems: [],
        },
        'reports/ap-aging': {
          vendors: [
            {
              vendorId: 'ven-1',
              currencyCode: 'AED',
              current: 300,
              days1To30: 0,
              days31To60: 0,
              days61To90: 0,
              over90Days: 0,
              totalOutstanding: 300,
              availableAdvances: 0,
              availableCredits: 0,
            },
          ],
        },
        'ap-open-items': { items: [], totalCount: 0, page: 1, pageSize: 50 },
        'reports/vendor-statement': { currencies: [] },
        'reports/completed-uninvoiced': [],
        'vat/reporting-periods': [
          {
            id: 'vp-1',
            periodCode: 'VAT-2027Q1',
            jurisdictionCode: 'AE',
            startDate: '2027-01-01',
            endDate: '2027-03-31',
            dueDate: '2027-04-28',
            status: 'Open',
          },
        ],
        'vat/register': {
          items: [
            {
              taxFactId: 'tf-1',
              documentNumber: 'INV-0001',
              documentType: 'SalesInvoice',
              taxDirection: 'Output',
              taxClassification: 'StandardRated',
              taxRatePercent: 5,
              taxableAmountAed: 10000,
              taxAmountAed: 500,
              recoverableAmountAed: 0,
              nonrecoverableAmountAed: 0,
              dateOfSupply: '2027-01-05',
            },
          ],
          totalCount: 1,
          page: 1,
          pageSize: 100,
        },
      };
      const glst = rp.match(/^reports\/general-ledger\/([^/]+)\/statement$/);
      const exp = rp.match(/^ar\/credit-exposure\/([^/]+)$/);
      if (rp in fixed || glst || exp) {
        state.listQueries.push(`${rp}${url.search}`);
        if (glst)
          return json(route, 200, {
            accountCode: '1100',
            accountName: 'Bank — current account',
            normalBalance: 'Debit',
            openingBalanceAed: 0,
            periodDebitAed: 500,
            periodCreditAed: 0,
            closingBalanceAed: 500,
            totalLineCount: 1,
            lines: [
              {
                journalId: 'j-1',
                journalNumber: 'JV-0001',
                accountingDate: '2027-01-15',
                sourceEventType: 'PurchaseInvoice',
                debitAed: 500,
                creditAed: 0,
                runningBalanceAed: 500,
              },
            ],
          });
        if (exp)
          return json(route, 200, {
            approvedCreditLimit: 5000,
            creditLimitCurrency: 'AED',
            openReceivableAed: 1500,
            overdueReceivableAed: 500,
            disputedAmountAed: 0,
            unbilledEarnedAmountAed: 0,
            availableCustomerAdvanceAed: 0,
            customerCreditBalanceAed: 0,
            isOnCreditHold: false,
            activeHolds: [],
          });
        return json(route, 200, fixed[rp]);
      }
    }
    if (path === '/api/v1/accounts/journals/register' && method === 'GET') {
      state.listQueries.push(`journals${url.search}`);
      const items = state.masters['acc-journals'] ?? [];
      return json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 50 });
    }
    const jr = path.match(/^\/api\/v1\/accounts\/journals\/([^/]+)$/);
    if (jr && method === 'GET') {
      const j = (state.masters['acc-journals'] ?? []).find((r) => r.id === jr[1]);
      if (!j) return route.fulfill({ status: 404, headers: cors, body: '' });
      return json(route, 200, { journal: j, lines: j.lines ?? [] });
    }
    const gm = path.match(
      /^\/api\/v1\/master\/(branches|designations|employees|divisions|departments)(?:\/([^/]+))?(?:\/(deactivate|activate))?$/,
    );
    if (gm) {
      const [, res, id, action] = gm;
      const table = (state.masters[res] ??= []);
      if (method === 'GET' && !id) {
        state.listQueries.push(`${res}${url.search}`);
        if (res === 'branches') {
          const st = url.searchParams.get('status');
          const items = table.filter((r) => !st || r.status === st);
          return json(route, 200, { items, totalCount: items.length, pageNumber: 1, pageSize: 25 });
        }
        return json(route, 200, table);
      }
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      if (method === 'POST' && !id) {
        const created = {
          ...body,
          id: `${res}-${table.length + 1}`,
          companyId: 'c',
          status: 'Active',
          concurrencyStamp: 'new-1',
        };
        table.push(created);
        return json(route, 201, created);
      }
      const cur = table.find((r) => r.id === id);
      if (!cur) return json(route, 404, { title: 'NotFound', status: 404 });
      if (body.concurrencyStamp !== cur.concurrencyStamp)
        return json(route, 409, { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' });
      if (action) {
        cur.status = action === 'activate' ? 'Active' : 'Inactive';
        cur.concurrencyStamp = `${String(cur.concurrencyStamp)}+`;
        return json(route, 200, { id, status: cur.status });
      }
      const { concurrencyStamp: _s, ...rest } = body;
      void _s;
      Object.assign(cur, rest, { concurrencyStamp: `${String(cur.concurrencyStamp)}+` });
      return json(route, 200, cur);
    }
    if (path === '/api/v1/commercial/payment-terms')
      return json(route, 200, [{ id: 'pt-1', code: 'N30', name: '30 days', creditDays: 30, isActive: true }]);
    if (path === '/api/v1/master/customer-categories' && method === 'GET') {
      if (!user.permissions.includes('master.reference.view'))
        return json(route, 403, { title: 'Forbidden', status: 403 });
      state.listQueries.push(url.search);
      const f = url.searchParams.get('isActive');
      return json(
        route,
        200,
        f === null ? state.categories : state.categories.filter((c) => String(c.isActive) === f),
      );
    }
    const one = path.match(/^\/api\/v1\/master\/customer-categories\/([^/]+)$/);
    if (one && method === 'PUT') {
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      const cur = state.categories.find((c) => c.id === one[1]);
      if (!cur) return json(route, 404, { title: 'NotFound', status: 404 });
      if (state.updateConflict || body.concurrencyStamp !== cur.concurrencyStamp)
        return json(route, 409, {
          title: 'Conflict',
          status: 409,
          detail: 'CustomerCategory concurrency conflict.',
        });
      const rest = { ...body };
      delete rest.concurrencyStamp;
      delete rest.serviceClassification; // ignored by the server for customer categories
      Object.assign(cur, rest, { concurrencyStamp: `${String(cur.concurrencyStamp)}+` });
      return json(route, 200, cur);
    }
    const act = path.match(/^\/api\/v1\/master\/customer-categories\/([^/]+)\/activate$/);
    if (act && method === 'POST') {
      state.posts.push({ url: path, body: req.postDataJSON(), csrf });
      state.categories = state.categories.map((c) => (c.id === act[1] ? { ...c, isActive: true } : c));
      return json(route, 200, { id: act[1], status: 'Active' });
    }
    if (path === '/api/v1/master/customer-categories' && method === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>;
      state.posts.push({ url: path, body, csrf });
      const created = {
        id: '33333333-3333-3333-3333-333333333333',
        companyId: 'c',
        ...body,
        code: String(body.code).toUpperCase(),
        isActive: true,
        concurrencyStamp: 'stamp-3',
      };
      state.categories.push(created);
      return json(route, 201, created);
    }
    const deact = path.match(/^\/api\/v1\/master\/customer-categories\/([^/]+)\/deactivate$/);
    if (deact && method === 'POST') {
      state.posts.push({ url: path, body: req.postDataJSON(), csrf });
      if (state.deactivateConflict)
        return json(route, 409, {
          title: 'Conflict',
          status: 409,
          detail: 'CustomerCategory not found or concurrency conflict.',
        });
      state.categories = state.categories.map((c) => (c.id === deact[1] ? { ...c, isActive: false } : c));
      return json(route, 200, { id: deact[1], status: 'Inactive' });
    }
    // FE-INT-07-A: notifications (NotificationEndpoints.cs) and automation (AutomationEndpoints.cs).
    const na = state.notifAuto;
    if (na && (path.startsWith('/api/v1/notifications') || path.startsWith('/api/v1/automation'))) {
      const has = (p: string) => user.permissions.includes(p);
      const deny = (p: string) =>
        json(route, 403, { title: 'Forbidden', status: 403, detail: `Missing required permission '${p}'.` });
      const body = method === 'GET' ? null : ((req.postDataJSON() ?? null) as Record<string, unknown> | null);
      if (method !== 'GET') state.posts.push({ url: path, body, csrf });
      else na.queries.push(`${path}?${url.searchParams.toString()}`);
      const q = (k: string) => url.searchParams.get(k);
      const paged = (rows: Record<string, unknown>[]) => {
        const page = Number(q('page') ?? 1);
        const size = Number(q('pageSize') ?? 50);
        return rows.slice((page - 1) * size, page * size);
      };
      const N = '/api/v1/notifications';
      const A = '/api/v1/automation';
      const need = (p: string) => (has(p) ? null : deny(p));
      if (path === `${N}/unread-count`)
        return (
          need('notifications.view') ??
          json(route, 200, { unreadCount: na.notifications.filter((n) => !n.isRead).length })
        );
      if (path === N && method === 'GET')
        return (
          need('notifications.view') ??
          json(route, 200, paged(na.notifications.filter((n) => q('unreadOnly') !== 'true' || !n.isRead)))
        );
      const read = path.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);
      if (read) {
        if (!has('notifications.view')) return deny('notifications.view');
        const n = na.notifications.find((x) => x.id === read[1]);
        if (!n) return json(route, 404, { title: 'Not Found', status: 404 });
        Object.assign(n, { isRead: true, readAtUtc: '2026-12-10T08:00:00Z' });
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      if (path === `${N}/read-all`) {
        if (!has('notifications.view')) return deny('notifications.view');
        const unread = na.notifications.filter((n) => !n.isRead);
        unread.forEach((n) => Object.assign(n, { isRead: true }));
        return json(route, 200, { markedCount: unread.length });
      }
      if (path === `${N}/preferences`) {
        if (method === 'GET') return need('notifications.view') ?? json(route, 200, na.preferences);
        if (!has('notifications.manage')) return deny('notifications.manage');
        const b = body as { category: string; channel: string; isEnabled: boolean };
        if (['Security', 'MandatorySystem', 'LegalNotice'].includes(b.category) && !b.isEnabled)
          return json(route, 400, { title: 'Validation Error', status: 400, detail: 'MandatoryCategory' });
        let row = na.preferences.find((x) => x.category === b.category && x.channel === b.channel);
        if (!row) {
          row = { id: `pref-${na.preferences.length + 1}`, isMandatory: false, ...b };
          na.preferences.push(row);
        } else Object.assign(row, b);
        return json(route, 200, row);
      }
      if (path === `${N}/templates`) {
        if (method === 'GET')
          return (
            need('notifications.templates.view') ??
            json(
              route,
              200,
              na.templates.filter((t) => !q('category') || t.category === q('category')),
            )
          );
        if (!has('notifications.templates.manage')) return deny('notifications.templates.manage');
        const b = body as Record<string, unknown>;
        const prev = na.templates.filter((t) => t.templateCode === b.templateCode && t.isActive);
        prev.forEach((t) => (t.isActive = false));
        const t = {
          ...b,
          id: `tpl-${na.templates.length + 1}`,
          allowedVariablesJson: JSON.stringify(b.allowedVariables),
          versionNumber: prev.length ? Number(prev[0]!.versionNumber) + 1 : 1,
          isActive: true,
          createdAtUtc: '2026-12-10T08:00:00Z',
          updatedAtUtc: '2026-12-10T08:00:00Z',
        };
        na.templates.push(t);
        return json(route, 201, t);
      }
      if (path === `${N}/templates/preview`) {
        if (!has('notifications.templates.view')) return deny('notifications.templates.view');
        const b = body as { templateCode: string; variables: Record<string, string> };
        const t = na.templates.find((x) => x.templateCode === b.templateCode && x.isActive);
        if (!t) return json(route, 404, { title: 'Not Found', status: 404 });
        const fill = (s: unknown) =>
          String(s).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => b.variables[k] ?? '');
        return json(route, 200, {
          subject: fill(t.subjectTemplate),
          body: fill(t.bodyTemplate),
          versionNumber: t.versionNumber,
        });
      }
      if (path === `${N}/rules`) {
        if (method === 'GET') return need('notifications.templates.view') ?? json(route, 200, na.rules);
        if (!has('notifications.manage')) return deny('notifications.manage');
        const b = body as Record<string, unknown>;
        const cur = na.rules.find((r) => r.ruleCode === b.ruleCode);
        if (cur) Object.assign(cur, b);
        else na.rules.push({ id: `rule-${na.rules.length + 1}`, ...b, updatedAtUtc: '2026-12-10T08:00:00Z' });
        return json(route, 200, cur ?? na.rules.at(-1));
      }
      if (path === `${N}/deliveries`)
        return (
          need('notifications.deliveries.view') ??
          json(
            route,
            200,
            paged(na.deliveries.filter((d) => !q('status') || d.deliveryStatus === q('status'))),
          )
        );
      const rec = path.match(/^\/api\/v1\/notifications\/deliveries\/([^/]+)\/reconcile$/);
      if (rec) {
        if (!has('notifications.deliveries.reconcile')) return deny('notifications.deliveries.reconcile');
        const d = na.deliveries.find((x) => x.id === rec[1]);
        if (!d || d.deliveryStatus !== 'Ambiguous')
          return json(route, 409, { title: 'Conflict', status: 409 });
        Object.assign(d, { deliveryStatus: body!.resolvedStatus, reconciliationNotes: body!.notes ?? null });
        return json(route, 200, d);
      }
      // Automation
      if (path === `${A}/health`) return need('automation.health.view') ?? json(route, 200, na.health);
      if (path === `${A}/workers`) return need('automation.dashboard.view') ?? json(route, 200, na.workers);
      if (path === `${A}/jobs`) {
        if (method === 'GET') return need('automation.jobs.view') ?? json(route, 200, na.jobs);
        if (!has('automation.jobs.manage')) return deny('automation.jobs.manage');
        const j = {
          id: `job-${na.jobs.length + 1}`,
          isActive: true,
          updatedAtUtc: '2026-12-10T08:00:00Z',
          ...body,
        };
        na.jobs.push(j);
        return json(route, 200, j);
      }
      const run = path.match(/^\/api\/v1\/automation\/jobs\/([^/]+)\/run$/);
      if (run) {
        if (!has('automation.jobs.run')) return deny('automation.jobs.run');
        const j = na.jobs.find((x) => x.jobCode === decodeURIComponent(run[1]!));
        if (!j) return json(route, 404, { title: 'Not Found', status: 404 });
        const w = {
          id: `exe-${na.executions.length + 1}`,
          jobCode: j.jobCode,
          handlerKey: j.handlerKey,
          status: 'Queued',
          attemptCount: 0,
          maxAttempts: 5,
          executionIdentityType: 'UserInitiated',
          resultSummary: null,
          failureCategory: null,
          lastError: null,
          availableAtUtc: '2026-12-10T08:00:00Z',
          createdAtUtc: '2026-12-10T08:00:00Z',
          startedAtUtc: null,
          completedAtUtc: null,
        };
        na.executions.unshift(w);
        return json(route, 202, w);
      }
      if (path === `${A}/schedules`) {
        if (method === 'GET') return need('automation.schedules.view') ?? json(route, 200, na.schedules);
        if (!has('automation.schedules.manage')) return deny('automation.schedules.manage');
        const sch = {
          id: `sch-${na.schedules.length + 1}`,
          ...body,
          status: 'Active',
          nextExecutionUtc: '2026-12-11T02:00:00Z',
          lastExecutedAtUtc: null,
        };
        na.schedules.push(sch);
        return json(route, 201, sch);
      }
      const ps = path.match(/^\/api\/v1\/automation\/schedules\/([^/]+)\/(pause|resume)$/);
      if (ps) {
        if (!has('automation.schedules.manage')) return deny('automation.schedules.manage');
        const sch = na.schedules.find((x) => x.id === ps[1]);
        if (!sch) return json(route, 404, { title: 'Not Found', status: 404 });
        sch.status = ps[2] === 'pause' ? 'Paused' : 'Active';
        return json(route, 200, sch);
      }
      if (path === `${A}/misfires`)
        return (
          need('automation.schedules.view') ??
          json(
            route,
            200,
            na.misfires.filter((m) => !q('status') || m.status === q('status')),
          )
        );
      const mf = path.match(/^\/api\/v1\/automation\/misfires\/([^/]+)\/resolve$/);
      if (mf) {
        if (!has('automation.schedules.resolve_misfire')) return deny('automation.schedules.resolve_misfire');
        const m = na.misfires.find((x) => x.id === mf[1]);
        if (!m) return json(route, 404, { title: 'Not Found', status: 404 });
        Object.assign(m, {
          status: body!.action === 'RunOnce' ? 'RunOnceApproved' : 'SkippedByOperator',
          resolvedAtUtc: '2026-12-10T08:00:00Z',
          resolutionNotes: body!.resolutionNotes ?? null,
        });
        return json(route, 200, m);
      }
      if (path === `${A}/executions`)
        return (
          need('automation.executions.view') ??
          json(
            route,
            200,
            paged(
              na.executions.filter(
                (e) =>
                  (!q('status') || e.status === q('status')) && (!q('jobCode') || e.jobCode === q('jobCode')),
              ),
            ),
          )
        );
      const ex = path.match(/^\/api\/v1\/automation\/executions\/([^/]+)\/(attempts|retry|cancel)$/);
      if (ex) {
        const e = na.executions.find((x) => x.id === ex[1]);
        if (ex[2] === 'attempts')
          return (
            need('automation.executions.view') ??
            json(
              route,
              200,
              na.attempts.filter((a) => a.workItemId === ex[1]),
            )
          );
        if (!e) return json(route, 404, { title: 'Not Found', status: 404 });
        if (ex[2] === 'retry') {
          if (!has('automation.executions.retry')) return deny('automation.executions.retry');
          e.status = 'Queued';
        } else {
          if (!has('automation.executions.cancel')) return deny('automation.executions.cancel');
          e.status = e.status === 'Running' ? 'CancelRequested' : 'Cancelled';
        }
        return json(route, 200, e);
      }
      if (path === `${A}/dead-letters`)
        return (
          need('automation.dead_letters.view') ??
          json(route, 200, paged(na.deadLetters.filter((d) => !q('status') || d.status === q('status'))))
        );
      const dl = path.match(/^\/api\/v1\/automation\/dead-letters\/([^/]+)\/retry$/);
      if (dl) {
        if (!has('automation.executions.retry')) return deny('automation.executions.retry');
        const d = na.deadLetters.find((x) => x.id === dl[1]);
        if (!d) return json(route, 404, { title: 'Not Found', status: 404 });
        Object.assign(d, { status: 'Retried', resolutionNotes: body?.resolutionNotes ?? null });
        return json(route, 200, { id: 'exe-requeued', status: 'Queued' });
      }
      return json(route, 404, { title: 'NotFound', status: 404 });
    }
    return json(route, 404, { title: 'NotFound', status: 404 });
  });
  return state;
}

export async function signInReal(page: Page, password = 'correct-password') {
  await page.goto('/login');
  await page.getByLabel('Email or user ID').fill('tester');
  await page.getByLabel('Password', { exact: true }).fill(password);
  // Wait for the login answer, so a following page.goto cannot cut the sign-in short.
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/identity/auth/login')),
    page.getByRole('button', { name: 'Sign in' }).click(),
  ]);
}

/**
 * Choose a value in a choice field, whether it renders as a native <select> (short fixed lists)
 * or as the type-ahead combobox (lookups and long lists). `value` is the option value (an id);
 * `{ label }` picks by visible text.
 */
export async function pick(field: Locator, value: string | { label: string }) {
  const tag = await field.evaluate((el: { nodeName: string }) => el.nodeName);
  if (tag === 'SELECT') {
    await field.selectOption(value);
    return;
  }
  await field.click();
  const list = field.page().getByRole('listbox');
  const option =
    typeof value === 'string'
      ? list.locator(`[role="option"][data-value="${value}"]`)
      : list.getByRole('option', { name: value.label });
  await option.first().click();
}
