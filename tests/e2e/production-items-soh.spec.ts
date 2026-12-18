import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** WH-ITEM-SOH: warehouse items with three pack levels, and stock on hand in pallets + cases + pieces. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const W = (s: string) => `operations.warehouse.${s}`;
const keeper = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...['view', 'manage', 'stock_inquiry', 'restricted_stock_view'].map(W),
    'master.reference.view',
    'master.reference.manage',
    'master.customer.view',
    'master.warehouse.view',
  ],
};

const iso = (days: number) => {
  const d = new Date(2026, 11, 18 + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function seed(state: MockState) {
  state.masters.warehouses = [
    { id: 'wh-1', code: 'JAFZA', name: 'Jebel Ali DC', status: 'Active', concurrencyStamp: 'w' },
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
      customerCode: 'ACME',
      code: 'ACME',
      name: 'Acme Foods',
      legalName: 'Acme Foods',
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
      barcode: '7240000000001',
      originCountryCode: 'AE',
      hsCode: '170490',
      trackBatch: true,
      trackExpiry: true,
      trackSerial: false,
      isActive: true,
    },
  ];
  state.masters['uom-conversions'] = [
    { id: 'c1', productId: 'prod-1', fromUomCode: 'CTN', toUomCode: 'PCS', factor: 24, isActive: true },
    { id: 'c2', productId: 'prod-1', fromUomCode: 'PLT', toUomCode: 'PCS', factor: 960, isActive: true },
  ];
  const line = (id: string, batch: string, onHand: number, expiry: string, condition = 'GOOD') => ({
    stockIdentityId: id,
    stockOwnerCustomerId: 'cust-1',
    warehouseId: 'wh-1',
    productId: 'prod-1',
    customerSku: 'CANDY-250',
    baseUomCode: 'PCS',
    conditionCode: condition,
    batchLot: batch,
    expiryDate: expiry,
    serialNumber: null,
    warehouseLocationId: null,
    physicalOnHand: onHand,
    eligibleQuantity: onHand,
    reservedQuantity: 0,
    availableQuantity: condition === 'GOOD' ? onHand : 0,
    isExpired: false,
  });
  state.masters['wh-stock'] = [
    line('si-1', 'LOT-A', 12 * 960 + 35 * 24 + 4, iso(300)),
    line('si-2', 'LOT-B', 48, iso(10)),
    line('si-3', 'LOT-C', 24, iso(200), 'DAMAGED'),
  ];
}

test('stock on hand shows pallets + cases + pieces by item and by batch', async ({ page }) => {
  const state = await mockApi(page, keeper);
  await page.clock.setFixedTime(new Date(2026, 11, 18, 10, 0, 0));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Operations');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Stock on hand' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Stock on hand/ })).toBeVisible();

  const table = page.getByRole('table', { name: 'Stock on hand by item' });
  const row = table.getByRole('row', { name: /CANDY-250/ });
  await expect(row).toContainText('12 PLT + 38 CTN + 4 PCS');
  await expect(row).toContainText('12 PLT + 37 CTN + 4 PCS'); // free: the damaged case is not usable
  await expect(page.getByText('Batches expiring in 30 days').locator('../..')).toContainText('1');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('combobox', { name: 'Group' }).selectOption('batch');
  const batches = page.getByRole('table', { name: 'Stock on hand by batch' });
  await expect(batches.getByRole('row', { name: /LOT-B/ })).toContainText('2 CTN');
  await expect(batches.getByRole('row', { name: /LOT-B/ })).toContainText('10 d');
  await expect(batches.getByRole('row', { name: /LOT-C/ })).toContainText('Damaged');
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('items: pack levels shown, new item saves three levels as direct conversions', async ({ page }) => {
  const state = await mockApi(page, keeper);
  await page.clock.setFixedTime(new Date(2026, 11, 18, 10, 0, 0));
  seed(state);
  await signInReal(page);
  await page.goto('/ops/warehouse/items');
  await expect(page.getByRole('heading', { level: 1, name: /Items/ })).toBeVisible();
  const row = page.getByRole('table', { name: 'Items' }).getByRole('row', { name: /CANDY-250/ });
  await expect(row).toContainText('1 PLT = 40 CTN · 1 CTN = 24 PCS');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'New item' }).click();
  const dlg = page.getByRole('dialog', { name: 'New item' });
  await dlg.getByRole('button', { name: 'Save item' }).click();
  await expect(dlg.getByText('Enter the customer, SKU, description and base unit.')).toBeVisible();
  await pick(dlg.getByRole('combobox', { name: 'Customer (stock owner)' }), 'cust-1');
  await dlg.getByRole('textbox', { name: 'SKU' }).fill('WATER-1.5');
  await dlg.getByRole('textbox', { name: 'Description', exact: true }).fill('Drinking water 1.5 L');
  await pick(dlg.getByRole('combobox', { name: 'Base unit (smallest)' }), 'BTL');
  await pick(dlg.getByRole('combobox', { name: 'Case unit' }), 'CTN');
  await dlg.getByRole('textbox', { name: 'BTL per CTN' }).fill('6');
  await pick(dlg.getByRole('combobox', { name: 'Pallet unit' }), 'PLT');
  await dlg.getByRole('textbox', { name: 'CTN per PLT' }).fill('100');
  await expect(dlg.getByRole('status')).toContainText('1 PLT = 100 CTN · 1 CTN = 6 BTL · 1 PLT = 600 BTL');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Save item' }).click();

  await expect(page.getByRole('dialog', { name: /WATER-1\.5/ })).toBeVisible();
  const product = state.posts.find((p) => p.url.endsWith('/operations/warehouse/masters/products'))!;
  expect(product.body).toMatchObject({
    stockOwnerCustomerId: 'cust-1',
    customerSku: 'WATER-1.5',
    baseUomCode: 'BTL',
    trackBatch: true,
    trackExpiry: true,
  });
  const convs = state.posts.filter((p) => p.url === '/api/v1/master/uom-conversions').map((p) => p.body);
  expect(convs).toEqual([
    expect.objectContaining({ productId: 'prod-2', fromUomCode: 'CTN', toUomCode: 'BTL', factor: 6 }),
    expect.objectContaining({ productId: 'prod-2', fromUomCode: 'PLT', toUomCode: 'BTL', factor: 600 }),
  ]);
  await expect(page.getByRole('dialog', { name: /WATER-1\.5/ })).toContainText(
    '1 PLT = 100 CTN · 1 CTN = 6 BTL',
  );
});
