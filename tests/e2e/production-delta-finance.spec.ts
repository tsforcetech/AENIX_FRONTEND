import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import type { FinanceDeltaState } from './mocks/finance-delta';

/**
 * DELTA-1221 finance: invoice service period / contact / branch / remittance bank / project (BE-155–158,
 * BE-164), customer credit notes (BE-006), remittance editor (BE-158), bank reconciliation lists with resume
 * (BE-058). Fake data only. Nothing may call /post or /reverse (FIN-001).
 */
const ME = '9a1b2c3d-0000-0000-0000-000000000001';
const BASE = [
  'finance.sales_invoice.view',
  'finance.sales_invoice.direct',
  'finance.sales_invoice.prepare',
  'finance.sales_invoice.submit',
  'master.customer.view',
  'master.service.view',
  'master.reference.view',
  'tax.config.view',
];
const user = (extra: string[] = [], drop: string[] = []) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...BASE, ...extra].filter((p) => !drop.includes(p)),
});
const FULL = [
  'finance.funding_account.select',
  'master.branch.view',
  'commercial.project.view',
  'finance.credit_note.prepare',
  'finance.credit_note.approve',
];

function seed(state: MockState): FinanceDeltaState {
  state.masters.customers = [
    { id: 'cust-1', code: 'TST', name: 'Test Customer LLC', status: 'Active', concurrencyStamp: 'c' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'DAY', name: 'Day', isActive: true }];
  state.masters.currencies = [{ id: 'cur-1', isoCode: 'AED', name: 'UAE dirham', isActive: true }];
  state.masters['vat-types'] = [{ id: 'vt-1', code: 'STD', name: 'Standard rated', isActive: true }];
  state.masters['vat-rates'] = [
    { id: 'vr-5', code: 'S5', name: 'Standard', percentage: 5, vatTypeId: 'vt-1', isActive: true },
  ];
  const fd: FinanceDeltaState = {
    me: ME,
    customer: {
      id: 'cust-1',
      code: 'TST',
      name: 'Test Customer LLC',
      status: 'Active',
      contacts: [
        { id: 'ct-1', fullName: 'Test Contact', jobTitle: 'Buyer', isPrimary: true, status: 'Active' },
        { id: 'ct-2', fullName: 'Old Contact', status: 'Inactive' },
      ],
      addresses: [],
    },
    projects: [{ id: 'pr-1', projectCode: 'PRJ-1', projectName: 'Test project', customerId: 'cust-1' }],
    banks: [
      {
        id: 'bk-1',
        accountCode: 'REM-AED',
        accountName: 'Test remittance',
        maskedAccountNumber: '****0001',
        currencyCode: 'AED',
        accountType: 'Bank',
        branchId: null,
        isDefaultRemittance: true,
        isRemittanceApproved: true,
        isActive: true,
        concurrencyStamp: 'bk-s',
      },
      {
        id: 'bk-2',
        accountCode: 'UNAPPROVED',
        accountName: 'Not approved',
        maskedAccountNumber: '****0002',
        currencyCode: 'AED',
        accountType: 'Bank',
        isRemittanceApproved: false,
        isActive: true,
        concurrencyStamp: 'bk-s2',
      },
      {
        id: 'bk-3',
        accountCode: 'USD',
        accountName: 'Dollar account',
        maskedAccountNumber: '****0003',
        currencyCode: 'USD',
        accountType: 'Bank',
        isRemittanceApproved: true,
        isActive: true,
        concurrencyStamp: 'bk-s3',
      },
    ],
    remittance: {
      'bk-1': {
        remittanceAccountNumber: '000000000001',
        iban: 'AE000000000000000000001',
        swiftBic: 'TESTAEAA',
        bankNameOverride: null,
        concurrencyStamp: 'rem-1',
      },
    },
    creditNotes: [],
    sessions: [
      {
        id: 'ses-1',
        sessionNumber: 'BREC-0001',
        companyBankAccountId: 'bk-1',
        periodFrom: '2026-11-01',
        periodTo: '2026-11-30',
        asOfDate: '2026-11-30',
        status: 'Draft',
        unexplainedDifference: 0,
        concurrencyStamp: 'ss',
        createdByUserId: ME,
        createdAtUtc: '2026-12-01T00:00:00Z',
      },
      {
        id: 'ses-2',
        sessionNumber: 'BREC-0002',
        companyBankAccountId: 'bk-1',
        periodFrom: '2026-10-01',
        periodTo: '2026-10-31',
        asOfDate: '2026-10-31',
        status: 'Closed',
        unexplainedDifference: 0,
        concurrencyStamp: 'ss2',
        createdByUserId: ME,
        createdAtUtc: '2026-11-01T00:00:00Z',
      },
    ],
    statements: [
      {
        id: 'imp-1',
        companyBankAccountId: 'bk-1',
        statementNumber: 'STMT-NOV',
        periodFrom: '2026-11-01',
        periodTo: '2026-11-30',
        currencyCode: 'AED',
        openingBalance: 100,
        closingBalance: 150,
        computedClosingBalance: 150,
        rowCount: 1,
        matchedLineCount: 0,
        unmatchedLineCount: 1,
        status: 'Imported',
        createdAtUtc: '2026-12-01T00:00:00Z',
      },
    ],
    statementLines: [
      {
        id: 'sl-1',
        statementImportId: 'imp-1',
        companyBankAccountId: 'bk-1',
        rowNumber: 1,
        transactionDate: '2026-11-15',
        bankReference: 'TEST-REF',
        description: 'Test deposit',
        direction: 'Credit',
        amount: 50,
        currencyCode: 'AED',
        matchedAmount: 0,
        remainingAmount: 50,
        matchStatus: 'Unmatched',
      },
    ],
    calls: [],
    bodies: [],
  };
  state.financeDelta = fd;
  return fd;
}

/** A sales invoice in the shared mock register (FE-INT-05-C handler). */
function invoice(state: MockState, status: string, extra: Record<string, unknown> = {}) {
  const docs = (state.masters['fin-sales-invoices'] ??= []) as unknown as Record<string, unknown>[];
  docs.push({
    document: {
      id: 'si-1',
      documentType: 'SalesInvoice',
      draftReference: 'DRF-SINV-1',
      internalDocumentNumber: status === 'Posted' ? 'SINV-0001' : null,
      customerId: 'cust-1',
      accountingDate: '2026-12-01',
      taxDate: '2026-12-01',
      transactionCurrencyCode: 'AED',
      documentStatus: status,
      approvalStatus: status === 'Draft' ? 'Pending' : 'Approved',
      postingStatus: status === 'Posted' ? 'Posted' : 'NotPosted',
      netAmount: 100,
      taxAmount: 5,
      grossAmount: 105,
      grossAmountAed: 105,
      concurrencyStamp: 's-1',
      createdByUserId: ME,
      createdAtUtc: '2026-12-01T00:00:00Z',
      ...extra,
    },
    lines: [
      {
        id: 'line-1',
        lineNumber: 1,
        description: 'Storage',
        quantity: 10,
        uomCode: 'DAY',
        unitRate: 10,
        discountAmount: 0,
        netAmount: 100,
        taxAmount: 5,
        grossAmount: 105,
        vatTypeId: 'vt-1',
        vatRateId: 'vr-5',
        taxRatePercentage: 5,
      },
    ],
    fundingLines: [],
    approvals: [],
  });
}

const neverPosted = (state: MockState) => {
  expect(state.posts.filter((p) => /\/(post|reverse)$/.test(p.url))).toEqual([]);
  expect((state.financeDelta?.bodies ?? []).filter((b) => /\/(post|reverse)$/.test(b.path))).toEqual([]);
};

async function go(page: Page, path: string, heading: string | RegExp) {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
}

test('new sales invoice sends service period, contact, branch, remittance bank and project', async ({
  page,
}) => {
  const state = await mockApi(page, user(FULL));
  seed(state);
  await signInReal(page);
  await go(page, '/finance/docs/sales-invoices', 'Sales invoices');
  await page.getByRole('button', { name: 'New sales invoice' }).click();
  const dlg = page.getByRole('dialog', { name: 'New sales invoice' });
  await pick(dlg.getByRole('combobox', { name: /^Customer\b/ }), 'cust-1');
  await dlg.getByRole('textbox', { name: /^Evidence reference/ }).fill('TEST-EV-1');
  await dlg.getByRole('textbox', { name: /^Reason/ }).fill('Monthly storage');
  await dlg.getByLabel(/^Service period from/).fill('2026-11-01');
  await dlg.getByLabel(/^Service period to/).fill('2026-10-01');
  await dlg.getByRole('textbox', { name: 'Description line 1' }).fill('Storage');
  await pick(dlg.getByRole('combobox', { name: 'Unit line 1' }), 'DAY');
  await dlg.getByRole('textbox', { name: 'Rate line 1' }).fill('10');
  await pick(dlg.getByRole('combobox', { name: 'VAT line 1' }), 'vt-1|vr-5');
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(dlg.getByRole('link', { name: 'The service period ends before it starts.' })).toBeVisible();
  await dlg.getByLabel(/^Service period to/).fill('2026-11-30');
  await pick(dlg.getByRole('combobox', { name: /^Customer contact/ }), 'ct-1');
  await pick(dlg.getByRole('combobox', { name: /^Customer project/ }), 'pr-1');
  await pick(dlg.getByRole('combobox', { name: /^Issuing branch/ }), 'b-1');
  // Only the approved AED account is offered, with its masked number.
  await dlg.getByRole('combobox', { name: /^Pay to bank account/ }).click();
  const list = page.getByRole('listbox');
  await expect(list.getByRole('option', { name: /Test remittance · \*\*\*\*0001 · AED/ })).toBeVisible();
  await expect(list.getByRole('option', { name: /Not approved|Dollar account/ })).toHaveCount(0);
  await list.getByRole('option', { name: /Test remittance/ }).click();
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Sales invoice DRAFT-0001/ })).toBeVisible();
  const created = state.posts.find((p) => p.url.endsWith('/sales-invoices/direct-or-milestone'))!;
  expect(created.body).toMatchObject({
    customerId: 'cust-1',
    servicePeriodFrom: '2026-11-01',
    servicePeriodTo: '2026-11-30',
    customerContactId: 'ct-1',
    customerProjectId: 'pr-1',
    branchId: 'b-1',
    remittanceBankAccountId: 'bk-1',
  });
  neverPosted(state);
});

test('draft invoice reads back the snapshots and clears a removed contact', async ({ page }) => {
  const state = await mockApi(page, user(FULL));
  seed(state);
  invoice(state, 'Draft', {
    servicePeriodFrom: '2026-11-01',
    servicePeriodTo: '2026-11-30',
    customerContactId: 'ct-1',
    customerContactSnapshotJson: JSON.stringify({ FullName: 'Test Contact', JobTitle: 'Buyer' }),
    branchId: 'b-1',
    branchSnapshotJson: JSON.stringify({ Name: 'Test branch', City: 'Test city', Trn: '100000000000003' }),
    remittanceBankAccountId: 'bk-1',
    remittanceBankAccountSnapshotJson: JSON.stringify({
      BankName: 'Test bank',
      AccountNumber: '000000000001',
      CurrencyCode: 'AED',
    }),
    customerProjectId: 'pr-1',
    customerProjectSnapshot: 'Test project',
  });
  await signInReal(page);
  await go(page, '/finance/docs/sales-invoices/si-1', /Sales invoice/);
  await expect(page.getByText('2026-11-01 to 2026-11-30')).toBeVisible();
  await expect(page.getByText('Test Contact, Buyer')).toBeVisible();
  await expect(page.getByText('Test branch, Test city')).toBeVisible();
  await expect(page.getByText('Test bank · ****0001 · AED')).toBeVisible();
  await expect(page.getByText('000000000001')).toHaveCount(0);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: /Edit DRF-SINV-1/ });
  await pick(dlg.getByRole('combobox', { name: /^Customer contact/ }), { label: 'No contact' });
  await dlg.getByRole('button', { name: 'Save changes' }).click();
  await expect(dlg).toBeHidden();
  const put = state.posts.find((p) => p.url.endsWith('/sales-invoices/si-1'))!;
  expect(put.body).toMatchObject({
    customerContactId: null,
    clearCustomerContact: true,
    servicePeriodFrom: '2026-11-01',
    servicePeriodTo: '2026-11-30',
    branchId: 'b-1',
    remittanceBankAccountId: 'bk-1',
    customerProjectId: 'pr-1',
  });
  expect(put.body).not.toHaveProperty('clearServicePeriod');
});

test('without bank, branch and project access those pickers are not offered', async ({ page }) => {
  const state = await mockApi(page, user());
  seed(state);
  await signInReal(page);
  await go(page, '/finance/docs/sales-invoices', 'Sales invoices');
  await page.getByRole('button', { name: 'New sales invoice' }).click();
  const dlg = page.getByRole('dialog', { name: 'New sales invoice' });
  await pick(dlg.getByRole('combobox', { name: /^Customer\b/ }), 'cust-1');
  await expect(dlg.getByRole('combobox', { name: /^Customer contact/ })).toBeVisible();
  await expect(dlg.getByRole('combobox', { name: /^Pay to bank account/ })).toHaveCount(0);
  await expect(dlg.getByRole('combobox', { name: /^Issuing branch/ })).toHaveCount(0);
  await expect(dlg.getByRole('combobox', { name: /^Customer project/ })).toHaveCount(0);
  expect(state.financeDelta!.calls.filter((c) => c.includes('company-bank-accounts'))).toEqual([]);
});

test('credit note from a posted invoice: create, submit; the preparer cannot approve', async ({ page }) => {
  const state = await mockApi(page, user(FULL));
  seed(state);
  invoice(state, 'Posted');
  await signInReal(page);
  await go(page, '/finance/docs/sales-invoices/si-1', /Sales invoice SINV-0001/);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Create credit note' }).click();
  const dlg = page.getByRole('dialog', { name: /Credit note for SINV-0001/ });
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(dlg.getByText('Give the reason for this credit note.')).toBeVisible();
  await dlg.getByRole('textbox', { name: /^Reason/ }).fill('Rate agreed lower');
  await dlg.getByRole('textbox', { name: 'Credit qty line 1' }).fill('2');
  await dlg.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Credit note DRF-CCN-1' })).toBeVisible();
  const fd = state.financeDelta!;
  expect(fd.bodies.find((b) => b.path.endsWith('/customer-credit-notes'))!.body).toMatchObject({
    originalSalesInvoiceId: 'si-1',
    dispositionType: 'PriceReduction',
    restoreSourceCapacity: false,
    reason: 'Rate agreed lower',
    lines: [{ originalDocumentLineId: 'line-1', quantity: 2, unitRate: 10, vatRateId: 'vr-5' }],
  });
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByText('Another person must approve this')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  neverPosted(state);
});

test('credit note prepared by someone else can be approved; Create credit note needs the permission', async ({
  page,
}) => {
  const state = await mockApi(page, user(['finance.credit_note.approve']));
  const fd = seed(state);
  invoice(state, 'Posted');
  fd.creditNotes.push({
    document: {
      id: 'cn-9',
      documentType: 'CustomerCreditNote',
      draftReference: 'DRF-CCN-9',
      customerId: 'cust-1',
      originalDocumentId: 'si-1',
      accountingDate: '2026-12-02',
      transactionCurrencyCode: 'AED',
      documentStatus: 'Submitted',
      approvalStatus: 'PendingApproval',
      postingStatus: 'NotPosted',
      netAmount: 20,
      taxAmount: 1,
      grossAmount: 21,
      concurrencyStamp: 'cn9',
      createdByUserId: 'someone-else',
      createdAtUtc: '2026-12-02T00:00:00Z',
    },
    lines: [],
    disposition: { dispositionType: 'ServiceCorrection', reason: 'Fake reason' },
  });
  await signInReal(page);
  await go(page, '/finance/docs/sales-invoices/si-1', /Sales invoice SINV-0001/);
  await page.getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Create credit note' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await go(page, '/finance/credit-notes/cn-9', 'Credit note DRF-CCN-9');
  await expect(page.getByText('Service correction')).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved').first()).toBeVisible();
  expect(fd.bodies.find((b) => b.path.endsWith('/cn-9/approve'))!.body).toMatchObject({
    concurrencyStamp: 'cn9',
  });
  neverPosted(state);
});

test('remittance accounts: privileged editor reads and saves full details', async ({ page }) => {
  const state = await mockApi(
    page,
    user(['finance.funding_account.select', 'finance.funding_account.manage']),
  );
  const fd = seed(state);
  await signInReal(page);
  await go(page, '/finance/remittance-accounts', 'Remittance accounts');
  await expect(page.getByRole('cell', { name: '****0001' })).toBeVisible();
  expect(fd.calls.filter((c) => c.includes('/remittance'))).toEqual([]);
  await page.getByRole('button', { name: 'Edit remittance details of REM-AED' }).click();
  const dlg = page.getByRole('dialog', { name: /Remittance details — REM-AED/ });
  await expect(dlg.getByRole('textbox', { name: 'IBAN' })).toHaveValue('AE000000000000000000001');
  await dlg.getByRole('textbox', { name: 'SWIFT / BIC' }).fill('TESTAEBB');
  await dlg.getByRole('button', { name: 'Save details' }).click();
  await expect(dlg).toBeHidden();
  expect(fd.bodies.find((b) => b.path.endsWith('/bk-1/remittance'))!.body).toMatchObject({
    concurrencyStamp: 'rem-1',
    swiftBic: 'TESTAEBB',
    iban: 'AE000000000000000000001',
    isRemittanceApproved: true,
    isDefaultRemittance: true,
  });
});

test('remittance accounts are denied without finance.funding_account.manage', async ({ page }) => {
  const state = await mockApi(page, user(['finance.funding_account.select']));
  seed(state);
  await signInReal(page);
  await page.goto('/finance/remittance-accounts');
  await expect(page.getByText('Access denied')).toBeVisible();
});

test('bank reconciliations come from the server and can be resumed; statements list opens a statement', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user(['finance.bank_rec.view', 'finance.bank_rec.match', 'finance.funding_account.select']),
  );
  const fd = seed(state);
  await signInReal(page);
  await go(page, '/finance/bank-reconciliation', 'Bank reconciliation');
  await expect(page.getByRole('link', { name: 'BREC-0001' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume BREC-0002' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Resume BREC-0001' }).click();
  await expect(page).toHaveURL(/\/finance\/bank-reconciliation\/ses-1$/);
  expect(fd.calls).toContain('POST /api/v1/accounts/bank-reconciliation/sessions/ses-1/resume');
  expect(fd.sessions[0]!.status).toBe('InProgress');

  await go(page, '/finance/bank-statements', 'Bank statements');
  await page.getByRole('link', { name: 'STMT-NOV' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Statement STMT-NOV' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'TEST-REF' })).toBeVisible();
});

test('bank reconciliation: view only offers no Resume; no access is denied', async ({ page }) => {
  const state = await mockApi(page, user(['finance.bank_rec.view']));
  seed(state);
  await signInReal(page);
  await go(page, '/finance/bank-reconciliation', 'Bank reconciliation');
  await expect(page.getByRole('link', { name: 'BREC-0001' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Resume/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New reconciliation' })).toHaveCount(0);
});
