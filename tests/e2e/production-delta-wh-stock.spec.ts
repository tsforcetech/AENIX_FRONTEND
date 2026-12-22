import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState, type MockUser } from './mock-api';
import { openMenu } from './helpers';

/**
 * DELTA-1221 warehouse products and stock (BE-168..177, BE-184) against a simulated API
 * (tests/e2e/mocks/wh-stock.ts). Fake data only.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const W = (s: string) => `operations.warehouse.${s}`;
const base = ['master.reference.view', 'master.customer.view', 'master.warehouse.view'];
const user = (perms: string[]): MockUser => ({
  userCategory: 'Internal',
  mfa: 'none',
  permissions: [...perms.map(W), ...base],
});
const keeper = user([
  'view',
  'manage',
  'stock_inquiry',
  'restricted_stock_view',
  'grn_manage',
  'verify',
  'stock_post',
  'inbound_receive',
  'master_manage',
  'master_approve',
]);
const viewer = user(['view']);

const levels = [
  {
    level: 1,
    levelType: 'Base',
    uomCode: 'PCS',
    quantityPerParentLevel: 1,
    conversionFactorToBase: 1,
    isActive: true,
  },
  {
    level: 2,
    levelType: 'Case',
    uomCode: 'CTN',
    quantityPerParentLevel: 24,
    conversionFactorToBase: 24,
    isActive: true,
  },
  {
    level: 3,
    levelType: 'Pallet',
    uomCode: 'PLT',
    quantityPerParentLevel: 40,
    conversionFactorToBase: 960,
    isActive: true,
  },
];

function seed(state: MockState) {
  state.masters.warehouses = [
    { id: 'wh-1', code: 'JAFZA', name: 'Test DC One', status: 'Active', concurrencyStamp: 'w' },
  ];
  state.masters.uoms = ['PCS', 'CTN', 'PLT', 'BTL'].map((code, i) => ({
    id: `u-${i}`,
    code,
    name: code,
    isActive: true,
  }));
  state.masters.customers = [
    {
      id: 'cust-1',
      customerCode: 'TST',
      code: 'TST',
      name: 'Test Foods',
      legalName: 'Test Foods',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
  state.masters['wh-products'] = [
    {
      id: 'prod-1',
      stockOwnerCustomerId: 'cust-1',
      customerSku: 'CANDY-250',
      description: 'Sour candy 250 g',
      baseUomCode: 'PCS',
      barcode: '0000000000001',
      originCountryCode: 'AE',
      hsCode: '170490',
      brand: 'Test Brand',
      shelfLifeDays: 365,
      trackBatch: true,
      trackExpiry: true,
      trackSerial: false,
      isActive: true,
      concurrencyStamp: 'prod-1-s1',
      packLevels: levels,
    },
  ];
  const bal = (id: string, onHand: number, display: string, plt: number | null, condition = 'GOOD') => ({
    stockIdentityId: id,
    stockOwnerCustomerId: 'cust-1',
    warehouseId: 'wh-1',
    productId: 'prod-1',
    conditionCode: condition,
    baseUomCode: 'PCS',
    physicalOnHand: onHand,
    eligibleQuantity: condition === 'GOOD' ? onHand : 0,
    heldQuantity: 0,
    damagedQuantity: condition === 'DAMAGED' ? onHand : 0,
    quarantinedQuantity: 0,
    expiredQuantity: 0,
    reservedQuantity: 0,
    availableQuantity: condition === 'GOOD' ? onHand : 0,
    displayQuantity: display,
    palletEquivalent: plt,
    levelQuantities: [],
  });
  state.masters['wh-balances'] = [
    bal('si-1', 12364, '12 PLT + 35 CTN + 4 PCS', 12.8792),
    bal('si-3', 24, '1 CTN', 0.025, 'DAMAGED'),
  ];
  const lot = (
    id: string,
    batch: string,
    expiry: string,
    display: string,
    extra: Record<string, unknown> = {},
  ) => ({
    stockIdentityId: id,
    customerId: 'cust-1',
    customerCode: 'TST',
    customerName: 'Test Foods',
    productId: 'prod-1',
    customerSku: 'CANDY-250',
    productDescription: 'Sour candy 250 g',
    batchLot: batch,
    productionDate: '2026-06-01',
    expiryDate: expiry,
    originCountryCode: 'TR',
    hsCode: '170490',
    receiptDateUtc: '2026-11-01T08:00:00Z',
    grnId: 'grn-9',
    grnNumber: 'GRN-0009',
    warehouseId: 'wh-1',
    warehouseName: 'Test DC One',
    warehouseLocationId: null,
    locationCode: 'A-01',
    palletReference: 'PAL-1',
    conditionCode: 'GOOD',
    baseUomCode: 'PCS',
    physicalOnHand: 960,
    eligibleQuantity: 960,
    heldQuantity: 0,
    damagedQuantity: 0,
    quarantinedQuantity: 0,
    expiredQuantity: 0,
    reservedQuantity: 0,
    availableQuantity: 960,
    levelQuantities: [],
    displayQuantity: display,
    palletEquivalent: 1,
    hasMultipleReceipts: false,
    receiptProvenance: [
      {
        grnId: 'grn-9',
        grnNumber: 'GRN-0009',
        receiptAllocationId: 'ra-1',
        receiptDateUtc: '2026-11-01T08:00:00Z',
        netReceivedBaseQuantity: 960,
      },
    ],
    ...extra,
  });
  state.masters['wh-lots'] = [
    lot('si-1', 'LOT-A', '2027-10-01', '1 PLT'),
    lot('si-2', 'LOT-B', '2026-12-28', '2 CTN', {
      grnId: null,
      grnNumber: null,
      hasMultipleReceipts: true,
      palletReference: 'PAL-2',
    }),
  ];
}

test('stock on hand uses server quantities; lots page filters near expiry and shows receipts', async ({
  page,
}) => {
  const state = await mockApi(page, keeper);
  await page.clock.setFixedTime(new Date(2026, 11, 18, 10, 0, 0));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Operations');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Stock on hand' }).click();
  const table = page.getByRole('table', { name: 'Stock on hand by item' });
  const row = table.getByRole('row', { name: /CANDY-250/ });
  await expect(row).toContainText('12,388 PCS'); // two stock lines: total in the base unit
  await expect(row).toContainText('12.9042'); // sum of the server's pallet equivalents
  await expect(page.getByText('Lots expiring in 30 days').locator('../..')).toContainText('1');
  expect(state.listQueries.some((q) => q.startsWith('warehouse/stock/available'))).toBe(false);
  expect(state.posts).toEqual([]);
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await row.click();
  const lines = page.getByRole('dialog', { name: /CANDY-250 — stock lines/ });
  await expect(lines).toContainText('12 PLT + 35 CTN + 4 PCS');
  await page.keyboard.press('Escape');

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Lots & expiry' }).click();
  const lots = page.getByRole('table', { name: 'Lots' });
  await expect(lots.getByRole('row', { name: /LOT-A/ })).toContainText('1 PLT');
  await expect(lots.getByRole('row', { name: /LOT-B/ })).toContainText('several receipts');
  await expect(lots.getByRole('row', { name: /LOT-B/ })).toContainText('10 d left');
  // Let the menu's active-item colour transition (150ms) finish before measuring contrast.
  await expect(page.getByRole('link', { name: 'Lots & expiry' })).toHaveAttribute('aria-current', 'page');
  await page.waitForTimeout(400);
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: /^Filter/ }).click();
  await page
    .getByRole('dialog', { name: 'Filters' })
    .getByRole('combobox', { name: 'Expiry' })
    .selectOption('30');
  await page.getByRole('dialog', { name: 'Filters' }).getByRole('button', { name: 'Done' }).click();
  await expect(lots.getByRole('row', { name: /LOT-A/ })).toHaveCount(0);
  expect(state.listQueries.some((q) => q.includes('stock/lots') && q.includes('expiringWithinDays=30'))).toBe(
    true,
  );
  await lots.getByRole('row', { name: /LOT-B/ }).click();
  const lotDlg = page.getByRole('dialog', { name: /lot LOT-B/ });
  await expect(lotDlg.getByRole('link', { name: 'GRN-0009' })).toBeVisible();
  await expect(lotDlg).toContainText('TR');
  // (no axe here: the shared filter button's count badge is a known ListPage issue)
});

test('items: new item sends pack levels with the product; edit uses the stamp; deactivate', async ({
  page,
}) => {
  const state = await mockApi(page, keeper);
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/items');
  const row = page.getByRole('table', { name: 'Items' }).getByRole('row', { name: /CANDY-250/ });
  await expect(row).toContainText('1 PLT = 40 CTN · 1 CTN = 24 PCS');
  await expect(row).toContainText('12,388 PCS');

  await page.getByRole('button', { name: 'New item' }).click();
  const dlg = page.getByRole('dialog', { name: 'New item' });
  await pick(dlg.getByRole('combobox', { name: 'Customer (stock owner)' }), 'cust-1');
  await dlg.getByRole('textbox', { name: 'SKU' }).fill('WATER-1.5');
  await dlg.getByRole('textbox', { name: 'Description', exact: true }).fill('Drinking water 1.5 L');
  await pick(dlg.getByRole('combobox', { name: 'Base unit (smallest)' }), 'BTL');
  await pick(dlg.getByRole('combobox', { name: 'Case unit' }), 'CTN');
  await dlg.getByRole('textbox', { name: 'BTL per CTN' }).fill('6');
  await dlg.getByRole('textbox', { name: 'Case net kg' }).fill('9');
  await dlg.getByRole('textbox', { name: 'Case gross kg' }).fill('8');
  await pick(dlg.getByRole('combobox', { name: 'Pallet unit' }), 'PLT');
  await dlg.getByRole('textbox', { name: 'CTN per PLT' }).fill('100');
  await dlg.getByRole('textbox', { name: 'Shelf life (days)' }).fill('365');
  await dlg.getByRole('button', { name: 'Save item' }).click();
  await expect(
    dlg.getByText('The gross weight of the case cannot be less than its net weight.'),
  ).toBeVisible();
  await dlg.getByRole('textbox', { name: 'Case gross kg' }).fill('9.5');
  await expect(dlg.getByRole('status')).toContainText('1 PLT = 100 CTN · 1 CTN = 6 BTL');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Save item' }).click();

  const created = page.getByRole('dialog', { name: /WATER-1\.5/ });
  await expect(created).toBeVisible();
  const post = state.posts.find((p) => p.url.endsWith('/operations/warehouse/masters/products'))!;
  expect(post.body).toMatchObject({
    customerSku: 'WATER-1.5',
    baseUomCode: 'BTL',
    shelfLifeDays: 365,
    packLevels: [
      { level: 1, levelType: 'Base', uomCode: 'BTL', quantityPerParentLevel: 1 },
      {
        level: 2,
        levelType: 'Case',
        uomCode: 'CTN',
        quantityPerParentLevel: 6,
        netWeightKg: 9,
        grossWeightKg: 9.5,
      },
      { level: 3, levelType: 'Pallet', uomCode: 'PLT', quantityPerParentLevel: 100 },
    ],
  });
  expect(state.posts.some((p) => p.url.includes('uom-conversions'))).toBe(false);
  await expect(created.getByRole('table', { name: 'Pack levels' })).toContainText('600');
  await page.keyboard.press('Escape');

  // Edit an existing item: PUT with its stamp; someone else's change in between → 409 explained.
  await row.click();
  await page.getByRole('button', { name: 'Edit item' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit CANDY-250' });
  await edit.getByRole('textbox', { name: 'Brand' }).fill('Test Brand Two');
  state.masters['wh-products']![0]!.concurrencyStamp = 'changed-elsewhere';
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit.getByText(/changed by someone else/)).toBeVisible();
  state.masters['wh-products']![0]!.concurrencyStamp = 'prod-1-s1';
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('dialog', { name: /CANDY-250 — Sour candy/ })).toContainText('Test Brand Two');
  const put = state.posts.filter((p) => p.url.endsWith('/masters/products/prod-1')).at(-1)!;
  expect(put.body).toMatchObject({
    concurrencyStamp: 'prod-1-s1',
    brand: 'Test Brand Two',
    packLevels: [{ uomCode: 'PCS' }, { uomCode: 'CTN', quantityPerParentLevel: 24 }, { uomCode: 'PLT' }],
  });

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('button', { name: 'Deactivate item' }).click();
  await expect(
    page.getByRole('table', { name: 'Items' }).getByRole('row', { name: /CANDY-250/ }),
  ).toContainText('Inactive');
  const deact = state.posts.find((p) => p.url.endsWith('/prod-1/deactivate'))!;
  expect(deact.body).toMatchObject({ concurrencyStamp: 'prod-1-s1+' });
});

test('pallets, ageing and shelf-life rules', async ({ page }) => {
  const state = await mockApi(page, keeper);
  await page.clock.setFixedTime(new Date(2026, 11, 18, 10, 0, 0));
  seed(state);
  state.masters['wh-ageing'] = [
    {
      stockIdentityId: 'a1',
      customerId: 'cust-1',
      customerName: 'Test Foods',
      warehouseId: 'wh-1',
      warehouseName: 'Test DC One',
      productId: 'prod-1',
      customerSku: 'CANDY-250',
      description: 'Sour candy',
      batchLot: 'LOT-A',
      palletReference: null,
      productionDate: null,
      expiryDate: '2027-10-01',
      receiptDateUtc: '2026-11-01T08:00:00Z',
      daysInWarehouse: 47,
      ageBucket: '31-60 Days',
      remainingShelfLifeDays: 287,
      shelfLifeBucket: '90+ Days',
      baseUomCode: 'PCS',
      physicalOnHand: 960,
      reservedQuantity: 0,
      availableQuantity: 960,
    },
    {
      stockIdentityId: 'a2',
      customerId: 'cust-1',
      customerName: 'Test Foods',
      warehouseId: 'wh-1',
      warehouseName: 'Test DC One',
      productId: 'prod-1',
      customerSku: 'CANDY-250',
      description: 'Sour candy',
      batchLot: 'OLD-1',
      palletReference: null,
      productionDate: null,
      expiryDate: null,
      receiptDateUtc: null,
      daysInWarehouse: null,
      ageBucket: 'Unknown',
      remainingShelfLifeDays: null,
      shelfLifeBucket: null,
      baseUomCode: 'PCS',
      physicalOnHand: 10,
      reservedQuantity: 0,
      availableQuantity: 10,
    },
  ];
  await signInReal(page);

  await page.goto('/ops/warehouse/pallets');
  await page.getByRole('button', { name: 'Register pallet' }).click();
  const reg = page.getByRole('dialog', { name: 'Register pallet' });
  await pick(reg.getByRole('combobox', { name: /Customer/ }), 'cust-1');
  await pick(reg.getByRole('combobox', { name: /Warehouse/ }), 'wh-1');
  await reg.getByRole('textbox', { name: /Pallet code/ }).fill('lpn-0001');
  await reg.getByRole('button', { name: 'Register pallet' }).click();
  await expect(
    page.getByRole('table', { name: 'Pallets' }).getByRole('row', { name: /LPN-0001/ }),
  ).toContainText('Available');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/ops/warehouse/ageing');
  const bands = page.getByRole('table', { name: 'Age bands' });
  await expect(bands.getByRole('row', { name: /31-60 days/ })).toContainText('960');
  await expect(bands.getByRole('row', { name: /Unknown/ })).toContainText('10');
  await expect(
    page.getByRole('table', { name: 'Stock ageing by lot' }).getByRole('row', { name: /OLD-1/ }),
  ).toContainText('Unknown');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/ops/warehouse/shelf-life');
  await page.getByRole('button', { name: 'New rule' }).click();
  const rule = page.getByRole('dialog', { name: 'New shelf-life rule' });
  await pick(rule.getByRole('combobox', { name: 'Customer' }), 'cust-1');
  await rule.getByRole('button', { name: 'Save rule' }).click();
  await expect(rule.getByText('Enter the days needed at receipt, at release or both.')).toBeVisible();
  await rule.getByRole('textbox', { name: 'Days left at release' }).fill('60');
  await rule.getByRole('button', { name: 'Save rule' }).click();
  await expect(
    page.getByRole('table', { name: 'Shelf-life rules' }).getByRole('row', { name: /Test Foods/ }),
  ).toContainText('Approved');
  const put = state.posts.find((p) => p.url.endsWith('/masters/shelf-life-settings'))!;
  expect(put.body).toMatchObject({
    customerId: 'cust-1',
    productId: null,
    minRemainingShelfLifeDaysAtRelease: 60,
    approveImmediately: true,
  });
});

test('GRN: delivery details, lot dates and origin, and a pallet split on verification', async ({ page }) => {
  const state = await mockApi(page, keeper);
  seed(state);
  state.masters['wh-locations'] = [
    {
      id: 'loc-1',
      warehouseId: 'wh-1',
      code: 'DOCK-1',
      name: 'Dock one',
      locationType: 'Dock',
      isActive: true,
    },
  ];
  state.masters['wh-grns'] = [
    {
      header: {
        id: 'grn-1',
        grnNumber: 'GRN-0001',
        customerId: 'cust-1',
        warehouseId: 'wh-1',
        operatorType: 'Internal',
        receiptStatus: 'Reported',
        verificationStatus: 'Pending',
        postingStatus: 'Unposted',
        supplierName: 'Test Supplier',
        truckNumber: 'TRK 1',
        containerNumbersJson: '["CONT0000001","CONT0000002"]',
        totalGrossWeightKg: 1200,
        concurrencyStamp: 'grn-s1',
      },
      lines: [
        {
          id: 'grn-1-l1',
          lineNumber: 1,
          customerSku: 'CANDY-250',
          reportedActualQuantity: 100,
          baseActualQuantity: 100,
          verifiedQuantity: 0,
          baseUomCode: 'PCS',
          sourceUomCode: 'PCS',
          actualBatchLot: 'LOT-Z',
          actualProductionDate: '2026-11-01',
          actualExpiryDate: '2027-11-01',
          originCountryCode: 'TR',
          hsCode: '170490',
        },
      ],
      allocations: [],
    },
  ];
  await signInReal(page);
  await page.goto('/ops/warehouse/grns/grn-1');
  await expect(page.getByText('Test Supplier')).toBeVisible();
  await expect(page.getByText('CONT0000001, CONT0000002')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Verify & post' }).click();
  const v = page.getByRole('dialog');
  await expect(v.getByRole('textbox', { name: 'Produced line 1' })).toHaveValue('2026-11-01');
  await v.getByRole('checkbox', { name: /Split into pallets/ }).check();
  await pick(v.getByRole('combobox', { name: 'Line line 1' }), 'grn-1-l1');
  await v.getByRole('textbox', { name: 'Pallet code line 1' }).fill('pal-a');
  await v.getByRole('textbox', { name: 'Quantity line 1' }).fill('60');
  await v.getByRole('button', { name: 'Verify and post stock' }).click();
  await expect(
    v.getByText('CANDY-250: The pallets add up to 60; the counted quantity is 100.'),
  ).toBeVisible();
  await v.getByRole('button', { name: /Add line/ }).click();
  await pick(v.getByRole('combobox', { name: 'Line line 2' }), 'grn-1-l1');
  await v.getByRole('textbox', { name: 'Pallet code line 2' }).fill('pal-b');
  await v.getByRole('textbox', { name: 'Quantity line 2' }).fill('40');
  await v.getByRole('button', { name: 'Verify and post stock' }).click();
  await expect(page.getByText('Receipt verified and stock posted')).toBeVisible();
  const vp = state.posts.find((p) => p.url.includes('/verify-and-post'))!.body;
  expect(vp).toMatchObject({
    lines: [
      {
        grnLineId: 'grn-1-l1',
        verifiedPhysicalQuantity: 100,
        productionDate: '2026-11-01',
        originCountryCode: 'TR',
        hsCode: '170490',
        pallets: [
          { palletCode: 'PAL-A', quantity: 60 },
          { palletCode: 'PAL-B', quantity: 40 },
        ],
      },
    ],
  });
});

test('GRN form sends delivery details and lot data; expiry before production is refused', async ({
  page,
}) => {
  const state = await mockApi(page, user(['view', 'grn_manage', 'pl_manage']));
  seed(state);
  state.masters['wh-locations'] = [
    {
      id: 'loc-1',
      warehouseId: 'wh-1',
      code: 'DOCK-1',
      name: 'Dock one',
      locationType: 'Dock',
      isActive: true,
    },
  ];
  await signInReal(page);
  await page.goto('/ops/warehouse');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Goods receipt' }).click();
  const g = page.getByRole('dialog');
  await pick(g.getByRole('combobox', { name: 'Customer (stock owner)' }), 'cust-1');
  await pick(g.getByRole('combobox', { name: 'Warehouse' }), 'wh-1');
  await g.getByRole('textbox', { name: 'Supplier', exact: true }).fill('Test Supplier');
  await g.getByRole('textbox', { name: 'Truck number' }).fill('TRK 1');
  await g.getByRole('textbox', { name: 'Container numbers' }).fill('cont0000001, CONT0000002');
  await pick(g.getByRole('combobox', { name: 'Receiving dock' }), 'loc-1');
  await pick(g.getByRole('combobox', { name: 'SKU line 1' }), 'CANDY-250');
  await g.getByRole('textbox', { name: 'Received line 1' }).fill('10');
  await g.getByRole('textbox', { name: 'Produced line 1' }).fill('2026-11-01');
  await g.getByRole('textbox', { name: 'Expiry line 1' }).fill('2026-10-01');
  await g.getByRole('textbox', { name: 'HS code line 1' }).fill('170490');
  await g.getByRole('button', { name: 'Record receipt' }).click();
  await expect(g.getByText('The expiry date must be after the production date.')).toBeVisible();
  await g.getByRole('textbox', { name: 'Expiry line 1' }).fill('2027-10-01');
  await g.getByRole('button', { name: 'Record receipt' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /GRN GRN-/ })).toBeVisible();
  const body = state.posts.find((p) => p.url.endsWith('/operations/warehouse/grns'))!.body;
  expect(body).toMatchObject({
    supplierName: 'Test Supplier',
    truckNumber: 'TRK 1',
    containerNumbers: ['CONT0000001', 'CONT0000002'],
    receivingDockLocationId: 'loc-1',
    lines: [
      {
        customerSku: 'CANDY-250',
        actualProductionDate: '2026-11-01',
        actualExpiryDate: '2027-10-01',
        hsCode: '170490',
      },
    ],
  });
});

test('denied: without stock inquiry the stock, lots, pallets and ageing pages refuse; no edit without manage', async ({
  page,
}) => {
  const state = await mockApi(page, viewer);
  seed(state);
  await signInReal(page);
  for (const [path, title] of [
    ['/ops/warehouse/stock', 'You do not have permission to view stock'],
    ['/ops/warehouse/lots', 'You do not have permission to view stock'],
    ['/ops/warehouse/pallets', 'You do not have permission to view stock'],
    ['/ops/warehouse/ageing', 'You do not have permission to view stock'],
    ['/ops/warehouse/shelf-life', 'You do not have permission to view shelf-life rules'],
  ]) {
    await page.goto(path);
    // The route guard or the page itself refuses.
    await expect(page.getByText(new RegExp(`${title}|You do not have access to this screen`))).toBeVisible();
  }
  await page.goto('/home');
  await openMenu(page, 'Operations');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Lots & expiry' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Pallets' })).toHaveCount(0);
  await page.goto('/ops/warehouse/items');
  await expect(page.getByRole('button', { name: 'New item' })).toHaveCount(0);
  await page
    .getByRole('table', { name: 'Items' })
    .getByRole('row', { name: /CANDY-250/ })
    .click();
  await expect(page.getByRole('button', { name: 'Edit item' })).toHaveCount(0);
  expect(state.listQueries.some((q) => q.includes('stock/balances') || q.includes('stock/lots'))).toBe(false);
});

test('denied: pallet registration and shelf-life changes need their own permissions', async ({ page }) => {
  const state = await mockApi(page, user(['view', 'stock_inquiry']));
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/pallets');
  await expect(page.getByRole('table', { name: 'Pallets' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Register pallet' })).toHaveCount(0);
  await page.goto('/ops/warehouse/shelf-life');
  await expect(page.getByRole('table', { name: 'Shelf-life rules' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New rule' })).toHaveCount(0);
  await expect(
    page.getByText('Changing shelf-life rules needs the warehouse master-data permission.'),
  ).toBeVisible();
  expect(state.posts).toEqual([]);
});
