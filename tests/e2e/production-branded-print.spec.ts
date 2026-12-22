import { expect, test } from '@playwright/test';
import { mockApi, pick, signInReal } from './mock-api';
import { seedTemplates } from './proposal-seed';

/** PRINT-BRAND: quotation printout in the company's proposal design (new tab, print / save as PDF). */
test('quotation Print / PDF opens the storage proposal in the company design', async ({ page }) => {
  const state = await mockApi(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [
      ...['quotation.view', 'quotation.manage'].map((s) => `commercial.${s}`),
      'master.customer.view',
      'master.service.view',
      'master.reference.view',
      'master.company.view',
      'commercial.config.view',
    ],
  });
  await page.clock.setFixedTime(new Date(2026, 11, 17, 10, 0, 0));
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'C001',
      name: 'Sample Foods',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
  state.masters.services = [
    {
      id: 'svc-cs',
      code: 'AMB',
      name: 'Ambient storage',
      status: 'Active',
      uomCode: 'PLT',
      concurrencyStamp: 's',
    },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
  seedTemplates(state);
  await signInReal(page);
  await page.goto('/crm/quotations/new');
  const form = page.getByRole('form', { name: 'New quotation' });
  await pick(form.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await expect(form.getByRole('combobox', { name: 'Service line 1' })).toBeEnabled();
  await form.getByRole('button', { name: 'Valid for 15 days' }).click();
  await form.getByRole('button', { name: 'Chiller storage' }).click();
  await form.getByRole('textbox', { name: 'Cargo type' }).fill('Canned food');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();

  const [tab] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Print / PDF' }).click(),
  ]);
  await expect(tab.getByRole('heading', { level: 1, name: 'STORAGE PROPOSAL' })).toBeVisible();
  await expect(tab.getByText('Prepared For')).toBeVisible();
  await expect(tab.getByRole('cell', { name: /^QT-/ })).toBeVisible();
  await expect(tab.getByRole('heading', { name: '1. Understanding of Requirements' })).toBeVisible();
  await expect(tab.getByText('Canned food')).toBeVisible();
  await expect(tab.getByRole('columnheader', { name: 'Inclusions' })).toBeVisible();
  // Structured clauses print numbered with their headings (BE-140).
  await expect(tab.getByText('Insurance: Goods are stored at the owner’s risk.')).toBeVisible();
  await expect(tab.getByRole('columnheader', { name: 'Rate (AED)' })).toBeVisible();
  await expect(tab.getByRole('heading', { name: /Customer Acceptance$/ })).toBeVisible();
  await expect(tab.getByRole('button', { name: 'Print / Save as PDF' })).toBeVisible();
  await tab.close();

  // The list row's Print icon opens the same design (the record is read, then written into the tab).
  await page.goto('/crm/quotations');
  const [rowTab] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: /^Print QT-/ }).click(),
  ]);
  await expect(rowTab.getByRole('heading', { level: 1, name: 'STORAGE PROPOSAL' })).toBeVisible();
  await expect(rowTab.getByText('exclusive of 5% VAT', { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/crm\/quotations$/);
});
