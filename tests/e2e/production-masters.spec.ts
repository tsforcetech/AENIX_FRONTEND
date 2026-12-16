import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, pick } from './mock-api';

/** FE-INT-02-A: enterprise setup + generic contract-driven masters against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const admin = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'master.company.view',
    'master.company.manage',
    'master.branch.view',
    'master.branch.manage',
    'master.org.view',
    'master.org.manage',
    'master.reference.view',
  ],
};

test('enterprise setup: readiness, company edit with stamp, masked TRN never sent back', async ({ page }) => {
  const state = await mockApi(page, admin);
  await signInReal(page);
  await page.goto('/setup');
  await expect(page.getByRole('heading', { level: 1, name: 'Enterprise setup' })).toBeVisible();
  await expect(page.getByText('Placeholder legal name')).toBeVisible();
  await expect(page.getByText(/restricted for your account/)).toBeVisible();
  await page.getByRole('button', { name: 'Edit company' }).click();
  await expect(page.getByText('The TRN is masked for your account')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'TRN', exact: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Legal name' }).fill('AENIX Logistics LLC');
  await page.getByRole('button', { name: 'Save company' }).click();
  await expect(page.locator('#main-content').getByText('AENIX Logistics LLC')).toBeVisible();
  const put = state.posts.find((p) => p.url === '/api/v1/master/company');
  expect(put).toMatchObject({
    csrf: 'tok',
    body: { legalName: 'AENIX Logistics LLC', concurrencyStamp: 'cs-1', trn: null, countryCode: 'AE' },
  });
  expect(JSON.stringify(put?.body)).not.toContain('*');
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('generic master: paged branches with server status filter, create, edit and deactivate', async ({
  page,
}) => {
  const state = await mockApi(page, admin);
  await signInReal(page);
  await page.goto('/data/branches');
  await expect(page.getByRole('heading', { level: 1, name: 'Branches' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'DXB', exact: true })).toBeVisible();
  expect(state.listQueries).toContain('branches?status=Active&page=1&pageSize=25');
  // Create: contract-required fields are enforced before sending.
  await page.getByRole('button', { name: 'New' }).click();
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('link', { name: 'Enter code' })).toBeVisible();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Code', exact: true }).fill('AUH');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Abu Dhabi');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('cell', { name: 'AUH', exact: true })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/master/branches',
    csrf: 'tok',
    body: { code: 'AUH', name: 'Abu Dhabi', city: null, addressLine1: null, phone: null, email: null },
  });
  // Edit sends the concurrency stamp and no code.
  await page.getByRole('button', { name: 'Edit DXB' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'City' }).fill('Dubai South');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('cell', { name: 'Dubai South' })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/master/branches/b-1',
    body: { name: 'Dubai', city: 'Dubai South', concurrencyStamp: 'bs-1' },
  });
  expect(state.posts.at(-1)?.body).not.toHaveProperty('code');
  // Deactivate with the fresh stamp.
  await page.getByRole('button', { name: 'Deactivate DXB' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByRole('cell', { name: 'DXB', exact: true })).toHaveCount(0);
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/master/branches/b-1/deactivate',
    body: { concurrencyStamp: 'bs-1+', reason: null },
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('generic master: lookups feed selects and booleans are sent as false', async ({ page }) => {
  const state = await mockApi(page, admin);
  await signInReal(page);
  await page.goto('/data/employees');
  await page.getByRole('button', { name: 'New' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Employee code' }).fill('E001');
  await dialog.getByRole('textbox', { name: 'Full name' }).fill('Sara Ali');
  await pick(dialog.getByLabel('Designation'), { label: 'OPS · Operations executive' });
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('cell', { name: 'E001', exact: true })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/master/employees',
    body: {
      employeeCode: 'E001',
      fullName: 'Sara Ali',
      designationId: 'd-1',
      departmentId: null,
      isDriver: false,
    },
  });
  await expect(page.getByRole('cell', { name: 'OPS · Operations executive' })).toBeVisible();
});

test('generic master: navigation shows only masters the user may view; others are denied', async ({
  page,
}) => {
  await mockApi(page, { ...admin, permissions: ['master.branch.view'] });
  await signInReal(page);
  // The master index on /setup lists only what the user may view (sidebar keeps the prototype layout).
  await page.goto('/setup');
  await expect(page.getByRole('link', { name: 'Branches' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Employees' })).toHaveCount(0);
  await page.goto('/data/branches');
  await expect(page.getByRole('button', { name: 'New' })).toHaveCount(0);
  await page.goto('/data/employees');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
});

test('sidebar: Masters opens every master in one page; Settings stays in the side menu', async ({ page }) => {
  await mockApi(page, admin);
  await signInReal(page);
  const nav = page.getByRole('navigation').first();
  await expect(
    page.getByRole('complementary').getByRole('link', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await nav.getByRole('link', { name: 'Masters', exact: true }).click();
  await expect(page).toHaveURL(/\/data$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Masters' })).toBeVisible();
  const main = page.locator('#main-content');
  await expect(main.getByRole('heading', { level: 2, name: /Organisation/ })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Customer categories' })).toBeVisible();
  // Only masters the user may view are listed.
  await expect(main.getByRole('link', { name: 'Vehicles', exact: true })).toHaveCount(0);
  await main.getByRole('searchbox', { name: 'Find a master' }).fill('branch');
  await expect(main.getByRole('link')).toHaveCount(1);
  expect((await axe(page).analyze()).violations).toEqual([]);
  await main.getByRole('link', { name: 'Branches' }).click();
  await expect(page).toHaveURL(/\/data\/branches$/);
  await expect(nav.getByRole('link', { name: 'Masters', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // The old /masters address lands on the same page.
  await page.goto('/masters');
  await expect(page.getByRole('heading', { level: 1, name: 'Masters' })).toBeVisible();
});
