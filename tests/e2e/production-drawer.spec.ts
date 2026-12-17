import { expect, test } from '@playwright/test';
import { mockApi, signInReal } from './mock-api';

/** UX-009: entry dialogs open as a full-height side drawer; the collapsed rail's flyout sits above the page. */
const user = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'master.service.view',
    'master.service.manage',
    'master.reference.view',
    'commercial.quotation.view',
  ],
};

test('entry form opens as a full-height drawer on the right with the save bar in view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, user);
  await signInReal(page);
  await page.goto('/data/services');
  await page.getByRole('button', { name: 'New service' }).click();
  const drawer = page.getByRole('dialog', { name: 'New service' });
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute('data-drawer', '');
  // Wait for the slide-in to finish before measuring.
  await expect.poll(async () => Math.round((await drawer.boundingBox())!.x)).toBe(1440 - 864);
  const box = (await drawer.boundingBox())!;
  expect(Math.round(box.y)).toBe(0);
  expect(Math.round(box.height)).toBe(900);
  expect(Math.round(box.x + box.width)).toBe(1440);
  expect(Math.round(box.width)).toBe(864); // 60% of the screen width
  await expect(drawer.getByRole('button', { name: 'Create' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});

test('collapsed rail: the module flyout is drawn above the page content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, user);
  await signInReal(page);
  await page.goto('/data/services');
  await page
    .getByRole('button', { name: /collapse/i })
    .first()
    .click();
  await page.getByRole('button', { name: 'Sales' }).first().click();
  const link = page.getByRole('link', { name: 'Quotations' }).last();
  await expect(link).toBeVisible();
  const b = (await link.boundingBox())!;
  // Click the right edge of the link, where the page content used to show through the menu.
  await page.mouse.click(b.x + b.width - 10, b.y + b.height / 2);
  await expect(page).toHaveURL(/\/crm\/quotations$/);
});
