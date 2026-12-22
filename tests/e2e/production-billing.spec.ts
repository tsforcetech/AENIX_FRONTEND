import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-03-E: billing workbench (OP011) against a simulated AENIX API. No GL posting anywhere. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const B = (s: string) => `operations.billing.${s}`;
const biller = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'view',
      'prepare',
      'reserve',
      'release',
      'correct',
      'confirm',
      'history_view',
      'profitability_view',
      'exception_manage',
    ].map(B),
    'master.customer.view',
    'operations.job.view',
  ],
};

const charge = (id: string, n: string, qty: number, rate: number, extra: Record<string, unknown> = {}) => ({
  id,
  chargeNumber: n,
  direction: 'CustomerCharge',
  chargeSourceModule: 'Storage',
  customerId: 'cust-1',
  vendorId: null,
  warehouseId: null,
  jobId: null,
  chargeTypeCode: 'STORAGE',
  pricingDimension: 'PalletDay',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  eligibleQuantity: qty,
  uomCode: 'PLT',
  unitRate: rate,
  currencyCode: 'AED',
  eligibleAmount: qty * rate,
  reservedQuantity: 0,
  reservedAmount: 0,
  allocatedQuantity: 0,
  allocatedAmount: 0,
  taxReadinessStatus: 'PendingFin001',
  eligibilityState: 'Eligible',
  isHistoricallyUnresolved: false,
  concurrencyStamp: `cs-${id}`,
  createdAtUtc: '2026-12-01T00:00:00Z',
  ...extra,
});

function seed(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      name: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
  state.masters['bill-charges'] = [
    charge('ch-1', 'CHG-0001', 10, 25),
    charge('ch-2', 'CHG-0002', 4, 50),
    charge('ch-3', 'CHG-0003', 2, 10, { currencyCode: 'USD' }),
  ];
}

test('billing: select charges, preview, reserve for invoicing, then cancel to release them', async ({
  page,
}) => {
  const state = await mockApi(page, biller);
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Operations');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Billing workbench' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Billing workbench' })).toBeVisible();
  await expect(page.getByRole('note').first()).toContainText('nothing here posts to the ledger');
  const table = page.getByRole('table', { name: 'Unbilled charges' });
  await expect(table.getByText('CHG-0001')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Mixed currencies cannot be billed together.
  await page.getByRole('checkbox', { name: 'Select CHG-0001' }).check();
  await page.getByRole('checkbox', { name: 'Select CHG-0003' }).check();
  await expect(page.getByRole('button', { name: 'Prepare invoice' })).toBeDisabled();
  await expect(page.getByText(/must share direction/)).toBeVisible();
  await page.getByRole('checkbox', { name: 'Select CHG-0003' }).uncheck();
  await page.getByRole('checkbox', { name: 'Select CHG-0002' }).check();
  await expect(page.getByText('2 selected · AED 450.00')).toBeVisible();

  await page.getByRole('button', { name: 'Prepare invoice' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: 'Bill now line 1' }).fill('12');
  await dlg.getByRole('button', { name: 'Preview' }).click();
  await expect(dlg.getByText('More than the unbilled quantity.')).toBeVisible();
  await dlg.getByRole('textbox', { name: 'Bill now line 1' }).fill('6');
  await dlg.getByRole('button', { name: 'Preview' }).click();
  await expect(dlg.getByText('Subtotal AED 350.00')).toBeVisible();
  await expect(dlg.getByText(/PendingFin001: Statutory VAT/)).toBeVisible();
  const preview = state.posts.at(-1)!.body as Record<string, unknown>;
  expect(preview).toMatchObject({
    direction: 'CustomerCharge',
    customerId: 'cust-1',
    currencyCode: 'AED',
    reserveImmediately: false,
    selections: [
      { chargeId: 'ch-1', selectedQuantity: 6 },
      { chargeId: 'ch-2', selectedQuantity: 4 },
    ],
  });
  expect(preview.selections).not.toContainEqual(
    expect.objectContaining({ selectedAmount: expect.anything() }),
  );
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await dlg.getByRole('button', { name: 'Reserve for invoicing' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparation PREP-20261208-000001' }),
  ).toBeVisible();
  const reserved = state.posts.at(-1)!.body as Record<string, unknown>;
  expect(reserved).toMatchObject({
    reserveImmediately: true,
    expectedPreparationFingerprint: 'fp-ch-1:6|ch-2:4',
  });
  expect(String(reserved.idempotencyKey)).toMatch(/.{8,}/);
  expect(state.masters['bill-charges'][0]).toMatchObject({
    reservedQuantity: 6,
    eligibilityState: 'PartiallyReserved',
  });
  expect(state.masters['bill-charges'][1]).toMatchObject({ eligibilityState: 'Reserved' });

  await page.getByRole('button', { name: 'Cancel preparation' }).click();
  const cancel = page.getByRole('dialog');
  await cancel.getByRole('textbox', { name: 'Reason' }).fill('Customer asked to bill next month');
  await cancel.getByRole('button', { name: 'Cancel preparation' }).click();
  await expect(page.getByText('Preparation cancelled')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    concurrencyStamp: 'ps-1',
    reason: 'Customer asked to bill next month',
  });
  expect(state.masters['bill-charges'][0]).toMatchObject({
    reservedQuantity: 0,
    eligibilityState: 'Eligible',
  });

  // It is listed by the server (BE-052).
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Preparations' }).click();
  await expect(page.getByRole('link', { name: 'PREP-20261208-000001' })).toBeVisible();
});

test('billing: a charge is corrected with its stamp and a one-time event key', async ({ page }) => {
  const state = await mockApi(page, biller);
  seed(state);
  await signInReal(page);
  await page.goto('/ops/billing/charges/ch-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Charge CHG-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'Correct' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: 'Corrected quantity' }).fill('8');
  await dlg.getByRole('textbox', { name: 'Reason' }).fill('Two pallets left early');
  await dlg.getByRole('textbox', { name: 'Correction source type' }).fill('Manual');
  await dlg.getByRole('button', { name: 'Save correction' }).click();
  await expect(page.getByText('Charge corrected')).toBeVisible();
  const body = state.posts.at(-1)!.body as Record<string, unknown>;
  expect(body).toMatchObject({
    concurrencyStamp: 'cs-ch-1',
    correctedAmount: null,
    reason: 'Two pallets left early',
    correctionSourceType: 'Manual',
  });
  expect(Number(body.correctedQuantity)).toBe(8);
  expect(String(body.correctionEventKey)).toMatch(/.{8,}/);
  await expect(
    page.getByRole('table', { name: 'Corrections' }).getByText('Two pallets left early'),
  ).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('billing: hidden from the menu and denied without operations.billing.view', async ({ page }) => {
  await mockApi(page, { userCategory: 'Internal', mfa: 'none', permissions: ['operations.job.view'] });
  await signInReal(page);
  await page.goto('/home');
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Billing workbench' }),
  ).toHaveCount(0);
  await page.goto('/ops/billing');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
});
