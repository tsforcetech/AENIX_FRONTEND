import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-05-A: accounts set-up, financial years & periods, journal register against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const accountant = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'finance.invoice.view',
    'finance.coa.manage',
    'finance.period.manage',
    'finance.period.reopen',
    'finance.period.close',
    'finance.journal.view',
    'finance.funding_account.select',
    'master.reference.view',
  ],
};

function seed(state: MockState) {
  state.masters.currencies = [{ id: 'cur-1', isoCode: 'AED', name: 'UAE dirham', isActive: true }];
  state.masters['acc-account-groups'] = [
    {
      id: 'grp-1',
      code: 'CA',
      name: 'Current assets',
      classification: 'Asset',
      normalBalance: 'Debit',
      isActive: true,
      concurrencyStamp: 'g1',
    },
  ];
  state.masters['acc-chart-of-accounts'] = [
    {
      id: 'gl-1',
      accountCode: '1100',
      name: 'Bank — current account',
      accountGroupId: 'grp-1',
      classification: 'Asset',
      normalBalance: 'Debit',
      isPostingAccount: true,
      isActive: true,
      concurrencyStamp: 'a1',
    },
    {
      id: 'gl-2',
      accountCode: '2100',
      name: 'Trade payables',
      accountGroupId: 'grp-1',
      classification: 'Liability',
      normalBalance: 'Credit',
      isPostingAccount: true,
      isActive: true,
      concurrencyStamp: 'a2',
    },
  ];
}

test('finance workbench: menu, payables summary and set-up links', async ({ page }) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await openMenu(page, 'Accountant');
  await nav.getByRole('link', { name: 'Finance workbench' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Finance workbench' })).toBeVisible();
  await expect(page.getByText('Open payables (AED)')).toBeVisible();
  await expect(page.getByText('12,500.50')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Chart of accounts' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Financial years & periods/ })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('chart of accounts: add an account under a group; deactivation needs a reason', async ({ page }) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await page.goto('/data/chart-of-accounts');
  await expect(page.getByRole('heading', { level: 1, name: 'Chart of accounts' })).toBeVisible();
  await page.getByRole('button', { name: 'New' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: /^Account code/ }).fill('1200');
  await dlg.getByRole('textbox', { name: /^Name/ }).fill('Trade receivables');
  await pick(dlg.getByRole('combobox', { name: /^Account group/ }), 'grp-1');
  await pick(dlg.getByRole('combobox', { name: /^Classification/ }), 'Asset');
  await pick(dlg.getByRole('combobox', { name: /^Normal balance/ }), 'Debit');
  await dlg.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('cell', { name: '1200', exact: true })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/chart-of-accounts',
    csrf: 'tok',
    body: { accountCode: '1200', accountGroupId: 'grp-1', classification: 'Asset', normalBalance: 'Debit' },
  });
  await page.getByRole('button', { name: 'Deactivate 2100' }).click();
  const dd = page.getByRole('dialog');
  await dd.getByRole('button', { name: 'Deactivate' }).click();
  await expect(dd.getByText('Give the reason.')).toBeVisible();
  await dd.getByRole('textbox', { name: /^Reason/ }).fill('Merged into 2110');
  await dd.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByRole('cell', { name: '2100', exact: true })).toHaveCount(0);
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/chart-of-accounts/gl-2/deactivate',
    body: { concurrencyStamp: 'a2', reason: 'Merged into 2110' },
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('years & periods: create a year and a month, check, soft-close, reopen with a reason, close the year', async ({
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
  await page.getByRole('link', { name: /Financial years & periods/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Financial years & periods' })).toBeVisible();
  await page.getByRole('button', { name: 'New financial year' }).click();
  const yd = page.getByRole('dialog');
  await yd.getByRole('textbox', { name: /^Year code/ }).fill('FY2027');
  await yd.getByRole('textbox', { name: /^Name/ }).fill('Financial year 2027');
  await yd.getByLabel(/^Start date/).fill('2027-01-01');
  await yd.getByLabel(/^End date/).fill('2027-12-31');
  await yd.getByRole('button', { name: 'Create year' }).click();
  await expect(page.getByRole('button', { name: 'FY2027', exact: true })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/financial-years',
    body: { yearCode: 'FY2027', startDate: '2027-01-01', endDate: '2027-12-31' },
  });
  // The first period is suggested from the year: number 1, January.
  await page.getByRole('button', { name: 'New period' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create period' }).click();
  await expect(page.getByRole('cell', { name: 'FY2027-01', exact: true })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/financial-periods',
    body: {
      financialYearId: 'years-1',
      periodCode: 'FY2027-01',
      name: 'January 2027',
      startDate: '2027-01-01',
      endDate: '2027-01-31',
    },
  });
  // Closing check shows the preview blocker and the readiness warning.
  await page.getByRole('button', { name: 'Closing check' }).click();
  const cd = page.getByRole('dialog', { name: /Closing check/ });
  await expect(cd.getByText('2 unposted financial documents.')).toBeVisible();
  await expect(cd.getByText('Open bank reconciliation.')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await cd.getByRole('button', { name: 'Done' }).click();
  // Soft close.
  await page.getByRole('button', { name: 'Change status' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change status' }).click();
  await expect(page.getByRole('cell', { name: 'Soft Closed' })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/financial-periods/periods-1/status',
    body: { concurrencyStamp: 'f-1', status: 'SoftClosed' },
  });
  // Reopen needs a reason.
  await page.getByRole('button', { name: 'Change status' }).click();
  const sd = page.getByRole('dialog');
  await pick(sd.getByRole('combobox', { name: /^Status/ }), 'Reopened');
  const before = state.posts.length;
  await sd.getByRole('button', { name: 'Change status' }).click();
  await expect(page.getByText('Give the reason for reopening.')).toBeVisible();
  expect(state.posts.length).toBe(before);
  await sd.getByRole('textbox', { name: /^Reason/ }).fill('Late supplier invoice');
  await sd.getByRole('button', { name: 'Change status' }).click();
  await expect(page.getByRole('cell', { name: 'Reopened' })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    body: { status: 'Reopened', reason: 'Late supplier invoice', concurrencyStamp: 'f-1+' },
  });
  // Close the year.
  await page.getByRole('button', { name: 'Close year' }).click();
  const xd = page.getByRole('dialog');
  await xd.getByRole('textbox', { name: /^Reason/ }).fill('Year end');
  await xd.getByRole('button', { name: 'Close year' }).click();
  await expect(page.getByRole('cell', { name: 'Hard Closed' })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/financial-years/years-1/close',
    body: { concurrencyStamp: 'f-1', reason: 'Year end' },
  });
});

test('journal register: filter, open a journal and read its lines', async ({ page }) => {
  const state = await mockApi(page, accountant);
  seed(state);
  state.masters['acc-journals'] = [
    {
      id: 'j-1',
      journalNumber: 'JV-0001',
      sourceEventType: 'PurchaseInvoice',
      accountingDate: '2027-01-15',
      sourceCurrencyCode: 'AED',
      functionalCurrencyCode: 'AED',
      totalDebitAed: 500,
      totalCreditAed: 500,
      description: 'Vendor invoice VI-9',
      postedAtUtc: '2027-01-15T09:00:00Z',
      lines: [
        { id: 'l1', lineNumber: 1, glAccountId: 'gl-1', accountRole: 'Expense', debitAed: 500, creditAed: 0 },
        { id: 'l2', lineNumber: 2, glAccountId: 'gl-2', accountRole: 'Payable', debitAed: 0, creditAed: 500 },
      ],
    },
  ];
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Accountant');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Finance workbench' })
    .click();
  await page
    .getByRole('main')
    .getByRole('link', { name: /Journal register/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Journal register' })).toBeVisible();
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByRole('dialog', { name: 'Filters' }).getByLabel('From').fill('2027-01-01');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect.poll(() => state.listQueries.at(-1)).toContain('fromDate=2027-01-01');
  await page.getByRole('cell', { name: 'JV-0001' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Journal JV-0001' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '2100 · Trade payables' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('accounts screens stay hidden and denied without finance permissions', async ({ page }) => {
  await mockApi(page, { ...accountant, permissions: ['master.reference.view'] });
  await signInReal(page);
  await page.goto('/home');
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Finance workbench' }),
  ).toHaveCount(0);
  await page.goto('/finance/journals');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
});
