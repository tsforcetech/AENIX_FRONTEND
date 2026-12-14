import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState, pick } from './mock-api';
import { openMenu } from './helpers';

/** FE-INT-03-B: purchase orders (OP008) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const P = (s: string) => `operations.procurement.${s}`;
const buyer = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'po_view',
      'po_manage',
      'po_submit',
      'po_approve',
      'po_issue',
      'po_cancel',
      'vendor_response',
      'amendment_manage',
      'amendment_approve',
      'fulfillment_manage',
      'fulfillment_verify',
      'cost_verify',
      'variance_approve',
      'invoice_match_prepare',
      'history_view',
      'buying_price_view',
      'manual_buying_price',
    ].map(P),
    'operations.job.view',
    'master.vendor.view',
    'master.service.view',
  ],
};

function seed(state: MockState) {
  state.masters.vendors = [
    { id: 'vn-1', code: 'GH', name: 'Gulf Haulage', status: 'Active', concurrencyStamp: 'v' },
  ];
  state.masters.services = [
    { id: 'sv-2', code: 'TRK', name: 'Trucking', uomCode: 'TRIP', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters['buying-rate-cards'] = [
    {
      id: 'brc-1',
      code: 'GH-2026',
      name: 'Gulf Haulage 2026',
      vendorId: 'vn-1',
      currency: 'AED',
      version: 3,
      status: 'Active',
      lines: [
        {
          id: 'brl-1',
          serviceId: 'sv-2',
          serviceCode: 'TRK',
          unitOfMeasure: 'TRIP',
          unitRate: '250.00',
          rateCardVersion: 3,
          status: 'Active',
        },
      ],
    },
  ];
}

const issuedPo = (over: Record<string, unknown> = {}) => ({
  id: 'po-7',
  poNumber: 'PO-0007',
  poDate: '2026-12-01',
  vendorId: 'vn-1',
  vendorName: 'Gulf Haulage',
  sourceType: 'DirectProcurement',
  procurementPurpose: 'Trucking for JOB-0001',
  currency: 'AED',
  commercialStatus: 'Issued',
  vendorResponseStatus: 'AwaitingResponse',
  fulfillmentStatus: 'Unfulfilled',
  matchingStatus: 'Unmatched',
  currentVersionNumber: 1,
  agreedSubtotal: '500',
  vatAmount: '0',
  agreedTotalAmount: '500',
  costVisible: true,
  concurrencyStamp: 'p7',
  lines: [
    {
      id: 'pol-1',
      lineLineageId: 'lin-1',
      serviceId: 'sv-2',
      serviceCode: 'TRK',
      description: 'Trucking',
      orderedQuantity: '2',
      acceptedQuantity: '0',
      fulfilledQuantity: '0',
      cancelledQuantity: '0',
      unitOfMeasure: 'TRIP',
      agreedUnitBuyingCost: '250',
      agreedCommercialAmount: '500',
      rateSourceType: 'BuyingRateCard',
      lineStatus: 'Active',
      costVisible: true,
      concurrencyStamp: 'l1',
    },
  ],
  vendorResponses: [],
  amendments: [],
  fulfillments: [],
  ...over,
});

test('purchase orders: direct PO priced from a buying rate card, submitted, approved and issued', async ({
  page,
}) => {
  const state = await mockApi(page, buyer);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  await openMenu(page, 'Purchases');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Purchase orders' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Purchase orders' })).toBeVisible();
  await expect(page.getByText('No purchase orders yet')).toBeVisible();

  await page.getByRole('button', { name: 'New purchase order' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Create draft PO' }).click();
  await expect(dialog.getByRole('link', { name: 'Choose a vendor' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Enter the procurement purpose' })).toBeVisible();
  await pick(dialog.getByRole('combobox', { name: 'Vendor' }), 'vn-1');
  await dialog.getByRole('textbox', { name: 'Procurement purpose' }).fill('Trucking for JOB-0001');
  await pick(dialog.getByRole('combobox', { name: 'Service', exact: true }), 'sv-2');
  await pick(dialog.getByRole('combobox', { name: 'Buying cost source' }), 'BuyingRateCard');
  await pick(dialog.getByRole('combobox', { name: 'Buying rate card' }), 'brc-1');
  await pick(dialog.getByRole('combobox', { name: 'Rate line' }), 'brl-1');
  await expect(dialog.getByRole('textbox', { name: 'Unit of measure' })).toHaveValue('TRIP');
  await dialog.getByRole('textbox', { name: 'Ordered quantity' }).fill('2');
  await dialog.getByRole('button', { name: 'Create draft PO' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'PO-261209-143005' })).toBeVisible();
  expect(state.listQueries).toContain('buying-rate-cards?vendorId=vn-1&status=Active&page=1&pageSize=100');
  const post = state.posts.find((p) => p.url === '/api/v1/operations/purchase-orders/direct');
  expect(post?.body).toMatchObject({
    poNumber: 'PO-261209-143005',
    vendorId: 'vn-1',
    currency: 'AED',
    procurementPurpose: 'Trucking for JOB-0001',
    jobId: null,
    vendorContactId: null,
    paymentTermsId: null,
    lines: [
      {
        serviceId: 'sv-2',
        description: 'Trucking',
        orderedQuantity: '2',
        unitOfMeasure: 'TRIP',
        rateSourceType: 'BuyingRateCard',
        buyingRateCardId: 'brc-1',
        buyingRateLineId: 'brl-1',
        buyingRateVersion: 3,
        agreedUnitBuyingCost: '250.00',
        manualCostReason: null,
      },
    ],
  });
  expect(typeof (post?.body as { idempotencyKey?: unknown }).idempotencyKey).toBe('string');

  for (const [button, confirm, stamp] of [
    ['Submit', 'Submit', 'ps-1'],
    ['Approve', 'Approve', 'ps-1+'],
    ['Issue', 'Issue', 'ps-1++'],
  ]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: confirm, exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(state.posts.find((p) => p.url.endsWith(`/${button.toLowerCase()}`))?.body).toEqual({
      concurrencyStamp: stamp,
      reason: null,
    });
  }
  await expect(page.getByText('Issued', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Vendor: Awaiting Response')).toBeVisible();

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Vendor copy' }).click();
  await expect(page.getByRole('dialog').getByText('AENIX Demo')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: 'Cost & variances' }).click();
  await expect(page.getByText('Open unfulfilled commitment')).toBeVisible();
  await expect(page.getByText(/deferred to P7-001 \/ FIN-001/)).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('purchase orders: vendor acceptance, fulfillment, verification and a rate amendment', async ({
  page,
}) => {
  const state = await mockApi(page, buyer);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  state.masters['purchase-orders'] = [issuedPo()];
  await signInReal(page);
  await page.goto('/ops/purchase-orders/po-7');
  await page.getByRole('tab', { name: /Fulfillment/ }).click();
  await expect(page.getByText('Fulfillment opens once the vendor accepts this version.')).toBeVisible();

  await page.getByRole('tab', { name: /Vendor responses/ }).click();
  await page.getByRole('button', { name: 'Record response' }).click();
  let dialog = page.getByRole('dialog');
  await pick(dialog.getByRole('combobox', { name: 'Response' }), 'Rejected');
  await dialog.getByRole('button', { name: 'Record response' }).click();
  await expect(dialog.getByText('Enter the vendor contact who responded')).toBeVisible();
  await expect(dialog.getByText('A rejection needs remarks or an evidence reference')).toBeVisible();
  await pick(dialog.getByRole('combobox', { name: 'Response' }), 'PartiallyAccepted');
  await dialog.getByRole('textbox', { name: /Trucking \(of 2 TRIP\)/ }).fill('5');
  await dialog.getByRole('textbox', { name: 'Named contact' }).fill('Omar (dispatch)');
  await dialog.getByRole('button', { name: 'Record response' }).click();
  await expect(dialog.getByText('Enter 0 to 2')).toBeVisible();
  await pick(dialog.getByRole('combobox', { name: 'Response' }), 'Accepted');
  await dialog.getByRole('button', { name: 'Record response' }).click();
  await expect(page.getByText('Vendor response recorded: Accepted')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/vendor-responses'))?.body).toMatchObject({
    concurrencyStamp: 'p7',
    issuedVersionNumber: 1,
    vendorId: 'vn-1',
    namedContactName: 'Omar (dispatch)',
    responseType: 'Accepted',
    lineResponses: null,
  });

  await page.getByRole('tab', { name: /Fulfillment/ }).click();
  await page.getByRole('button', { name: 'Record fulfillment' }).click();
  dialog = page.getByRole('dialog');
  await pick(dialog.getByRole('combobox', { name: 'Purchase order line' }), 'pol-1');
  await dialog.getByRole('textbox', { name: 'Completed quantity' }).fill('1');
  await dialog.getByRole('textbox', { name: 'Evidence type' }).fill('GRN');
  await dialog.getByRole('textbox', { name: 'Evidence reference' }).fill('POD-889');
  await dialog.getByRole('button', { name: 'Record fulfillment' }).click();
  await expect(
    page.getByText('GRN evidence needs the warehouse module, which is not active yet'),
  ).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Evidence type' }).fill('ProofOfDelivery');
  await dialog.getByRole('button', { name: 'Record fulfillment' }).click();
  await expect(page.getByText('Fulfillment recorded')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/fulfillments'))?.body).toMatchObject({
    concurrencyStamp: 'p7+',
    purchaseOrderLineId: 'pol-1',
    completedQuantity: '1',
    evidenceType: 'ProofOfDelivery',
    evidenceReference: 'POD-889',
    costCurrency: 'AED',
    operationalEvidenceJson: null,
  });

  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Verified actual cost amount' })).toHaveValue('500');
  await dialog.getByRole('button', { name: 'Save verification' }).click();
  await expect(page.getByText('Fulfillment verification saved')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/verify'))?.body).toMatchObject({
    concurrencyStamp: 'fs-1',
    approve: true,
    verifiedActualCostAmount: '500',
  });

  await page.getByRole('tab', { name: /Amendments/ }).click();
  await page.getByRole('button', { name: 'Draft amendment' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /New unit buying cost/ }).fill('275');
  await dialog.getByRole('textbox', { name: 'Reason' }).fill('Fuel surcharge agreed');
  await dialog.getByRole('button', { name: 'Draft amendment' }).click();
  await expect(page.getByText('Amendment drafted')).toBeVisible();
  const amend = state.posts.find((p) => p.url.endsWith('/amendments'))?.body as Record<string, unknown>;
  expect(amend).toMatchObject({
    amendmentType: 'RateChange',
    affectedLineLineageId: 'lin-1',
    reason: 'Fuel surcharge agreed',
    requiresRenewedAcceptance: true,
  });
  expect(JSON.parse(String(amend.proposedChangesJson))).toEqual({
    agreedUnitBuyingCost: 275,
    rateSourceType: 'Manual',
  });
  await page.getByRole('button', { name: 'Submit A1', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.getByText('Amendment 1: submit done')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/am-1/submit'))?.body).toEqual({
    concurrencyStamp: 'as-1',
    reason: null,
  });
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('purchase orders: cancel balance needs a reason; variance review; vendor invoice matching', async ({
  page,
}) => {
  const state = await mockApi(page, buyer);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  state.masters['purchase-orders'] = [
    issuedPo({
      vendorResponseStatus: 'Accepted',
      fulfillments: [
        {
          id: 'pf-1',
          purchaseOrderLineId: 'pol-1',
          completedQuantity: '2',
          unitOfMeasure: 'TRIP',
          verificationStatus: 'Verified',
          completionDateUtc: '2026-12-05T10:00:00Z',
          concurrencyStamp: 'f1',
        },
      ],
    }),
  ];
  await signInReal(page);
  await page.goto('/ops/purchase-orders/po-7');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Cancel balance' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Cancel balance' }).click();
  await expect(dialog.getByText('Enter reason')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: 'Cost & variances' }).click();
  await page.getByRole('button', { name: 'Open variance case' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Variance type' })).toHaveValue('RateVariance');
  await dialog.getByRole('textbox', { name: 'Proposed amount' }).fill('550');
  await dialog.getByRole('textbox', { name: 'Reason' }).fill('Waiting time');
  await dialog.getByRole('button', { name: 'Open case' }).click();
  await expect(page.getByText('Variance case opened')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/variances'))?.body).toMatchObject({
    purchaseOrderId: 'po-7',
    proposedAmount: '550',
    matchingPreparationId: null,
  });

  await openMenu(page, 'Purchases');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Purchase variances' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Purchase variances' })).toBeVisible();
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Reject variance' }).click();
  await expect(dialog.getByText('Enter review notes')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Review notes' }).fill('Not in the contract');
  await dialog.getByRole('button', { name: 'Reject variance' }).click();
  await expect(page.getByText('Variance rejected')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/review'))?.body).toEqual({
    concurrencyStamp: 'vs-1',
    approve: false,
    reviewNotes: 'Not in the contract',
  });

  await openMenu(page, 'Purchases');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Vendor invoice matching' })
    .click();
  await page.getByRole('button', { name: 'Record supplier invoice' }).click();
  dialog = page.getByRole('dialog');
  await pick(dialog.getByRole('combobox', { name: 'Vendor' }), 'vn-1');
  await dialog.getByRole('textbox', { name: 'Supplier invoice number' }).fill('GH-INV-77');
  await dialog.getByLabel('Supplier invoice date').fill('2026-12-06');
  await dialog.getByRole('textbox', { name: 'Invoice subtotal' }).fill('500');
  await dialog.getByRole('textbox', { name: 'Invoice total amount' }).fill('500');
  await dialog.getByRole('button', { name: 'Record invoice' }).click();
  await expect(page.getByText('Supplier invoice recorded for matching')).toBeVisible();

  await page.getByRole('button', { name: 'Allocate', exact: true }).click();
  dialog = page.getByRole('dialog');
  await pick(dialog.getByRole('combobox', { name: 'Purchase order' }), 'po-7');
  await pick(dialog.getByRole('combobox', { name: 'Line' }), 'pol-1');
  await pick(dialog.getByRole('combobox', { name: 'Verified fulfillment' }), 'pf-1');
  await dialog.getByRole('textbox', { name: 'Matched quantity' }).fill('2');
  await expect(dialog.getByRole('textbox', { name: 'Matched amount' })).toHaveValue('500');
  await dialog.getByRole('button', { name: 'Save allocation' }).click();
  await expect(page.getByText('Allocation saved')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/allocate'))?.body).toEqual({
    concurrencyStamp: 'mp-1',
    purchaseOrderId: 'po-7',
    purchaseOrderLineId: 'pol-1',
    fulfillmentId: 'pf-1',
    matchedQuantity: '2',
    invoiceUnitRate: '250',
    matchedAmount: '500',
  });
  expect(state.listQueries).toContain(
    'purchase-orders?commercialStatus=Issued&vendorId=vn-1&currency=AED&page=1&pageSize=100',
  );
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('purchase orders: hidden and denied without operations.procurement.po_view', async ({ page }) => {
  await mockApi(page, { ...buyer, permissions: ['operations.job.view'] });
  await signInReal(page);
  await page.goto('/ops/purchase-orders');
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByText('Purchase orders', { exact: true })).toHaveCount(0);
  await expect(nav.getByText('Vendor invoice matching', { exact: true })).toHaveCount(0);
});
