import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState, type MockUser } from './mock-api';
import type { PricingDeltaMock } from './mocks/pricing';

/**
 * DELTA-1221 commercial pricing on quotation lines (BE-153 overrides; discounts, cost and scope follow in
 * the same file). Simulated API only (tests/e2e/mocks/pricing.ts + the shared quotation mock).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const MASTER = ['master.customer.view', 'master.service.view', 'master.reference.view', 'master.vendor.view'];
const user = (permissions: string[]): MockUser => ({
  userCategory: 'Internal',
  mfa: 'none',
  permissions: [...MASTER, ...permissions],
});
const seller = user([
  'commercial.quotation.view',
  'commercial.quotation.manage',
  'commercial.quotation.submit',
  'pricing.override',
]);
const approver = user(['pricing.override.approve', 'pricing.selling_rate.view']);
const viewer = user(['commercial.quotation.view', 'commercial.quotation.manage']);

const line = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `ql-${n}`,
  quotationId: 'qt-1',
  revisionNumber: 1,
  serviceId: `svc-${n}`,
  serviceCode: 'STOR',
  serviceName: 'Storage',
  description: n === 1 ? 'Pallet storage' : 'Handling in',
  quantity: 10,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: 12.5,
  lineAmount: 125,
  rateSourceType: 'SellingNegotiated',
  rateCardId: 'rc-1',
  rateLineId: `rl-${n}`,
  rateVersion: 2,
  pricingOverrideAuditId: null,
  priceSnapshotJson: null,
  remarks: null,
  isUnpriced: false,
  ...extra,
});

export const quotation = (lines: Record<string, unknown>[], extra: Record<string, unknown> = {}) => ({
  id: 'qt-1',
  quotationNumber: 'QT-0001',
  quotationDate: '2026-12-21',
  customerId: 'cust-1',
  customerCode: 'ACME',
  customerName: 'Acme Trading',
  enquiryId: null,
  enquiryNumber: null,
  contactPerson: null,
  contactEmail: null,
  contactPhone: null,
  currency: 'AED',
  validFrom: '2026-12-21',
  validUntil: '2027-01-21',
  paymentTermsDays: 30,
  commercialTerms: null,
  remarks: null,
  currentRevisionNumber: 1,
  status: 'Draft',
  subtotalAmount: 250,
  concurrencyStamp: 'qs-1',
  contentFingerprint: null,
  costVisible: false,
  lines,
  ...extra,
});

const ovr = (id: string, lineNo: number, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  companyId: 'c',
  customerId: 'cust-1',
  serviceId: `svc-${lineNo}`,
  sourceDocumentType: 'Quotation',
  sourceDocumentId: 'qt-1',
  sourceDocumentRevision: 1,
  rateType: 'Selling',
  rateCardId: 'rc-1',
  rateLineId: `rl-${lineNo}`,
  rateVersion: 2,
  originalRate: 12.5,
  proposedRate: 11,
  currency: 'AED',
  uom: 'PLT',
  overrideReason: 'Volume deal for 12 months',
  status,
  approvalReference: null,
  approvedByUserId: null,
  approvedAtUtc: null,
  consumedByDocumentId: null,
  consumedAtUtc: null,
  correlationId: 'corr',
  actorUserId: 'someone-else',
  createdAtUtc: '2026-12-21T08:00:00Z',
  decisionReason: null,
  ...extra,
});

const seed = (
  state: MockState,
  overrides: Record<string, unknown>[] = [],
  q = quotation([line(1), line(2)]),
) => {
  state.masters.quotations = [q];
  state.pricingDelta = { overrides, seq: 10 } satisfies PricingDeltaMock;
};

test('BE-153: request a different price on an agreed-rate line; status shows on the line', async ({
  page,
}) => {
  const state = await mockApi(page, seller);
  seed(state, [ovr('ovr-old', 2, 'Requested')]);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  // Line 2 already waits for approval: no second request.
  await expect(page.getByText('AED 11.00 waiting for approval')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request a different price for line 2' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Request a different price for line 1' }).click();
  const dlg = page.getByRole('dialog', { name: 'Request a different price' });
  await dlg.getByRole('button', { name: 'Send for approval' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Enter the price you propose.');
  await dlg.getByRole('textbox', { name: /Proposed price/ }).fill('10.75');
  await dlg.getByRole('textbox', { name: /Reason/ }).fill('Competitor quote');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Send for approval' }).click();
  await expect(dlg).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/pricing/overrides',
    body: {
      sourceDocumentType: 'Quotation',
      sourceDocumentId: 'qt-1',
      rateType: 'Selling',
      rateCardId: 'rc-1',
      rateLineId: 'rl-1',
      rateVersion: 2,
      originalRate: 12.5,
      proposedRate: 10.75,
      currency: 'AED',
      uom: 'PLT',
      customerId: 'cust-1',
      serviceId: 'svc-1',
      reason: 'Competitor quote',
    },
  });
  await expect(page.getByText('AED 10.75 waiting for approval')).toBeVisible();
});

test('BE-153: apply an approved price to the line', async ({ page }) => {
  const state = await mockApi(page, seller);
  seed(state, [ovr('ovr-ok', 1, 'Approved')]);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByText('AED 11.00 approved')).toBeVisible();
  await page.getByRole('button', { name: 'Apply approved price to line 1' }).click();
  await expect(page.getByText('Approved price applied to Pallet storage')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/commercial/quotations/qt-1/lines/ql-1?concurrencyStamp=qs-1',
    body: {
      unitSellingPrice: 11,
      rateSourceType: 'Override',
      rateCardId: 'rc-1',
      rateLineId: 'rl-1',
      rateVersion: 2,
      pricingOverrideAuditId: 'ovr-ok',
      concurrencyStamp: 'qs-1',
    },
  });
});

test('BE-153: approver approves and rejects (reason required) on Price overrides', async ({ page }) => {
  const state = await mockApi(page, approver);
  seed(state, [ovr('ovr-a', 1, 'Requested'), ovr('ovr-b', 2, 'Requested', { proposedRate: 9 })]);
  await signInReal(page);
  await page.goto('/pricing/overrides');
  await expect(
    page.getByRole('heading', { level: 1, name: /Price overrides|Waiting for approval/ }),
  ).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Approve AED 11.00' }).click();
  const ap = page.getByRole('dialog', { name: 'Approve the price' });
  await ap.getByRole('button', { name: 'Approve' }).click();
  await expect(ap).toBeHidden();
  expect(state.posts.at(-1)!.url).toBe('/api/v1/pricing/overrides/ovr-a/approve');

  await page.getByRole('button', { name: 'Reject AED 9.00' }).click();
  const rj = page.getByRole('dialog', { name: 'Reject the price' });
  await rj.getByRole('button', { name: 'Reject' }).click();
  await expect(rj).toBeVisible();
  await rj.getByRole('textbox', { name: /Reason/ }).fill('Below floor price');
  await rj.getByRole('button', { name: 'Reject' }).click();
  await expect(rj).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/pricing/overrides/ovr-b/reject',
    body: { reason: 'Below floor price' },
  });
  await expect(page.getByText('Nothing waiting for approval')).toBeVisible();
});

test('BE-153: without override permissions there is no request and no approvals page', async ({ page }) => {
  const state = await mockApi(page, viewer);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Request a different price/ })).toHaveCount(0);
  await page.goto('/pricing/overrides');
  // R3-PERM: the route now refuses a user with neither pricing.override nor pricing.selling_rate.view.
  await expect(
    page.getByText(/Access denied|do not have permission to view price overrides|not available/i).first(),
  ).toBeVisible();
});

const totals = {
  subTotal: 250,
  lineDiscountTotal: 12.5,
  documentDiscount: 0,
  documentDiscountType: null,
  documentDiscountValue: null,
  netBeforeVat: 237.5,
  vatAmount: 11.88,
  grandTotal: 249.38,
  hasUnresolvedVat: true,
};
const seedMasters = (state: MockState) => {
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
};

test('BE-144/146/151: server totals, line discount, discount on total and the default discount', async ({
  page,
}) => {
  const state = await mockApi(page, seller);
  seed(
    state,
    [],
    quotation(
      [
        line(1, {
          discountType: 'Percent',
          discountValue: 10,
          discountAmount: 12.5,
          lineGrossAmount: 125,
          lineNetAmount: 112.5,
          lineAmount: 112.5,
        }),
        line(2),
      ],
      totals,
    ),
  );
  state.pricingDelta!.discountSuggestion = {
    customerCategoryCode: 'RETAIL',
    hasSuggestion: true,
    hasConflict: false,
    suggestedDiscountPercent: 5,
    suggestedSource: 'Customer',
    choices: [{ source: 'Customer', discountPercent: 5, label: 'Customer default' }],
  };
  seedMasters(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByText('VAT not set on some services')).toBeVisible();
  const items = page.getByRole('region', { name: 'Lines' });
  await expect(items.getByRole('cell', { name: /10% · AED 12\.50/ })).toBeVisible();
  await expect(items.getByText('before discount AED 125.00')).toBeVisible();
  await expect(page.getByText('Net before VAT')).toBeVisible();
  await expect(page.getByText('Total (AED, VAT incomplete)')).toBeVisible();
  await expect(page.getByText('AED 249.38')).toBeVisible();

  // Edit line 2: a 10% line discount is sent as type + value; the kept fields go back with it.
  await page.getByRole('button', { name: /^Edit line 2/ }).click();
  const ed = page.getByRole('dialog', { name: /Edit line 2/ });
  await ed.getByRole('textbox', { name: /Line discount/ }).fill('10');
  await ed.getByRole('button', { name: 'Save line' }).click();
  await expect(ed).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/commercial/quotations/qt-1/lines/ql-2?concurrencyStamp=qs-1',
    body: { discountType: 'Percent', discountValue: 10, discountPercent: null, discountAmount: null },
  });

  // Discount on the whole quotation.
  await page.getByRole('button', { name: 'Discount on total' }).click();
  const dd = page.getByRole('dialog', { name: 'Discount on the whole quotation' });
  await dd.getByRole('textbox', { name: /Discount \(%\)/ }).fill('5');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dd.getByRole('button', { name: 'Save discount' }).click();
  await expect(dd).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/commercial/quotations/qt-1',
    body: { documentDiscountType: 'Percent', documentDiscountValue: 5, clearDocumentDiscount: false },
  });

  // Add a line: the customer's default discount is offered and sent only when ticked.
  await page.getByRole('button', { name: 'Add line' }).click();
  const ad = page.getByRole('dialog', { name: 'Add a line' });
  await pick(ad.getByLabel('Service'), 'svc-1');
  await pick(ad.getByLabel('Unit'), 'PLT');
  await ad.getByRole('textbox', { name: 'Description' }).fill('Storage');
  await ad.getByRole('button', { name: 'Find rate' }).click();
  await expect(ad.getByText('Rate found')).toBeVisible();
  await ad.getByRole('checkbox', { name: /customer's default discount of 5%/ }).check();
  await ad.getByRole('button', { name: 'Add line' }).click();
  await expect(ad).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: expect.stringMatching(/\/quotations\/qt-1\/lines/),
    body: { applyDefaultDiscount: true, defaultDiscountSource: 'Customer', discountType: null },
  });
});

const costSeller = user([
  'commercial.quotation.view',
  'commercial.quotation.manage',
  'pricing.buying_rate.view',
  'commercial.project.cost_manage',
]);

test('BE-129/130/131/132: planned vendor, vendor-rate cost and server margin when cost is visible', async ({
  page,
}) => {
  const state = await mockApi(page, costSeller);
  seed(
    state,
    [],
    quotation(
      [
        line(1, {
          plannedVendorId: 'v-1',
          plannedVendorName: 'Fake Haulage LLC',
          costSourceType: 'StandardCost',
          estimatedUnitCost: 10,
          estimatedTotalCost: 100,
          costCurrency: 'AED',
          estimatedProfit: 25,
          estimatedProfitMarginPercent: 20,
        }),
        line(2),
      ],
      { costVisible: true, totalEstimatedCost: 100, estimatedProfit: 150, estimatedProfitMarginPercent: 60 },
    ),
  );
  state.pricingDelta!.buyingCandidates = [
    {
      rateCardId: 'bc-1',
      rateCardCode: 'BUY-1',
      rateLineId: 'bl-1',
      rateVersion: 3,
      serviceId: 'svc-2',
      unitOfMeasure: 'PLT',
      unitRate: 7.5,
      currency: 'AED',
      vendorId: 'v-1',
      vendorName: 'Fake Haulage LLC',
    },
  ];
  state.masters.vendors = [{ id: 'v-1', code: 'V001', name: 'Fake Haulage LLC', status: 'Active' }];
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByText('Vendor: Fake Haulage LLC')).toBeVisible();
  await expect(page.getByText('Margin 25.00 · 20.0%')).toBeVisible();
  const panel = page.getByRole('region', { name: 'Cost and margin (internal)' });
  await expect(panel.getByText('AED 150.00 · 60.0%')).toBeVisible();

  await page.getByRole('button', { name: /^Edit line 2/ }).click();
  const ed = page.getByRole('dialog', { name: /Edit line 2/ });
  await ed.getByLabel('Estimated cost from').selectOption('BuyingRate');
  await ed.getByRole('button', { name: 'Find vendor rate' }).click();
  await expect(ed.getByRole('radio', { name: /Fake Haulage LLC · AED 7\.50/ })).toBeChecked();
  await ed.getByRole('button', { name: 'Save line' }).click();
  await expect(ed).toBeHidden();
  expect(state.posts.find((p) => p.url === '/api/v1/pricing/rate-lookup')!.body).toMatchObject({
    rateType: 'Buying',
    serviceId: 'svc-2',
    vendorId: null,
  });
  expect(state.posts.at(-1)!.body).toMatchObject({
    plannedVendorId: 'v-1',
    costSourceType: 'BuyingRate',
    estimatedUnitCost: 7.5,
    costRateCardId: 'bc-1',
    costRateLineId: 'bl-1',
    costRateVersion: 3,
  });
});

test('BE-131: masked cost (costVisible false) shows no cost and keeps no zero figures', async ({ page }) => {
  const state = await mockApi(page, seller);
  seed(
    state,
    [],
    quotation([line(1, { estimatedTotalCost: null, estimatedProfit: null })], { costVisible: false }),
  );
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Cost & margin' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Cost and margin (internal)' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Edit line 1/ }).click();
  const ed = page.getByRole('dialog', { name: /Edit line 1/ });
  await expect(ed.getByLabel('Planned vendor')).toBeVisible();
  await expect(ed.getByLabel('Estimated cost from')).toHaveCount(0);
});

test('BE-186: a project/site is sent to the rate lookup and saved on the line', async ({ page }) => {
  const state = await mockApi(
    page,
    user([...seller.permissions, 'commercial.project.view', 'master.warehouse.view']),
  );
  seed(state);
  seedMasters(state);
  state.masters.projects = [
    {
      id: 'prj-1',
      projectCode: 'P-100',
      projectName: 'Fake Mall Fit-out',
      customerId: 'cust-1',
      status: 'Active',
    },
  ];
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await page.getByRole('button', { name: 'Add line' }).click();
  const ad = page.getByRole('dialog', { name: 'Add a line' });
  await pick(ad.getByLabel('Service'), 'svc-1');
  await pick(ad.getByLabel('Unit'), 'PLT');
  await ad.getByRole('textbox', { name: 'Description' }).fill('Storage');
  await ad.getByLabel('Customer project').selectOption('prj-1');
  await ad.getByRole('button', { name: 'Find rate' }).click();
  await expect(ad.getByText('Rate found')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/quotations/select-rate'))!.body).toMatchObject({
    customerProjectId: 'prj-1',
    warehouseId: null,
  });
  await ad.getByRole('button', { name: 'Add line' }).click();
  await expect(ad).toBeHidden();
  expect(state.posts.at(-1)!.body).toMatchObject({ customerProjectId: 'prj-1', warehouseId: null });
});
