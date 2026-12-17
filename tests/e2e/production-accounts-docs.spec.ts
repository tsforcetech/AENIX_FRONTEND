import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/**
 * FE-INT-05-C: financial documents up to approval (sales/purchase invoices, receipts, vendor payments,
 * journal vouchers) against a simulated AENIX API. Nothing may call /post or /reverse (FIN-001).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const accountant = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'finance.invoice.view',
    'finance.invoice.intake',
    'finance.invoice.non_po',
    'finance.invoice.edit',
    'finance.invoice.submit',
    'finance.invoice.approve',
    'finance.invoice.cancel',
    'finance.sales_invoice.view',
    'finance.sales_invoice.direct',
    'finance.sales_invoice.prepare',
    'finance.sales_invoice.submit',
    'finance.sales_invoice.approve',
    'finance.sales_invoice.cancel',
    'finance.receipt.view',
    'finance.receipt.prepare',
    'finance.receipt.submit',
    'finance.receipt.approve',
    'finance.receipt.cancel',
    'finance.journal_voucher.view',
    'finance.journal_voucher.prepare',
    'finance.journal_voucher.approve',
    'finance.funding_account.select',
    'finance.ar.view',
    'master.customer.view',
    'master.vendor.view',
    'master.service.view',
    'master.reference.view',
    'tax.config.view',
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
  state.masters.uoms = [{ id: 'u-1', code: 'TRIP', name: 'Trip', isActive: true }];
  state.masters.currencies = [{ id: 'cur-1', isoCode: 'AED', name: 'UAE dirham', isActive: true }];
  state.masters['vat-types'] = [{ id: 'vt-1', code: 'STD', name: 'Standard rated', isActive: true }];
  state.masters['vat-rates'] = [
    { id: 'vr-5', code: 'S5', name: 'Standard', percentage: 5, vatTypeId: 'vt-1', isActive: true },
  ];
  state.masters['acc-payment-methods'] = [
    { id: 'pm-1', code: 'BANK', name: 'Bank transfer', isActive: true },
  ];
  state.masters['acc-company-bank-accounts'] = [
    { id: 'cba-1', accountCode: 'ENBD', accountName: 'ENBD current', isActive: true },
  ];
  state.masters['acc-cost-centres'] = [{ id: 'cc-1', code: 'OPS', name: 'Operations', isActive: true }];
  state.masters['acc-chart-of-accounts'] = [
    { id: 'gl-1', accountCode: '5100', name: 'Fuel expense', isActive: true, isPostingAccount: true },
    { id: 'gl-2', accountCode: '1100', name: 'Bank — current', isActive: true, isPostingAccount: true },
    {
      id: 'gl-3',
      accountCode: '1200',
      name: 'Trade receivables',
      isActive: true,
      isPostingAccount: true,
      controlAccountRole: 'ArControl',
    },
  ];
}

const neverPosted = (state: MockState) =>
  expect(state.posts.filter((p) => /\/(post|reverse)$/.test(p.url))).toEqual([]);

async function openDocs(page: Page, title: string) {
  await page.goto('/home');
  await openMenu(page, 'Accountant');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Finance workbench' })
    .click();
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

test('sales invoice: create a direct draft, submit, approve, posting preview — never posted', async ({
  page,
}) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await openDocs(page, 'Sales invoices');
  await expect(page.getByText('No sales invoices found')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'New sales invoice' }).click();
  const dlg = page.getByRole('dialog', { name: 'New sales invoice' });
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(dlg.getByRole('link', { name: 'Choose the customer.' })).toBeVisible();
  await pick(dlg.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await dlg.getByRole('textbox', { name: /^Evidence reference/ }).fill('PO-7781');
  await dlg.getByRole('textbox', { name: /^Reason/ }).fill('Ad-hoc trip billed on signed delivery note');
  await dlg.getByRole('textbox', { name: 'Description line 1' }).fill('Dubai → Abu Dhabi trip');
  await pick(dlg.getByRole('combobox', { name: 'Unit line 1' }), 'TRIP');
  await dlg.getByRole('textbox', { name: 'Rate line 1' }).fill('1000');
  await pick(dlg.getByRole('combobox', { name: 'VAT line 1' }), 'vt-1|vr-5');
  // UX-002-C: the totals panel shows what was typed; VAT is worked out by the server on save.
  const totals = dlg.getByRole('group', { name: 'Totals' });
  await expect(totals).toContainText('Sub total1,000.00');
  await expect(totals).toContainText('VATCalculated when saved');
  await expect(dlg.getByRole('cell', { name: '1,000.00' })).toBeVisible();
  // A discount can be typed as a percentage; it becomes an amount of quantity × rate.
  const discount = dlg.getByRole('textbox', { name: 'Discount line 1' });
  await discount.fill('10%');
  await discount.blur();
  await expect(discount).toHaveValue('100.00');
  await expect(totals).toContainText('Discount− 100.00');
  await expect(totals).toContainText('900.00');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Save as draft' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Sales invoice DRAFT-0001' })).toBeVisible();
  const created = state.posts.find((p) => p.url.endsWith('/sales-invoices/direct-or-milestone'))!;
  expect(created.body).toMatchObject({
    customerId: 'cust-1',
    invoiceMode: 'Direct',
    billToCustomerId: null,
    contractId: null,
    evidenceReference: 'PO-7781',
    transactionCurrencyCode: 'AED',
    isTaxInclusive: false,
    lines: [
      {
        description: 'Dubai → Abu Dhabi trip',
        quantity: 1,
        uomCode: 'TRIP',
        unitRate: 1000,
        discountAmount: 100,
        vatTypeId: 'vt-1',
        vatRateId: 'vr-5',
      },
    ],
  });
  await expect(page.getByRole('cell', { name: '45.00 (5%)' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByText('Submitted', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  const ap = page.getByRole('dialog');
  await expect(ap.getByText('Approving does not post to the ledger')).toBeVisible();
  await ap.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('cell', { name: 'approve' })).toBeVisible();
  expect(state.posts.filter((p) => /\/(submit|approve)$/.test(p.url)).map((p) => p.body)).toEqual([
    { concurrencyStamp: 's-1', reason: null },
    { concurrencyStamp: 's-1+', reason: null },
  ]);

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Posting preview' }).click();
  const pv = page.getByRole('dialog', { name: /Posting preview/ });
  await expect(pv.getByText('Not ready to post')).toBeVisible();
  await expect(pv.getByText(/Posting is restricted until the posting rules are signed off/)).toBeVisible();
  await expect(pv.getByRole('cell', { name: '1200 · Trade receivables' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  neverPosted(state);
});

test('sales invoice: cancelling needs a reason; list filters go to the server', async ({ page }) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await openDocs(page, 'Sales invoices');
  await page.getByRole('button', { name: 'New sales invoice' }).click();
  const dlg = page.getByRole('dialog', { name: 'New sales invoice' });
  await pick(dlg.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await dlg.getByRole('textbox', { name: /^Evidence reference/ }).fill('JOB-1');
  await dlg.getByRole('textbox', { name: /^Reason/ }).fill('Extra handling');
  await dlg.getByRole('textbox', { name: 'Description line 1' }).fill('Handling');
  await pick(dlg.getByRole('combobox', { name: 'Unit line 1' }), 'TRIP');
  await dlg.getByRole('textbox', { name: 'Rate line 1' }).fill('200');
  await pick(dlg.getByRole('combobox', { name: 'VAT line 1' }), 'vt-1|vr-5');
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sales invoice DRAFT-0001' })).toBeVisible();

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Cancel document' }).click();
  const c = page.getByRole('dialog');
  await expect(c.getByRole('button', { name: 'Cancel document' })).toBeDisabled();
  await c.getByRole('textbox', { name: /^Reason/ }).fill('Raised twice');
  await c.getByRole('button', { name: 'Cancel document' }).click();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  expect(state.posts.at(-1)!.body).toEqual({ concurrencyStamp: 's-1', reason: 'Raised twice' });

  await page.getByRole('link', { name: 'Sales invoices' }).click();
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Cancelled');
  await page.getByRole('button', { name: 'Search sales invoices' }).click();
  await page.getByRole('searchbox', { name: 'Search sales invoices' }).fill('SI-9');
  await expect
    .poll(() => state.listQueries.filter((x) => x.startsWith('sales-invoices')).at(-1))
    .toMatch(/internalDocumentNumber=SI-9&documentStatus=Cancelled/);
  neverPosted(state);
});

test('receipt: money received and allocated to an open customer invoice', async ({ page }) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await openDocs(page, 'Customer receipts');
  await page.getByRole('button', { name: 'New receipt' }).click();
  const dlg = page.getByRole('dialog', { name: 'New customer receipt' });
  await pick(dlg.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await pick(dlg.getByRole('combobox', { name: 'Method line 1' }), 'pm-1');
  await pick(dlg.getByRole('combobox', { name: 'Bank / cash account line 1' }), 'cba-1');
  await dlg.getByRole('textbox', { name: 'Amount line 1' }).first().fill('1500');
  await dlg.getByRole('button', { name: 'Allocate to an invoice' }).click();
  await pick(dlg.getByRole('combobox', { name: 'Customer invoice line 1' }), 'ar-1');
  await dlg.getByRole('textbox', { name: 'Amount line 1' }).nth(1).fill('2000');
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(dlg.getByText('Allocations are more than the amount received/paid.')).toBeVisible();
  await dlg.getByRole('textbox', { name: 'Amount line 1' }).nth(1).fill('1500');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Save as draft' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Receipt DRAFT-0001' })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/accounts/receipts'))!.body).toMatchObject({
    customerId: 'cust-1',
    transactionCurrencyCode: 'AED',
    excessHandlingMode: 'CustomerAdvance',
    fundingLines: [
      { paymentMethodId: 'pm-1', companyBankAccountId: 'cba-1', currencyCode: 'AED', originalAmount: 1500 },
    ],
    allocations: [{ targetOpenItemId: 'ar-1', allocationAmount: 1500 }],
  });
  await expect(page.getByRole('cell', { name: 'INV-0001' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'ENBD · ENBD current' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  const ed = page.getByRole('dialog', { name: 'Edit DRAFT-0001' });
  await expect(ed.getByRole('textbox', { name: 'Amount line 1' }).nth(1)).toHaveValue('1500');
  await ed.getByRole('textbox', { name: 'Amount line 1' }).first().fill('1600');
  await ed.getByRole('button', { name: 'Save changes' }).click();
  await expect(ed).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/receipts/receipts-1',
    body: { concurrencyStamp: 's-1' },
  });
  neverPosted(state);
});

test('journal voucher: balanced lines, control accounts hidden, preparer cannot approve', async ({
  page,
}) => {
  const state = await mockApi(page, accountant);
  seed(state);
  await signInReal(page);
  await openDocs(page, 'Journal vouchers');
  await page.getByRole('button', { name: 'New journal voucher' }).click();
  const dlg = page.getByRole('dialog', { name: 'New journal voucher' });
  await dlg.getByRole('textbox', { name: /^Narration/ }).fill('Fuel accrual reclass');
  await dlg.getByRole('combobox', { name: 'Account line 1' }).click();
  await expect(page.getByRole('listbox').getByRole('option', { name: /Trade receivables/ })).toHaveCount(0);
  await page.getByRole('listbox').locator('[data-value="gl-1"]').click();
  await dlg.getByRole('textbox', { name: 'Amount line 1' }).fill('300');
  await pick(dlg.getByRole('combobox', { name: 'Account line 2' }), 'gl-2');
  await dlg.getByRole('textbox', { name: 'Amount line 2' }).fill('250');
  await expect(dlg.getByText(/out of balance by 50\.00/)).toBeVisible();
  await dlg.getByRole('textbox', { name: 'Amount line 2' }).fill('300');
  await expect(dlg.getByText(/balanced$/)).toBeVisible();
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Journal voucher DRAFT-0001' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    narration: 'Fuel accrual reclass',
    reasonCode: null,
    lines: [
      { glAccountId: 'gl-1', direction: 'Debit', originalAmount: 300, currencyCode: 'AED' },
      { glAccountId: 'gl-2', direction: 'Credit', originalAmount: 300, currencyCode: 'AED' },
    ],
  });
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByText('Another person must approve this')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
  neverPosted(state);
});

test('purchase invoice: vendor invoice intake with the original attached', async ({ page }) => {
  // Standard costs are only returned to users with the cost permission.
  const state = await mockApi(page, {
    ...accountant,
    permissions: [...accountant.permissions, 'master.service.cost_view'],
  });
  seed(state);
  state.masters.services = [
    {
      id: 'svc-t',
      code: 'TRIP-SUB',
      name: 'Subcontract trip',
      uomCode: 'TRIP',
      status: 'Active',
      standardCost: 650,
      standardSellingPrice: 1000,
      vatTypeId: 'vt-1',
      vatRateId: 'vr-5',
    },
  ];
  await signInReal(page);
  await openDocs(page, 'Purchase invoices');
  await page.getByRole('button', { name: 'New purchase invoice' }).click();
  const dlg = page.getByRole('dialog', { name: 'Record a vendor invoice' });
  await pick(dlg.getByRole('combobox', { name: /^Vendor/ }), 'ven-1');
  await dlg.getByRole('textbox', { name: /^Vendor invoice number/ }).fill('GH-2207');
  await dlg
    .getByLabel(/^Original invoice file/)
    .setInputFiles({ name: 'gh-2207.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await dlg.getByRole('textbox', { name: /^Reason \(no purchase order\)/ }).fill('Urgent subcontract trip');
  // Picking a service fills its description, unit, standard cost and VAT; the rate stays editable.
  await pick(dlg.getByRole('combobox', { name: 'Service line 1' }), 'svc-t');
  await expect(dlg.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Subcontract trip');
  await expect(dlg.getByRole('textbox', { name: 'Rate line 1' })).toHaveValue('650');
  await dlg.getByRole('textbox', { name: 'Rate line 1' }).fill('700');
  await pick(dlg.getByRole('combobox', { name: 'Cost centre line 1' }), 'cc-1');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  // FE-07: the vendor's invoice number is the title; our draft reference is in the subtitle.
  await expect(page.getByRole('heading', { level: 1, name: 'Purchase invoice GH-2207' })).toBeVisible();
  await expect(page.getByText(/Our reference DRAFT-0001/)).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/purchase-invoices/intake'))!.body).toMatchObject({
    vendorId: 'ven-1',
    supplierExternalInvoiceRef: 'GH-2207',
    originalFileName: 'gh-2207.pdf',
    originalContentType: 'application/pdf',
    originalFileContentBase64: Buffer.from('%PDF-1.4').toString('base64'),
    supplierDocumentType: 'TaxInvoice',
    isNonPoDirectExpense: true,
    directExpenseReason: 'Urgent subcontract trip',
    lines: [
      {
        classification: 'Service',
        unitRate: 700,
        vatTypeId: 'vt-1',
        vatRateId: 'vr-5',
        costCentreId: 'cc-1',
      },
    ],
  });
  await expect(page.getByText('GH-2207', { exact: true })).toBeVisible();
  neverPosted(state);
});

test('documents are denied without the view permission', async ({ page }) => {
  await mockApi(page, { ...accountant, permissions: ['finance.invoice.view'] });
  await signInReal(page);
  await page.goto('/finance/docs/sales-invoices');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});
