import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import type { FinanceGapState } from './mocks/finance-gap';

/**
 * GAP-B finance: read-only settlement reports, unbilled / deferred revenue, tax facts, pro-forma create and view,
 * and the status-only cheque steps (custody, present, hand-over). Fake data only. Nothing may clear, bounce,
 * replace, cancel, convert, recognise or earn (FIN-001).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const main = (page: Page) => page.getByRole('main');
const user = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: ['master.customer.view', 'master.vendor.view', ...permissions],
});
const REPORTS = [
  'finance.statement.view',
  'finance.collection.view',
  'finance.advance.view',
  'finance.reconciliation.view',
  'finance.ap_settlement.view',
  'finance.revenue.review',
  'finance.vat.view',
  'finance.tax.review',
];

function seed(state: MockState): FinanceGapState {
  state.masters.customers = [
    { id: 'cust-1', code: 'TST', name: 'Test Customer LLC', status: 'Active', concurrencyStamp: 'c' },
  ];
  state.masters.vendors = [
    { id: 'ven-1', code: 'VND', name: 'Test Vendor LLC', status: 'Active', concurrencyStamp: 'v' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'DAY', name: 'Day', isActive: true }];
  state.masters.currencies = [{ id: 'cur-1', isoCode: 'AED', name: 'UAE dirham', isActive: true }];
  state.masters['vat-types'] = [{ id: 'vt-1', code: 'STD', name: 'Standard rated', isActive: true }];
  state.masters['vat-rates'] = [
    { id: 'vr-5', code: 'S5', name: 'Standard', percentage: 5, vatTypeId: 'vt-1', isActive: true },
  ];
  state.masters['acc-company-bank-accounts'] = [
    {
      id: 'cba-1',
      accountCode: 'BNK-AED',
      accountName: 'Test bank',
      accountType: 'Bank',
      currencyCode: 'AED',
      isActive: true,
      concurrencyStamp: 'b',
    },
    {
      id: 'cba-2',
      accountCode: 'BNK-USD',
      accountName: 'Dollar bank',
      accountType: 'Bank',
      currencyCode: 'USD',
      isActive: true,
      concurrencyStamp: 'b2',
    },
  ];
  const g: FinanceGapState = {
    calls: [],
    bodies: [],
    proFormas: [],
    reports: {
      'reports/customer-collections': [
        {
          customerId: 'cust-1',
          currencyCode: 'AED',
          postedReceiptGross: '1500.00',
          clearedCashBankAmount: 1000,
          pendingPdcAmount: 500,
          merchantClearingAmount: 0,
          invoiceSettlementAmount: 1200,
          advanceReceived: 300,
          advanceApplied: 0,
          unallocatedReceipt: 0,
          customerRefunds: 0,
          receiptReversals: 0,
          realizedFxGainLossAed: -12.5,
          remainingArAed: 800,
        },
      ],
      'reports/advance-balances': [
        {
          advanceId: 'adv-1',
          customerId: 'cust-1',
          receiptDocumentId: 'rcp-1',
          advanceType: 'Unrestricted',
          restrictionScopeType: 'None',
          restrictionScopeId: null,
          currencyCode: 'AED',
          originalGrossAmount: 300,
          netAdvanceLiability: 285.71,
          outputVatRecognized: 14.29,
          appliedAmount: 0,
          refundedAmount: 0,
          reversedAmount: 0,
          remainingAmount: 300,
          remainingAedAmount: 300,
          priorTaxConsumed: 0,
          priorTaxRemaining: 14.29,
          status: 'Open',
          effectiveDate: '2026-12-01',
        },
      ],
      'reports/realized-fx': [],
      'reports/ar-revenue-reconciliation': {
        companyId: 'co',
        asOfDate: '2026-12-25',
        arSubledgerAed: 800,
        arControlGlAed: 800,
        arDifferenceAed: 0,
        unbilledSourceAed: 0,
        unbilledGlAed: 0,
        unbilledDifferenceAed: 0,
        deferredSourceAed: 0,
        deferredGlAed: 0,
        deferredDifferenceAed: 0,
        outputVatFactsAed: 50,
        outputVatGlAed: 50,
        outputVatDifferenceAed: 0,
        isReconciled: true,
      },
      'reports/customer-settlement-reconciliation': {
        companyId: 'co',
        asOfDate: '2026-12-25',
        isReconciled: false,
        arSubledgerAed: 800,
        arGlAed: 790,
        advanceSubledgerAed: 300,
        advanceGlAed: 300,
        customerCreditSubledgerAed: 0,
        recognizedPdcSubledgerAed: 0,
        recognizedPdcGlAed: 0,
        realizedFxSubledgerAed: 0,
        realizedFxGlAed: 0,
        discrepancies: [
          {
            controlArea: 'AccountsReceivable',
            accountRole: 'TradeReceivables',
            customerId: 'cust-1',
            currencyCode: 'AED',
            subledgerAmountAed: 800,
            glAmountAed: 790,
            differenceAed: 10,
          },
        ],
      },
      'reports/ap-settlement-reconciliation': {
        asOfDate: '2026-12-25',
        apOpenItemsAedTotal: 400,
        apControlGlAedBalance: 400,
        apControlVarianceAed: 0,
        vendorAdvancesAedTotal: 0,
        vendorAdvanceGlAedBalance: 0,
        vendorAdvanceVarianceAed: 0,
        supplierCreditBalancesAedTotal: 0,
        issuedPdcOutstandingAedTotal: 1200,
        bankAndCashFundingOutflowAedTotal: 0,
        realizedFxNetAed: 0,
        reversedSettlementsAedTotal: 0,
        unallocatedPaymentsAedTotal: 0,
        orphanedReferenceCount: 0,
        isReconciled: true,
      },
      'revenue-recognition/unbilled': [
        {
          id: 'ub-1',
          customerId: 'cust-1',
          recognitionPolicyCode: 'OnCompletion',
          recognitionDate: '2026-12-20',
          currencyCode: 'AED',
          originalRecognizedAmount: 700,
          clearedAmount: 0,
          remainingAmount: 700,
          remainingAedAmount: 700,
          status: 'Open',
        },
      ],
      'revenue-recognition/deferred': [],
      'tax/sales-facts': [
        {
          id: 'tf-1',
          partyType: 'Customer',
          partyId: 'cust-1',
          taxDirection: 'Output',
          taxTreatment: 'StandardRated',
          taxBaseAmount: 1000,
          taxRatePercentage: 5,
          taxAmount: 50,
          transactionCurrencyCode: 'AED',
          taxAmountAed: 50,
          dateOfSupply: '2026-12-05',
          taxPeriodCode: 'VAT-2026Q4',
          filingStatus: 'NotFiled',
        },
      ],
      'tax/purchase-facts': [],
      'vat/reporting-periods': [
        {
          id: 'vp-1',
          periodCode: 'VAT-2026Q4',
          jurisdictionCode: 'AE',
          startDate: '2026-10-01',
          endDate: '2026-12-31',
          status: 'Open',
        },
      ],
      'vat/register': { items: [], totalCount: 0, page: 1, pageSize: 100 },
    },
    receivedCheques: [
      {
        id: 'rc-1',
        customerId: 'cust-1',
        drawerName: 'Test Customer LLC',
        drawerBankName: 'Test Bank',
        maskedBankAccountRef: '****0001',
        chequeNumber: 'CHQ-T1',
        issueDate: '2026-12-01',
        receiptDate: '2026-12-02',
        maturityDate: '2027-01-15',
        currencyCode: 'AED',
        faceAmount: 2500,
        aedAmount: 2500,
        custodyLocation: 'Front desk',
        recognitionModel: 'Memorandum',
        status: 'Received',
        concurrencyStamp: 'rc-s',
        createdAtUtc: '2026-12-02T08:00:00Z',
      },
    ],
    issuedCheques: [
      {
        id: 'ic-1',
        vendorId: 'ven-1',
        payeeName: 'Test Vendor LLC',
        companyBankAccountId: 'cba-1',
        chequeNumber: 'PDC-T1',
        issueDate: '2026-12-03',
        maturityDate: '2027-02-01',
        currencyCode: 'AED',
        faceAmount: 1200,
        aedAmount: 1200,
        recognitionModel: 'Recognized',
        status: 'Issued',
        concurrencyStamp: 'ic-s',
        createdAtUtc: '2026-12-03T08:00:00Z',
      },
    ],
  };
  state.financeGap = g;
  return g;
}

const noPosting = (g: FinanceGapState) =>
  expect(
    g.calls.filter((c) =>
      /\/(clear|bounce|replace|cancel|convert|recognize|earn|post|reverse)(\?|$)/.test(c),
    ),
  ).toEqual([]);

test('reports: collections, advances, revenue, settlement reconciliations and tax facts (read only)', async ({
  page,
}) => {
  const state = await mockApi(page, user(REPORTS));
  const g = seed(state);
  await signInReal(page);
  await page.goto('/finance/reports');
  await expect(page.getByRole('heading', { level: 1, name: 'Financial reports' })).toBeVisible();

  await page.getByRole('tab', { name: 'Collections' }).click();
  await expect(main(page).getByRole('cell', { name: 'TST · Test Customer LLC' })).toBeVisible();
  await expect(main(page).getByRole('cell', { name: '1,500.00' })).toBeVisible();
  expect(g.calls.find((c) => c.includes('/reports/customer-collections'))).toMatch(
    /fromDate=\d{4}-01-01&toDate=\d{4}-\d{2}-\d{2}/,
  );
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('tab', { name: 'Advance balances' }).click();
  await expect(main(page).getByRole('cell', { name: 'Any use' })).toBeVisible();

  await page.getByRole('tab', { name: 'Realised FX' }).click();
  await expect(main(page).getByText('No realised exchange differences in this range')).toBeVisible();

  await page.getByRole('tab', { name: 'Unbilled & deferred' }).click();
  await expect(main(page).getByRole('cell', { name: 'On Completion' })).toBeVisible();
  await main(page).getByLabel('Show').selectOption('deferred');
  await expect(main(page).getByText('No deferred revenue')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('tab', { name: 'Reconciliations' }).click();
  await expect(main(page).getByRole('heading', { name: 'Receivables and revenue control' })).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'Customer settlement control' })).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'Payables settlement control' })).toBeVisible();
  await expect(main(page).getByText('Difference found').first()).toBeVisible();
  expect(g.calls.some((c) => /ap-settlement-reconciliation\?asOfDate=\d{4}-\d{2}-\d{2}$/.test(c))).toBe(true);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/finance/vat');
  await expect(main(page).getByRole('heading', { name: 'Tax facts' })).toBeVisible();
  await expect(main(page).getByRole('cell', { name: 'TST · Test Customer LLC' })).toBeVisible();
  await main(page).getByLabel('Tax period').selectOption('VAT-2026Q4');
  await expect
    .poll(() => g.calls.filter((c) => c.includes('/tax/sales-facts')).at(-1))
    .toMatch(/taxPeriodCode=VAT-2026Q4/);
  await main(page).getByLabel('Side').selectOption('purchase');
  await expect(main(page).getByText('No tax facts for these filters')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  noPosting(g);
  expect(state.posts).toEqual([]);
});

test('reports: new tabs hide without their permission', async ({ page }) => {
  const state = await mockApi(page, user(['finance.statement.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/finance/reports');
  await expect(page.getByRole('tab', { name: 'Trial balance' })).toBeVisible();
  for (const t of ['Collections', 'Advance balances', 'Realised FX', 'Unbilled & deferred'])
    await expect(page.getByRole('tab', { name: t })).toHaveCount(0);
});

test('pro-forma: create from Sales invoices and view; nothing posts', async ({ page }) => {
  const state = await mockApi(
    page,
    user([
      'finance.sales_invoice.view',
      'finance.proforma.manage',
      'master.service.view',
      'master.reference.view',
      'tax.config.view',
    ]),
  );
  const g = seed(state);
  await signInReal(page);
  await page.goto('/finance/docs/sales-invoices');
  await page.getByRole('button', { name: 'New pro-forma' }).click();
  const dlg = page.getByRole('dialog', { name: 'New pro-forma' });
  await dlg.getByRole('button', { name: 'Create pro-forma' }).click();
  await expect(dlg.getByText('Choose the customer.')).toBeVisible();
  await pick(dlg.getByRole('combobox', { name: /^Customer\b/ }), 'cust-1');
  await dlg.getByLabel(/^Valid until/).fill('2020-01-01');
  await dlg.getByRole('textbox', { name: 'Description line 1' }).fill('Storage');
  await pick(dlg.getByRole('combobox', { name: 'Unit line 1' }), 'DAY');
  await dlg.getByRole('textbox', { name: 'Rate line 1' }).fill('100');
  await pick(dlg.getByRole('combobox', { name: 'VAT line 1' }), 'vt-1|vr-5');
  await dlg.getByRole('button', { name: 'Create pro-forma' }).click();
  await expect(
    dlg.getByRole('alert').filter({ hasText: 'Valid until is before the issue date.' }).first(),
  ).toBeVisible();
  await dlg.getByLabel(/^Valid until/).fill('2099-01-01');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Create pro-forma' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Pro-forma PF-0001' })).toBeVisible();
  await expect(page).toHaveURL(/\/finance\/pro-forma\/pf-1$/);
  await expect(main(page).getByRole('cell', { name: 'Storage' })).toBeVisible();
  await expect(main(page).getByText('105.00').first()).toBeVisible();
  const sent = g.bodies.find((b) => b.path === '/api/v1/accounts/pro-forma')?.body;
  expect(sent).toMatchObject({
    customerId: 'cust-1',
    billToCustomerId: null,
    currencyCode: 'AED',
    validUntilDate: '2099-01-01',
    lines: [
      {
        description: 'Storage',
        quantity: 1,
        uomCode: 'DAY',
        unitRate: 100,
        discountAmount: 0,
        vatTypeId: 'vt-1',
        vatRateId: 'vr-5',
      },
    ],
  });
  expect(state.csrfHeadersSeen.at(-1)).toBe('tok');
  // The side menu now highlights "Pro-forma invoices"; let its colour transition finish before axe.
  await page.waitForFunction('document.getAnimations().length === 0');
  expect((await axe(page).analyze()).violations).toEqual([]);
  noPosting(g);
});

test('pro-forma: no New pro-forma without finance.proforma.manage', async ({ page }) => {
  const state = await mockApi(page, user(['finance.sales_invoice.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/finance/docs/sales-invoices');
  await expect(page.getByRole('heading', { level: 1, name: 'Sales invoices' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New pro-forma' })).toHaveCount(0);
});

test('cheques: custody, present, hand-over and presented steps; clear / bounce never offered', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user([
      'finance.pdc.view',
      'finance.pdc.custody',
      'finance.pdc.present',
      'finance.issued_pdc.view',
      'finance.issued_pdc.handover',
      'finance.issued_pdc.present',
      'finance.funding_account.select',
    ]),
  );
  const g = seed(state);
  await signInReal(page);
  await page.goto('/finance/received-cheques/rc-1');
  await expect(main(page).getByRole('heading', { level: 1, name: 'Cheque CHQ-T1' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: /Clear|Bounce|Replace|Cancel/ })).toHaveCount(0);

  await main(page).getByRole('button', { name: 'Move custody' }).click();
  let dlg = page.getByRole('dialog', { name: 'Move custody' });
  await dlg.getByLabel(/^Kept at/).fill('Safe 2');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Save custody' }).click();
  await expect(dlg).toBeHidden();
  await expect(main(page).getByRole('cell', { name: 'Custody Transfer' })).toBeVisible();
  expect(g.bodies.at(-1)).toEqual({
    path: '/api/v1/accounts/received-cheques/rc-1/custody',
    body: { concurrencyStamp: 'rc-s', custodyLocation: 'Safe 2', notes: null },
  });

  await main(page).getByRole('button', { name: 'Present to bank' }).click();
  dlg = page.getByRole('dialog', { name: 'Present to bank' });
  await dlg.getByRole('button', { name: 'Record presentation' }).click();
  await expect(dlg.getByText('Choose the bank account, the date and the deposit reference.')).toBeVisible();
  await dlg.getByRole('combobox', { name: /^Deposited into/ }).click();
  await expect(page.getByRole('listbox').locator('[role="option"][data-value="cba-2"]')).toHaveCount(0);
  await page.getByRole('listbox').locator('[role="option"][data-value="cba-1"]').click();
  await dlg.getByLabel(/^Deposit reference/).fill('DEP-1');
  await dlg.getByRole('button', { name: 'Record presentation' }).click();
  await expect(dlg).toBeHidden();
  await expect(main(page).getByText('Presented').first()).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Present to bank' })).toHaveCount(0);
  expect(g.bodies.at(-1)?.body).toMatchObject({
    concurrencyStamp: 'rc-s+',
    depositBankAccountId: 'cba-1',
    depositReference: 'DEP-1',
    evidenceReference: null,
  });

  await page.goto('/finance/issued-cheques/ic-1');
  await expect(main(page).getByRole('heading', { level: 1, name: 'Cheque PDC-T1' })).toBeVisible();
  await main(page).getByRole('button', { name: 'Hand over' }).click();
  dlg = page.getByRole('dialog', { name: 'Hand over cheque' });
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Record hand-over' }).click();
  await expect(dlg).toBeHidden();
  expect(g.bodies.at(-1)?.body).toMatchObject({
    concurrencyStamp: 'ic-s',
    isSupplierHandover: true,
    handoverRecipient: 'Test Vendor LLC',
  });
  await main(page).getByRole('button', { name: 'Mark presented' }).click();
  dlg = page.getByRole('dialog', { name: 'Mark presented' });
  await dlg.getByRole('button', { name: 'Record presentation' }).click();
  await expect(dlg).toBeHidden();
  expect(g.bodies.at(-1)?.path).toBe('/api/v1/accounts/issued-cheques/ic-1/present');
  await expect(main(page).getByRole('button', { name: /Hand over|Mark presented/ })).toHaveCount(0);
  noPosting(g);
});

test('cheques: no step buttons without the step permissions', async ({ page }) => {
  const state = await mockApi(page, user(['finance.pdc.view', 'finance.issued_pdc.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/finance/received-cheques/rc-1');
  await expect(main(page).getByRole('heading', { level: 1, name: 'Cheque CHQ-T1' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: /Move custody|Present to bank/ })).toHaveCount(0);
  await page.goto('/finance/issued-cheques/ic-1');
  await expect(main(page).getByRole('heading', { level: 1, name: 'Cheque PDC-T1' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: /Hand over|Mark presented/ })).toHaveCount(0);
});
