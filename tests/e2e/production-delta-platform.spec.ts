import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import type { PlatformMock } from './mocks/platform';

/** DELTA-1221 platform / workbench: BE-008, 010, 039, 052, 053, 071, 086, 087, 088 (production build). */
const staff = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions,
});
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

const inv = (n: string, extra = {}) => ({
  invoiceDocumentId: `inv-${n}`,
  invoiceNumber: `SI-${n}`,
  invoiceType: 'SalesInvoice',
  invoiceStatus: 'Draft',
  allocatedAmount: 500,
  currencyCode: 'AED',
  ...extra,
});
const session = (id: string, n: string) => ({
  id,
  preparationNumber: n,
  direction: 'CustomerCharge',
  customerId: 'cu-1',
  vendorId: null,
  currencyCode: 'AED',
  requestedBillingDate: '2026-12-20',
  operationalSubtotal: 500,
  taxReadinessStatus: 'PendingFin001',
  groupingDimension: 'Customer',
  status: 'Reserved',
  createdAtUtc: '2026-12-20T05:00:00Z',
  concurrencyStamp: 's1',
});

function seed(state: MockState): PlatformMock {
  const p: PlatformMock = {
    exceptions: [
      {
        id: 'ex-1',
        sourceDomain: 'WarehouseInbound',
        exceptionType: 'ShortReceived',
        sourceResourceType: 'GoodsReceiptNote',
        sourceResourceId: 'grn-1',
        sourceReference: 'GRN-0001',
        severity: 'High',
        status: 'Open',
        ownerUserId: null,
        dueDateUtc: null,
        description: 'Two cartons short',
        concurrencyStamp: 'st-1',
        createdAtUtc: '2026-12-20T06:00:00Z',
      },
      {
        id: 'ex-2',
        sourceDomain: 'Billing',
        exceptionType: 'MissingRate',
        sourceResourceType: 'BillableCharge',
        sourceResourceId: 'ch-1',
        sourceReference: null,
        severity: 'Medium',
        status: 'Resolved',
        ownerUserId: 'u-2',
        dueDateUtc: null,
        description: null,
        concurrencyStamp: 'st-2',
        createdAtUtc: '2026-12-19T06:00:00Z',
      },
    ],
    preparations: [
      { session: session('prep-1', 'BP-0001'), reservationCount: 1, linkedInvoices: [inv('1')] },
    ],
    preparationDetail: {
      session: session('prep-1', 'BP-0001'),
      lines: [
        {
          chargeId: 'ch-1',
          chargeNumber: 'CHG-1',
          pricingDimension: 'PerUnit',
          availableQuantity: 10,
          selectedQuantity: 10,
          uomCode: 'PLT',
          availableAmount: 500,
          selectedAmount: 500,
          currencyCode: 'AED',
          taxProfileId: null,
          taxReadinessStatus: 'PendingFin001',
        },
      ],
      reservations: [],
      warnings: ['VAT is pending accountant sign-off.'],
      canReserve: false,
      linkedInvoices: [inv('1')],
    },
    history: [],
    billingExceptions: [
      {
        id: 'be-1',
        exceptionCode: 'MissingRate',
        reason: 'No storage rate for PLT',
        customerId: 'cu-1',
        chargeId: null,
        responsibleUserId: null,
        status: 'Open',
        resolutionNotes: null,
        createdAtUtc: '2026-12-20T06:00:00Z',
        concurrencyStamp: 'b1',
      },
    ],
    ledger: {},
    deliveries: [],
    outbox: [
      {
        id: 'ob-1',
        eventType: 'portal.invitation.deliver',
        aggregateType: 'ExternalInvitation',
        aggregateId: 'x',
        status: 'DeadLettered',
        retryCount: 5,
        maxRetries: 5,
        failureCategory: 'TemporaryProvider',
        lastError: 'Mail server timed out',
        availableAtUtc: '2026-12-20T06:00:00Z',
        nextAttemptAtUtc: null,
        createdAtUtc: '2026-12-20T06:00:00Z',
        processedAtUtc: null,
      },
      {
        id: 'ob-2',
        eventType: 'QuotationIssued',
        aggregateType: 'Quotation',
        aggregateId: 'q',
        status: 'Processed',
        retryCount: 0,
        maxRetries: 5,
        failureCategory: null,
        lastError: null,
        availableAtUtc: '2026-12-20T06:00:00Z',
        nextAttemptAtUtc: null,
        createdAtUtc: '2026-12-20T06:00:00Z',
        processedAtUtc: '2026-12-20T06:01:00Z',
      },
    ],
    handlers: [
      {
        handlerKey: 'reminders.workflow_alerts',
        displayName: 'Workflow Reminders',
        category: 'Notifications',
        requiredPermission: 'automation.jobs.run',
        affectsFinance: false,
        requiresExplicitApproval: false,
        isEnabledInConfiguration: true,
        payloadSchemaDescription: '{}',
        supportedSourceResourceType: null,
      },
      {
        handlerKey: 'billing.recurring',
        displayName: 'Recurring Contract Billing',
        category: 'Billing',
        requiredPermission: 'billing.automation.run',
        affectsFinance: true,
        requiresExplicitApproval: true,
        isEnabledInConfiguration: false,
        payloadSchemaDescription: '{ RunType }',
        supportedSourceResourceType: 'Contract',
      },
    ],
    jobs: [
      {
        id: 'j-1',
        jobCode: 'REMIND',
        jobName: 'Daily reminders',
        category: 'Notifications',
        handlerKey: 'reminders.workflow_alerts',
        description: null,
        isActive: true,
        isSystemOnly: false,
        maxAttempts: 5,
        priority: 100,
        misfirePolicy: 'RunOnce',
        updatedAtUtc: '2026-12-01T00:00:00Z',
      },
    ],
    activeRuns: ['REMIND'],
    notifDeliveries: [
      {
        id: 'nd-1',
        channel: 'Email',
        providerCode: 'Smtp',
        recipientAddress: 'a***@example.test',
        templateCode: null,
        subject: 'Quotation ready',
        safeSummary: 'Quotation email',
        sourceEntityType: null,
        deliveryStatus: 'Failed',
        providerReference: null,
        attemptCount: 2,
        lastError: 'Mailbox unavailable',
        createdAtUtc: '2026-12-20T06:00:00Z',
        lastAttemptAtUtc: '2026-12-20T06:05:00Z',
        completedAtUtc: null,
        reconciledAtUtc: null,
        reconciliationNotes: null,
      },
      {
        id: 'nd-2',
        channel: 'Email',
        providerCode: 'Smtp',
        recipientAddress: 'b***@example.test',
        templateCode: null,
        subject: 'Invoice ready',
        safeSummary: 'Invoice email',
        sourceEntityType: null,
        deliveryStatus: 'AcceptedByProvider',
        providerReference: 'p-1',
        attemptCount: 1,
        lastError: null,
        createdAtUtc: '2026-12-20T06:00:00Z',
        lastAttemptAtUtc: '2026-12-20T06:05:00Z',
        completedAtUtc: null,
        reconciledAtUtc: null,
        reconciliationNotes: null,
      },
    ],
    catalogue: {
      categories: [
        {
          code: 'Security',
          displayName: 'Security alerts',
          isMandatory: true,
          description: 'Sign-in and access changes',
        },
        {
          code: 'Operations',
          displayName: 'Operations updates',
          isMandatory: false,
          description: 'Jobs and dispatches',
        },
      ],
      channels: [
        {
          code: 'Internal',
          displayName: 'In-App Notification',
          supportsQuietHours: true,
          isConfiguredInEnvironment: true,
        },
        { code: 'Email', displayName: 'Email', supportsQuietHours: true, isConfiguredInEnvironment: true },
        { code: 'Sms', displayName: 'SMS', supportsQuietHours: true, isConfiguredInEnvironment: false },
      ],
    },
    invitations: [
      {
        id: 'iv-1',
        companyId: 'c',
        partyType: 'Customer',
        partyId: 'cu-1',
        invitedEmail: 'queued@example.test',
        invitedName: 'Queued Person',
        userCategory: 'CustomerPortal',
        roleId: 'r-1',
        status: 'Pending',
        expiresAtUtc: '2026-12-24T00:00:00Z',
        targetUserId: null,
        acceptedAtUtc: null,
        resentCount: 0,
        lastSentAtUtc: null,
        deliveryOutcome: 'Queued',
        createdAtUtc: '2026-12-20T00:00:00Z',
      },
      {
        id: 'iv-2',
        companyId: 'c',
        partyType: 'Customer',
        partyId: 'cu-1',
        invitedEmail: 'unknown@example.test',
        invitedName: 'Unknown Outcome',
        userCategory: 'CustomerPortal',
        roleId: 'r-1',
        status: 'Pending',
        expiresAtUtc: '2026-12-24T00:00:00Z',
        targetUserId: null,
        acceptedAtUtc: null,
        resentCount: 1,
        lastSentAtUtc: '2026-12-20T01:00:00Z',
        deliveryOutcome: 'Ambiguous',
        createdAtUtc: '2026-12-20T00:00:00Z',
      },
    ],
    writes: [],
    queries: [],
  };
  (state as MockState & { platform?: PlatformMock }).platform = p;
  state.masters.customers = [{ id: 'cu-1', code: 'ACME', name: 'Acme Trading', status: 'Active' }];
  state.masters.employees = [
    { id: 'e-1', employeeCode: 'E1', fullName: 'Sara Ops', linkedUserId: 'u-1', status: 'Active' },
    { id: 'e-2', employeeCode: 'E2', fullName: 'Omar Billing', linkedUserId: 'u-2', status: 'Active' },
  ];
  return p;
}

test('central exceptions register: list, source link, assign; menu entry gated', async ({ page }) => {
  const state = await mockApi(
    page,
    staff([
      'operations.warehouse.outbound_view',
      'operations.warehouse.discrepancy_resolve',
      'master.org.view',
    ]),
  );
  const p = seed(state);
  await signInReal(page);
  await page.goto('/ops/exceptions');
  await expect(h1(page, 'Exceptions')).toBeVisible();
  await expect(page.getByRole('link', { name: 'GRN-0001' })).toBeVisible();
  await expect(page.getByText('Warehouse receiving · Two cartons short')).toBeVisible();
  // A resolved exception is not offered for assignment.
  await expect(page.getByRole('button', { name: /Assign exception Missing Rate/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Assign exception Short Received' }).click();
  const dlg = page.getByRole('dialog', { name: 'Assign exception' });
  await pick(dlg.getByLabel('Assign to'), { label: 'Sara Ops' });
  await dlg.getByLabel('Why').fill('Receiving lead');
  await dlg.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByText('Exception assigned')).toBeVisible();
  expect(p.writes.at(-1)).toMatchObject({
    path: '/api/v1/operations/exceptions/ex-1/assign',
    body: { ownerUserId: 'u-1', reason: 'Receiving lead', concurrencyStamp: 'st-1' },
  });
});

test('central exceptions register is denied without its permission', async ({ page }) => {
  const state = await mockApi(page, staff(['operations.billing.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/ops/exceptions');
  await expect(page.getByRole('link', { name: 'GRN-0001' })).toHaveCount(0);
  await expect(page.getByText(/permission|access/i).first()).toBeVisible();
});

test('billing: server preparations list, linked invoices on the detail, exception resolve', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    staff(['operations.billing.view', 'operations.billing.exception_manage', 'master.org.view']),
  );
  const p = seed(state);
  await signInReal(page);
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Preparations' }).click();
  await expect(page.getByRole('link', { name: 'BP-0001' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'SI-1' })).toBeVisible();
  expect(
    p.queries.some((q) => q.startsWith('/api/v1/operations/billing/preparations?') && q.includes('page=1')),
  ).toBe(true);

  await page.getByRole('tab', { name: 'Exceptions' }).click();
  await page.getByRole('button', { name: 'Resolve exception Missing Rate' }).click();
  const dlg = page.getByRole('dialog', { name: 'Resolve exception' });
  await dlg.getByLabel('What was done').fill('Rate added to the card');
  await dlg.getByRole('button', { name: 'Resolve' }).click();
  await expect(page.getByText('Exception resolved')).toBeVisible();
  expect(p.writes.at(-1)).toMatchObject({
    path: '/api/v1/operations/billing/exceptions/be-1/resolve',
    body: { resolutionNotes: 'Rate added to the card', concurrencyStamp: 'b1' },
  });

  await page.goto('/ops/billing/preparations/prep-1');
  await expect(page.getByText('VAT is pending accountant sign-off.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'CHG-1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'SI-1' })).toHaveAttribute(
    'href',
    /finance\/docs\/sales-invoices\/inv-1/,
  );
});

test('automation: outbox retry, handler catalogue, duplicate run shown clearly', async ({ page }) => {
  const state = await mockApi(
    page,
    staff([
      'automation.dashboard.view',
      'automation.jobs.view',
      'automation.jobs.run',
      'automation.executions.view',
      'automation.executions.retry',
    ]),
  );
  const p = seed(state);
  await signInReal(page);
  await page.goto('/admin/automation');
  await page.getByRole('tab', { name: 'System events' }).click();
  await expect(page.getByText('Mail server timed out')).toBeVisible();
  // A processed event is never offered for retry.
  await expect(page.getByRole('button', { name: 'Retry: Quotation issued' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry: Portal invitation email' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('Event queued again')).toBeVisible();
  expect(p.writes.at(-1)?.path).toBe('/api/v1/automation/outbox/ob-1/retry');

  await page.getByRole('tab', { name: 'Kinds of work' }).click();
  await expect(page.getByText('Recurring Contract Billing')).toBeVisible();
  await expect(page.getByText('Affects finance', { exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'Jobs' }).click();
  await page.getByRole('button', { name: 'Run now: Daily reminders' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'Run now' }).click();
  await expect(dlg.getByText(/already queued or running/)).toBeVisible();
  const run = p.writes.at(-1)!;
  expect(run.path).toBe('/api/v1/automation/jobs/REMIND/run');
  expect(typeof (run.body as { idempotencyKey?: unknown }).idempotencyKey).toBe('string');
  // Nothing financial was started.
  expect(p.writes.some((w) => /billing/.test(w.path))).toBe(false);
});

test('automation outbox is hidden without the executions permission', async ({ page }) => {
  const state = await mockApi(page, staff(['automation.dashboard.view', 'automation.jobs.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/admin/automation');
  await expect(page.getByRole('tab', { name: 'Kinds of work' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'System events' })).toHaveCount(0);
});

test('notifications: delivery states distinct, retry only failed; preferences from the catalogue', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    staff([
      'notifications.view',
      'notifications.manage',
      'notifications.deliveries.view',
      'notifications.deliveries.reconcile',
    ]),
  );
  const p = seed(state);
  await signInReal(page);
  await page.goto('/admin/notification-deliveries');
  await expect(page.getByText('Accepted by provider').first()).toBeVisible();
  const retries = page.getByRole('button', { name: 'Retry', exact: true });
  await expect(retries).toHaveCount(1);
  await retries.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('Message queued to be sent again')).toBeVisible();
  expect(p.writes.at(-1)?.path).toBe('/api/v1/notifications/deliveries/nd-1/retry');

  await page.goto('/notifications/preferences');
  await expect(page.getByRole('rowheader', { name: /Operations updates/ })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: /Security alerts/ })).toContainText('Always on');
  await expect(page.getByRole('columnheader', { name: 'SMS' })).toHaveCount(0);
});

test('portal invitations: queued is not sent; no resend while the outcome is unknown', async ({ page }) => {
  const state = await mockApi(
    page,
    staff(['portal.admin.view', 'portal.admin.invitations.manage', 'master.customer.view']),
  );
  const p = seed(state);
  await signInReal(page);
  await page.goto('/admin/portal');
  await expect(page.getByText('queued@example.test')).toBeVisible();
  await expect(page.getByText('Outcome unknown')).toBeVisible();
  await expect(page.getByText('Queued', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resend invitation to Unknown Outcome' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Resend invitation to Queued Person' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Resend invitation' }).click();
  await expect(page.getByText('Invitation queued to be sent again')).toBeVisible();
  expect(p.writes.at(-1)?.path).toBe('/api/v1/portal/admin/invitations/iv-1/resend');
});
