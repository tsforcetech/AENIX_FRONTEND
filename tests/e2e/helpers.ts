import type { Page } from '@playwright/test';

export async function signIn(page: Page, persona: 'Staff' | 'Customer' | 'Vendor' = 'Staff') {
  await page.goto('/login');
  await page.getByText(persona, { exact: true }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(
    persona === 'Staff' ? '**/home' : persona === 'Customer' ? '**/portal' : '**/vendor-portal',
  );
}

/**
 * Opens a module group in the main menu (UX-002: modules are expandable groups). Does nothing when the module
 * is not in the menu for this user, or is already open.
 */
export async function openMenu(page: Page, module: string) {
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.waitFor();
  const btn = nav.getByRole('button', { name: module, exact: true });
  if ((await btn.count()) === 0) return;
  if ((await btn.getAttribute('aria-expanded')) === 'false') await btn.click();
}
