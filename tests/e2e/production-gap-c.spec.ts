import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { gapCMock, type GapCMock } from './mocks/gap-c';
import { opsR3Mock } from './mocks/ops-billing-r3';

/**
 * GAP-C: warehouse output read-back, release-order vendor view, occupancy rebuild (preview by default)
 * and billing automation runs, against a simulated API. Every name and number here is fake test data.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const W = (s: string) => `operations.warehouse.${s}`;
const user = (perms: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...perms, 'master.warehouse.view', 'master.customer.view', 'master.vendor.view'],
});

function seed(state: MockState, gapC: GapCMock) {
  Object.assign(state, { gapC });
  state.masters.warehouses = [
    { id: 'wh-1', code: 'JAFZA', name: 'Jebel Ali DC', status: 'Active', concurrencyStamp: 'w' },
  ];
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
  state.masters.vendors = [
    { id: 'ven-1', code: 'STORE', name: 'Store Partner LLC', status: 'Active', concurrencyStamp: 'v' },
  ];
}

const whData = () =>
  gapCMock({
    grns: {
      'grn-9': {
        header: {
          id: 'grn-9',
          grnNumber: 'GRN-0009',
          customerId: 'cust-1',
          warehouseId: 'wh-1',
          receiptStatus: 'FullyReceived',
          verificationStatus: 'Verified',
          postingStatus: 'Posted',
          concurrencyStamp: 'g1',
        },
        lines: [],
        allocations: [],
        verificationEvents: [],
      },
    },
    outputs: {
      'out-1': {
        id: 'out-1',
        customerGrnNumber: 'CGRN-0009',
        outputVersion: 2,
        grnId: 'grn-9',
        grnVersion: 3,
        customerId: 'cust-1',
        warehouseId: 'wh-1',
        payloadSnapshotJson: JSON.stringify({ grnNumber: 'GRN-0009', lines: [1, 2, 3] }),
        verificationEventIdsJson: '["ve-1","ve-2"]',
        movementIdsJson: '["mv-1"]',
        pdfRenderingStatus: 'Pending',
        generatedByUserId: 'u-1',
        generatedAtUtc: '2026-12-20T10:00:00Z',
      },
    },
    releases: {
      'ro-1': {
        header: {
          id: 'ro-1',
          releaseNumber: 'REL-0001',
          customerId: 'cust-1',
          warehouseId: 'wh-1',
          operatorType: 'Vendor',
          operatorVendorId: 'ven-1',
          outboundRequestId: 'out-req-1',
          deliveryDestination: 'Dubai Mall loading bay',
          recipientName: 'Store manager',
          status: 'Issued',
          concurrencyStamp: 'r1',
        },
        lines: [
          {
            id: 'rl-1',
            lineNumber: 1,
            customerSku: 'CANDY-250',
            batchLot: 'LOT-A',
            approvedReleaseQuantity: 40,
            baseUomCode: 'CTN',
          },
        ],
      },
    },
  });

test('warehouse: customer GRN read back by id, vendor view of a release, occupancy rebuild defaults to preview', async ({
  page,
}) => {
  const gapC = whData();
  const state = await mockApi(
    page,
    user(['view', 'grn_view', 'customer_grn_output', 'outbound_view', 'usage_view'].map(W)),
  );
  seed(state, gapC);
  await signInReal(page);

  // Customer GRN: generate, then the saved record is read back by its id.
  await page.goto('/ops/warehouse/grns/grn-9');
  await expect(page.getByRole('heading', { level: 1, name: 'GRN GRN-0009' })).toBeVisible();
  await page.getByRole('button', { name: 'Customer GRN' }).click();
  const out = page.getByRole('dialog', { name: 'Customer GRN' });
  await expect(out.getByText('Saved copy read back from the server.')).toBeVisible();
  await expect(out).toContainText('CGRN-0009');
  await expect(out).toContainText('2 · 1');
  await expect(out).toContainText('3 items');
  expect(gapC.reads).toContain('/api/v1/operations/warehouse/customer-outputs/out-1');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await out.getByRole('button', { name: 'Close', exact: true }).click();

  // Vendor view of a release order, narrowed to its operating vendor.
  await page.goto('/ops/warehouse/release-orders/ro-1');
  await page.getByRole('button', { name: 'Vendor view' }).click();
  const vv = page.getByRole('dialog', { name: 'Vendor view' });
  await expect(vv).toContainText('Gate 3, forklift needed');
  await expect(vv.getByRole('table', { name: 'Vendor release lines' })).toContainText('CANDY-250');
  await expect(vv).toContainText('Signed delivery note');
  expect(gapC.reads).toContain('/api/v1/operations/warehouse/release-orders/ro-1/vendor-view?vendorId=ven-1');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');

  // Occupancy rebuild: preview first (persistSnapshots false), saving asks again.
  await page.goto('/ops/warehouse');
  await page.getByRole('button', { name: /^Filter/ }).click();
  const filters = page.getByRole('dialog', { name: 'Filters' });
  await pick(filters.getByRole('combobox', { name: 'Warehouse' }), 'wh-1');
  // Picking a value may already close the filter sheet.
  if (await filters.isVisible()) await filters.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Filter (1 set)' })).toBeVisible();
  await page.getByRole('tab', { name: 'Capacity & billing' }).click();
  await page.getByRole('button', { name: 'Rebuild occupancy' }).click();
  const rb = page.getByRole('dialog', { name: 'Rebuild occupancy' });
  await expect(rb.getByRole('checkbox', { name: /Save as daily snapshots/ })).not.toBeChecked();
  await rb.getByRole('button', { name: 'Preview' }).click();
  await expect(rb.getByRole('table', { name: 'Reconstructed daily occupancy' })).toContainText('12 PLT');
  await expect(rb).toContainText('imported without locations');
  expect(gapC.writes.at(-1)!.body).toMatchObject({
    warehouseId: 'wh-1',
    persistSnapshots: false,
    measurementDimension: 'ActualPalletPosition',
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await rb.getByRole('checkbox', { name: /Save as daily snapshots/ }).check();
  await rb.getByRole('button', { name: 'Save snapshots' }).click();
  await expect(rb.getByRole('alert')).toContainText('replaces the saved daily occupancy');
  expect(gapC.writes.filter((w) => w.path.endsWith('/occupancy/reconstruct'))).toHaveLength(1);
  await rb.getByRole('button', { name: 'Save snapshots' }).click();
  await expect(rb.getByText(/^Saved: 1 day/)).toBeVisible();
  expect(gapC.writes.at(-1)!.body).toMatchObject({ persistSnapshots: true });
});

test('billing: automation runs list, drill into items, run now previews first and needs acknowledgement; hidden without rights', async ({
  page,
}) => {
  const gapC = gapCMock({
    runs: [
      {
        id: 'run-1',
        runType: 'WarehouseStorage',
        billingPeriodStart: '2026-11-01',
        billingPeriodEnd: '2026-11-30',
        status: 'CompletedWithExceptions',
        totalEvaluated: 2,
        chargesCreated: 1,
        alreadyProcessed: 0,
        skippedIneligible: 0,
        exceptionCount: 1,
        correlationId: 'corr-1',
        startedAtUtc: '2026-12-01T02:00:00Z',
        completedAtUtc: '2026-12-01T02:00:09Z',
      },
    ],
    runItems: {
      'run-1': [
        {
          id: 'it-1',
          runId: 'run-1',
          sourceEntityType: 'Warehouse',
          sourceEntityId: 'wh-1',
          customerId: 'cust-1',
          contractId: null,
          billableChargeId: 'ch-1',
          outcome: 'ChargeCreated',
          errorCode: null,
          message: 'Storage billing run generated 120.00 AED.',
          createdAtUtc: '2026-12-01T02:00:05Z',
        },
        {
          id: 'it-2',
          runId: 'run-1',
          sourceEntityType: 'Warehouse',
          sourceEntityId: 'wh-2',
          customerId: null,
          contractId: null,
          billableChargeId: null,
          outcome: 'Exception',
          errorCode: 'MissingConfiguration',
          message: 'No storage rate.',
          createdAtUtc: '2026-12-01T02:00:06Z',
        },
      ],
    },
  });
  const state = await mockApi(
    page,
    user(['operations.billing.view', 'billing.automation.view', 'billing.automation.run']),
  );
  seed(state, gapC);
  const r3 = opsR3Mock({ preview: { totalEvaluated: 3, chargesCreated: 2, alreadyProcessed: 1 } });
  Object.assign(state, { opsR3: r3 });
  await signInReal(page);
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Automation runs' }).click();
  const runs = page.getByRole('table', { name: 'Billing automation runs' });
  await expect(runs).toContainText('Warehouse storage');
  await expect(runs).toContainText('Completed With Exceptions');
  expect(gapC.reads).toContain('/api/v1/billing/automation-runs?page=1&pageSize=25');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await runs.getByRole('button', { name: /Items of Warehouse storage run/ }).click();
  const items = page.getByRole('dialog', { name: /Warehouse storage · 2026-11-01/ });
  await expect(items.getByRole('table', { name: 'Run items' })).toContainText(
    'Missing Configuration: No storage rate.',
  );
  await expect(items).toContainText('Charge created');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Run now' }).click();
  const run = page.getByRole('dialog', { name: 'Run billing now' });
  // No real run is offered before a preview of the same choices.
  await expect(run.getByRole('button', { name: 'Run billing' })).toHaveCount(0);
  await run.getByRole('combobox', { name: 'What to bill' }).selectOption('HandlingOperational');
  await run.getByLabel('Period start').fill('2026-11-01');
  await run.getByLabel('Period end').fill('2026-11-30');
  await run.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(run).toContainText('Preview only — nothing has been created');
  expect(gapC.writes).toHaveLength(0);
  await expect(run.getByRole('button', { name: 'Run billing' })).toBeDisabled();
  await run.getByRole('checkbox', { name: /I have checked the preview/ }).check();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await run.getByRole('button', { name: 'Run billing' }).click();
  await expect(run.getByRole('status')).toContainText('2 charge(s) created');
  expect(gapC.writes.at(-1)!.body).toEqual({
    runType: 'HandlingOperational',
    billingPeriodStart: '2026-11-01',
    billingPeriodEnd: '2026-11-30',
    contractId: null,
    warehouseId: null,
    customerId: null,
    dryRun: false,
  });

  // View only: no tab without billing.automation.view; no Run now without billing.automation.run.
  const other = await page.context().newPage();
  const s2 = await mockApi(other, user(['operations.billing.view', 'billing.automation.view']));
  seed(s2, gapCMock());
  await signInReal(other);
  await other.goto('/ops/billing');
  await other.getByRole('tab', { name: 'Automation runs' }).click();
  await expect(other.getByText('No automation runs yet')).toBeVisible();
  await expect(other.getByRole('button', { name: 'Run now' })).toHaveCount(0);
  const third = await page.context().newPage();
  const s3 = await mockApi(third, user(['operations.billing.view']));
  seed(s3, gapCMock());
  await signInReal(third);
  await third.goto('/ops/billing');
  await expect(third.getByRole('heading', { level: 1, name: 'Billing workbench' })).toBeVisible();
  await expect(third.getByRole('tab', { name: 'Automation runs' })).toHaveCount(0);
});
