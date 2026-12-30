import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState, type MockUser } from './mock-api';
import { openMenu } from './helpers';

/**
 * R3-PERM (handoff C1): gates follow the contract x-permission (AENIX backend 38d52f3). Rate lookup: the route
 * opens with any of five codes; Buying needs pricing.buying_rate.view; Selling needs one of four selling codes.
 * Simulated API only.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const user = (permissions: string[]): MockUser => ({
  userCategory: 'Internal',
  mfa: 'none',
  permissions: ['master.customer.view', 'master.service.view', 'master.vendor.view', ...permissions],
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
  state.masters.vendors = [
    {
      id: 'ven-1',
      code: 'HAUL',
      name: 'Haulage Co',
      status: 'Active',
      concurrencyStamp: 'v',
      contacts: [],
      addresses: [],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters['rate-candidates'] = [
    {
      rateCardId: 'rc-1',
      rateCardCode: 'CARD-1',
      rateCardName: 'Standard',
      rateSourceType: 'BuyingRate',
      rateLineId: 'rl-1',
      serviceId: 'svc-1',
      serviceCode: 'STOR',
      serviceName: 'Storage',
      unitRate: 9,
      currency: 'AED',
      unitOfMeasure: 'PLT',
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      rateVersion: 1,
    },
  ];
}

async function rateTypes(page: Page) {
  const field = page.getByLabel('Rate type');
  await expect(field).toBeVisible();
  const out: string[] = [];
  for (const t of ['Selling', 'Buying'])
    if ((await field.locator(`option[value="${t}"]`).count()) > 0) out.push(t);
  return out;
}

test('rate lookup: buying-only user can look up buying rates and never sees Selling', async ({ page }) => {
  const state = await mockApi(page, user(['pricing.buying_rate.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Items & pricing');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Rate lookup' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Selling rate cards' })).toHaveCount(0);
  await nav.getByRole('link', { name: 'Rate lookup' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rate lookup' })).toBeVisible();
  expect(await rateTypes(page)).toEqual(['Buying']);
  await pick(page.getByLabel('Service'), 'svc-1');
  await pick(page.getByLabel('Vendor'), 'ven-1');
  await page.getByRole('button', { name: 'Find rates' }).click();
  await expect(page.getByRole('table', { name: 'Matching rates' }).getByText('AED 9.00 / PLT')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/pricing/rate-lookup',
    body: { rateType: 'Buying', serviceId: 'svc-1', vendorId: 'ven-1' },
  });
  // No pricing.override: no override request button.
  await expect(page.getByRole('button', { name: /Request override/ })).toHaveCount(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('rate lookup: selling-only user (quotation view) sees Selling only', async ({ page }) => {
  const state = await mockApi(page, user(['commercial.quotation.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/pricing/lookup');
  await expect(page.getByRole('heading', { level: 1, name: 'Rate lookup' })).toBeVisible();
  expect(await rateTypes(page)).toEqual(['Selling']);
  await pick(page.getByLabel('Service'), 'svc-1');
  await page.getByRole('button', { name: 'Find rates' }).click();
  await expect(page.getByRole('status').getByText(/Match/).first()).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({ rateType: 'Selling', serviceId: 'svc-1' });
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('rate lookup: a user with buying and selling codes can choose either', async ({ page }) => {
  const state = await mockApi(page, user(['pricing.buying_rate.view', 'pricing.price_list.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/pricing/lookup');
  expect(await rateTypes(page)).toEqual(['Selling', 'Buying']);
});

test('menu hides screens the user has no code for, and the address is refused', async ({ page }) => {
  await mockApi(page, user(['commercial.quotation.view', 'finance.ap.view']));
  await signInReal(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await openMenu(page, 'Items & pricing');
  await expect(nav.getByRole('link', { name: 'Rate lookup' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Price overrides' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Buying rate cards' })).toHaveCount(0);
  await openMenu(page, 'Purchases');
  // Payables opens with finance.ap.view (completed, not invoiced) as well as finance.ap_settlement.view.
  await expect(nav.getByRole('link', { name: 'Payables' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Purchase orders' })).toHaveCount(0);
  await expect(nav.getByRole('button', { name: 'Operations', exact: true })).toHaveCount(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/pricing/overrides');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await page.goto('/ops/warehouse/documents/grns');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
});

test('rate lookup: without any of the five codes the menu hides it and the address is refused', async ({
  page,
}) => {
  await mockApi(page, user(['pricing.history.view']));
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Items & pricing');
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Rate lookup' }),
  ).toHaveCount(0);
  await page.goto('/pricing/lookup');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find rates' })).toHaveCount(0);
});
