import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';

/** FE-INT-01-C: own MFA authenticator devices and recovery codes (BACKEND-MFA-MULTIDEVICE-001/002). */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const staff = { userCategory: 'Internal' as const, mfa: 'none' as const, permissions: [] };
const phone = {
  id: 'dev-1',
  deviceName: 'My phone',
  status: 'Active',
  createdAtUtc: '2026-12-01T08:00:00Z',
  verifiedAtUtc: '2026-12-01T08:01:00Z',
  lastUsedAtUtc: '2026-12-09T07:00:00Z',
  enrollmentExpiresAtUtc: null,
  revokedAtUtc: null,
  canRevoke: true,
};
const seed = (s: MockState) => (s.mfaDevices = [{ ...phone }]);

test('sign-in security: add a second authenticator with step-up, rename and remove the old one', async ({
  page,
}) => {
  const state = await mockApi(page, staff);
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await page.getByRole('button', { name: /Account menu/ }).click();
  await page.getByRole('link', { name: 'Sign-in security' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign-in security' })).toBeVisible();
  const list = page.getByRole('list', { name: 'Authenticator apps' });
  await expect(list.getByText('My phone')).toBeVisible();
  // The only authenticator cannot be removed.
  await expect(page.getByRole('button', { name: 'Remove My phone' })).toBeDisabled();

  await page.getByRole('button', { name: 'Add authenticator' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Continue' }).click();
  await expect(d.getByText('Give it a name, e.g. “Work phone”')).toBeVisible();
  await d.getByRole('textbox', { name: 'Name for this authenticator' }).fill('Work phone');
  await d.getByRole('textbox', { name: 'Code from your current authenticator' }).fill('111111');
  await d.getByRole('button', { name: 'Continue' }).click();
  await expect(
    d.getByText('Step-up MFA verification failed. Provide a fresh, unused authenticator code.'),
  ).toBeVisible();
  await d.getByRole('textbox', { name: 'Code from your current authenticator' }).fill('123456');
  await d.getByRole('button', { name: 'Continue' }).click();
  await expect(d.getByTestId('mfa-qr')).toBeVisible();
  await expect(d.getByText('newk ey')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/identity/auth/mfa/devices/setup',
    body: { deviceName: 'Work phone', currentMfaCode: '123456', currentRecoveryCode: null },
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await d.getByRole('textbox', { name: 'Code from the new app' }).fill('654321');
  await d.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page.getByText('Work phone added')).toBeVisible();
  await expect(list.getByText('Work phone')).toBeVisible();

  await page.getByRole('button', { name: 'Rename Work phone' }).click();
  const rd = page.getByRole('dialog');
  await rd.getByRole('textbox', { name: 'Name' }).fill('Office phone');
  await rd.getByRole('button', { name: 'Save' }).click();
  await expect(list.getByText('Office phone')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({ url: '/api/v1/identity/auth/mfa/devices/dev-2' });

  await page.getByRole('button', { name: 'Remove My phone' }).click();
  const xd = page.getByRole('dialog');
  await xd.getByRole('button', { name: 'No authenticator at hand? Use a recovery code' }).click();
  await xd.getByRole('textbox', { name: 'Recovery code' }).fill('RC-1');
  await xd.getByRole('textbox', { name: 'Reason (optional)' }).fill('Phone lost');
  await xd.getByRole('button', { name: 'Remove authenticator' }).click();
  await expect(
    page.getByText('My phone removed. Your other signed-in sessions were signed out.'),
  ).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/identity/auth/mfa/devices/dev-1/revoke',
    body: { currentMfaCode: null, currentRecoveryCode: 'RC-1', reason: 'Phone lost' },
  });
  await expect(list.getByText('My phone')).toHaveCount(0);
});

test('sign-in security: new recovery codes are shown once and need a fresh code', async ({ page }) => {
  const state = await mockApi(page, staff);
  seed(state);
  await signInReal(page);
  await page.goto('/account/security');
  await page.getByRole('button', { name: 'Get new recovery codes' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Get new codes' }).click();
  await expect(d.getByText('Enter the 6-digit code')).toBeVisible();
  await d.getByRole('textbox', { name: 'Code from your current authenticator' }).fill('123456');
  await d.getByRole('button', { name: 'Get new codes' }).click();
  const codes = page.getByRole('list', { name: 'Recovery codes' });
  await expect(codes.getByText('NEW-1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Done' })).toBeDisabled();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByLabel('I have saved my recovery codes').check();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(codes).toHaveCount(0);
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/identity/auth/mfa/recovery-codes/regenerate',
    body: { currentMfaCode: '123456', currentRecoveryCode: null },
  });
});
