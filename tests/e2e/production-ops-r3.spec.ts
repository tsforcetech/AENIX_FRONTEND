import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';
import { gapCMock } from './mocks/gap-c';
import { opsR3Mock } from './mocks/ops-billing-r3';
import type { PlatformMock } from './mocks/platform';

/**
 * R3-OPS (backend 38d52f3): billing automation preview (dryRun) before a real run, and source-aware
 * exception resolution on /ops/exceptions, against a simulated API. Every name and number is fake.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const user = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...permissions, 'master.customer.view', 'master.warehouse.view', 'master.org.view'],
});

function customers(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      customerCode: 'ACME',
      code: 'ACME',
      name: 'Acme Trading',
      legalName: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
}

const candidate = (outcome: string, ref: string, extra: Record<string, unknown> = {}) => ({
  sourceEntityType: 'BillingObligation',
  sourceEntityId: `ob-${ref}`,
  sourceReference: ref,
  customerId: 'cust-1',
  contractId: 'con-1',
  warehouseId: null,
  serviceId: 'svc-1',
  outcome,
  quantity: 1,
  unitOfMeasure: 'Month',
  unitRate: 1500,
  currencyCode: 'AED',
  calculatedAmount: 1500,
  vatAmount: null,
  grossAmount: 1500,
  existingChargeId: null,
  errorCode: null,
  message: null,
  ...extra,
});

test('billing automation: preview first (nothing created), then an acknowledged real run for the same choices', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user(['operations.billing.view', 'billing.automation.view', 'billing.automation.run']),
  );
  customers(state);
  const gapC = gapCMock();
  const r3 = opsR3Mock({
    preview: {
      totalEvaluated: 3,
      chargesCreated: 1,
      alreadyProcessed: 1,
      skippedIneligible: 0,
      exceptionCount: 1,
      previewItems: [
        candidate('AlreadyProcessed', 'CT-0002', { existingChargeId: 'ch-9', message: 'Already billed.' }),
        candidate('EligibleCandidate', 'CT-0001', { message: 'Eligible recurring charge.' }),
        candidate('MissingConfiguration', 'CT-0003', {
          calculatedAmount: null,
          quantity: null,
          errorCode: 'MissingRate',
          message: 'No agreed rate for the period.',
        }),
      ],
      currencyTotals: [
        {
          currencyCode: 'AED',
          eligibleCount: 1,
          totalNetAmount: 1500,
          totalVatAmount: 0,
          totalGrossAmount: 1500,
        },
      ],
      warnings: ['One contract has no agreed rate.'],
    },
  });
  Object.assign(state, { gapC, opsR3: r3 });
  await signInReal(page);
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Automation runs' }).click();
  await expect(page.getByText('No automation runs yet')).toBeVisible();

  await page.getByRole('button', { name: 'Run now' }).click();
  const run = page.getByRole('dialog', { name: 'Run billing now' });
  await expect(run).toContainText('Preview first');
  await run.getByLabel('Period start').fill('2026-11-01');
  await run.getByLabel('Period end').fill('2026-11-30');
  await run.getByRole('button', { name: 'Preview', exact: true }).click();

  await expect(run).toContainText('Preview only — nothing has been created');
  await expect(run).toContainText('3 checked: 1 would be charged, 1 already billed');
  await expect(run.getByLabel('Preview warnings')).toContainText('One contract has no agreed rate.');
  await expect(run.getByRole('table', { name: 'Preview totals by currency' })).toContainText('1,500');
  const eligible = run.getByRole('table', { name: 'Preview: Would be charged (1)' });
  await expect(eligible).toContainText('CT-0001');
  await expect(eligible).toContainText('Acme Trading');
  await expect(run.getByRole('table', { name: 'Preview: Already billed (1)' })).toContainText('CT-0002');
  await expect(run.getByRole('table', { name: 'Preview: Missing set-up (1)' })).toContainText(
    'Missing Rate: No agreed rate for the period.',
  );
  expect(r3.writes).toHaveLength(1);
  expect(r3.writes[0]!.body).toMatchObject({
    runType: 'ContractRecurring',
    billingPeriodStart: '2026-11-01',
    billingPeriodEnd: '2026-11-30',
    dryRun: true,
  });
  // The preview stored nothing: no real run was sent and the register is still empty.
  expect(gapC.writes).toHaveLength(0);
  expect(gapC.runs).toHaveLength(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Changing a choice invalidates the preview: no real run until it is previewed again.
  await run.getByLabel('Period end').fill('2026-11-29');
  await expect(run).toContainText('The choices changed since the last preview');
  await expect(run.getByRole('button', { name: 'Run billing' })).toHaveCount(0);
  await run.getByLabel('Period end').fill('2026-11-30');
  // Back to the previewed choices: the preview applies again; it can also be refreshed.
  await expect(run.getByRole('button', { name: 'Run billing' })).toBeDisabled();
  await run.getByRole('button', { name: 'Preview again' }).click();
  await expect.poll(() => r3.writes.length).toBe(2);
  await expect(run.getByRole('button', { name: 'Run billing' })).toBeDisabled();
  expect(gapC.writes).toHaveLength(0);

  await run.getByRole('checkbox', { name: /I have checked the preview/ }).check();
  await run.getByRole('button', { name: 'Run billing' }).click();
  await expect(run.getByRole('status')).toContainText('2 charge(s) created');
  expect(gapC.writes).toHaveLength(1);
  expect(gapC.writes[0]!.body).toMatchObject({ runType: 'ContractRecurring', dryRun: false });
  await run.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Billing automation runs' })).toContainText(
    'Contract recurring charges',
  );
});

test('billing automation: a server that ignores dryRun is reported, and no second run is offered', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user(['operations.billing.view', 'billing.automation.view', 'billing.automation.run']),
  );
  customers(state);
  const gapC = gapCMock(); // no opsR3: the run endpoint answers a real run, as an older API would
  Object.assign(state, { gapC });
  await signInReal(page);
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Automation runs' }).click();
  await page.getByRole('button', { name: 'Run now' }).click();
  const run = page.getByRole('dialog', { name: 'Run billing now' });
  await run.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(run.getByRole('alert')).toContainText('The server ran billing instead of previewing it.');
  await expect(run.getByRole('button', { name: 'Run billing' })).toHaveCount(0);
  expect(gapC.writes).toHaveLength(1);
  expect(gapC.writes[0]!.body).toMatchObject({ dryRun: true });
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
const exc = (id: string, extra: Record<string, unknown>) => ({
  id,
  severity: 'Medium',
  status: 'Open',
  ownerUserId: null,
  dueDateUtc: null,
  description: null,
  concurrencyStamp: `st-${id}`,
  createdAtUtc: '2026-12-28T06:00:00Z',
  canResolveIndependently: false,
  resolutionMode: 'SourceWorkflowRequired',
  ...extra,
});
const exceptions = () => [
  exc('ex-b', {
    sourceDomain: 'Billing',
    exceptionType: 'MissingRate',
    sourceResourceType: 'BillableCharge',
    sourceResourceId: 'ch-1',
    sourceReference: 'CHG-0001',
    canResolveIndependently: true,
    resolutionMode: 'Independent',
  }),
  exc('ex-w', {
    sourceDomain: 'WarehouseInbound',
    exceptionType: 'ShortReceived',
    sourceResourceType: 'GoodsReceiptNote',
    sourceResourceId: 'grn-1',
    sourceReference: 'GRN-0001',
  }),
  exc('ex-p', {
    sourceDomain: 'Procurement',
    exceptionType: 'PriceVariance',
    sourceResourceType: 'PurchaseVariance',
    sourceResourceId: 'var-1',
    sourceReference: 'VAR-0001',
  }),
];

test('exceptions: resolve billing exceptions here; other sources link to their own screen', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user([
      'operations.warehouse.outbound_view',
      'operations.billing.exception_manage',
      'operations.warehouse.discrepancy_dispose',
    ]),
  );
  const list = exceptions();
  const r3 = opsR3Mock({ exceptions: list });
  Object.assign(state, { platform: platform(list), opsR3: r3 });
  await signInReal(page);
  await page.goto('/ops/exceptions');
  await expect(page.getByRole('heading', { level: 1, name: 'Exceptions' })).toBeVisible();
  // Warehouse and purchase exceptions are resolved on their source screen, even with their permission.
  await expect(page.getByRole('button', { name: 'Resolve exception Short Received' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Resolve exception Price Variance' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Resolve on source screen: Short Received' })).toHaveAttribute(
    'href',
    '/ops/warehouse/grns/grn-1',
  );
  await expect(page.getByText('Resolved in Purchases')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Resolve exception Missing Rate' }).click();
  const dlg = page.getByRole('dialog', { name: 'Resolve exception' });
  await dlg.getByRole('button', { name: 'Resolve' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Give the reason or the resolution notes.');
  expect(r3.writes).toHaveLength(0);
  await dlg.getByLabel('Reason').fill('Rate card configured');
  await dlg.getByLabel('Evidence reference').fill('TICKET-1042');
  expect((await axe(page).include('dialog[open]').analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Resolve' }).click();
  await expect(page.getByText('Exception resolved')).toBeVisible();
  expect(r3.writes.at(-1)).toMatchObject({
    path: '/api/v1/operations/exceptions/ex-b/resolve',
    body: {
      concurrencyStamp: 'st-ex-b',
      reason: 'Rate card configured',
      resolutionNotes: null,
      evidenceReference: 'TICKET-1042',
    },
  });
  // Reloaded: resolved, so no resolve or assign is offered any more.
  await expect(page.getByRole('button', { name: 'Resolve exception Missing Rate' })).toHaveCount(0);
});

test('exceptions: the assign permission alone does not offer resolve', async ({ page }) => {
  const state = await mockApi(
    page,
    user(['operations.warehouse.outbound_view', 'operations.warehouse.discrepancy_resolve']),
  );
  const list = exceptions();
  Object.assign(state, { platform: platform(list), opsR3: opsR3Mock({ exceptions: list }) });
  await signInReal(page);
  await page.goto('/ops/exceptions');
  await expect(page.getByRole('button', { name: 'Assign exception Missing Rate' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resolve exception Missing Rate' })).toHaveCount(0);
});

test('billing automation: on a server without the preview, Run now stays closed and nothing is sent', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user(['operations.billing.view', 'billing.automation.view', 'billing.automation.run']),
  );
  customers(state);
  Object.assign(state, { gapC: gapCMock(), opsR3: opsR3Mock({}) });
  await page.route('**/api/v1/meta/version', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ version: 'old', commit: '3b7524c04d37399e6bdb06f7f9833d0afdea21a8' }),
    }),
  );
  const runs: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/billing/automation-runs/run')) runs.push(r.url());
  });
  await signInReal(page);
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Automation runs' }).click();
  await page.getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByText("Billing preview isn't on this server yet")).toBeVisible();
  await expect(page.getByRole('button', { name: /preview/i })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
  expect(runs).toEqual([]);
});
