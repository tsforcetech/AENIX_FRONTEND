import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState, type MockUser } from './mock-api';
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
  await expect(page.getByText(/do not have permission to view price overrides|not available/i)).toBeVisible();
});
