import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState, type MockUser } from './mock-api';

/**
 * FE-INT-08 (backend handoff v1.7, API glossary v1.6; openapi-v1.json @ AENIX 94aa4aa): quotation line
 * edit/remove, reference masters, AR credit policies, the completed-job charge check (preview + dry run
 * only) and the non-blocking quotation revision history (LIVE-042).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

const user: MockUser = {
  userCategory: 'Internal',
  mfa: 'none',
  permissions: [
    'commercial.quotation.view',
    'commercial.quotation.manage',
    'commercial.quotation.manual_price',
    'commercial.config.view',
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
    'master.reference.manage',
    'finance.ar.view',
    'operations.job.view',
    'operations.billing.view',
    'operations.billing.prepare',
  ],
};

const quoteLine = (n: number, description: string, priced: boolean) => ({
  id: `ql-${n}`,
  revisionNumber: 1,
  serviceId: 'svc-1',
  serviceCode: 'STOR',
  serviceName: 'Storage',
  description,
  quantity: 10,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: priced ? 12.5 : 0,
  lineAmount: priced ? 125 : 0,
  rateSourceType: priced ? 'SellingNegotiated' : 'UnpricedDraft',
  isUnpriced: !priced,
});

function seed(state: MockState) {
  state.v17 = {
    refs: {
      'fuel-types': [
        {
          id: 'ft-1',
          code: 'DSL',
          name: 'Diesel',
          energyClass: 'Fossil',
          uomCode: 'LTR',
          consumptionUnit: 'L/100km',
          isActive: true,
        },
      ],
    },
    creditPolicies: [
      {
        id: 'cp-1',
        companyId: 'c',
        customerId: 'cust-1',
        creditLimitAmount: '50000.00',
        currencyCode: 'AED',
        overdueThresholdDays: 30,
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        status: 'Active',
        approvedByUserId: 'u-2',
        approvedAtUtc: '2026-01-02T08:00:00Z',
        concurrencyStamp: 'cps-1',
        createdByUserId: 'u-1',
        createdAtUtc: '2026-01-01T08:00:00Z',
      },
      {
        id: 'cp-0',
        companyId: 'c',
        customerId: 'cust-1',
        creditLimitAmount: '20000.00',
        currencyCode: 'AED',
        overdueThresholdDays: 45,
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-12-31',
        status: 'Inactive',
        approvedByUserId: null,
        approvedAtUtc: null,
        concurrencyStamp: 'cps-0',
        createdByUserId: 'u-1',
        createdAtUtc: '2025-01-01T08:00:00Z',
      },
    ],
    reconciliation: {
      isDryRun: true,
      totalScannedCompletions: 3,
      eligibleToMaterializeCount: 1,
      materializedCount: 0,
      alreadyBilledCount: 1,
      consumedOrInvoicedCount: 1,
      unresolvedCount: 0,
      items: [
        {
          jobId: 'job-1',
          jobNumber: 'JOB-0001',
          jobServiceLineId: 'jsl-1',
          completionRecordId: 'cr-1',
          customerId: 'cust-1',
          serviceId: 'svc-1',
          netCompletedQuantity: '4',
          uomCode: 'PLT',
          expectedUnitRate: '12.50',
          expectedAmount: '50.00',
          currencyCode: 'AED',
          status: 'EligibleToMaterialize',
          reason: 'No charge was produced for this completion.',
        },
      ],
      materializedCharges: [],
    },
    revisionCalls: 0,
  };
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      name: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', uomCode: 'PLT', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [
    { id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true },
    { id: 'u-3', code: 'LTR', name: 'Litre', isActive: true },
  ];
  state.masters.quotations = [
    {
      id: 'qt-1',
      quotationNumber: 'QT-0001',
      quotationDate: '2026-12-09',
      customerId: 'cust-1',
      customerCode: 'ACME',
      customerName: 'Acme Trading',
      enquiryId: null,
      contactPerson: null,
      contactEmail: null,
      contactPhone: null,
      currency: 'AED',
      validFrom: '2026-12-09',
      validUntil: '2026-12-31',
      paymentTermsDays: 30,
      commercialTerms: null,
      remarks: null,
      currentRevisionNumber: 1,
      status: 'Draft',
      subtotalAmount: 125,
      concurrencyStamp: 'q',
      contentFingerprint: null,
      lines: [quoteLine(1, 'Pallet storage', true), quoteLine(2, 'Handling in', false)],
    },
  ];
}

test('quotation: edit a line quantity and remove a line (PUT/DELETE lines/{lineId} with the stamp)', async ({
  page,
}) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit line 1 – Pallet storage' }).click();
  const dlg = page.getByRole('dialog', { name: 'Edit line 1 – Pallet storage' });
  await expect(dlg.getByText(/Keep the current price/)).toBeVisible();
  await dlg.getByRole('textbox', { name: 'Quantity' }).fill('12');
  await dlg.getByRole('button', { name: 'Save line' }).click();
  await expect(dlg).toBeHidden();
  const put = state.posts.at(-1)!;
  expect(put.url).toBe('/api/v1/commercial/quotations/qt-1/lines/ql-1?concurrencyStamp=q');
  expect(put.body).toMatchObject({
    serviceId: 'svc-1',
    quantity: 12,
    unitSellingPrice: 12.5,
    rateSourceType: 'SellingNegotiated',
    isUnpriced: false,
  });

  // Removing a line is done on the Edit screen (DOC-EDIT-1): only the DELETE is sent.
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove line 2' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Quotation saved')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  expect(state.posts.filter((p) => !p.url.endsWith('/select-rate')).at(-1)!.url).toBe(
    '/api/v1/commercial/quotations/qt-1/lines/ql-2?concurrencyStamp=q%2B',
  );
  const q = state.masters.quotations[0] as { lines: unknown[]; subtotalAmount: number };
  expect(q.lines).toHaveLength(1);
  expect(q.subtotalAmount).toBe(150);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('quotation: revision history failing (500, LIVE-042) leaves the page usable with a quiet note', async ({
  page,
}) => {
  const state = await mockApi(page, user);
  seed(state);
  state.v17!.revisionsFail = true;
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  await expect(page.getByText('Revision history is unavailable right now.')).toBeVisible();
  // The rest of the page still renders, with no page-level error.
  await expect(page.getByRole('button', { name: 'Edit line 1 – Pallet storage' })).toBeVisible();
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  // No retry storm: one request per open.
  await page.waitForTimeout(1500);
  expect(state.v17!.revisionCalls).toBe(1);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('reference master: fuel types list and create (POST /master/fuel-types)', async ({ page }) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/data/fuel-types');
  await expect(page.getByRole('heading', { level: 1, name: 'Fuel types' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'DSL', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'New' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Code', exact: true }).fill('ELE');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Electric');
  await dialog.getByRole('textbox', { name: /Energy class/ }).fill('Electric');
  await pick(dialog.getByLabel(/^Uom|^UOM|^Unit/), 'LTR');
  await dialog.getByRole('textbox', { name: /Consumption unit/ }).fill('kWh/100km');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('cell', { name: 'ELE', exact: true })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/master/fuel-types',
    body: {
      code: 'ELE',
      name: 'Electric',
      energyClass: 'Electric',
      uomCode: 'LTR',
      consumptionUnit: 'kWh/100km',
    },
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('credit policies: list with status views (GET /accounts/ar/credit-policies)', async ({ page }) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/finance/credit-policies');
  await expect(page.getByRole('heading', { level: 1, name: 'All credit policies' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /AED\s?50,000\.00/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: '30 days' })).toBeVisible();
  expect(state.listQueries.some((q) => q.startsWith('credit-policies'))).toBe(true);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('completed-job charge check: read-only preview and a dry run only', async ({ page }) => {
  const state = await mockApi(page, user);
  seed(state);
  await signInReal(page);
  await page.goto('/ops/billing');
  await page.getByRole('tab', { name: 'Completed-job check' }).click();
  await expect(page.getByRole('cell', { name: 'JOB-0001' })).toBeVisible();
  await expect(page.getByText('No charge was produced for this completion.')).toBeVisible();
  // Opening the tab only reads the preview.
  expect(state.posts.filter((p) => p.url.includes('/reconciliation/'))).toEqual([]);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Dry run' }).click();
  const dlg = page.getByRole('dialog', { name: 'Dry run of the charge check' });
  await dlg.getByRole('button', { name: 'Run dry run' }).click();
  await expect(dlg.getByText('Give the reason for the dry run.')).toBeVisible();
  await dlg.getByRole('textbox', { name: /Reason/ }).fill('Month-end check');
  await dlg.getByRole('button', { name: 'Run dry run' }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByText('Result of a dry run — nothing was saved.')).toBeVisible();
  const runs = state.posts.filter((p) => p.url.includes('/reconciliation/'));
  expect(runs).toHaveLength(1);
  expect(runs[0]).toMatchObject({
    url: '/api/v1/operations/billing/reconciliation/job-charges/execute',
    body: { reason: 'Month-end check', jobId: null, dryRun: true },
  });
  // No real execution is ever offered.
  await expect(page.getByRole('button', { name: /^(Execute|Create charges|Run)$/ })).toHaveCount(0);
});
