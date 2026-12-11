import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-03-D: warehouse (OP010) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const W = (s: string) => `operations.warehouse.${s}`;
const keeper = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'view',
      'pl_manage',
      'pl_import',
      'sku_autocreate',
      'grn_manage',
      'verify',
      'stock_post',
      'outbound_view',
      'outbound_manage',
      'outbound_approve',
      'reserve',
      'stock_inquiry',
      'movement_view',
    ].map(W),
    'master.warehouse.view',
    'master.reference.view',
    'master.customer.view',
  ],
};

function seed(state: MockState) {
  state.masters.warehouses = [
    { id: 'wh-1', code: 'JAFZA', name: 'Jebel Ali DC', status: 'Active', concurrencyStamp: 'w' },
  ];
  state.masters.uoms = [
    { id: 'u-1', code: 'CTN', name: 'Carton', isActive: true },
    { id: 'u-2', code: 'PCS', name: 'Pieces', isActive: true },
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
  state.masters['wh-products'] = [
    {
      id: 'prod-1',
      stockOwnerCustomerId: 'cust-1',
      customerSku: 'SKU-100',
      description: 'Bottled water 24x500ml',
      baseUomCode: 'CTN',
      trackBatch: false,
      trackExpiry: false,
      trackSerial: false,
      isActive: true,
    },
  ];
  state.masters['wh-locations'] = [
    {
      id: 'loc-1',
      warehouseId: 'wh-1',
      zoneId: null,
      code: 'A-01',
      name: 'Aisle A bay 1',
      locationType: 'Rack',
      isActive: true,
      concurrencyStamp: 'l',
    },
  ];
}

test('warehouse: product list → goods receipt → verify & post → stock → outbound approved and reserved', async ({
  page,
}) => {
  const state = await mockApi(page, keeper);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Operations');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Warehouse' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Warehouse' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Product list with a searchable customer/warehouse and an editable line grid.
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Product list' }).click();
  const pl = page.getByRole('dialog');
  await pl.getByRole('button', { name: 'Save product list' }).click();
  await expect(pl.getByText('Choose the customer and the warehouse.')).toBeVisible();
  await pick(pl.getByRole('combobox', { name: 'Customer (stock owner)' }), 'cust-1');
  await pick(pl.getByRole('combobox', { name: 'Warehouse' }), 'wh-1');
  await pick(pl.getByRole('combobox', { name: 'SKU line 1' }), 'SKU-100');
  await pl.getByRole('textbox', { name: 'Quantity line 1' }).fill('50');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await pl.getByRole('button', { name: 'Save product list' }).click();

  await expect(page.getByRole('heading', { level: 1, name: /^Product list PL-/ })).toBeVisible();
  const created = state.posts.find((p) => p.url.endsWith('/operations/warehouse/product-lists'))!;
  expect(created.body).toMatchObject({
    customerId: 'cust-1',
    warehouseId: 'wh-1',
    plNumber: null,
    confirmImmediately: true,
    lines: [{ customerSku: 'SKU-100', expectedQuantity: 50, sourceUomCode: 'CTN' }],
  });
  expect(String((created.body as { idempotencyKey: string }).idempotencyKey)).toMatch(/.{8,}/);

  // Receive goods against the list: lines come pre-filled from the product list.
  await page.getByRole('button', { name: 'Receive goods' }).click();
  const grn = page.getByRole('dialog');
  await expect(grn.getByRole('textbox', { name: 'Received line 1' })).toHaveValue('50');
  await grn.getByRole('textbox', { name: 'Damaged line 1' }).fill('60');
  await grn.getByRole('button', { name: 'Record receipt' }).click();
  await expect(grn.getByText(/cannot be negative|must equal/)).toBeVisible();
  await grn.getByRole('textbox', { name: 'Damaged line 1' }).fill('0');
  await pick(grn.getByRole('combobox', { name: 'Location line 1' }), 'loc-1');
  await grn.getByRole('button', { name: 'Record receipt' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'GRN GRN-0001' })).toBeVisible();
  const grnBody = state.posts.find((p) => p.url.endsWith('/operations/warehouse/grns'))!.body;
  expect(grnBody).toMatchObject({
    warehouseId: 'wh-1',
    customerId: 'cust-1',
    operatorType: 'Internal',
    lines: [{ customerSku: 'SKU-100', reportedGoodQuantity: 50, productListLineId: 'pl-1-l1' }],
  });

  await page.getByRole('button', { name: 'Verify & post' }).click();
  const verify = page.getByRole('dialog');
  await expect(verify.getByRole('textbox', { name: 'Counted line 1' })).toHaveValue('50');
  await verify.getByRole('button', { name: 'Verify and post stock' }).click();
  await expect(page.getByText('Receipt verified and stock posted')).toBeVisible();
  await expect(page.getByText('Stock: Posted')).toBeVisible();
  const vp = state.posts.find((p) => p.url.includes('/verify-and-post'))!.body;
  expect(vp).toMatchObject({
    concurrencyStamp: 'grn-s1',
    postStockImmediately: true,
    lines: [{ grnLineId: 'grn-1-l1', verifiedPhysicalQuantity: 50, eligibleQuantity: 50 }],
  });

  // Stock tab shows the posted quantity.
  await page.getByRole('link', { name: 'Warehouse' }).first().click();
  await page.getByRole('tab', { name: 'Stock' }).click();
  const onHand = page.getByRole('table', { name: 'Stock on hand' });
  await expect(onHand.getByText('SKU-100')).toBeVisible();

  // Outbound: create (submitted), approve, reserve.
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Outbound request' }).click();
  const out = page.getByRole('dialog');
  await pick(out.getByRole('combobox', { name: 'Customer (stock owner)' }), 'cust-1');
  await pick(out.getByRole('combobox', { name: 'Warehouse' }), 'wh-1');
  await pick(out.getByRole('combobox', { name: 'SKU line 1' }), 'SKU-100');
  await out.getByRole('textbox', { name: 'Quantity line 1' }).fill('20');
  await out.getByRole('button', { name: 'Save request' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Outbound OUT-/ })).toBeVisible();

  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Request approved')).toBeVisible();

  await page.getByRole('button', { name: 'Reserve stock' }).click();
  const res = page.getByRole('dialog');
  await res.getByRole('textbox', { name: 'Reserve line 1' }).fill('20');
  await res.getByRole('button', { name: 'Reserve', exact: true }).click();
  await expect(page.getByText('Stock reserved')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Reservations' }).getByText('SKU-100')).toBeVisible();
  expect(state.masters['wh-stock'][0]).toMatchObject({ availableQuantity: 30, reservedQuantity: 20 });
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('warehouse: reserving more than the free stock is refused by the server and explained', async ({
  page,
}) => {
  const state = await mockApi(page, keeper);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  state.masters['wh-stock'] = [
    {
      stockIdentityId: 'si-1',
      stockOwnerCustomerId: 'cust-1',
      customerId: 'cust-1',
      warehouseId: 'wh-1',
      productId: 'prod-1',
      customerSku: 'SKU-100',
      baseUomCode: 'CTN',
      conditionCode: 'GOOD',
      physicalOnHand: 5,
      eligibleQuantity: 5,
      reservedQuantity: 0,
      availableQuantity: 5,
      isExpired: false,
    },
  ];
  state.masters['wh-outs'] = [
    {
      header: {
        id: 'out-1',
        requestNumber: 'OUT-1',
        customerId: 'cust-1',
        warehouseId: 'wh-1',
        approvalStatus: 'Approved',
        reservationStatus: 'Unreserved',
        requestedQty: 9,
        concurrencyStamp: 'o1',
      },
      lines: [
        {
          id: 'ol-1',
          lineNumber: 1,
          customerSku: 'SKU-100',
          requestedQuantity: 9,
          approvedQuantity: 9,
          reservedQuantity: 0,
          sourceUomCode: 'CTN',
        },
      ],
      reservations: [],
    },
  ];
  await signInReal(page);
  await page.goto('/ops/warehouse/outbound/out-1');
  await page.getByRole('button', { name: 'Reserve stock' }).click();
  const res = page.getByRole('dialog');
  await res.getByRole('textbox', { name: 'Reserve line 1' }).fill('9');
  await res.getByRole('button', { name: 'Reserve', exact: true }).click();
  await expect(res.getByText('Not enough free stock for SKU-100.')).toBeVisible();
  expect(state.masters['wh-stock'][0]).toMatchObject({ availableQuantity: 5, reservedQuantity: 0 });
});

test('warehouse: a product list imported from a CSV file is checked row by row before it is created', async ({
  page,
}) => {
  const state = await mockApi(page, keeper);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse');
  await page.getByRole('button', { name: 'More actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Import file' }).click();
  const dlg = page.getByRole('dialog');
  await pick(dlg.getByRole('combobox', { name: 'Customer (stock owner)' }), 'cust-1');
  await pick(dlg.getByRole('combobox', { name: 'Warehouse' }), 'wh-1');
  await dlg.getByRole('textbox', { name: 'Customer document reference' }).fill('ACME-ASN-42');
  await dlg.getByLabel('Spreadsheet').setInputFiles({
    name: 'asn-42.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('SKU,Quantity,UOM\nSKU-100,12,CTN\nSKU-NEW,3,PCS\n'),
  });
  await dlg.getByRole('button', { name: 'Read file' }).click();
  const rows = dlg.getByRole('table', { name: 'Imported rows' });
  await expect(rows.getByText('SKU-NEW')).toBeVisible();
  await expect(rows.getByText('SKU is not in the product master.')).toBeVisible();
  await expect(dlg.getByText('1 new SKUs')).toBeVisible();
  const staged = state.posts.find((p) => p.url.endsWith('/imports/stage'))!.body;
  expect(staged).toMatchObject({
    customerId: 'cust-1',
    warehouseId: 'wh-1',
    documentType: 'ProductList',
    sourceFileName: 'asn-42.csv',
    sourceDocumentRef: 'ACME-ASN-42',
    fileFormat: 'CSV',
    base64FileContent: null,
    headerRowIndex: 1,
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Without auto-create the server refuses new SKUs; the reason is shown.
  await dlg.getByRole('button', { name: 'Create product list' }).click();
  await expect(dlg.getByText(/new SKUs/).last()).toBeVisible();
  await dlg.getByRole('checkbox', { name: /Create the new SKUs/ }).check();
  await dlg.getByRole('button', { name: 'Create product list' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Product list PL-IMP-1' })).toBeVisible();
  expect(state.posts.filter((p) => p.url.endsWith('/imports/ib-1/confirm')).at(-1)!.body).toMatchObject({
    concurrencyStamp: 'ib-s1',
    autoCreateMissingSkus: true,
  });
});

test('warehouse: hidden from the menu and denied without operations.warehouse.view', async ({ page }) => {
  await mockApi(page, { userCategory: 'Internal', mfa: 'none', permissions: ['operations.job.view'] });
  await signInReal(page);
  await page.goto('/home');
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Warehouse' }),
  ).toHaveCount(0);
  await page.goto('/ops/warehouse');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
});
