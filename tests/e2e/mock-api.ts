import type { Page, Request, Route } from '@playwright/test';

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

export interface MockState {
  authenticated: boolean;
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
}

// Simulates a backend whose Cors:AllowedOrigins lists the test origin exactly (credentials allowed).
const ORIGIN = 'http://localhost:4173';
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  Vary: 'Origin',
};
const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });

export async function mockApi(page: Page, user: MockUser, init: Partial<MockState> = {}): Promise<MockState> {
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
        environment: 'Test',
        timestampUtc: '2026-12-05T00:00:00Z',
      });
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
    if (!state.authenticated) return route.fulfill({ status: 401, headers: cors, body: '' });
    if (path === '/api/v1/identity/auth/me') return json(route, 200, me());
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
    return json(route, 404, { title: 'NotFound', status: 404 });
  });
  return state;
}

export async function signInReal(page: Page, password = 'correct-password') {
  await page.goto('/login');
  await page.getByLabel('Email or user ID').fill('tester');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
