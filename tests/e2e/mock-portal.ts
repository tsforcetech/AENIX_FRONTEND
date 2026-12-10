import type { Request, Route } from '@playwright/test';

/**
 * Test harness only (FE-INT-07-E): simulates /api/v1/portal (PortalEndpoints.cs) for the portal
 * specs. Isolation follows the source: external users never reach /portal/admin
 * (ExternalUserIsolationMiddleware), a customer membership never reaches /portal/vendor/* and vice
 * versa (IPortalAuthorizationService), and party headers are honoured only for the caller's own
 * memberships. Never used by the app.
 */
type Rec = Record<string, unknown>;

export interface PortalMockState {
  /** Party memberships of the signed-in portal user; the first one is primary. Empty for staff. */
  memberships: Rec[];
  /** Permissions of the active membership as /portal/me reports them. */
  permissions: string[];
  /** Paths (regex source) that answer 403 even though the role would allow them. */
  forbidden: string[];
  /** Party header pairs seen on each portal request ("type:id" or "-"). */
  partyHeadersSeen: string[];
  /** Data per party ("Customer:<id>"), keyed by list path below /api/v1/portal; seeded on first use. */
  tables: Record<string, Record<string, Rec[]>>;
  /** Single objects keyed by path below /api/v1/portal (dashboards, statements). */
  objects: Record<string, Rec>;
}

const NOW = '2026-12-09T10:00:00Z';
const CU = 'c0000000-0000-4000-8000-000000000001';
const CU2 = 'c0000000-0000-4000-8000-000000000002';
const VE = 'f0000000-0000-4000-8000-000000000001';
const membership = (partyType: string, partyId: string, partyName: string, isPrimary: boolean): Rec => ({
  id: `m-${partyId.slice(-2)}`,
  userId: '9a1b2c3d-0000-0000-0000-000000000001',
  userEmail: 'tester@example.com',
  userFullName: 'Test User',
  companyId: 'c',
  partyType,
  partyId,
  partyCode: partyName.slice(0, 4).toUpperCase(),
  partyName,
  roleId: 'r-portal',
  roleName: `${partyType} portal user`,
  isActive: true,
  isPrimary,
  effectiveFromUtc: '2026-12-01T00:00:00Z',
  effectiveToUtc: null,
  createdAtUtc: '2026-12-01T00:00:00Z',
  revokedAtUtc: null,
  revokeReason: null,
});

export const CUSTOMER_MEMBERSHIPS = [
  membership('Customer', CU, 'Acme Trading', true),
  membership('Customer', CU2, 'Bravo Foods', false),
];
export const VENDOR_MEMBERSHIPS = [membership('Vendor', VE, 'Swift Haulage', true)];

export const CUSTOMER_PORTAL_PERMISSIONS = [
  'portal.customer.dashboard.view',
  'portal.customer.enquiry.view',
  'portal.customer.enquiry.create',
  'portal.customer.quotation.view',
  'portal.customer.quotation.respond',
  'portal.customer.contract.view',
  'portal.customer.project.view',
  'portal.customer.service_order.view',
  'portal.customer.job.view',
  'portal.customer.warehouse.view',
  'portal.customer.warehouse.request',
  'portal.customer.invoice.view',
  'portal.customer.statement.view',
  'portal.customer.exception.submit',
  'portal.documents.view',
  'portal.documents.upload',
  'portal.documents.download',
  'portal.collaboration.view',
  'portal.collaboration.post',
  'portal.notifications.view',
];
export const VENDOR_PORTAL_PERMISSIONS = [
  'portal.vendor.dashboard.view',
  'portal.vendor.po.view',
  'portal.vendor.po.acknowledge',
  'portal.vendor.job.view',
  'portal.vendor.completion.submit',
  'portal.vendor.warehouse.view',
  'portal.vendor.grn.upload',
  'portal.vendor.pod.upload',
  'portal.vendor.invoice.submit',
  'portal.vendor.payment.view',
  'portal.vendor.statement.view',
  'portal.vendor.exception.submit',
  'portal.documents.view',
  'portal.documents.upload',
  'portal.documents.download',
  'portal.collaboration.view',
  'portal.collaboration.post',
  'portal.notifications.view',
];

/** Data per customer party, so a party switch visibly changes what the pages show. */
function customerTables(partyId: string): Record<string, Rec[]> {
  const b = partyId === CU2;
  return {
    'customer/enquiries': [
      {
        id: 'e0000000-0000-4000-8000-000000000001',
        enquiryNumber: b ? 'ENQ-BRAVO-1' : 'ENQ-0001',
        status: 'New',
        subject: 'Cold storage for December',
        description: null,
        requestedServiceDate: '2026-12-20',
        serviceLocation: 'Jebel Ali',
        createdAtUtc: NOW,
      },
    ],
    'customer/quotations': [
      {
        id: 'a0000000-0000-4000-8000-000000000001',
        quotationNumber: b ? 'QT-BRAVO-9' : 'QT-0001',
        currentRevisionNumber: 2,
        status: 'Sent',
        currencyCode: 'AED',
        netAmount: '1000.00',
        taxAmount: '50.00',
        grossAmount: '1050.00',
        validUntilDate: '2026-12-31',
        customerTerms: 'Payment within 30 days.',
        createdAtUtc: NOW,
        lines: [
          {
            id: 'ql-1',
            lineNumber: 1,
            description: 'FCL import clearance',
            quantity: '2',
            uomCode: 'CNTR',
            unitSellingPrice: '500.00',
            lineNetAmount: '1000.00',
            lineTaxAmount: '50.00',
            lineGrossAmount: '1050.00',
          },
        ],
      },
    ],
    'customer/contracts': [],
    'customer/projects': [],
    'customer/service-orders': [],
    'customer/jobs': [
      {
        id: 'b0000000-0000-4000-8000-000000000001',
        jobNumber: 'JOB-0001',
        salesOrderId: null,
        customerSafeStatus: 'InProgress',
        scheduledDate: '2026-12-10',
        completedDate: null,
        serviceSummary: 'FCL import',
        createdAtUtc: NOW,
      },
    ],
    'customer/warehouse/stock': [
      {
        warehouseId: 'd0000000-0000-4000-8000-000000000001',
        warehouseName: 'Jebel Ali DC',
        skuCode: 'SKU-1',
        description: 'Frozen peas 1 kg',
        uomCode: 'CTN',
        lotNumber: 'L-77',
        physicalQuantity: '120',
        reservedQuantity: '20',
        heldQuantity: '0',
        availableQuantity: '100',
      },
    ],
    'customer/invoices': [
      {
        id: '10000000-0000-4000-8000-000000000001',
        invoiceNumber: 'INV-0001',
        documentType: 'SalesInvoice',
        invoiceDate: '2026-12-01',
        dueDate: '2026-12-31',
        currencyCode: 'AED',
        netAmount: '1000.00',
        taxAmount: '50.00',
        grossAmount: '1050.00',
        remainingAmount: '1050.00',
        remainingAedCarryingAmount: '1050.00',
        financialState: 'Open',
      },
    ],
    'customer/receipts': [],
  };
}

function vendorTables(): Record<string, Rec[]> {
  return {
    'vendor/purchase-orders': [
      {
        id: '20000000-0000-4000-8000-000000000001',
        poNumber: 'PO-0001',
        versionNumber: 3,
        status: 'Issued',
        orderDate: '2026-12-02',
        expectedDeliveryDate: '2026-12-15',
        currencyCode: 'AED',
        netAmount: '800.00',
        taxAmount: '40.00',
        grossAmount: '840.00',
        vendorTerms: 'Deliver to gate 4.',
        lines: [
          {
            id: 'pl-1',
            lineNumber: 1,
            description: 'Trucking Dubai to Abu Dhabi',
            quantity: '2',
            uomCode: 'TRIP',
            unitCost: '400.00',
            lineNetAmount: '800.00',
          },
        ],
      },
    ],
    'vendor/jobs': [
      {
        id: '30000000-0000-4000-8000-000000000001',
        jobNumber: 'JOB-0042',
        purchaseOrderId: '20000000-0000-4000-8000-000000000001',
        vendorSafeStatus: 'Assigned',
        scheduledDate: '2026-12-11',
        serviceScopeSummary: 'Trucking',
      },
    ],
    'vendor/warehouse/release-orders': [
      {
        id: '40000000-0000-4000-8000-000000000001',
        releaseNumber: 'REL-0007',
        warehouseName: 'Jebel Ali DC',
        status: 'ReadyForDispatch',
        expectedDispatchDate: '2026-12-12',
      },
    ],
    'vendor/payments': [],
  };
}

function sharedTables(kind: 'Customer' | 'Vendor', partyId: string): Record<string, Rec[]> {
  return {
    documents: [
      {
        id: '50000000-0000-4000-8000-000000000001',
        sourceEntityType: kind === 'Customer' ? 'Job' : 'PurchaseOrder',
        sourceEntityId:
          kind === 'Customer'
            ? 'b0000000-0000-4000-8000-000000000001'
            : '20000000-0000-4000-8000-000000000001',
        documentId: 'doc-1',
        documentVersion: 1,
        partyType: kind,
        partyId,
        audience: 'Party',
        title: 'Delivery note',
        category: 'Delivery',
        fileName: 'delivery-note.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
        sharingState: 'Shared',
        sharedAtUtc: NOW,
        expiresAtUtc: null,
        downloadCount: 0,
      },
    ],
    'collaboration/threads': [
      {
        id: '60000000-0000-4000-8000-000000000001',
        resourceType: kind === 'Customer' ? 'Job' : 'PurchaseOrder',
        resourceId: 'x',
        partyType: kind,
        partyId,
        subject: 'Delivery window',
        status: 'Open',
        createdAtUtc: NOW,
        updatedAtUtc: NOW,
      },
    ],
    notifications: [
      {
        id: '70000000-0000-4000-8000-000000000001',
        partyType: kind,
        partyId,
        eventType: 'DocumentShared',
        resourceType: 'Job',
        resourceId: 'x',
        title: 'A document was shared with you',
        summary: 'Delivery note is ready to download.',
        isRead: false,
        readAtUtc: null,
        createdAtUtc: NOW,
      },
    ],
  };
}

function adminTables(): Record<string, Rec[]> {
  return {
    'admin/invitations': [
      {
        id: '80000000-0000-4000-8000-000000000001',
        companyId: 'c',
        partyType: 'Customer',
        partyId: CU,
        invitedEmail: 'buyer@acme.example',
        invitedName: 'Ali Buyer',
        userCategory: 'CustomerPortal',
        roleId: 'r-portal',
        status: 'Pending',
        expiresAtUtc: '2026-12-16T10:00:00Z',
        targetUserId: null,
        acceptedAtUtc: null,
        resentCount: 0,
        lastSentAtUtc: NOW,
        deliveryOutcome: 'Delivered',
        createdAtUtc: NOW,
      },
    ],
    'admin/memberships': CUSTOMER_MEMBERSHIPS.slice(0, 1),
    'admin/submissions': [
      {
        id: '90000000-0000-4000-8000-000000000001',
        companyId: 'c',
        partyType: 'Customer',
        partyId: CU,
        submissionType: 'ExceptionClaim',
        sourceEntityType: 'Job',
        sourceEntityId: 'b0000000-0000-4000-8000-000000000001',
        sourceVersion: null,
        status: 'PendingReview',
        payloadJson: '{"category":"Damage","description":"<img src=x onerror=alert(1)> two cartons crushed"}',
        submittedByUserId: 'u-ext',
        submittedAtUtc: NOW,
        assignedReviewerUserId: null,
        reviewedByUserId: null,
        reviewedAtUtc: null,
        reviewNotes: null,
        clarificationPrompt: null,
        rejectionReason: null,
        processingError: null,
        processingAttemptCount: 0,
      },
    ],
  };
}

/** Default portal state for a persona; specs override any part. */
export function portalState(
  persona: 'customer' | 'vendor' | 'staff',
  over: Partial<PortalMockState> = {},
): PortalMockState {
  const memberships =
    persona === 'customer' ? CUSTOMER_MEMBERSHIPS : persona === 'vendor' ? VENDOR_MEMBERSHIPS : [];
  return {
    memberships,
    permissions:
      persona === 'customer'
        ? CUSTOMER_PORTAL_PERMISSIONS
        : persona === 'vendor'
          ? VENDOR_PORTAL_PERMISSIONS
          : ['portal.documents.view'],
    forbidden: [],
    partyHeadersSeen: [],
    tables: {},
    objects: {},
    ...over,
  };
}

interface Ctx {
  route: Route;
  req: Request;
  path: string;
  url: URL;
  method: string;
  csrf: string | null;
  authenticated: boolean;
  userCategory: string;
  posts: { url: string; body: unknown; csrf: string | null }[];
  json: (route: Route, status: number, body: unknown) => Promise<void>;
  cors: Record<string, string>;
}

/** Handles /api/v1/portal/* when the spec seeded `portal`; returns undefined for other paths. */
export function handlePortal(p: PortalMockState, c: Ctx): Promise<void> | undefined {
  const { route, req, path, url, method, json, cors } = c;
  if (!path.startsWith('/api/v1/portal/')) return undefined;
  const sub = path.slice('/api/v1/portal/'.length);
  const body = method === 'GET' ? null : ((req.postDataJSON() ?? null) as Rec | null);
  const forbid = () => json(route, 403, { title: 'Forbidden', status: 403, detail: 'Access denied.' });

  // Anonymous: invitation acceptance (AllowAnonymous in the source).
  if (sub === 'invitations/accept' && method === 'POST') {
    c.posts.push({ url: path, body, csrf: c.csrf });
    if (body?.token !== 'INVITE-OK')
      return json(route, 409, { title: 'Conflict', status: 409, detail: 'Invitation is not pending.' });
    return json(route, 200, {
      userId: 'u-new',
      membershipId: 'm-new',
      partyType: 'Customer',
      partyId: CU,
      message: 'Invitation accepted.',
    });
  }
  if (!c.authenticated) return route.fulfill({ status: 401, headers: cors, body: '' });

  const h = req.headers();
  const hType = h['x-portal-party-type'];
  const hId = h['x-portal-party-id'];
  p.partyHeadersSeen.push(hType || hId ? `${hType}:${hId}` : '-');
  const external = c.userCategory === 'CustomerPortal' || c.userCategory === 'VendorPortal';

  if (sub.startsWith('admin/') && external) return forbid();
  if (p.forbidden.some((f) => new RegExp(f).test(sub))) return forbid();

  // Active membership: the explicitly requested one if the caller holds it, else the primary one.
  let active: Rec | undefined = p.memberships.find((m) => m.isPrimary) ?? p.memberships[0];
  if (hType || hId) {
    active = p.memberships.find((m) => m.partyType === hType && m.partyId === hId);
    if (!active) return forbid();
  }

  if (sub === 'me')
    return json(route, 200, {
      userId: '9a1b2c3d-0000-0000-0000-000000000001',
      email: 'tester@example.com',
      fullName: 'Test User',
      userCategory: c.userCategory,
      isExternal: external,
      activeMembership: active ?? null,
      memberships: p.memberships,
      permissions: p.permissions,
    });

  const kind = active?.partyType as 'Customer' | 'Vendor' | undefined;
  if (sub.startsWith('customer/') && kind !== 'Customer') return forbid();
  if (sub.startsWith('vendor/') && kind !== 'Vendor') return forbid();
  const partyId = String(active?.partyId ?? '');
  const tableKey = `${kind ?? 'staff'}:${partyId}`;
  const store = (p.tables[tableKey] ??= {
    ...(kind === 'Customer' ? customerTables(partyId) : kind === 'Vendor' ? vendorTables() : adminTables()),
    ...(kind ? sharedTables(kind, partyId) : { documents: sharedTables('Customer', CU).documents }),
  });
  const table = (k: string) => (store[k] ??= []);
  const paged = (items: Rec[]) =>
    json(route, 200, { items, totalCount: items.length, page: 1, pageSize: 25 });
  if (method !== 'GET') c.posts.push({ url: path, body, csrf: c.csrf });

  // Objects (dashboards, statements).
  if (method === 'GET' && p.objects[sub]) return json(route, 200, p.objects[sub]);
  if (sub === 'customer/dashboard')
    return json(route, 200, {
      customerId: partyId,
      customerName: String(active?.partyName),
      activeQuotationsCount: 1,
      pendingCustomerActionsCount: 1,
      activeContractsCount: 0,
      activeProjectsCount: 0,
      serviceOrdersCount: 0,
      jobsInProgressCount: 1,
      completedJobsCount: 4,
      openExceptionsCount: 0,
      totalPhysicalStockUnits: '120',
      totalAvailableStockUnits: '100',
      outstandingInvoicesCount: 1,
      outstandingBalanceAed: '1050.00',
      unreadNotificationsCount: 1,
    });
  if (sub === 'vendor/dashboard')
    return json(route, 200, {
      vendorId: partyId,
      vendorName: String(active?.partyName),
      pendingPurchaseOrdersCount: 1,
      activeAssignmentsCount: 1,
      completedJobsCount: 3,
      submittedInvoicesCount: 0,
      openExceptionsCount: 0,
      outstandingPayableAed: '0.00',
      unreadNotificationsCount: 1,
    });
  if (/^(customer|vendor)\/statements$/.test(sub))
    return json(route, 200, {
      fromDate: url.searchParams.get('fromDate') ?? '2026-11-01',
      toDate: url.searchParams.get('toDate') ?? '2026-12-09',
      currencyCode: 'AED',
      openingBalance: '0.00',
      closingBalance: '1050.00',
      lines: [
        {
          accountingDate: '2026-12-01',
          documentType: 'SalesInvoice',
          documentNumber: 'INV-0001',
          currencyCode: 'AED',
          debitAmount: '1050.00',
          creditAmount: '0.00',
          runningBalance: '1050.00',
        },
      ],
    });

  // Downloads (blobs with their real content type).
  if (sub === 'customer/warehouse/stock/export')
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'Content-Disposition': 'attachment; filename="stock.csv"' },
      contentType: 'text/csv',
      body: 'Warehouse,SKU,Available\nJebel Ali DC,SKU-1,100\n',
    });
  const dl = sub.match(/^documents\/([^/]+)\/download$/);
  if (dl) {
    const doc = table('documents').find((d) => d.id === dl[1]);
    if (!doc) return json(route, 404, { title: 'NotFound', status: 404 });
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'Content-Disposition': 'attachment; filename="../../evil name?.pdf"' },
      contentType: 'application/pdf',
      body: '%PDF-1.4 test',
    });
  }

  // Details.
  const detail = sub.match(
    /^(customer\/quotations|vendor\/purchase-orders|collaboration\/threads|admin\/submissions)\/([^/]+)$/,
  );
  if (detail && method === 'GET') {
    const row = table(detail[1]).find((r) => r.id === detail[2]);
    if (!row) return json(route, 404, { title: 'NotFound', status: 404 });
    if (detail[1] === 'collaboration/threads')
      return json(route, 200, { thread: row, messages: table(`messages:${row.id}`) });
    return json(route, 200, row);
  }

  // Lists.
  if (method === 'GET' && store[sub]) {
    let items = store[sub];
    if (sub === 'notifications' && url.searchParams.get('unreadOnly') === 'true')
      items = items.filter((n) => !n.isRead);
    const st = url.searchParams.get('status');
    if (st && sub.startsWith('admin/')) items = items.filter((r) => r.status === st);
    return paged(items);
  }
  if (method === 'GET') return paged([]);

  // Writes.
  const submission = (submissionType: string, extra: Rec = {}) =>
    json(route, 200, {
      id: 'sub-new',
      partyType: kind,
      partyId,
      submissionType,
      sourceEntityType: extra.sourceEntityType ?? null,
      sourceEntityId: extra.sourceEntityId ?? null,
      sourceVersion: 1,
      status: 'PendingReview',
      submittedAtUtc: NOW,
    });
  if (sub === 'customer/enquiries') {
    const row = {
      id: 'e0000000-0000-4000-8000-000000000099',
      enquiryNumber: 'ENQ-0099',
      status: 'New',
      subject: body?.subject ?? null,
      description: body?.description ?? null,
      requestedServiceDate: body?.requestedServiceDate ?? null,
      serviceLocation: body?.serviceLocation ?? null,
      createdAtUtc: NOW,
    };
    table('customer/enquiries').unshift(row);
    return json(route, 201, row);
  }
  const respond = sub.match(/^customer\/quotations\/([^/]+)\/respond$/);
  if (respond) {
    const q = table('customer/quotations').find((r) => r.id === respond[1]);
    if (q) q.status = body?.action === 'Accept' ? 'Accepted' : 'Rejected';
    return submission('QuotationResponse', { sourceEntityType: 'Quotation', sourceEntityId: respond[1] });
  }
  const ack = sub.match(/^vendor\/purchase-orders\/([^/]+)\/acknowledge$/);
  if (ack) {
    const po = table('vendor/purchase-orders').find((r) => r.id === ack[1]);
    if (po) po.status = body?.action === 'Accept' ? 'Acknowledged' : 'AcknowledgementPending';
    return submission('PurchaseOrderAcknowledgement');
  }
  if (sub === 'documents/upload') {
    const n = table('documents').length + 1;
    const row = {
      id: `5a000000-0000-4000-8000-00000000000${n}`,
      sourceEntityType: body?.sourceEntityType,
      sourceEntityId: body?.sourceEntityId,
      documentId: `doc-${n}`,
      documentVersion: 1,
      partyType: kind,
      partyId,
      audience: 'Party',
      title: body?.title,
      category: body?.category,
      fileName: body?.fileName,
      contentType: body?.contentType,
      sizeBytes: 10,
      sharingState: 'Shared',
      sharedAtUtc: NOW,
      expiresAtUtc: null,
      downloadCount: 0,
    };
    table('documents').unshift(row);
    return json(route, 201, row);
  }
  if (sub === 'collaboration/threads') {
    const row = {
      id: '60000000-0000-4000-8000-000000000099',
      resourceType: body?.resourceType,
      resourceId: body?.resourceId,
      partyType: kind,
      partyId,
      subject: body?.subject,
      status: 'Open',
      createdAtUtc: NOW,
      updatedAtUtc: NOW,
    };
    table('collaboration/threads').unshift(row);
    table(`messages:${row.id}`).push({
      id: 'msg-1',
      threadId: row.id,
      senderUserId: 'u',
      senderType: 'External',
      visibility: 'PartyVisible',
      body: body?.initialMessage,
      attachmentDocumentId: null,
      isReadByParty: true,
      isReadByInternal: false,
      createdAtUtc: NOW,
    });
    return json(route, 201, row);
  }
  const msg = sub.match(/^collaboration\/threads\/([^/]+)\/messages$/);
  if (msg) {
    const m = {
      id: `msg-${table(`messages:${msg[1]}`).length + 2}`,
      threadId: msg[1],
      senderUserId: 'u',
      senderType: 'External',
      visibility: 'PartyVisible',
      body: body?.body,
      attachmentDocumentId: null,
      isReadByParty: true,
      isReadByInternal: false,
      createdAtUtc: NOW,
    };
    table(`messages:${msg[1]}`).push(m);
    return json(route, 201, m);
  }
  const read = sub.match(/^notifications\/([^/]+)\/read$/);
  if (read) {
    const n = table('notifications').find((r) => r.id === read[1]);
    if (n) Object.assign(n, { isRead: true, readAtUtc: NOW });
    return route.fulfill({ status: 204, headers: cors, body: '' });
  }
  const inv = sub.match(/^admin\/invitations\/([^/]+)\/(resend|cancel)$/);
  if (inv) {
    const i = table('admin/invitations').find((r) => r.id === inv[1]);
    if (!i) return json(route, 404, { title: 'NotFound', status: 404 });
    if (inv[2] === 'cancel') i.status = 'Cancelled';
    else i.resentCount = Number(i.resentCount) + 1;
    return json(route, 200, i);
  }
  if (sub === 'admin/invitations') {
    const row = {
      ...table('admin/invitations')[0],
      id: '80000000-0000-4000-8000-000000000099',
      partyType: body?.partyType,
      partyId: body?.partyId,
      invitedEmail: body?.invitedEmail,
      invitedName: body?.invitedName,
      roleId: body?.roleId,
      status: 'Pending',
      resentCount: 0,
    };
    table('admin/invitations').unshift(row);
    return json(route, 201, row);
  }
  const rv = sub.match(/^admin\/submissions\/([^/]+)\/(review|assign|process)$/);
  if (rv) {
    const s = table('admin/submissions').find((r) => r.id === rv[1]);
    if (!s) return json(route, 404, { title: 'NotFound', status: 404 });
    if (rv[2] === 'review')
      s.status =
        body?.action === 'ApproveForProcessing'
          ? 'ApprovedForProcessing'
          : body?.action === 'Reject'
            ? 'Rejected'
            : body?.action === 'Cancel'
              ? 'Cancelled'
              : 'ClarificationRequested';
    if (rv[2] === 'assign') s.assignedReviewerUserId = body?.reviewerUserId;
    if (rv[2] === 'process') s.status = 'Processed';
    return json(route, 200, s);
  }
  const revoke = sub.match(/^admin\/memberships\/([^/]+)\/revoke$/);
  if (revoke) {
    const m = table('admin/memberships').find((r) => r.id === revoke[1]);
    if (m) Object.assign(m, { isActive: false, revokedAtUtc: NOW, revokeReason: body?.reason });
    return json(route, 200, m ?? {});
  }
  // Every other portal write: a pending submission (exceptions, evidence, POD, work status...).
  return submission(sub.split('/').slice(-1)[0] ?? 'Submission');
}
