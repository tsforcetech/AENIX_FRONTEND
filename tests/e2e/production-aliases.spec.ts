import { expect, test } from '@playwright/test';
import { mockApi, signInReal } from './mock-api';

/** Live finding FE-02: older/obvious addresses open the connected screen instead of "Not connected yet". */
test('older addresses redirect to the connected screens', async ({ page }) => {
  await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: ['commercial.enquiry.view', 'commercial.quotation.view', 'finance.journal_voucher.view'],
  });
  await signInReal(page);
  await page.goto('/enquiries');
  await expect(page).toHaveURL(/\/crm\/enquiries$/);
  await page.goto('/quotations');
  await expect(page).toHaveURL(/\/crm\/quotations$/);
  // An older address with no route of its own (live re-test, FE-02) lands on the journals screen.
  await page.goto('/accounts/journals');
  await expect(page).toHaveURL(/\/finance\/docs\/journal-vouchers$/);
  await expect(page.getByText('Page not found')).toHaveCount(0);
  await page.goto('/definitely-not-a-screen');
  await expect(page).toHaveURL(/\/definitely-not-a-screen$/);
});
