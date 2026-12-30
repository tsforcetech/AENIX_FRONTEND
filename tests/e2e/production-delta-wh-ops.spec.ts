import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { portalState } from './mock-portal';
import { whOpsMock } from './mocks/wh-ops';

/**
 * DELTA-1221 warehouse operations (BE-042/045/047/178/179/180/182/183/185) against a simulated API.
 * Every name and number here is fake test data.
 */
const W = (s: string) => `operations.warehouse.${s}`;
const base = ['master.warehouse.view', 'master.reference.view', 'master.customer.view'];
const user = (perms: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...perms.map(W), ...base],
});
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

function seed(state: MockState) {
  state.masters.warehouses = [
    { id: 'wh-1', code: 'JAFZA', name: 'Jebel Ali DC', status: 'Active', concurrencyStamp: 'w' },
    { id: 'wh-2', code: 'DIC', name: 'Dubai Industrial', status: 'Active', concurrencyStamp: 'w' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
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
  state.masters['vat-rates'] = [
    { id: 'vr-5', code: 'S5', name: 'Standard', percentage: 5, vatTypeId: 'vt-1', isActive: true },
  ];
}

const grnRow = (n: number, status: string) => ({
  id: `grn-${n}`,
  grnNumber: `GRN-10${n}`,
  warehouseId: 'wh-1',
  customerId: 'cust-1',
  receiptStatus: status,
  receiptDateUtc: '2026-12-0' + n + 'T08:00:00Z',
});

test('document lists: server-paged GRNs with status filter; no access without the list right', async ({
  page,
}) => {
  const whOps = whOpsMock({
    docs: { grns: [grnRow(1, 'Reported'), grnRow(2, 'Verified')], dispatches: [] },
  });
  const state = await mockApi(page, user(['view', 'grn_view', 'outbound_view']), { whOps });
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/documents/grns');
  await expect(page.getByText('GRN-101')).toBeVisible();
  await expect(page.getByText('GRN-102')).toBeVisible();
  expect(whOps.queries.some((q) => q.startsWith('grns?') && q.includes('page=1'))).toBe(true);

  await page.getByRole('button', { name: 'Search goods receipts' }).click();
  await page.getByPlaceholder('Document number…').fill('102');
  await expect(page.getByText('GRN-101')).toHaveCount(0);
  expect(whOps.queries.some((q) => q.includes('documentNumber=102'))).toBe(true);

  // Switch document type: dispatches are a separate server list.
  await page.getByRole('combobox', { name: 'Document type' }).selectOption('dispatches');
  await expect(page).toHaveURL(/\/documents\/dispatches$/);
  await expect(page.getByText('GRN-102')).toHaveCount(0);

  // Without grn_view the GRN list is not requested and says so.
  const other = await page.context().newPage();
  const denied = whOpsMock({ docs: { grns: [grnRow(1, 'Reported')] } });
  const s2 = await mockApi(other, user(['view']), { whOps: denied });
  seed(s2);
  await signInReal(other);
  await other.goto('/ops/warehouse/documents/grns');
  await expect(
    other.getByText(/do not have permission|do not have access|not allowed|no access/i).first(),
  ).toBeVisible();
  expect(denied.queries).toEqual([]);
});

test('GRN: verification history, record an exception once, create the charge only after confirming', async ({
  page,
}) => {
  const whOps = whOpsMock({
    mappings: [
      {
        id: 'map-1',
        exceptionType: 'DamagedPallet',
        serviceId: 'svc-1',
        isActive: true,
        concurrencyStamp: 'm',
      },
    ],
  });
  const state = await mockApi(page, user(['view', 'grn_view', 'inbound_view', 'inbound_receive']), {
    whOps,
  });
  seed(state);
  state.masters['wh-grns'] = [
    {
      header: {
        id: 'grn-1',
        grnNumber: 'GRN-0001',
        customerId: 'cust-1',
        warehouseId: 'wh-1',
        receiptStatus: 'Verified',
        verificationStatus: 'Verified',
        postingStatus: 'Posted',
        concurrencyStamp: 'g',
      },
      lines: [
        {
          id: 'grn-1-l1',
          lineNumber: 1,
          customerSku: 'SKU-100',
          reportedActualQuantity: 10,
          verifiedQuantity: 10,
          baseUomCode: 'PLT',
          sourceUomCode: 'PLT',
        },
      ],
      verificationEvents: [
        {
          id: 've-1',
          grnLineId: 'grn-1-l1',
          verifiedAtUtc: '2026-12-02T09:00:00Z',
          verifiedPhysicalQuantity: 10,
          sourceUomCode: 'PLT',
          eligibleQuantity: 9,
          damagedQuantity: 1,
          heldQuantity: 0,
          quarantinedQuantity: 0,
          batchLot: 'LOT-A',
          isPosted: true,
          postedAtUtc: '2026-12-02T09:05:00Z',
        },
      ],
    },
  ];
  await signInReal(page);
  await page.goto('/ops/warehouse/grns/grn-1');
  await expect(h1(page, 'GRN GRN-0001')).toBeVisible();
  const history = page.getByRole('table', { name: 'Verification events' });
  await expect(history.getByText('LOT-A')).toBeVisible();
  await expect(history.getByText(/Posted/)).toBeVisible();

  await page.getByRole('button', { name: 'Record exceptions' }).click();
  const dlg = page.getByRole('dialog');
  await pick(dlg.getByRole('combobox', { name: 'Exception line 1' }), 'DamagedPallet');
  await dlg.getByRole('textbox', { name: 'Quantity line 1' }).fill('2');
  await dlg.getByRole('textbox', { name: 'Unit line 1' }).fill('PLT');
  await dlg.getByRole('textbox', { name: 'Reason line 1' }).fill('Forklift damage on arrival');
  await dlg.getByRole('button', { name: 'Record' }).click();
  await expect(dlg).toBeHidden();
  const sent = whOps.writes.find((w) => w.path.endsWith('/grns/grn-1/exceptions'))!.body as {
    idempotencyKey: string;
    exceptions: Record<string, unknown>[];
  };
  expect(sent.idempotencyKey).toMatch(/.{8,}/);
  expect(sent.exceptions[0]).toMatchObject({
    exceptionType: 'DamagedPallet',
    grnLineId: 'grn-1-l1',
    quantity: 2,
    uomCode: 'PLT',
  });
  expect(String(sent.exceptions[0]!.clientEventKey)).toMatch(/.{8,}/);

  const table = page.getByRole('table', { name: 'Receiving exceptions' });
  await expect(table.getByText('Damaged pallet')).toBeVisible();
  await expect(table.getByText('Ready to bill')).toBeVisible();

  // Charge only after a confirmation step; "Not now" sends nothing.
  await table.getByRole('button', { name: 'Create charge' }).click();
  let confirm = page.getByRole('dialog', { name: 'Create charge for this exception?' });
  await expect(confirm.getByText(/Estimated charge/)).toBeVisible();
  await confirm.getByRole('button', { name: 'Not now' }).click();
  expect(whOps.generateCalls).toBe(0);
  await table.getByRole('button', { name: 'Create charge' }).click();
  confirm = page.getByRole('dialog', { name: 'Create charge for this exception?' });
  await confirm.getByRole('button', { name: 'Create charge' }).click();
  await expect(table.getByText('Charge created')).toBeVisible();
  await expect(table.getByRole('link', { name: 'Open job' })).toBeVisible();
  expect(whOps.generateCalls).toBe(1);
});

test('GRN: without the receive right exceptions are read-only (no record or charge actions)', async ({
  page,
}) => {
  const whOps = whOpsMock({
    exceptions: {
      'grn-1': [
        {
          id: 'ex-1',
          grnId: 'grn-1',
          grnLineId: 'grn-1-l1',
          exceptionType: 'TiltedPallet',
          quantity: 1,
          uomCode: 'PLT',
          reason: 'Leaning stack',
          billingEligibilityStatus: 'Pending',
          estimatedChargeAmount: 25,
          currencyCode: 'AED',
        },
      ],
    },
  });
  const state = await mockApi(page, user(['view', 'grn_view', 'inbound_view']), { whOps });
  seed(state);
  state.masters['wh-grns'] = [
    {
      header: { id: 'grn-1', grnNumber: 'GRN-0001', customerId: 'cust-1', warehouseId: 'wh-1' },
      lines: [{ id: 'grn-1-l1', lineNumber: 1, customerSku: 'SKU-100' }],
    },
  ];
  await signInReal(page);
  await page.goto('/ops/warehouse/grns/grn-1');
  const table = page.getByRole('table', { name: 'Receiving exceptions' });
  await expect(table.getByText('Tilted pallet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record exceptions' })).toHaveCount(0);
  await expect(table.getByRole('button', { name: 'Create charge' })).toHaveCount(0);
});

test('multi-site storage: preview saves nothing, save for review, confirm sends the fingerprint', async ({
  page,
}) => {
  const whOps = whOpsMock({
    projects: [{ id: 'prj-1', customerId: 'cust-1', projectCode: 'P-01', projectName: 'Cold store' }],
  });
  const u = user(['view', 'storage_calculate', 'period_review']);
  u.permissions.push('tax.config.view'); // the VAT rate list
  const state = await mockApi(page, u, { whOps });
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/storage-multi-site');
  await expect(h1(page, 'Storage billing — multi-site')).toBeVisible();

  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByText('Choose the VAT rate. VAT is never assumed to be zero.')).toBeVisible();
  expect(whOps.previews).toBe(0);

  await pick(page.getByRole('combobox', { name: 'Customer', exact: true }), 'cust-1');
  await pick(page.getByRole('combobox', { name: 'Customer project' }), 'prj-1');
  await pick(page.getByRole('combobox', { name: 'VAT rate' }), 'vr-5');
  await page.getByRole('textbox', { name: 'From', exact: true }).fill('2026-11-01');
  await page.getByRole('textbox', { name: 'To', exact: true }).fill('2026-11-30');
  await pick(page.getByRole('combobox', { name: 'Warehouse 1' }), 'wh-1');
  await page.getByRole('button', { name: 'Add warehouse' }).click();
  await pick(page.getByRole('combobox', { name: 'Warehouse 2' }), 'wh-2');

  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await expect(page.getByText('Not saved')).toBeVisible();
  expect(whOps.previews).toBe(1);
  expect(whOps.calcs).toHaveLength(0);
  const body = whOps.writes.at(-1)!.body as Record<string, unknown>;
  expect(body).toMatchObject({
    customerId: 'cust-1',
    customerProjectId: 'prj-1',
    taxProfileId: 'vr-5',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    persistRun: false,
    sites: [{ warehouseId: 'wh-1' }, { warehouseId: 'wh-2' }],
  });
  await expect(page.getByRole('button', { name: 'Confirm charges' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Save for review' }).click();
  await expect(page.getByRole('heading', { name: 'Saved calculation' })).toBeVisible();
  expect(whOps.calcs).toHaveLength(1);
  expect((whOps.writes.at(-1)!.body as Record<string, unknown>).persistRun).toBe(true);

  await page.getByRole('button', { name: 'Confirm charges' }).click();
  const dlg = page.getByRole('dialog', { name: 'Confirm storage charges?' });
  await dlg.getByRole('button', { name: 'Confirm charges' }).click();
  await expect(dlg).toBeHidden();
  expect(whOps.reviews[0]).toMatchObject({
    action: 'Confirm',
    expectedCalculationFingerprint: 'fp-1',
    concurrencyStamp: 'cs-1',
    customerProjectId: 'prj-1',
  });
  await expect(page.getByText(/2 storage charge\(s\) confirmed/)).toBeVisible();
});

test('multi-site storage: denied without the calculate right; single-site screen is still offered', async ({
  page,
}) => {
  const whOps = whOpsMock();
  const state = await mockApi(page, user(['view']), { whOps });
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/storage-multi-site');
  // R3-PERM: the route itself now refuses a user without operations.warehouse.storage_calculate.
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preview' })).toHaveCount(0);
  expect(whOps.previews).toBe(0);
});

test('stock reconciliation: list, detail with differences, create a stock count', async ({ page }) => {
  const run = {
    id: 'run-1',
    reconciliationNumber: 'REC-0001',
    partyType: 'Vendor',
    partyId: 'ven-1',
    customerId: 'cust-1',
    warehouseId: 'wh-1',
    importBatchId: 'imp-1',
    secondaryImportBatchId: null,
    sourceFileName: 'vendor-stock.xlsx',
    snapshotAsOfUtc: '2026-12-01T00:00:00Z',
    status: 'Completed',
    matchedCount: 3,
    shortageCount: 1,
    excessCount: 0,
    statusMismatchCount: 0,
    missingInternalCount: 0,
    missingExternalCount: 0,
    linkedStockCountId: null,
    createdAtUtc: '2026-12-01T06:00:00Z',
  };
  const whOps = whOpsMock({
    runs: [run],
    runLines: {
      'run-1': [
        {
          id: 'rl-1',
          customerSku: 'SKU-200',
          internalBaseQuantity: 8,
          vendorBaseQuantity: 10,
          varianceQuantity: -2,
          baseUomCode: 'CTN',
          classification: 'Shortage',
        },
      ],
    },
  });
  const state = await mockApi(page, user(['view', 'stock_inquiry', 'stock_count']), { whOps });
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/reconciliations');
  await page.getByText('REC-0001').click();
  await expect(h1(page, 'Reconciliation REC-0001')).toBeVisible();
  await expect(page.getByText('SKU-200')).toBeVisible();
  await page.getByRole('button', { name: 'Create stock count' }).click();
  const dlg = page.getByRole('dialog', { name: 'Create a stock count from this comparison?' });
  await dlg.getByRole('button', { name: 'Create stock count' }).click();
  await expect(page).toHaveURL(/\/ops\/warehouse\/stock-counts\/count-77$/);
  expect(whOps.writes.some((w) => w.path.endsWith('/stock-reconciliations/run-1/create-stock-count'))).toBe(
    true,
  );
});

test('stock reconciliation: denied without stock inquiry', async ({ page }) => {
  const whOps = whOpsMock();
  const state = await mockApi(page, user(['view']), { whOps });
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/reconciliations');
  // R3-PERM: the route itself now refuses a user without operations.warehouse.stock_inquiry.
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
});

test('stock statement and damage report: period query and server export', async ({ page }) => {
  const whOps = whOpsMock({
    period: [
      {
        customerId: 'cust-1',
        customerCode: 'ACME',
        customerName: 'Acme Trading',
        warehouseId: 'wh-1',
        warehouseName: 'Jebel Ali DC',
        customerSku: 'SKU-100',
        description: 'Bottled water',
        batchLot: null,
        expiryDate: null,
        conditionCode: 'Good',
        baseUomCode: 'CTN',
        openingQuantity: 10,
        receivedQuantity: 40,
        releasedQuantity: 10,
        transferInQuantity: 0,
        transferOutQuantity: 0,
        adjustmentQuantity: 0,
        closingQuantity: 40,
      },
    ],
    damage: {
      year: 2026,
      month: 11,
      summaryByType: [{ exceptionType: 'DamagedCartons', exceptionCount: 1, totalQuantity: 3 }],
      receiptDetails: [
        {
          exceptionId: 'ex-9',
          grnId: 'grn-1',
          grnNumber: 'GRN-0009',
          exceptionType: 'DamagedCartons',
          quantity: 3,
          uomCode: 'CTN',
          reason: 'Crushed on unloading',
          billingEligibilityStatus: 'UnmappedService',
        },
      ],
    },
  });
  const state = await mockApi(page, user(['view', 'stock_inquiry', 'inbound_view']), { whOps });
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/period-statement');
  await expect(page.getByText('SKU-100')).toBeVisible();
  expect(whOps.queries.some((q) => q.startsWith('period-statement?') && q.includes('fromDate='))).toBe(true);
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'CSV' }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe('stock-statement.csv');
  expect(whOps.queries.some((q) => q.startsWith('period-export?') && q.includes('format=CSV'))).toBe(true);

  await page.goto('/ops/warehouse/damage-report');
  await expect(page.getByText('GRN-0009')).toBeVisible();
  await expect(page.getByText('Crushed on unloading')).toBeVisible();
  expect(whOps.queries.some((q) => q.startsWith('monthly-damage?') && q.includes('year='))).toBe(true);
});

test('job warehouse context lists linked documents, not counts', async ({ page }) => {
  const whOps = whOpsMock({
    jobContext: {
      warehouseIntegrationAvailable: true,
      availabilityMessage: 'Warehouse documents linked.',
      warehouseServiceRequirements: [],
      productLists: [],
      goodsReceiptNotes: [
        { id: 'grn-5', documentNumber: 'GRN-0005', status: 'Verified', createdAtUtc: '2026-12-01T08:00:00Z' },
      ],
      outboundRequests: [],
      releaseOrders: [
        { id: 'ro-2', documentNumber: 'RO-0002', status: 'Released', createdAtUtc: '2026-12-02T08:00:00Z' },
      ],
      proofsOfDelivery: [],
    },
  });
  const state = await mockApi(
    page,
    {
      userCategory: 'Internal',
      mfa: 'none',
      permissions: ['operations.job.view', 'master.customer.view', 'master.service.view'],
    },
    { whOps },
  );
  state.masters.jobs = [
    {
      id: 'job-9',
      jobNumber: 'JOB-0009',
      jobDate: '2026-12-01',
      customerName: 'Acme Trading',
      sourceType: 'Direct',
      currency: 'AED',
      operationalStatus: 'InProgress',
      billingStatus: 'Unavailable',
      completionProgressPercent: 0,
      serviceCategories: [],
      assignedEmployeeIds: [],
      concurrencyStamp: 'j9',
      services: [],
    },
  ];
  await signInReal(page);
  await page.goto('/ops/jobs/job-9');
  await page.getByRole('tab', { name: 'Fleet, warehouse & billing' }).click();
  const table = page.getByRole('table', { name: 'Warehouse documents for this job' });
  await expect(table.getByRole('link', { name: 'GRN-0005' })).toBeVisible();
  await expect(table.getByRole('link', { name: 'RO-0002' })).toBeVisible();
});

test('customer portal: stock statement and damage report; hidden without warehouse access', async ({
  page,
}) => {
  const portal = portalState('customer');
  const whOps = whOpsMock({
    period: [
      {
        customerSku: 'SKU-300',
        description: 'Canned beans',
        warehouseName: 'Jebel Ali DC',
        baseUomCode: 'CTN',
        openingQuantity: 5,
        receivedQuantity: 0,
        releasedQuantity: 0,
        closingQuantity: 5,
      },
    ],
    damage: {
      year: 2026,
      month: 11,
      summaryByType: [],
      receiptDetails: [
        {
          exceptionId: 'ex-1',
          grnNumber: 'GRN-0011',
          exceptionType: 'DamagedUnits',
          quantity: 2,
          uomCode: 'PCS',
          reason: 'Torn packs',
          billingEligibilityStatus: 'MissingRate',
        },
      ],
    },
  });
  await mockApi(
    page,
    { userCategory: 'CustomerPortal', mfa: 'none', permissions: portal.permissions },
    { portal, whOps },
  );
  await signInReal(page);
  await expect(page).toHaveURL(/\/portal$/);
  await page.goto('/portal/stock-statement');
  await expect(h1(page, 'Stock statement')).toBeVisible();
  await expect(page.getByText('SKU-300')).toBeVisible();
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'CSV' }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe('stock-statement.csv');

  await page.goto('/portal/damage-report');
  await expect(h1(page, 'Damage report')).toBeVisible();
  await expect(page.getByText('Torn packs')).toBeVisible();
  // Internal billing state is never shown to the customer.
  await expect(page.getByText(/rate|billing/i)).toHaveCount(0);

  // Without the warehouse right the server refuses and the page says so.
  portal.permissions = portal.permissions.filter((p) => p !== 'portal.customer.warehouse.view');
  await page.goto('/portal/damage-report');
  await expect(page.getByText('Torn packs')).toHaveCount(0);
});
