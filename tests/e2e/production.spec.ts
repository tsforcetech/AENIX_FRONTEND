import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal } from './mock-api';

/**
 * Production bundle (real mode) against a simulated AENIX API — FE-INT-01 Wave 0/1 + M012.
 * The live server is never contacted (mock-api.ts blocks every non-local host).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const staff = {
  userCategory: 'Internal' as const,
  mfa: 'challenge' as const,
  permissions: ['master.reference.view', 'master.reference.manage', 'commercial.config.view'],
};

test('fails visibly when config.json is missing', async ({ page }) => {
  await page.route('**/config.json', (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'AENIX cannot start' })).toBeVisible();
  await expect(page.getByText('config.json could not be loaded (HTTP 404).')).toBeVisible();
});

test('protected routes redirect to sign-in when there is no session', async ({ page }) => {
  await mockApi(page, staff);
  await page.goto('/masters/customer-categories');
  await expect(page).toHaveURL(/\/login\?redirect=%2Fmasters%2Fcustomer-categories/);
  await expect(page.getByText('Prototype persona')).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('wrong password shows the server message; login sends the antiforgery header', async ({ page }) => {
  const state = await mockApi(page, staff);
  await signInReal(page, 'wrong');
  await expect(page.getByRole('alert')).toContainText('Invalid credentials.');
  expect(state.csrfHeadersSeen).toEqual(['tok']);
});

test('password + MFA challenge signs in, returns to the requested page and shows permitted menu only', async ({
  page,
}) => {
  const state = await mockApi(page, staff);
  await page.goto('/masters/customer-categories');
  await page.getByLabel('Email or user ID').fill('tester');
  await page.getByLabel('Password', { exact: true }).fill('correct-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Authentication code').fill('000000');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('alert')).toContainText('That code is not valid');
  await page.getByLabel('Authentication code').fill('123456');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customer categories' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Customer categories' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enquiries' })).toHaveCount(0);
  expect(state.csrfHeadersSeen.every((h) => h === 'tok')).toBe(true);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('MFA enrolment shows the setup key, hides server diagnostics and shows recovery codes once', async ({
  page,
}) => {
  await mockApi(page, { ...staff, mfa: 'enroll' });
  await signInReal(page);
  await expect(page.getByText('abcd ef')).toBeVisible();
  await page.getByLabel('Authentication code').fill('000000');
  await page.getByRole('button', { name: 'Turn on and continue' }).click();
  await expect(page.getByRole('alert')).toContainText('That code is not valid');
  await expect(page.getByText('StoredKeyNull')).toHaveCount(0);
  await page.getByLabel('Authentication code').fill('654321');
  await page.getByRole('button', { name: 'Turn on and continue' }).click();
  await expect(page.getByRole('list', { name: 'Recovery codes' })).toContainText('RC-1');
  await expect(page.getByRole('button', { name: 'Continue to AENIX' })).toBeDisabled();
  await page.getByLabel('I have saved my recovery codes').check();
  await page.getByRole('button', { name: 'Continue to AENIX' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Welcome, Test User/ })).toBeVisible();
});

test('customer categories: list, create with CSRF, deactivate conflict', async ({ page }) => {
  const state = await mockApi(page, { ...staff, mfa: 'none' });
  await signInReal(page);
  await page.goto('/masters/customer-categories');
  await expect(page.getByRole('cell', { name: 'RETAIL', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'OLD', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'New category' }).click();
  await page.getByRole('button', { name: 'Create category' }).click();
  await expect(page.getByText('Enter a code')).toBeVisible();
  await page.getByRole('textbox', { name: 'Code', exact: true }).fill('wholesale');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Wholesale');
  await page.getByLabel('Default payment terms').selectOption({ label: 'N30 · 30 days' });
  await page.getByRole('button', { name: 'Create category' }).click();
  await expect(page.getByRole('cell', { name: 'WHOLESALE', exact: true }).first()).toBeVisible();
  expect(state.posts[0]).toMatchObject({
    csrf: 'tok',
    body: {
      code: 'wholesale',
      name: 'Wholesale',
      defaultPaymentTermsId: 'pt-1',
      defaultPriceListId: null,
      serviceClassification: null,
    },
  });
  state.deactivateConflict = true;
  await page
    .getByRole('row', { name: /RETAIL/ })
    .getByRole('button', { name: 'Deactivate' })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('This category was changed by someone else')).toBeVisible();
  expect(state.posts[1]).toMatchObject({ body: { concurrencyStamp: 'stamp-1', reason: null } });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('view-only users get no create/deactivate actions; unconnected screens say so', async ({ page }) => {
  await mockApi(page, { ...staff, mfa: 'none', permissions: ['master.reference.view'] });
  await signInReal(page);
  await page.goto('/masters/customer-categories');
  await expect(page.getByRole('cell', { name: 'RETAIL', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'New category' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
  await page.goto('/enquiries');
  await expect(page.getByRole('heading', { level: 1, name: 'Not connected yet' })).toBeVisible();
});

test('portal users are isolated from internal screens', async ({ page }) => {
  await mockApi(page, {
    userCategory: 'CustomerPortal',
    mfa: 'none',
    permissions: ['master.reference.view'],
  });
  await signInReal(page);
  await expect(page).toHaveURL(/\/portal$/);
  await page.goto('/masters/customer-categories');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
});

test('session expiry on a protected call returns to sign-in; sign-out ends the server session', async ({
  page,
}) => {
  const state = await mockApi(page, { ...staff, mfa: 'none' });
  await signInReal(page);
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible();
  state.authenticated = false;
  await page.goto('/masters/customer-categories');
  await expect(page).toHaveURL(/\/login/);
  await signInReal(page);
  await page.getByRole('button', { name: /Account menu/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(state.authenticated).toBe(false);
});

test('production bundle contains no prototype sample data', () => {
  const dir = join(process.cwd(), 'dist', 'assets');
  const js = readdirSync(dir).filter((f) => f.endsWith('.js'));
  expect(js.length).toBeGreaterThan(0);
  for (const f of js) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const marker of ['Sandstone Building', 'Coral Bay Trading', 'aisha.khan@'])
      expect(src, `${f} leaks "${marker}"`).not.toContain(marker);
  }
});
