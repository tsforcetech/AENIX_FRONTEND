import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { openMenu } from './helpers';

/**
 * FE-INT-05-D accounts part 4 against a simulated AENIX API: contra vouchers, opening balances, customer and
 * vendor refunds, vendor bank accounts, bank statements and reconciliation, read-only cheques and advances.
 * Nothing may call /post, /reverse (other than undoing a bank match), adjustments, allocate, consume or
 * transfer-restriction (FIN-001).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const OTHER = 'other-user-0000';
const accountant = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'finance.invoice.view',
    'finance.journal.view',
    'finance.funding_account.select',
    'finance.contra.view',
    'finance.contra.prepare',
    'finance.contra.approve',
    'finance.opening_balance.view',
    'finance.opening_balance.prepare',
    'finance.opening_balance.approve',
    'finance.refund.view',
    'finance.refund.prepare',
    'finance.refund.approve',
    'finance.vendor_refund.view',
    'finance.vendor_refund.prepare',
    'finance.vendor_refund.approve',
    'finance.vendor_payment.view',
    'finance.vendor_bank.manage',
    'finance.vendor_bank.verify',
    'finance.bank_rec.view',
    'finance.bank_statement.import',
    'finance.bank_rec.match',
    'finance.bank_rec.reverse',
    'finance.bank_rec.close',
    'finance.bank_rec.reopen',
    'finance.pdc.view',
    'finance.issued_pdc.view',
    'finance.advance.view',
    'finance.vendor_advance.view',
    'finance.ar.view',
    'master.customer.view',
    'master.vendor.view',
    'master.reference.view',
  ],
};

function seed(state: MockState) {
  const m = state.masters;
  m.accd = [];
  m.customers = [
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
  m.vendors = [{ id: 'ven-1', code: 'HAUL', name: 'Gulf Haulage', status: 'Active', concurrencyStamp: 'v' }];
  m.currencies = [{ id: 'cur-1', isoCode: 'AED', name: 'UAE dirham', isActive: true }];
  m['acc-payment-methods'] = [{ id: 'pm-1', code: 'BANK', name: 'Bank transfer', isActive: true }];
  m['acc-company-bank-accounts'] = [
    {
      id: 'cba-1',
      accountCode: 'ENBD',
      accountName: 'ENBD current',
      accountType: 'Bank',
      currencyCode: 'AED',
      glAccountId: 'gl-bank',
      isActive: true,
    },
    {
      id: 'cba-2',
      accountCode: 'CASH',
      accountName: 'Head office cash',
      accountType: 'Cash',
      currencyCode: 'AED',
      glAccountId: 'gl-cash',
      isActive: true,
    },
  ];
  m['acc-chart-of-accounts'] = [
    { id: 'gl-bank', accountCode: '1100', name: 'Bank — ENBD', isActive: true, isPostingAccount: true },
    { id: 'gl-fees', accountCode: '6100', name: 'Bank charges', isActive: true, isPostingAccount: true },
    { id: 'gl-eq', accountCode: '3900', name: 'Opening equity', isActive: true, isPostingAccount: true },
    {
      id: 'gl-old',
      accountCode: '9999',
      name: 'Suspense (not for opening)',
      isActive: true,
      isPostingAccount: true,
      isOpeningBalanceEligible: false,
    },
  ];
  m['acc-years'] = [
    {
      id: 'fy-1',
      yearCode: 'FY2027',
      name: 'Year 2027',
      startDate: '2027-01-01',
      endDate: '2027-12-31',
      status: 'Open',
      concurrencyStamp: 'y',
    },
  ];
  m['acc-periods'] = [
    {
      id: 'fp-1',
      financialYearId: 'fy-1',
      periodNumber: 1,
      periodCode: 'P01',
      name: 'January 2027',
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      status: 'Open',
      concurrencyStamp: 'p',
    },
  ];
  m['accd-advances'] = [
    {
      id: 'adv-1',
      customerId: 'cust-1',
      advanceType: 'General',
      restrictionScopeType: 'None',
      currencyCode: 'AED',
      originalGrossAmount: 1000,
      appliedAmount: 200,
      refundedAmount: 0,
      remainingAmount: 800,
      remainingAedAmount: 800,
      isTaxableAdvance: false,
      status: 'Open',
      effectiveDate: '2026-12-01',
    },
  ];
  m['accd-vendor-advances'] = [
    {
      id: 'vadv-1',
      vendorId: 'ven-1',
      advanceType: 'General',
      restrictionScopeType: 'None',
      currencyCode: 'AED',
      originalGrossAmount: 500,
      appliedAmount: 0,
      refundedAmount: 0,
      remainingAmount: 500,
      status: 'Open',
      effectiveDate: '2026-12-02',
    },
  ];
  m['accd-contra-vouchers'] = [
    {
      document: {
        id: 'cv-other',
        documentType: 'ContraVoucher',
        draftReference: 'CNT-DFT-0900',
        accountingDate: '2027-01-05',
        transactionCurrencyCode: 'AED',
        documentStatus: 'Submitted',
        approvalStatus: 'Pending',
        postingStatus: 'NotPosted',
        concurrencyStamp: 'co-1',
        createdByUserId: OTHER,
        createdAtUtc: '2027-01-05T08:00:00Z',
      },
      transfer: {
        id: 'ct-other',
        transferType: 'CashToBank',
        sourceCompanyBankAccountId: 'cba-2',
        destinationCompanyBankAccountId: 'cba-1',
        transferDate: '2027-01-05',
        sourceCurrencyCode: 'AED',
        destinationCurrencyCode: 'AED',
        sourceAmount: 2500,
        destinationAmount: 2500,
        exchangeRate: 1,
        feeAmount: 0,
        status: 'Submitted',
      },
    },
  ];
  m['accd-vendor-bank-accounts'] = [
    {
      id: 'vba-other',
      vendorId: 'ven-1',
      bankName: 'ENBD',
      accountHolderName: 'Gulf Haulage LLC',
      maskedAccountNumber: '****1111',
      currencyCode: 'AED',
      isVerified: false,
      isDefault: false,
      isActive: true,
      concurrencyStamp: 'vo-1',
      createdByUserId: OTHER,
      updatedByUserId: null,
    },
  ];
  m['accd-bank-sessions'] = [
    {
      id: 'bs-other',
      companyBankAccountId: 'cba-2',
      sessionNumber: 'BR-0900',
      asOfDate: '2026-12-31',
      periodFrom: '2026-12-01',
      periodTo: '2026-12-31',
      status: 'InProgress',
      statementOpeningBalance: 0,
      statementClosingBalance: 0,
      ledgerOpeningBalance: 0,
      ledgerClosingBalance: 0,
      matchedAmount: 0,
      outstandingDeposits: 0,
      outstandingCheques: 0,
      unexplainedDifference: 0,
      concurrencyStamp: 'bo-1',
      createdByUserId: OTHER,
      createdAtUtc: '2027-01-02T08:00:00Z',
    },
  ];
  m['accd-received-cheques'] = [
    {
      id: 'rc-1',
      customerId: 'cust-1',
      drawerName: 'Acme Trading',
      drawerBankName: 'ADCB',
      maskedBankAccountRef: '****2222',
      chequeNumber: 'CHQ-100',
      issueDate: '2027-01-01',
      receiptDate: '2027-01-02',
      maturityDate: '2027-02-01',
      currencyCode: 'AED',
      faceAmount: 3000,
      aedAmount: 3000,
      custodyLocation: 'Vault',
      recognitionModel: 'Memorandum',
      status: 'Held',
      createdAtUtc: '2027-01-02T08:00:00Z',
      events: [
        {
          id: 'ev-1',
          eventType: 'Received',
          eventDate: '2027-01-02',
          custodyLocation: 'Vault',
          createdAtUtc: '2027-01-02T08:00:00Z',
        },
      ],
    },
  ];
  m['accd-issued-cheques'] = [
    {
      id: 'ic-1',
      vendorId: 'ven-1',
      payeeName: 'Gulf Haulage LLC',
      companyBankAccountId: 'cba-1',
      chequeNumber: 'PDC-500',
      issueDate: '2027-01-03',
      maturityDate: '2027-03-01',
      currencyCode: 'AED',
      faceAmount: 1200,
      aedAmount: 1200,
      recognitionModel: 'Recognized',
      status: 'Issued',
      createdAtUtc: '2027-01-03T08:00:00Z',
    },
  ];
}

/** No posting, reversal, adjustment, allocation, prior-tax consumption or restriction transfer (FIN-001). */
const neverPosted = (state: MockState) =>
  expect(
    state.posts.filter(
      (p) =>
        /\/(post|adjustments|allocate|consume|transfer-restriction)(\?|$)/.test(p.url) ||
        (/\/reverse(\?|$)/.test(p.url) && !/\/matches\/[^/]+\/reverse$/.test(p.url)),
    ),
  ).toEqual([]);

async function start(page: Page, perms = accountant) {
  const state = await mockApi(page, perms);
  seed(state);
  await signInReal(page);
  return state;
}

const main = (page: Page) => page.getByRole('main');

test('workbench and menu list the new areas; the screens are permission-gated', async ({ page }) => {
  await start(page);
  await page.goto('/finance');
  await expect(
    main(page).getByRole('heading', { name: 'Banking, refunds & opening balances' }),
  ).toBeVisible();
  for (const name of ['Contra vouchers', 'Bank reconciliation', 'Vendor bank accounts', 'Opening balances'])
    await expect(main(page).getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
  await openMenu(page, 'Banking');
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contra', exact: true }),
  ).toHaveAttribute('href', '/finance/contra-vouchers');
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('contra vouchers are denied without the view permission', async ({ page }) => {
  await start(page, { ...accountant, permissions: ['finance.invoice.view'] });
  await page.goto('/finance/contra-vouchers');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});

test('contra voucher: create, submit, preparer cannot approve; another preparer’s voucher is approved', async ({
  page,
}) => {
  const state = await start(page);
  await page.goto('/finance/contra-vouchers');
  await expect(main(page).getByRole('heading', { level: 1, name: 'Contra vouchers' })).toBeVisible();
  await main(page).getByRole('button', { name: 'New contra voucher' }).click();
  const dlg = page.getByRole('dialog', { name: 'New contra voucher' });
  await dlg.getByRole('button', { name: 'Create draft' }).click();
  await expect(dlg.getByText('Choose the account the money leaves.')).toBeVisible();
  await pick(dlg.getByRole('combobox', { name: /^From account/ }), 'cba-2');
  await pick(dlg.getByRole('combobox', { name: /^To account/ }), 'cba-1');
  await dlg.getByRole('textbox', { name: /^Amount sent/ }).fill('1500');
  await dlg.getByRole('textbox', { name: /^Bank charges/ }).fill('10');
  await dlg.getByRole('button', { name: 'Create draft' }).click();
  await expect(dlg.getByText('Choose the expense account for the bank charges.')).toBeVisible();
  await pick(dlg.getByRole('combobox', { name: /^Charges expense account/ }), 'gl-fees');
  await dlg.getByRole('textbox', { name: /^Evidence reference/ }).fill('SLIP-77');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Create draft' }).click();

  await expect(
    main(page).getByRole('heading', { level: 1, name: 'Contra voucher CNT-DFT-0002' }),
  ).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/accounts/contra-vouchers')!.body).toEqual({
    transferDate: expect.any(String),
    sourceCompanyBankAccountId: 'cba-2',
    destinationCompanyBankAccountId: 'cba-1',
    sourceAmount: 1500,
    destinationAmount: null,
    fxRateOverride: null,
    fxRateReason: null,
    feeAmount: 10,
    feeGlAccountId: 'gl-fees',
    paymentMethodId: null,
    referenceNumber: null,
    evidenceReference: 'SLIP-77',
    notes: null,
  });
  await expect(main(page).getByText('CASH · Head office cash (AED)')).toBeVisible();

  await main(page).getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click();
  await expect(main(page).getByText('Another person must approve this')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/contra-vouchers/cv-2/submit',
    body: { concurrencyStamp: 'cv-s1', reason: null },
  });
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/finance/contra-vouchers/cv-other');
  await main(page).getByRole('button', { name: 'Approve', exact: true }).click();
  const ap = page.getByRole('dialog', { name: 'Approve CNT-DFT-0900' });
  await expect(ap.getByText(/does not post to the ledger/)).toBeVisible();
  await ap.getByRole('button', { name: 'Approve' }).click();
  await expect(main(page).getByText('Approved', { exact: true }).first()).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/contra-vouchers/cv-other/approve',
    body: { concurrencyStamp: 'co-1', reason: null },
  });
  await page.goto('/finance/contra-vouchers');
  await main(page).getByRole('combobox', { name: 'Status' }).selectOption('Approved');
  await expect
    .poll(() => state.listQueries.filter((q) => q.startsWith('contra')).at(-1))
    .toMatch(/status=Approved/);
  neverPosted(state);
});

test('opening balances: unbalanced batch cannot be submitted; edit balances it; preparer cannot approve', async ({
  page,
}) => {
  const state = await start(page);
  await page.goto('/finance/opening-balances');
  await expect(main(page).getByText('No opening balances yet')).toBeVisible();
  await main(page).getByRole('button', { name: 'New opening balance' }).click();
  const dlg = page.getByRole('dialog', { name: 'New opening balance' });
  await pick(dlg.getByRole('combobox', { name: /^Financial year/ }), 'fy-1');
  await pick(dlg.getByRole('combobox', { name: /^Period/ }), 'fp-1');
  await expect(dlg.getByRole('textbox', { name: /^Opening date/ })).toHaveValue('2027-01-01');
  await dlg.getByRole('combobox', { name: 'Account line 1' }).click();
  await expect(page.getByRole('listbox').getByRole('option', { name: /Suspense/ })).toHaveCount(0);
  await page.getByRole('listbox').locator('[data-value="gl-bank"]').click();
  await dlg.getByRole('textbox', { name: 'Amount line 1' }).fill('1000');
  await pick(dlg.getByRole('combobox', { name: 'Account line 2' }), 'gl-eq');
  await dlg.getByRole('textbox', { name: 'Amount line 2' }).fill('900');
  await expect(dlg.getByText(/out of balance by 100\.00/)).toBeVisible();
  await dlg.getByRole('button', { name: 'Add line' }).click();
  await pick(dlg.getByRole('combobox', { name: 'Type line 3' }), 'CustomerOpenItem');
  await pick(dlg.getByRole('combobox', { name: 'Account line 3' }), 'gl-eq');
  await dlg.getByRole('textbox', { name: 'Amount line 3' }).fill('50');
  await pick(dlg.getByRole('combobox', { name: 'Customer / vendor line 3' }), 'v:ven-1');
  await dlg.getByRole('button', { name: 'Create draft' }).click();
  await expect(dlg.getByText('Line 3: Choose a customer, not a vendor.')).toBeVisible();
  await dlg.getByRole('button', { name: 'Remove line 3' }).click();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Create draft' }).click();

  await expect(
    main(page).getByRole('heading', { level: 1, name: 'Opening balance OPB-DFT-0001' }),
  ).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    commencementDate: '2027-01-01',
    financialYearId: 'fy-1',
    financialPeriodId: 'fp-1',
    lines: [
      {
        entryType: 'GlAccount',
        glAccountId: 'gl-bank',
        direction: 'Debit',
        originalAmount: 1000,
        partyId: null,
      },
      {
        entryType: 'GlAccount',
        glAccountId: 'gl-eq',
        direction: 'Credit',
        originalAmount: 900,
        currencyCode: 'AED',
      },
    ],
  });
  await expect(main(page).getByText('This batch does not balance')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Submit', exact: true })).toBeDisabled();

  await main(page).getByRole('button', { name: 'Edit' }).click();
  const ed = page.getByRole('dialog', { name: 'Edit OPB-DFT-0001' });
  await expect(ed.getByRole('textbox', { name: 'Amount line 2' })).toHaveValue('900');
  await ed.getByRole('textbox', { name: 'Amount line 2' }).fill('1000');
  await expect(ed.getByText(/balanced$/)).toBeVisible();
  await ed.getByRole('button', { name: 'Save changes' }).click();
  await expect(ed).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/opening-balances/ob-1',
    body: { concurrencyStamp: 'ob-s1' },
  });
  await main(page).getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click();
  await expect(main(page).getByText('Another person must approve this')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/opening-balances/ob-1/submit',
    body: { concurrencyStamp: 'ob-s1+' },
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
  neverPosted(state);
});

test('customer refund: amount is capped by the advance; approval warns the preparer', async ({ page }) => {
  const state = await start(page);
  await page.goto('/finance/customer-refunds');
  await main(page).getByRole('button', { name: 'New customer refund' }).click();
  const dlg = page.getByRole('dialog', { name: 'New customer refund' });
  await pick(dlg.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await pick(dlg.getByRole('combobox', { name: /^Advance/ }), 'adv-1');
  await expect(dlg.getByRole('textbox', { name: /^Amount/ })).toHaveValue('800');
  await dlg.getByRole('textbox', { name: /^Amount/ }).fill('900');
  await pick(dlg.getByRole('combobox', { name: /^Bank account/ }), 'cba-1');
  await pick(dlg.getByRole('combobox', { name: /^Payment method/ }), 'pm-1');
  await dlg.getByRole('textbox', { name: /^Paid to/ }).fill('Acme Trading LLC');
  await dlg.getByRole('textbox', { name: /^Their bank account/ }).fill('****4321');
  await dlg.getByRole('textbox', { name: /^Reason/ }).fill('Contract ended early');
  await dlg.getByRole('button', { name: 'Create draft' }).click();
  await expect(dlg.getByText('The amount is more than what is left (AED 800.00).')).toBeVisible();
  await dlg.getByRole('textbox', { name: /^Amount/ }).fill('800');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Create draft' }).click();

  await expect(
    main(page).getByRole('heading', { level: 1, name: 'Customer refund CRF-DFT-0001' }),
  ).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/refunds',
    body: {
      customerId: 'cust-1',
      sourceType: 'Advance',
      sourceRecordId: 'adv-1',
      requestedAmount: 800,
      companyBankAccountId: 'cba-1',
      paymentMethodId: 'pm-1',
      beneficiaryName: 'Acme Trading LLC',
      beneficiaryAccountMasked: '****4321',
      reason: 'Contract ended early',
      reverseTaxIfTaxableAdvance: false,
    },
  });
  await main(page).getByRole('button', { name: 'Approve', exact: true }).click();
  const ap = page.getByRole('dialog', { name: 'Approve CRF-DFT-0001' });
  await expect(ap.getByText(/You prepared this refund/)).toBeVisible();
  await ap.getByRole('button', { name: 'Approve' }).click();
  await expect(main(page).getByRole('cell', { name: 'approve' })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/refunds/cr-1/approve',
    body: { concurrencyStamp: 'rf-s1', reason: null },
  });
  await page.goto('/finance/customer-refunds');
  await expect(main(page).getByRole('link', { name: 'ACME · Acme Trading', exact: true })).toBeVisible();
  neverPosted(state);
});

test('vendor refund: preparer cannot approve; cancel sends the document stamp', async ({ page }) => {
  const state = await start(page);
  await page.goto('/finance/vendor-refunds');
  await main(page).getByRole('button', { name: 'New vendor refund' }).click();
  const dlg = page.getByRole('dialog', { name: 'New vendor refund' });
  await pick(dlg.getByRole('combobox', { name: /^Vendor/ }), 'ven-1');
  await pick(dlg.getByRole('combobox', { name: /^Advance/ }), 'vadv-1');
  await pick(dlg.getByRole('combobox', { name: /^Bank account/ }), 'cba-1');
  await pick(dlg.getByRole('combobox', { name: /^Payment method/ }), 'pm-1');
  await dlg.getByRole('textbox', { name: /^Paid by/ }).fill('Gulf Haulage LLC');
  await dlg.getByRole('textbox', { name: /^Their bank account/ }).fill('****1111');
  await dlg.getByRole('textbox', { name: /^Reason/ }).fill('Unused advance returned');
  await dlg.getByRole('button', { name: 'Create draft' }).click();
  await expect(
    main(page).getByRole('heading', { level: 1, name: 'Vendor refund VRF-DFT-0001' }),
  ).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    vendorId: 'ven-1',
    sourceType: 'Advance',
    requestedAmount: 500,
    payerName: 'Gulf Haulage LLC',
    payerAccountMasked: '****1111',
  });
  await expect(main(page).getByText('Another person must approve this')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  await main(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel refund' }).click();
  await expect(main(page).getByText('Cancelled', { exact: true }).first()).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/vendor-refunds/vr-1/cancel',
    body: { concurrencyStamp: 'rf-s1', reason: null },
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
  neverPosted(state);
});

test('vendor bank accounts: add, maker cannot verify, checker verifies and deactivates', async ({ page }) => {
  const state = await start(page);
  await page.goto('/finance/vendor-bank-accounts');
  await expect(main(page).getByRole('cell', { name: '****1111', exact: true })).toBeVisible();
  await main(page).getByRole('button', { name: 'Add bank account' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a vendor bank account' });
  await dlg.getByRole('button', { name: 'Add account' }).click();
  await expect(dlg.getByText('Choose the vendor.')).toBeVisible();
  await pick(dlg.getByRole('combobox', { name: /^Vendor/ }), 'ven-1');
  await dlg.getByRole('textbox', { name: /^Bank name/ }).fill('Emirates NBD');
  await dlg.getByRole('textbox', { name: /^Account holder/ }).fill('Gulf Haulage LLC');
  await dlg.getByRole('textbox', { name: /^Account number/ }).fill('****9876');
  await dlg.getByRole('textbox', { name: /^SWIFT/ }).fill('ebiladax');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Add account' }).click();
  await expect(dlg).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/vendor-bank-accounts',
    body: {
      vendorId: 'ven-1',
      bankName: 'Emirates NBD',
      maskedAccountNumber: '****9876',
      currencyCode: 'AED',
      isDefault: false,
      bankId: null,
    },
  });

  await main(page).getByRole('button', { name: 'Open Emirates NBD ****9876' }).click();
  const mine = page.getByRole('dialog', { name: /Emirates NBD \*\*\*\*9876/ });
  await expect(mine.getByText('Another person must verify this account')).toBeVisible();
  await expect(mine.getByRole('button', { name: 'Verify' })).toHaveCount(0);
  await mine.getByRole('button', { name: 'Close' }).last().click();

  await main(page).getByRole('button', { name: 'Open ENBD ****1111' }).click();
  await page
    .getByRole('dialog', { name: /ENBD \*\*\*\*1111/ })
    .getByRole('button', { name: 'Verify' })
    .click();
  const vf = page.getByRole('dialog', { name: 'Verify ENBD ****1111' });
  await vf.getByRole('button', { name: 'Verify account' }).click();
  await expect(vf.getByText('Enter how you checked the details.')).toBeVisible();
  await vf.getByRole('textbox', { name: /^How it was checked/ }).fill('Call-back CB-112');
  await vf.getByRole('checkbox', { name: /default account/ }).check();
  await vf.getByRole('button', { name: 'Verify account' }).click();
  await expect(vf).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/vendor-bank-accounts/vba-other/verify',
    body: {
      concurrencyStamp: 'vo-1',
      isVerified: true,
      evidenceReference: 'Call-back CB-112',
      setAsDefault: true,
    },
  });
  await expect(main(page).getByText('Default', { exact: true })).toBeVisible();

  await main(page).getByRole('button', { name: 'Open ENBD ****1111' }).click();
  await page
    .getByRole('dialog', { name: /ENBD \*\*\*\*1111/ })
    .getByRole('button', { name: 'Deactivate' })
    .click();
  const de = page.getByRole('dialog', { name: 'Deactivate ENBD ****1111' });
  await expect(de.getByRole('button', { name: 'Deactivate' })).toBeDisabled();
  await de.getByRole('textbox', { name: /^Reason/ }).fill('Vendor closed this account');
  await de.getByRole('button', { name: 'Deactivate' }).click();
  await expect(main(page).getByRole('cell', { name: '****1111' })).toHaveCount(0);
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/vendor-bank-accounts/vba-other/deactivate',
    body: { concurrencyStamp: 'vo-1+', reason: 'Vendor closed this account' },
  });
  neverPosted(state);
});

test('bank statement import checks the balances; reconciliation matches, undoes and is approved by another person', async ({
  page,
}) => {
  const state = await start(page);
  await page.goto('/finance/bank-statements');
  await expect(main(page).getByText('No statement lines')).toBeVisible();
  await main(page).getByRole('button', { name: 'Import statement' }).click();
  const im = page.getByRole('dialog', { name: 'Import a bank statement' });
  await pick(im.getByRole('combobox', { name: /^Bank account/ }), 'cba-1');
  await im.getByRole('textbox', { name: /^Statement number/ }).fill('ST-01');
  await im.getByLabel(/^Period from/).fill('2027-01-01');
  await im.getByLabel(/^Period to/).fill('2027-01-31');
  await im.getByRole('textbox', { name: /^Opening balance/ }).fill('1000');
  await im.getByRole('textbox', { name: /^Closing balance/ }).fill('1500');
  await im.getByRole('textbox', { name: 'Reference line 1' }).fill('DEP-1');
  await im.getByRole('textbox', { name: 'Amount line 1' }).fill('400');
  await im.getByRole('button', { name: 'Import statement' }).click();
  await expect(im.getByText(/gives 1,400\.00, not the closing balance 1,500\.00/)).toBeVisible();
  await im.getByRole('textbox', { name: 'Amount line 1' }).fill('500');
  await expect(im.getByText(/agrees with the closing balance/)).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await im.getByRole('button', { name: 'Import statement' }).click();
  await expect(im).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/bank-reconciliation/statements/import',
    body: {
      companyBankAccountId: 'cba-1',
      statementNumber: 'ST-01',
      currencyCode: 'AED',
      openingBalance: 1000,
      closingBalance: 1500,
      lines: [{ bankReference: 'DEP-1', direction: 'Credit', amount: 500 }],
      csvContent: null,
    },
  });
  await expect(main(page).getByRole('cell', { name: 'DEP-1' })).toBeVisible();

  await page.goto('/finance/bank-reconciliation');
  await main(page).getByRole('button', { name: 'New reconciliation' }).click();
  const ns = page.getByRole('dialog', { name: 'New bank reconciliation' });
  await pick(ns.getByRole('combobox', { name: /^Bank account/ }), 'cba-1');
  await ns.getByRole('textbox', { name: /^Statement opening balance/ }).fill('1000');
  await ns.getByRole('textbox', { name: /^Statement closing balance/ }).fill('1500');
  await ns.getByRole('button', { name: 'Start reconciliation' }).click();
  await expect(main(page).getByRole('heading', { level: 1, name: 'Reconciliation BR-0002' })).toBeVisible();
  await expect(main(page).getByText(/You started this reconciliation/)).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);

  await main(page).getByRole('button', { name: 'Find suggestions' }).click();
  await expect(main(page).getByRole('button', { name: 'Find suggestions' })).toBeDisabled();
  expect(state.posts.at(-1)!.url).toBe(
    '/api/v1/accounts/bank-reconciliation/sessions/bs-2/suggestions?dateToleranceDays=5',
  );
  await main(page).getByRole('button', { name: 'Match DEP-1 500.00' }).click();
  const mt = page.getByRole('dialog', { name: 'Confirm suggested match' });
  await mt.getByRole('button', { name: 'Match' }).click();
  await expect(mt).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/bank-reconciliation/sessions/bs-2/matches',
    body: { bankStatementLineId: 'bl-1', journalLineId: 'jl-1', amountToMatch: 500 },
  });
  await expect(main(page).getByText('Every statement line is matched')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await main(page)
    .getByRole('button', { name: /^Undo match of 500\.00/ })
    .click();
  const un = page.getByRole('dialog', { name: 'Undo this match' });
  await expect(un.getByRole('button', { name: 'Undo match' })).toBeDisabled();
  await un.getByRole('textbox', { name: /^Reason/ }).fill('Wrong deposit');
  await un.getByRole('button', { name: 'Undo match' }).click();
  await expect(main(page).getByText('Nothing matched yet')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/bank-reconciliation/sessions/bs-2/matches/bm-1/reverse',
    body: { reason: 'Wrong deposit' },
  });

  await page.goto('/finance/bank-reconciliation');
  await expect(main(page).getByRole('link', { name: 'BR-0002' })).toBeVisible();

  await page.goto('/finance/bank-reconciliation/bs-other');
  await main(page).getByRole('button', { name: 'Approve', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Approve BR-0900' })
    .getByRole('button', { name: 'Approve' })
    .click();
  await main(page).getByRole('button', { name: 'Close', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Close BR-0900' })
    .getByRole('button', { name: 'Close reconciliation' })
    .click();
  await main(page).getByRole('button', { name: 'Reopen', exact: true }).click();
  const ro = page.getByRole('dialog', { name: 'Reopen BR-0900' });
  await expect(ro.getByRole('button', { name: 'Reopen' })).toBeDisabled();
  await ro.getByRole('textbox', { name: /^Reason/ }).fill('Late bank charge found');
  await ro.getByRole('button', { name: 'Reopen' }).click();
  await expect(main(page).getByText('Late bank charge found')).toBeVisible();
  expect(
    state.posts.filter((p) => p.url.includes('bs-other')).map((p) => [p.url.split('/').at(-1), p.body]),
  ).toEqual([
    ['approve', { concurrencyStamp: 'bo-1', reason: null }],
    ['close', { concurrencyStamp: 'bo-1+', reason: null }],
    ['reopen', { concurrencyStamp: 'bo-1++', reason: 'Late bank charge found' }],
  ]);
  neverPosted(state);
});

test('cheques and advances are read only', async ({ page }) => {
  const state = await start(page);
  await page.goto('/finance/received-cheques');
  await main(page).getByRole('link', { name: 'CHQ-100' }).click();
  await expect(main(page).getByRole('heading', { level: 1, name: 'Cheque CHQ-100' })).toBeVisible();
  await expect(main(page).getByRole('cell', { name: 'Received' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: /Deposit|Clear|Bounce|Replace|Present/ })).toHaveCount(
    0,
  );
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/finance/issued-cheques');
  await expect(main(page).getByRole('link', { name: 'PDC-500' })).toBeVisible();
  await main(page)
    .getByRole('button', { name: /^Search/ })
    .click();
  await main(page)
    .getByRole('searchbox', { name: /^Search/ })
    .fill('PDC');
  await expect
    .poll(() => state.listQueries.filter((q) => q.startsWith('issued-cheques')).at(-1))
    .toMatch(/search=PDC/);

  await page.goto('/finance/customer-advances');
  await main(page).getByRole('link', { name: 'ACME · Acme Trading', exact: true }).click();
  await expect(main(page).getByRole('heading', { level: 1, name: /Customer advance/ })).toBeVisible();
  await expect(main(page).getByRole('button', { name: /Allocate|Apply|Transfer/ })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/finance/vendor-advances');
  await expect(main(page).getByRole('link', { name: 'HAUL · Gulf Haulage', exact: true })).toBeVisible();
  expect(state.posts).toEqual([]);
});
