import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-02-B: rate cards, price lists, rate lookup and override requests against a simulated API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const pricer = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'pricing.selling_rate.view',
    'pricing.selling_rate.manage',
    'pricing.price_list.view',
    'pricing.price_list.manage',
    'pricing.buying_rate.view',
    'pricing.history.view',
    'pricing.override',
    'master.customer.view',
    'master.service.view',
  ],
};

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
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters['price-lists'] = [
    {
      id: 'pl-1',
      code: 'STD-2026',
      name: 'Standard 2026',
      description: null,
      currency: 'AED',
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      status: 'Active',
      version: 1,
      concurrencyStamp: 'pl-s',
      lines: [],
      assignedCustomerIds: [],
    },
  ];
  state.masters['rate-history'] = [
    {
      id: 'h-1',
      version: 1,
      status: 'Active',
      effectiveFrom: '2026-01-01',
      createdAtUtc: '2026-01-01T00:00:00Z',
    },
  ];
  const cand = (n: number, r: number) => ({
    rateLineId: `rl-${n}`,
    rateCardId: `rc-${n}`,
    rateCardCode: `CARD-${n}`,
    rateCardName: `Card ${n}`,
    rateSourceType: 'CustomerRateCard',
    serviceId: 'svc-1',
    serviceCode: 'STOR',
    serviceName: 'Storage',
    unitRate: r,
    currency: 'AED',
    unitOfMeasure: 'PLT',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    rateVersion: 2,
  });
  state.masters['rate-candidates'] = [cand(1, 12.5), cand(2, 11)];
}

test('pricing: create a selling rate card, add a rate, edit and deactivate it', async ({ page }) => {
  const state = await mockApi(page, pricer);
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Items & pricing');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Selling rate cards' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Selling rate cards' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'New' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: 'Code' }).fill('ACME-2026');
  await dlg.getByRole('textbox', { name: 'Name' }).fill('Acme 2026');
  await pick(dlg.getByLabel('Customer', { exact: true }), 'cust-1');
  await dlg.getByLabel('Currency').fill('AED');
  await dlg.getByLabel('Effective from').fill('2026-12-01');
  await dlg.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ACME-2026 · Acme 2026' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    code: 'ACME-2026',
    customerId: 'cust-1',
    currency: 'AED',
    effectiveFrom: '2026-12-01',
    lines: null,
  });

  await page.getByRole('button', { name: 'Add rate' }).click();
  const add = page.getByRole('dialog');
  await pick(add.getByLabel('Service'), 'svc-1');
  await add.getByLabel('Unit of measure').fill('PLT');
  await add.getByLabel('Unit rate').fill('12.5');
  await add.getByRole('button', { name: 'Add rate' }).click();
  await expect(page.getByText('Rate added')).toBeVisible();
  expect(state.posts.at(-1)!.url).toContain('/lines?concurrencyStamp=rc-1');
  expect(state.posts.at(-1)!.body).toMatchObject({
    serviceId: 'svc-1',
    unitOfMeasure: 'PLT',
    unitRate: '12.5',
  });
  await expect(page.getByRole('table', { name: 'Rates' }).getByText('AED 12.50 / PLT')).toBeVisible();
  await expect(page.getByText('v2', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog');
  await edit.getByRole('textbox', { name: 'Name' }).fill('Acme 2026 revised');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ACME-2026 · Acme 2026 revised' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({ name: 'Acme 2026 revised', concurrencyStamp: 'rc-1+' });

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Selling rate card deactivated')).toBeVisible();
  expect(state.posts.at(-1)!.url).toContain('/deactivate?concurrencyStamp=rc-1%2B%2B');
  await expect(page.getByRole('button', { name: 'Add rate' })).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Version history' }).getByText('v1')).toBeVisible();
});

test('pricing: a price list is assigned to a customer and removed again', async ({ page }) => {
  const state = await mockApi(page, pricer);
  seed(state);
  await signInReal(page);
  await page.goto('/pricing/price-lists');
  await page.getByRole('link', { name: 'Open STD-2026' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'STD-2026 · Standard 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'Assign customer' }).click();
  const dlg = page.getByRole('dialog');
  await pick(dlg.getByLabel('Customer', { exact: true }), 'cust-1');
  await dlg.getByLabel('Effective from').fill('2026-12-01');
  await dlg.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByText('Customer assigned')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/pricing/price-lists/pl-1/customers',
    body: { customerId: 'cust-1', effectiveFrom: '2026-12-01' },
  });
  const assigned = page.getByRole('table', { name: 'Assigned customers' });
  await expect(assigned.getByText('ACME · Acme Trading')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await assigned.getByRole('button', { name: 'Remove ACME · Acme Trading' }).click();
  await expect(page.getByText('Customer removed')).toBeVisible();
  await expect(page.getByText('Not assigned — offered as the standard list')).toBeVisible();
});

test('pricing: rate lookup shows several matches side by side and records an override request', async ({
  page,
}) => {
  const state = await mockApi(page, pricer);
  seed(state);
  await signInReal(page);
  await page.goto('/pricing/lookup');
  await expect(page.getByRole('heading', { level: 1, name: 'Rate lookup' })).toBeVisible();
  await pick(page.getByLabel('Service'), 'svc-1');
  await pick(page.getByLabel('Customer'), 'cust-1');
  await page.getByRole('button', { name: 'Find rates' }).click();
  await expect(page.getByText('Multiple Matches')).toBeVisible();
  await expect(page.getByText(/RATE-001/)).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    rateType: 'Selling',
    serviceId: 'svc-1',
    customerId: 'cust-1',
  });
  const table = page.getByRole('table', { name: 'Matching rates' });
  await expect(table.getByText('AED 12.50 / PLT')).toBeVisible();
  await expect(table.getByText('AED 11.00 / PLT')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await table.getByRole('button', { name: 'Request override of CARD-2' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Source document type').fill('Quotation');
  await dlg.getByRole('textbox', { name: 'Source document', exact: true }).fill('QT-0001');
  await dlg.getByLabel('Proposed rate').fill('10');
  await dlg.getByLabel('Reason').fill('Volume commitment');
  await dlg.getByRole('button', { name: 'Record request' }).click();
  await expect(page.getByText(/Approval workflow is not yet available/)).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    sourceDocumentType: 'Quotation',
    sourceDocumentId: 'QT-0001',
    proposedRate: '10',
    reason: 'Volume commitment',
    rateType: 'Selling',
    rateCardId: 'rc-2',
    rateLineId: 'rl-2',
    originalRate: 11,
    currency: 'AED',
    uom: 'PLT',
    customerId: 'cust-1',
  });
});

test('pricing: without pricing permissions the menu hides it and the pages deny access', async ({ page }) => {
  await mockApi(page, { userCategory: 'Internal', mfa: 'none', permissions: ['master.customer.view'] });
  await signInReal(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Selling rate cards' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Rate lookup' })).toHaveCount(0);
  await page.goto('/pricing/selling');
  await expect(page.getByText(/Access denied|You do not have permission/).first()).toBeVisible();
  await page.goto('/pricing/lookup');
  // R3-PERM: the route itself now refuses a user with none of the five rate-lookup codes.
  await expect(
    page.getByText(/Access denied|You do not have permission to view rates/).first(),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find rates' })).toHaveCount(0);
});
