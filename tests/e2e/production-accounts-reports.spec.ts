import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-05-B: financial reports, receivables, payables and VAT (read only) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const accountant = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'finance.invoice.view',
    'finance.journal.view',
    'finance.statement.view',
    'finance.reconciliation.view',
    'finance.vat.view',
    'finance.collection.view',
    'finance.ar.view',
    'finance.ap.view',
    'finance.ap_settlement.view',
    'master.customer.view',
    'master.vendor.view',
  ],
};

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
    { id: 'ven-1', code: 'HAUL', name: 'Gulf Haulage', status: 'Active', concurrencyStamp: 'v' },
  ];
  state.masters['acc-chart-of-accounts'] = [
    {
      id: 'gl-1',
      accountCode: '1100',
      name: 'Bank — current account',
      isActive: true,
      concurrencyStamp: 'a1',
    },
  ];
}

test('reports: trial balance, P&L, balance sheet, account statement and reconciliations', async ({
  page,
}) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Accountant');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Finance workbench' })
    .click();
  await page
    .getByRole('main')
    .getByRole('link', { name: /Financial reports/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Financial reports' })).toBeVisible();
  await expect(page.getByText('Balanced')).toBeVisible();
  await expect(page.getByRole('cell', { name: '2100 · Trade payables' })).toBeVisible();
  expect(state.listQueries.find((x) => x.startsWith('reports/trial-balance/summary'))).toMatch(
    /fromDate=\d{4}-01-01&toDate=/,
  );
  expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('tab', { name: 'Profit & loss' }).click();
  await expect(page.getByRole('cell', { name: '4100 · Freight revenue' })).toBeVisible();
  await page.getByRole('tab', { name: 'Balance sheet' }).click();
  await expect(page.getByText('Total assets')).toBeVisible();
  expect(state.listQueries.some((x) => x.startsWith('reports/balance-sheet?asOfDate='))).toBe(true);
  await page.getByRole('tab', { name: 'Account statement' }).click();
  await expect(page.getByText('Choose an account and the dates.')).toBeVisible();
  await pick(page.getByRole('combobox', { name: /^Account/ }), 'gl-1');
  await expect(page.getByRole('cell', { name: 'JV-0001' })).toBeVisible();
  await page.getByRole('tab', { name: 'Reconciliations' }).click();
  await expect(page.getByRole('cell', { name: 'Accounts Payable' })).toBeVisible();
  await expect(page.getByText('VAT control')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('receivables: ageing with customer names, open items, statement with credit exposure', async ({
  page,
}) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await page.goto('/finance/receivables');
  await expect(page.getByRole('heading', { level: 1, name: 'Receivables' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'ACME · Acme Trading · AED' })).toBeVisible();
  await page.getByRole('tab', { name: 'Open items' }).click();
  await expect(page.getByRole('cell', { name: 'INV-0001' })).toBeVisible();
  expect(state.listQueries.at(-1)).toBe('ar/open-items?financialState=Open');
  await page.getByRole('tab', { name: 'Customer statement' }).click();
  await pick(page.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await expect(page.getByText('Credit exposure')).toBeVisible();
  await expect(page.getByText('No credit hold')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Sales Invoice' })).toBeVisible();
  expect(state.listQueries.some((x) => x.startsWith('ar/customer-statement?customerId=cust-1'))).toBe(true);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('payables and VAT: ageing, vendor statement needs a vendor, VAT register', async ({ page }) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await page.goto('/finance/payables');
  await expect(page.getByRole('cell', { name: 'HAUL · Gulf Haulage · AED' })).toBeVisible();
  await page.getByRole('tab', { name: 'Vendor statement' }).click();
  await expect(page.getByText('Choose a vendor and a valid date range.')).toBeVisible();
  await pick(page.getByRole('combobox', { name: /^Vendor/ }), 'ven-1');
  await expect(page.getByText('No transactions with this vendor in this range')).toBeVisible();
  await page.goto('/finance/vat');
  await expect(page.getByRole('cell', { name: 'VAT-2027Q1' })).toBeVisible();
  await expect(page.getByText('VAT on this page: 500.00 AED')).toBeVisible();
  await page.getByLabel('Direction').selectOption('Output');
  await expect.poll(() => state.listQueries.at(-1)).toContain('taxDirection=Output');
  expect((await axe(page).analyze()).violations).toEqual([]);
});
