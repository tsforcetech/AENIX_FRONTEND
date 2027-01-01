import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { dropFirst, denyBillingContractFilter, reusedKeyOnce } from './mocks/dec30';
import { gapCMock } from './mocks/gap-c';
import { opsR3Mock } from './mocks/ops-billing-r3';
import type { PlatformMock } from './mocks/platform';

/**
 * DEC30-CHK (backend 1121f58, consolidated handoff FE-05 … FE-07): the gaps fixed in the verification
 * pass, against a simulated API. Every name and number is fake.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const ZERO = '00000000-0000-0000-0000-000000000000';
const internal = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...permissions, 'master.customer.view', 'master.warehouse.view', 'master.org.view'],
});

function seedCommercial(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      customerCode: 'ACME',
      name: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
    },
  ];
  state.masters.contracts = [
    {
      id: 'con-1',
      contractNumber: 'CT-0001',
      contractName: 'Storage 2027',
      contractDescription: null,
      customerId: 'cust-1',
      customerCode: 'ACME',
      customerName: 'Acme Trading',
      sourceQuotationId: null,
      sourceQuotationNumber: null,
      currency: 'AED',
      effectiveFrom: '2026-01-01',
      effectiveTo: '2027-12-31',
      paymentTermsDays: 30,
      commercialTerms: null,
      remarks: null,
      currentVersionNumber: 1,
      status: 'Active',
      fuelSurchargePct: null,
      minimumMonthlyStorage: null,
      storageFreeDays: null,
      concurrencyStamp: 'cs-1',
      lines: [
        {
          id: 'cl-1',
          contractId: 'con-1',
          versionNumber: 1,
          serviceId: 'svc-1',
          serviceCode: 'STOR',
          serviceName: 'Storage',
          description: 'Pallet storage',
          unitOfMeasure: 'PLT',
          currency: 'AED',
          agreedUnitSellingPrice: 40,
          estimatedQuantity: null,
          sourceRateType: 'Manual',
          remarks: null,
        },
      ],
    },
  ];
}

test('billing run: filters per run type, dryRun always sent, filter denial shown, previews never opened as runs', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    internal([
      'operations.billing.view',
      'billing.automation.view',
      'billing.automation.run',
      'commercial.contract.view',
    ]),
  );
  seedCommercial(state);
  // A stray preview row (zero id) in the register must never offer its items.
  const gapC = gapCMock({
    runs: [
      {
        id: ZERO,
        runType: 'WarehouseStorage',
        billingPeriodStart: '2026-10-01',
        billingPeriodEnd: '2026-10-31',
        status: 'Preview',
        isPreview: true,
        totalEvaluated: 1,
        chargesCreated: 0,
        alreadyProcessed: 1,
        exceptionCount: 0,
        startedAtUtc: '2026-11-01T06:00:00Z',
      },
    ],
  });
  const r3 = opsR3Mock({
    preview: {
      totalEvaluated: 1,
      alreadyProcessed: 1,
      previewItems: [
        {
          sourceEntityType: 'Warehouse',
          sourceEntityId: 'wh-1',
          sourceReference: 'WH-DXB',
          customerId: null,
          contractId: null,
          warehouseId: 'wh-1',
          serviceId: null,
          outcome: 'AlreadyProcessed',
          quantity: null,
          unitOfMeasure: null,
          unitRate: null,
          currencyCode: null,
          calculatedAmount: null,
          vatAmount: null,
          grossAmount: null,
          existingChargeId: null,
          errorCode: 'ExecutionRestricted',
          message: 'Storage billing cannot be executed for this warehouse and period.',
        },
      ],
    },
  });
  Object.assign(state, { gapC, opsR3: r3 });
  const denied: Record<string, unknown>[] = [];
  await denyBillingContractFilter(page, denied);
  await signInReal(page);
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Automation runs' }).click();
  const runs = page.getByRole('table', { name: 'Billing automation runs' });
  await expect(runs).toContainText('Warehouse storage');
  await expect(runs.getByRole('button', { name: /^Items of/ })).toHaveCount(0);
  expect(gapC.reads?.some((r) => r.includes(ZERO)) ?? false).toBe(false);

  await page.getByRole('button', { name: 'Run now' }).click();
  const run = page.getByRole('dialog', { name: 'Run billing now' });
  await run.getByLabel('Period start').fill('2026-11-01');
  await run.getByLabel('Period end').fill('2026-11-30');
  // All three run types, each with the filters it reads.
  const what = run.getByLabel('What to bill');
  await expect(what.locator('option')).toHaveText([
    'Contract recurring charges',
    'Warehouse storage',
    'Warehouse handling',
  ]);
  await expect(run.getByRole('combobox', { name: 'Contract' })).toBeVisible();
  await expect(run.getByRole('combobox', { name: 'Warehouse' })).toHaveCount(0);

  // A contract the user may not bill: the server refuses it and the screen says so — nothing widened.
  await pick(run.getByRole('combobox', { name: 'Contract' }), 'con-1');
  await run.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(run.getByRole('alert')).toContainText('You are not allowed to bill the chosen contract');
  await expect(run.getByRole('alert')).toContainText('It is not widened');
  expect(denied).toHaveLength(1);
  expect(denied[0]).toMatchObject({ contractId: 'con-1', dryRun: true });
  expect(r3.writes).toHaveLength(0);
  expect(gapC.writes).toHaveLength(0);
  await expect(run.getByRole('button', { name: 'Run billing' })).toHaveCount(0);

  // Handling reads only the customer: the hidden contract choice is not sent.
  await what.selectOption('HandlingOperational');
  await expect(run.getByRole('combobox', { name: 'Contract' })).toHaveCount(0);
  await expect(run.getByRole('combobox', { name: 'Warehouse' })).toHaveCount(0);
  await run.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(run).toContainText('Preview only — nothing has been created');
  expect(r3.writes.at(-1)!.body).toMatchObject({
    runType: 'HandlingOperational',
    contractId: null,
    warehouseId: null,
    dryRun: true,
  });
  // A generic restricted row: shown as text, never a link.
  const restricted = run.getByRole('table', { name: 'Preview: Already billed (1)' });
  await expect(restricted).toContainText('Execution Restricted: Storage billing cannot be executed');
  await expect(restricted.getByRole('link')).toHaveCount(0);
  expect((await axe(page).include('dialog[open]').analyze()).violations).toEqual([]);

  // The real run sends dryRun: false explicitly.
  await run.getByRole('checkbox', { name: /I have checked the preview/ }).check();
  await run.getByRole('button', { name: 'Run billing' }).click();
  await expect(run.getByRole('status')).toContainText('charge(s) created');
  expect(gapC.writes).toHaveLength(1);
  expect(gapC.writes[0]!.body).toMatchObject({ runType: 'HandlingOperational', dryRun: false });
});

function platform(exceptions: Record<string, unknown>[]): PlatformMock {
  return {
    exceptions,
    preparations: [],
    preparationDetail: {},
    history: [],
    billingExceptions: [],
    ledger: {},
    deliveries: [],
    outbox: [],
    handlers: [],
    jobs: [],
    activeRuns: [],
    notifDeliveries: [],
    catalogue: {},
    invitations: [],
    writes: [],
    queries: [],
  };
}

test('exceptions: resolution details from the server, and a source-workflow 409 points to the source record', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    internal([
      'operations.warehouse.outbound_view',
      'operations.billing.exception_manage',
      'operations.warehouse.discrepancy_dispose',
    ]),
  );
  const base = {
    severity: 'Medium',
    status: 'Open',
    ownerUserId: null,
    dueDateUtc: null,
    description: null,
    createdAtUtc: '2026-12-28T06:00:00Z',
  };
  const list = [
    {
      ...base,
      id: 'ex-b',
      concurrencyStamp: 'st-b',
      sourceDomain: 'Billing',
      exceptionType: 'MissingRate',
      sourceResourceType: 'BillableCharge',
      sourceResourceId: 'ch-1',
      sourceReference: 'CHG-0001',
      canResolveIndependently: true,
      resolutionMode: 'Independent',
      requiredResolutionRoute: '/api/v1/operations/exceptions/ex-b/resolve',
      requiredResolutionPermission: 'operations.billing.exception_manage',
      resolutionGuidance: 'Billing exception can be resolved here.',
    },
    // Metadata says "independent" but the server keeps it in the warehouse workflow (409 on resolve).
    {
      ...base,
      id: 'ex-w',
      concurrencyStamp: 'st-w',
      sourceDomain: 'WarehouseInbound',
      exceptionType: 'ShortReceived',
      sourceResourceType: 'GoodsReceiptNote',
      sourceResourceId: 'grn-1',
      sourceReference: 'GRN-0001',
      canResolveIndependently: true,
      resolutionMode: 'Independent',
      requiredResolutionPermission: 'operations.warehouse.discrepancy_dispose',
    },
  ];
  const r3 = opsR3Mock({ exceptions: list });
  Object.assign(state, { platform: platform(list), opsR3: r3 });
  await signInReal(page);
  await page.goto('/ops/exceptions');

  await page.getByRole('button', { name: 'Resolution details: Missing Rate' }).click();
  const det = page.getByRole('dialog', { name: 'Resolution details' });
  await expect(det).toContainText('Billing');
  await expect(det).toContainText('Can be resolved here');
  await expect(det).toContainText('operations.billing.exception_manage');
  await expect(det).toContainText('You have this permission.');
  await expect(det).toContainText('/api/v1/operations/exceptions/ex-b/resolve');
  await expect(det).toContainText('Server guidance: Billing exception can be resolved here.');
  expect((await axe(page).include('dialog[open]').analyze()).violations).toEqual([]);
  await det.getByRole('button', { name: 'Close' }).first().click();

  await page.getByRole('button', { name: 'Resolve exception Short Received' }).click();
  const dlg = page.getByRole('dialog', { name: 'Resolve exception' });
  await dlg.getByLabel('Reason').fill('Counted again');
  await dlg.getByRole('button', { name: 'Resolve' }).click();
  await expect(dlg.getByRole('alert')).toContainText('This exception must be resolved on its source screen');
  await expect(dlg.getByRole('link', { name: 'Open the source record' })).toHaveAttribute(
    'href',
    '/ops/warehouse/grns/grn-1',
  );
  expect(list[1]!.status).toBe('Open');
  expect(r3.writes).toHaveLength(1);
});

const planner = internal([
  'commercial.sales_order.view',
  'commercial.contract.view',
  'commercial.quotation.view',
  'operations.job.view',
  'operations.job.convert',
  'operations.job.allocate',
  'master.service.view',
  'master.reference.view',
]);

test('contract Create job: a lost answer, then close and reopen, resends the same idempotency key', async ({
  page,
}) => {
  const state = await mockApi(page, planner);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 9, 15, 0));
  seedCommercial(state);
  const sent: Record<string, unknown>[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/v1/operations/jobs/from-contract'))
      sent.push(r.postDataJSON() as Record<string, unknown>);
  });
  await dropFirst(page, '/api/v1/operations/jobs/from-contract');
  await signInReal(page);
  await page.goto('/crm/contracts/con-1');
  const open = async () => {
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Create job' }).click();
    const dlg = page.getByRole('dialog', { name: 'Create job' });
    await dlg.getByRole('textbox', { name: 'Pallet storage (PLT)' }).fill('2');
    await dlg.getByRole('button', { name: 'Create job' }).click();
    return dlg;
  };
  const dlg = await open();
  await expect(dlg).toContainText('could not be reached');
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await open();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  expect(sent).toHaveLength(2);
  expect(sent[1]!.idempotencyKey).toBe(sent[0]!.idempotencyKey);
  expect(state.masters.jobs).toHaveLength(1);
});

test('sales order Create job: a key used with other details is explained; a new key only on request', async ({
  page,
}) => {
  const state = await mockApi(page, planner);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 9, 15, 0));
  seedCommercial(state);
  state.masters.salesOrders = [
    {
      id: 'so-1',
      orderNumber: 'SO-0001',
      orderDate: '2026-12-01',
      customerId: 'cust-1',
      customerCode: 'ACME',
      customerName: 'Acme Trading',
      sourceType: 'Direct',
      quotationId: null,
      contractId: null,
      projectId: null,
      currency: 'AED',
      subtotalAmount: 500,
      commercialStatus: 'Confirmed',
      executionStatus: 'NotStarted',
      billingStatus: 'Unavailable',
      currentVersionNumber: 1,
      notes: null,
      concurrencyStamp: 'ss-1',
      lines: [
        {
          id: 'sol-1',
          versionNumber: 1,
          serviceId: 'svc-1',
          serviceCode: 'STOR',
          serviceName: 'Storage',
          description: 'Pallet storage',
          orderedQuantity: 10,
          cancelledQuantity: 0,
          remainingQuantity: 10,
          unitOfMeasure: 'PLT',
          currency: 'AED',
          unitSellingPrice: 50,
          commercialAmount: 500,
          rateSourceType: 'Manual',
          isUnpriced: false,
        },
      ],
    },
  ];
  const sent: Record<string, unknown>[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/v1/operations/jobs/from-sales-order'))
      sent.push(r.postDataJSON() as Record<string, unknown>);
  });
  await reusedKeyOnce(page, '/api/v1/operations/jobs/from-sales-order');
  await signInReal(page);
  await page.goto('/crm/sales-orders/so-1');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Create job' }).click();
  const dlg = page.getByRole('dialog', { name: 'Create job' });
  await dlg.getByRole('button', { name: 'Create job' }).click();
  await expect(dlg).toContainText('already sent once with different details, so nothing new was created');
  await expect(dlg).toContainText('Server reason: IdempotencyKey was already used');
  // Nothing is retried on its own.
  await page.waitForTimeout(300);
  expect(sent).toHaveLength(1);
  expect((await axe(page).include('dialog[open]').analyze()).violations).toEqual([]);

  await dlg.getByRole('button', { name: 'Start a separate conversion' }).click();
  await expect(dlg.getByRole('button', { name: 'Start a separate conversion' })).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Create job' }).click();
  await expect(page).toHaveURL(/\/ops\/jobs\/job-1$/);
  await expect(page.getByText('Job created as draft')).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[1]!.idempotencyKey).not.toBe(sent[0]!.idempotencyKey);
});
