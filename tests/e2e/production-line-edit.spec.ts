import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState, type MockUser } from './mock-api';

/**
 * FE-INT-07-G: one way to edit and remove lines on every transaction — a pencil and a bin per line
 * (quotations and sales orders: the one-screen Edit, DOC-EDIT-1),
 * a confirmation before removing, server refusals shown in place, and an honest explanation where the
 * API has no line update/delete. Quotations gained line edit/remove in FE-INT-08 and keep "Copy to new
 * quotation".
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

const MASTER = ['master.customer.view', 'master.service.view', 'master.reference.view', 'master.vendor.view'];
const editor: MockUser = {
  userCategory: 'Internal',
  mfa: 'none',
  permissions: [
    ...[
      'quotation.view',
      'quotation.manage',
      'quotation.manual_price',
      'sales_order.view',
      'sales_order.manage',
      'sales_order.manual_price',
      'contract.view',
      'contract.manage',
    ].map((p) => `commercial.${p}`),
    'operations.job.view',
    'operations.job.manage',
    'operations.procurement.po_view',
    'operations.procurement.po_manage',
    'operations.procurement.manual_buying_price',
    'operations.procurement.buying_price_view',
    'finance.sales_invoice.view',
    'finance.sales_invoice.prepare',
    'finance.journal_voucher.view',
    'finance.journal_voucher.prepare',
    ...MASTER,
  ],
};
const viewer: MockUser = {
  userCategory: 'Internal',
  mfa: 'none',
  permissions: [
    'commercial.quotation.view',
    'commercial.sales_order.view',
    'operations.job.view',
    'operations.procurement.po_view',
    'finance.sales_invoice.view',
    ...MASTER,
  ],
};

const soLine = (n: number, description: string, qty: number, price: number, extra = {}) => ({
  id: `sol-${n}`,
  versionNumber: 1,
  serviceId: 'svc-1',
  serviceCode: 'STOR',
  serviceName: 'Storage',
  serviceCategory: 'Warehouse',
  description,
  orderedQuantity: qty,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: price,
  commercialAmount: qty * price,
  cancelledQuantity: 0,
  remainingQuantity: qty,
  rateSourceType: 'Manual',
  manualPriceReason: 'Spot deal',
  isUnpriced: false,
  sourceQuotationLineId: null,
  ...extra,
});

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

const quote = (id: string, number: string, lines: Record<string, unknown>[], subtotal: number) => ({
  id,
  quotationNumber: number,
  quotationDate: '2026-12-09',
  customerId: 'cust-1',
  customerCode: 'ACME',
  customerName: 'Acme Trading',
  enquiryId: null,
  contactPerson: 'Rana Haddad',
  contactEmail: 'rana@example.com',
  contactPhone: null,
  currency: 'AED',
  validFrom: '2026-12-09',
  validUntil: '2026-12-31',
  paymentTermsDays: 45,
  commercialTerms: 'Agreed terms',
  remarks: 'Copy me',
  currentRevisionNumber: 1,
  status: 'Draft',
  subtotalAmount: subtotal,
  concurrencyStamp: 'q',
  contentFingerprint: null,
  lines,
});

const finDoc = (id: string, documentType: string) => ({
  id,
  documentType,
  draftReference: 'DRAFT-0009',
  internalDocumentNumber: null,
  customerId: 'cust-1',
  accountingDate: '2026-12-09',
  taxDate: '2026-12-09',
  dueDate: null,
  transactionCurrencyCode: 'AED',
  documentStatus: 'Draft',
  approvalStatus: 'NotSubmitted',
  postingStatus: 'NotPosted',
  netAmount: 1300,
  taxAmount: 65,
  grossAmount: 1365,
  grossAmountAed: 1365,
  isTaxInclusive: false,
  concurrencyStamp: 'fs-1',
  createdAtUtc: '2026-12-09T08:00:00Z',
});

const siLine = (n: number, description: string, rate: number) => ({
  id: `l-${n}`,
  lineNumber: n,
  serviceId: null,
  description,
  quantity: 1,
  uomCode: 'MTH',
  unitRate: rate,
  discountAmount: 0,
  netAmount: rate,
  vatTypeId: 'vt-1',
  vatRateId: 'vr-1',
  taxRatePercentage: 5,
  taxAmount: rate * 0.05,
  grossAmount: rate * 1.05,
});

const jobLine = (n: number, description: string, status: string) => ({
  id: `line-${n}`,
  serviceId: 'svc-1',
  serviceCode: 'FCL',
  serviceCategory: 'Transport',
  description,
  orderedQuantity: 1,
  completedQuantity: status === 'Completed' ? 1 : 0,
  remainingQuantity: status === 'Completed' ? 0 : 1,
  unitOfMeasure: 'CNTR',
  commercialAmount: '200.00',
  rateSourceType: 'StandardPrice',
  operationalStatus: status,
  concurrencyStamp: `ls-${n}`,
});

const poLine = (n: number, description: string, qty: number) => ({
  id: `pol-${n}`,
  lineLineageId: `lin-${n}`,
  serviceId: 'sv-2',
  serviceCode: 'TRK',
  description,
  orderedQuantity: String(qty),
  acceptedQuantity: '0',
  fulfilledQuantity: '0',
  cancelledQuantity: '0',
  unitOfMeasure: 'TRIP',
  agreedUnitBuyingCost: '250',
  agreedCommercialAmount: String(qty * 250),
  rateSourceType: 'Manual',
  manualCostReason: 'Spot price',
  lineStatus: 'Draft',
  costVisible: true,
  concurrencyStamp: `pl-${n}`,
});

function seed(state: MockState) {
  state.lineEdit = {};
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
  state.masters.vendors = [
    { id: 'vn-1', code: 'GH', name: 'Gulf Haulage', status: 'Active', concurrencyStamp: 'v' },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', uomCode: 'PLT', status: 'Active', concurrencyStamp: 's' },
    { id: 'sv-2', code: 'TRK', name: 'Trucking', uomCode: 'TRIP', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [
    { id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true },
    { id: 'u-2', code: 'MTH', name: 'Month', isActive: true },
  ];
  state.masters.quotations = [
    quote('qt-1', 'QT-0001', [quoteLine(1, 'Pallet storage', true), quoteLine(2, 'Handling in', false)], 125),
    quote('qt-2', 'QT-0002', [quoteLine(1, 'Pallet storage', true)], 125),
    quote('qt-3', 'QT-0003', [quoteLine(1, 'Pallet storage', false)], 0),
  ];
  state.masters.salesOrders = [
    {
      id: 'so-1',
      orderNumber: 'SO-0001',
      orderDate: '2026-12-09',
      customerId: 'cust-1',
      customerCode: 'ACME',
      customerName: 'Acme Trading',
      sourceType: 'Direct',
      quotationId: null,
      quotationNumber: null,
      contractId: null,
      contractNumber: null,
      currency: 'AED',
      commercialStatus: 'Draft',
      executionStatus: 'Unavailable',
      billingStatus: 'Unavailable',
      currentVersionNumber: 0,
      subtotalAmount: 300,
      concurrencyStamp: 'ss-1',
      lines: [soLine(1, 'Pallet storage', 20, 10), soLine(2, 'Handling in', 10, 10)],
    },
  ];
  state.masters['purchase-orders'] = [
    {
      id: 'po-1',
      poNumber: 'PO-0001',
      poDate: '2026-12-09',
      vendorId: 'vn-1',
      vendorName: 'Gulf Haulage',
      sourceType: 'DirectProcurement',
      procurementPurpose: 'Trucking',
      currency: 'AED',
      commercialStatus: 'Draft',
      vendorResponseStatus: 'NotIssued',
      fulfillmentStatus: 'Unfulfilled',
      matchingStatus: 'Unmatched',
      currentVersionNumber: 0,
      agreedSubtotal: '1000',
      vatAmount: '0',
      agreedTotalAmount: '1000',
      costVisible: true,
      concurrencyStamp: 'p1',
      lines: [poLine(1, 'Trucking to Jebel Ali', 2), poLine(2, 'Trucking to Sharjah', 2)],
      vendorResponses: [],
      amendments: [],
      fulfillments: [],
    },
  ];
  state.masters.jobs = [
    {
      id: 'job-1',
      jobNumber: 'JOB-0001',
      jobDate: '2026-12-09',
      customerId: 'cust-1',
      customerName: 'Acme Trading',
      sourceType: 'Direct',
      currency: 'AED',
      operationalStatus: 'Confirmed',
      billingStatus: 'Unavailable',
      completionProgressPercent: 50,
      serviceCategories: [],
      assignedEmployeeIds: [],
      concurrencyStamp: 'j1',
      services: [jobLine(1, 'FCL import', 'Confirmed'), jobLine(2, 'Customs clearance', 'Completed')],
    },
  ];
  state.masters['fin-sales-invoices'] = [
    {
      document: finDoc('si-1', 'SalesInvoice'),
      lines: [siLine(1, 'Storage December', 1000), siLine(2, 'Handling December', 300)],
      fundingLines: [],
      approvals: [],
    },
  ];
}

test('sales order: change a line and remove another on the Edit screen; a server refusal stops the save', async ({
  page,
}) => {
  const state = await mockApi(page, editor);
  seed(state);
  state.noAgreedRate = ['svc-1'];
  await signInReal(page);
  await page.goto('/crm/sales-orders/so-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0001' })).toBeVisible();
  // DOC-EDIT-1: lines are changed on the Edit screen only — no per-line pencil or bin here.
  await expect(page.getByRole('button', { name: /^Edit line 1/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Remove line 2/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add line' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit sales order SO-0001' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Quantity line 1' })).toHaveValue('20');
  await page.getByRole('textbox', { name: 'Quantity line 1' }).fill('25');
  await page.getByRole('button', { name: 'Remove line 2' }).click();
  state.lineEdit!.rejectNext =
    'Only Draft Sales Orders can be edited directly. Use Amendments for Confirmed orders.';
  const before = state.posts.length;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByText(
      'Could not save: Only Draft Sales Orders can be edited directly. Use Amendments for Confirmed orders.',
    ),
  ).toBeVisible();
  await expect(page.getByText(/Nothing was saved\. Your changes are still here/)).toBeVisible();
  // The edits stay on the screen.
  await expect(page.getByRole('textbox', { name: 'Quantity line 1' })).toHaveValue('25');
  await expect(page.getByRole('textbox', { name: 'Description line 2' })).toHaveCount(0);
  // Rate lookups (select-rate) are reads; only the document writes count here: ONE atomic request.
  const writes = () => state.posts.slice(before).filter((p) => !p.url.endsWith('/select-rate'));
  expect(writes().map((p) => p.url)).toEqual(['/api/v1/commercial/sales-orders/so-1/full']);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sales order SO-0001' })).toBeVisible();
  await expect(page.getByText('Sales order saved')).toBeVisible();
  const sent = writes().slice(1);
  expect(sent.map((p) => p.url)).toEqual(['/api/v1/commercial/sales-orders/so-1/full']);
  const body = sent[0]!.body as { concurrencyStamp: string; lines: Record<string, unknown>[] };
  // Nothing was saved by the refused attempt, so the same stamp is still current.
  expect(body.concurrencyStamp).toBe('ss-1');
  expect(body.lines.map((l) => l.id)).toEqual(['sol-1']);
  expect(body.lines[0]).toMatchObject({
    orderedQuantity: 25,
    unitOfMeasure: 'PLT',
    unitSellingPrice: 10,
    rateSourceType: 'Manual',
    manualPriceReason: 'Spot deal',
  });
  await expect(
    page.getByRole('region', { name: 'Lines' }).getByRole('cell', { name: /^25 PLT/ }),
  ).toBeVisible();
  await expect(page.getByText('Handling in')).toHaveCount(0);
});

test('purchase order: pencil opens the line editor, bin removes after confirming', async ({ page }) => {
  const state = await mockApi(page, editor);
  seed(state);
  await signInReal(page);
  await page.goto('/ops/purchase-orders/po-1');
  await page.getByRole('button', { name: 'Edit line 1 – Trucking to Jebel Ali' }).click();
  const ed = page.getByRole('dialog', { name: 'Edit line 1 – Trucking to Jebel Ali' });
  await ed.getByRole('textbox', { name: /Ordered quantity/ }).fill('3');
  await ed.getByRole('button', { name: 'Save line' }).click();
  await expect(ed).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/operations/purchase-orders/po-1/lines/pol-1',
    body: { concurrencyStamp: 'pl-1', orderedQuantity: '3', manualCostReason: 'Spot price' },
  });

  await page.getByRole('button', { name: 'Remove line 2 – Trucking to Sharjah' }).click();
  const rm = page.getByRole('dialog', { name: 'Remove Trucking to Sharjah from this purchase order?' });
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await rm.getByRole('button', { name: 'Keep line' }).click();
  await expect(rm).toBeHidden();
  await page.getByRole('button', { name: 'Remove line 2 – Trucking to Sharjah' }).click();
  await rm.getByRole('button', { name: 'Remove line' }).click();
  await expect(page.getByText('Trucking to Sharjah removed')).toBeVisible();
  expect(state.posts.at(-1)!.url).toMatch(/\/purchase-orders\/po-1\/lines\/pol-2\?concurrencyStamp=p1/);
});

test('job services: edit a service line; removing is explained, completed lines are locked', async ({
  page,
}) => {
  const state = await mockApi(page, editor);
  seed(state);
  await signInReal(page);
  await page.goto('/ops/jobs/job-1');
  const remove = page.getByRole('button', { name: 'Remove line 1 – FCL import' });
  await expect(remove).toHaveAttribute('aria-disabled', 'true');
  await expect(remove).toHaveAccessibleDescription("Removing a service from a job isn't available yet");
  await expect(page.getByRole('button', { name: 'Edit line 2 – Customs clearance' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.getByRole('button', { name: 'Edit line 1 – FCL import' }).click();
  const ed = page.getByRole('dialog', { name: 'Edit line 1 – FCL import' });
  await ed.getByRole('textbox', { name: /Description/ }).fill('FCL import, 2 x 40ft');
  await ed.getByRole('button', { name: 'Save line' }).click();
  await expect(ed).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/operations/jobs/job-1/services/line-1',
    body: { concurrencyStamp: 'ls-1', description: 'FCL import, 2 x 40ft' },
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('finance draft: line edit and remove send the full line set through the draft update', async ({
  page,
}) => {
  const state = await mockApi(page, editor);
  seed(state);
  await signInReal(page);
  await page.goto('/finance/docs/sales-invoices/si-1');
  await page.getByRole('button', { name: 'Edit line 1 – Storage December' }).click();
  const ed = page.getByRole('dialog', { name: 'Edit line 1 – Storage December' });
  await ed.getByRole('textbox', { name: 'Qty line 1' }).fill('2');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await ed.getByRole('button', { name: 'Save line' }).click();
  await expect(ed).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/accounts/sales-invoices/si-1',
    body: {
      concurrencyStamp: 'fs-1',
      accountingDate: '2026-12-09',
      lines: [
        {
          description: 'Storage December',
          quantity: 2,
          unitRate: 1000,
          vatTypeId: 'vt-1',
          vatRateId: 'vr-1',
        },
        { description: 'Handling December', quantity: 1, unitRate: 300 },
      ],
    },
  });

  await page.getByRole('button', { name: 'Remove line 2 – Handling December' }).click();
  const rm = page.getByRole('dialog', { name: 'Remove Handling December from this draft sales invoice?' });
  await rm.getByRole('button', { name: 'Remove line' }).click();
  await expect(rm).toBeHidden();
  await expect(page.getByText('Line removed')).toBeVisible();
  const body = state.posts.at(-1)!.body as { lines: unknown[] };
  expect(body.lines).toEqual([expect.objectContaining({ description: 'Storage December', quantity: 2 })]);
  // The last line cannot be removed.
  await expect(page.getByRole('button', { name: 'Remove line 1 – Storage December' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(state.posts.filter((p) => /\/(post|reverse)$/.test(p.url))).toEqual([]);
});

test('quotation: line actions enabled, Copy to new quotation prefills a new draft; list hides unpriced totals', async ({
  page,
}) => {
  const state = await mockApi(page, editor);
  await page.clock.setFixedTime(new Date(2026, 11, 10, 9, 15, 0));
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations');
  const row = (n: string) => page.getByRole('row').filter({ hasText: n });
  await expect(row('QT-0001').getByText('Partly priced')).toBeVisible();
  await expect(row('QT-0001').getByText('1 of 2 lines priced')).toBeVisible();
  await expect(row('QT-0002').getByText('AED 125.00')).toBeVisible();
  await expect(row('QT-0003').getByText('Not priced yet')).toBeVisible();

  await page.goto('/crm/quotations/qt-1');
  // R3-COM: every line change is made on the Edit screen (one atomic Save) — no pencil, bin or Add line here.
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Edit line 2 – Handling in' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove line 2 – Handling in' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add line' })).toHaveCount(0);
  await expect(page.getByRole('note').filter({ hasText: '1 line is not priced yet' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Copy to new quotation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New quotation' })).toBeVisible();
  await expect(page.getByText('Copied from quotation QT-0001.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Pallet storage');
  await expect(page.getByRole('textbox', { name: 'Description line 2' })).toHaveValue('Handling in');
  await expect(page.getByRole('textbox', { name: 'Price line 2' })).toHaveValue('Later');
  await expect(page.getByRole('button', { name: 'Price now line 2' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Attention' })).toHaveValue('Rana Haddad');
  // The user corrects the copy: remove the unpriced line, then save the new draft.
  await page.getByRole('button', { name: 'Remove line 2' }).click();
  await page.getByRole('button', { name: 'Valid for 30 days' }).click();
  await expect(page.getByRole('cell', { name: '125.00', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  const created = state.posts.find((p) => p.url === '/api/v1/commercial/quotations')!.body as Record<
    string,
    unknown
  >;
  expect(created).toMatchObject({
    customerId: 'cust-1',
    paymentTermsDays: 45,
    // A legacy free-text proposal is read back and saved structured (BE-133 fallback).
    remarks: null,
    proposalDetails: { additionalNotes: 'Copy me' },
    lines: [{ serviceId: 'svc-1', description: 'Pallet storage', quantity: 10, unitSellingPrice: 12.5 }],
  });
  expect(created.quotationNumber).not.toBe('QT-0001');
  // Nothing is cancelled automatically.
  expect(state.posts.filter((p) => p.url.includes('/cancel'))).toEqual([]);
});

test('without update permission no line actions are offered', async ({ page }) => {
  const state = await mockApi(page, viewer);
  seed(state);
  await signInReal(page);
  for (const [url, heading] of [
    ['/crm/sales-orders/so-1', 'Sales order SO-0001'],
    ['/crm/quotations/qt-1', 'Quotation QT-0001'],
    ['/ops/purchase-orders/po-1', /PO-0001/],
    ['/ops/jobs/job-1', 'JOB-0001'],
    ['/finance/docs/sales-invoices/si-1', 'Sales invoice DRAFT-0009'],
  ] as const) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Edit|Remove) line \d/ })).toHaveCount(0);
  }
  await expect(page.getByRole('link', { name: 'Copy to new quotation' })).toHaveCount(0);
});
