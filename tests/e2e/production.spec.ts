import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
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
  // Configuration screens are reached from Settings; daily-work modules this user lacks are not listed.
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enquiries' })).toHaveCount(0);
  expect(state.csrfHeadersSeen.every((h) => h === 'tok')).toBe(true);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('MFA enrolment shows the setup key, hides server diagnostics and shows recovery codes once', async ({
  page,
}) => {
  await mockApi(page, { ...staff, mfa: 'enroll' });
  const outside: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname !== 'localhost' && !r.url().startsWith('https://aenix.flowb.io/')) outside.push(r.url());
  });
  await signInReal(page);
  await expect(page.getByText('abcd ef')).toBeVisible();
  // The QR code is drawn locally and decodes to exactly the server's otpauth URI.
  const shot = PNG.sync.read(await page.getByTestId('mfa-qr').screenshot());
  const decoded = jsQR(new Uint8ClampedArray(shot.data), shot.width, shot.height);
  expect(decoded?.data).toBe('otpauth://totp/AENIX%20ERP:tester?secret=ABCDEF&issuer=AENIX%20ERP');
  expect(outside).toEqual([]);
  expect((await axe(page).analyze()).violations).toEqual([]);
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
  await expect(page.getByRole('heading', { level: 1, name: /Hello, Test/ })).toBeVisible();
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
    .getByRole('button', { name: 'Deactivate RETAIL' })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('This category was changed by someone else')).toBeVisible();
  expect(state.posts[1]).toMatchObject({ body: { concurrencyStamp: 'stamp-1', reason: null } });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('customer categories: server filter, edit with concurrency stamp, 409 conflict, re-activate', async ({
  page,
}) => {
  const state = await mockApi(page, { ...staff, mfa: 'none' });
  await signInReal(page);
  await page.goto('/masters/customer-categories');
  await expect(page.getByRole('cell', { name: 'RETAIL', exact: true }).first()).toBeVisible();
  expect(state.listQueries).toContain('?isActive=true');
  // Edit: code read-only, untouched fields are sent back unchanged.
  await page.getByRole('button', { name: 'Edit RETAIL' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Code', exact: true })).toBeDisabled();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Name', exact: true }).fill('Retail customers');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('cell', { name: 'Retail customers' }).first()).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/master/customer-categories/11111111-1111-1111-1111-111111111111',
    csrf: 'tok',
    body: {
      name: 'Retail customers',
      concurrencyStamp: 'stamp-1',
      serviceClassification: 'B2B',
      postingProfileCode: 'AR-STD',
      defaultPriceListId: null,
    },
  });
  // Stale edit: the server answers 409; the UI asks for a reload instead of overwriting.
  state.updateConflict = true;
  await page.getByRole('button', { name: 'Edit RETAIL' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('This category was changed by someone else')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel' }).click();
  // Inactive tab uses the server filter and offers Activate.
  await page.getByRole('combobox', { name: 'Status' }).selectOption('inactive');
  await expect(page.getByRole('cell', { name: 'OLD', exact: true })).toBeVisible();
  expect(state.listQueries).toContain('?isActive=false');
  await page.getByRole('button', { name: 'Activate OLD' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByText('No inactive categories')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/master/customer-categories/22222222-2222-2222-2222-222222222222/activate',
    body: { concurrencyStamp: 'stamp-2', reason: null },
    csrf: 'tok',
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('view-only users get no create/deactivate actions; unconnected screens say so', async ({ page }) => {
  await mockApi(page, { ...staff, mfa: 'none', permissions: ['master.reference.view'] });
  await signInReal(page);
  await page.goto('/masters/customer-categories');
  await expect(page.getByRole('cell', { name: 'RETAIL', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'New category' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Deactivate/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Edit/ })).toHaveCount(0);
  await page.goto('/collections/new');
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
  await expect(page.getByRole('heading', { level: 1, name: /Hello,/ })).toBeVisible();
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
