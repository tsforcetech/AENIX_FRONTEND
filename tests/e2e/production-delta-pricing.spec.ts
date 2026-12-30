import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState, type MockUser } from './mock-api';
import { SIGNED_IN_ID, type PricingDeltaMock } from './mocks/pricing';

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
    { id: 'svc-2', code: 'HAND', name: 'Handling', status: 'Active', concurrencyStamp: 's' },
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

  // Discount on the whole quotation (its own dialog on the quotation page).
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

  // R3-COM: line discounts and the customer's default discount are set on the Edit screen (Line details)
  // and saved with everything else in one PUT …/full. No per-line pencil or Add line on the page.
  await expect(page.getByRole('button', { name: /^Edit line 2/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add line' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  // A saved discount shows next to the toggle.
  await expect(page.getByText('Discount 10%')).toBeVisible();
  await page.getByRole('button', { name: 'Line details line 2' }).click();
  await page
    .getByRole('group', { name: 'Line 2 details' })
    .getByRole('textbox', { name: 'Line discount (%)' })
    .fill('10');
  // A new line: the customer's default discount is offered and sent only when ticked.
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(page.getByRole('combobox', { name: 'Service line 3' }), 'svc-1');
  await pick(page.getByRole('combobox', { name: 'Unit line 3' }), 'PLT');
  await page.getByRole('textbox', { name: 'Description line 3' }).fill('Storage');
  await expect(page.getByRole('textbox', { name: 'Price line 3' })).toHaveValue('12.5');
  await page.getByRole('button', { name: 'Line details line 3' }).click();
  await page
    .getByRole('group', { name: 'Line 3 details' })
    .getByRole('checkbox', { name: /customer's default discount of 5%/ })
    .check();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  const before = state.posts.length;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Quotation saved')).toBeVisible();
  const sent = state.posts.slice(before).filter((p) => !p.url.endsWith('/select-rate'));
  expect(sent.map((p) => p.url)).toEqual(['/api/v1/commercial/quotations/qt-1/full']);
  const lines = (sent[0]!.body as { lines: Record<string, unknown>[] }).lines;
  // The saved discount of line 1 goes back as it is (the server takes the discount as sent).
  expect(lines[0]).toMatchObject({ id: 'ql-1', discountType: 'Percent', discountValue: 10 });
  expect(lines[1]).toMatchObject({
    id: 'ql-2',
    discountType: 'Percent',
    discountValue: 10,
    discountPercent: null,
    discountAmount: null,
  });
  expect(lines[2]).toMatchObject({
    id: null,
    applyDefaultDiscount: true,
    defaultDiscountSource: 'Customer',
    discountType: null,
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

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'Line details line 2' }).click();
  const ed = page.getByRole('group', { name: 'Line 2 details' });
  await ed.getByLabel('Estimated cost from').selectOption('BuyingRate');
  await ed.getByRole('button', { name: 'Find vendor rate' }).click();
  await expect(ed.getByRole('radio', { name: /Fake Haulage LLC · AED 7\.50/ })).toBeChecked();
  // A typed cost is offered: the user has commercial.project.cost_manage.
  await expect(ed.getByLabel('Estimated cost from').locator('option[value="Manual"]')).toHaveCount(1);
  const before = state.posts.length;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Quotation saved')).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/pricing/rate-lookup')!.body).toMatchObject({
    rateType: 'Buying',
    serviceId: 'svc-2',
    vendorId: null,
  });
  const full = state.posts.slice(before).find((p) => p.url.endsWith('/full'))!;
  const lines = (full.body as { lines: Record<string, unknown>[] }).lines;
  expect(lines[1]).toMatchObject({
    plannedVendorId: 'v-1',
    costSourceType: 'BuyingRate',
    estimatedUnitCost: 7.5,
    costRateCardId: 'bc-1',
    costRateLineId: 'bl-1',
    costRateVersion: 3,
  });
  // Line 1's saved cost was not changed: its seven cost fields are left out (the server keeps them).
  for (const k of [
    'costSourceType',
    'estimatedUnitCost',
    'costCurrency',
    'costRateCardId',
    'costRateLineId',
    'costRateVersion',
    'manualCostReason',
  ])
    expect(lines[0]).not.toHaveProperty(k);
  expect(lines[0]).toMatchObject({ plannedVendorId: 'v-1' });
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
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Line details line 1' }).click();
  const ed = page.getByRole('group', { name: 'Line 1 details' });
  await expect(ed.getByLabel('Planned vendor')).toBeVisible();
  await expect(ed.getByLabel('Estimated cost from')).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Cost & margin' })).toHaveCount(0);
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
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit quotation QT-0001' })).toBeVisible();
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(page.getByRole('combobox', { name: 'Service line 3' }), 'svc-1');
  await pick(page.getByRole('combobox', { name: 'Unit line 3' }), 'PLT');
  await page.getByRole('textbox', { name: 'Description line 3' }).fill('Storage');
  await page.getByRole('button', { name: 'Line details line 3' }).click();
  await page
    .getByRole('group', { name: 'Line 3 details' })
    .getByLabel('Customer project')
    .selectOption('prj-1');
  // The agreed rate is looked up again for the project.
  await expect
    .poll(() =>
      state.posts.some(
        (p) =>
          p.url.endsWith('/quotations/select-rate') &&
          (p.body as { customerProjectId?: unknown }).customerProjectId === 'prj-1',
      ),
    )
    .toBe(true);
  expect(state.posts.filter((p) => p.url.endsWith('/quotations/select-rate')).at(-1)!.body).toMatchObject({
    customerProjectId: 'prj-1',
    warehouseId: null,
  });
  await expect(page.getByRole('textbox', { name: 'Price line 3' })).toHaveValue('12.5');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Quotation saved')).toBeVisible();
  const full = state.posts.find((p) => p.url.endsWith('/full'))!;
  expect((full.body as { lines: Record<string, unknown>[] }).lines[2]).toMatchObject({
    id: null,
    customerProjectId: 'prj-1',
    warehouseId: null,
  });
});

test('C8: the requester cannot approve their own price override; Reject stays; a 403 says why', async ({
  page,
}) => {
  const me = user(['pricing.override', 'pricing.override.approve', 'pricing.selling_rate.view']);
  const state = await mockApi(page, me);
  // SIGNED_IN_ID is the signed-in mock user (GET /auth/me).
  seed(state, [
    ovr('ovr-mine', 1, 'Requested', { actorUserId: SIGNED_IN_ID }),
    ovr('ovr-other', 2, 'Requested', { proposedRate: 9 }),
  ]);
  await signInReal(page);
  await page.goto('/pricing/overrides');
  const approveMine = page.getByRole('button', { name: 'Approve AED 11.00' });
  await expect(approveMine).toBeDisabled();
  await expect(approveMine).toHaveAccessibleDescription('Another approver must approve your own request.');
  await expect(page.getByRole('button', { name: 'Reject AED 11.00' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Approve AED 9.00' })).toBeEnabled();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // If the server refuses anyway (e.g. the list was stale), its 403 reason is shown in plain words.
  state.pricingDelta!.selfApprovalFor = 'ovr-other';
  await page.getByRole('button', { name: 'Approve AED 9.00' }).click();
  const ap = page.getByRole('dialog', { name: 'Approve the price' });
  await ap.getByRole('button', { name: 'Approve' }).click();
  await expect(ap.getByText('Another approver must approve your own request.')).toBeVisible();
});
