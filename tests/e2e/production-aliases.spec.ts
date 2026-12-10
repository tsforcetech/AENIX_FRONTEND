import { expect, test } from '@playwright/test';
import { mockApi, signInReal } from './mock-api';

/** Live finding FE-02: older/obvious addresses open the connected screen instead of "Not connected yet". */
test('older addresses redirect to the connected screens', async ({ page }) => {
  await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: ['commercial.enquiry.view', 'commercial.quotation.view'],
  });
  await signInReal(page);
  await page.goto('/enquiries');
  await expect(page).toHaveURL(/\/crm\/enquiries$/);
  await page.goto('/quotations');
  await expect(page).toHaveURL(/\/crm\/quotations$/);
  await page.goto('/definitely-not-a-screen');
  await expect(page).toHaveURL(/\/definitely-not-a-screen$/);
});
