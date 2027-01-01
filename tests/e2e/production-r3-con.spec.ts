import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { portalState } from './mock-portal';
import { r3conMock, type R3ConMock } from './mocks/r3-con';

/**
 * R3-CON (AENIX main 38d52f3): pro-forma register (C3), stored GRN/POD output history (C4) and the vendor portal
 * GRN upload with authorised warehouses (C5), against a simulated API. Every name and number is fake.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const staff = (perms: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...perms, 'master.customer.view', 'master.warehouse.view'],
});
const seed = (state: MockState, r3con: R3ConMock) => {
  Object.assign(state, { r3con });
  state.masters.customers = [
    {
      id: 'cust-1',
      customerCode: 'ACME',
      code: 'ACME',
      name: 'Acme Trading',
      legalName: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
  state.masters.warehouses = [
    { id: 'wh-1', code: 'JAFZA', name: 'Jebel Ali DC', status: 'Active', concurrencyStamp: 'w' },
  ];
};

const proForma = (n: number, over: Record<string, unknown> = {}) => ({
  id: `pf-${String(n).padStart(2, '0')}`,
  proFormaNumber: `PF-${String(n).padStart(4, '0')}`,
  issueDate: `2026-12-${String(n).padStart(2, '0')}`,
  validUntilDate: null,
  customerId: 'cust-1',
  customerCode: 'ACME',
  customerName: 'Acme Trading',
  billToCustomerId: null,
  status: n % 3 === 0 ? 'Draft' : 'Issued',
  currencyCode: 'AED',
  subTotal: 100 * n,
  discountAmount: 0,
  netAmount: 100 * n,
  estimatedTaxAmount: 5 * n,
  grossAmount: 105 * n,
  convertedSalesInvoiceId: null,
  sourceEvidenceRef: null,
  salesOrderId: null,
  contractId: null,
  jobId: null,
  customerProjectId: null,
  notes: null,
  concurrencyStamp: 's',
  createdByUserId: 'u-1',
  createdAtUtc: '2026-12-01T08:00:00Z',
  updatedAtUtc: '2026-12-01T08:00:00Z',
  ...over,
});

test('pro-forma register: menu, server paging, status filter, sort, reopen and empty', async ({ page }) => {
  const r3 = r3conMock({
    proFormas: [
      ...Array.from({ length: 29 }, (_, i) => proForma(i + 1)),
      proForma(30, { status: 'Issued', salesOrderId: 'so-1', sourceEvidenceRef: 'QT-2026-001' }),
    ],
  });
  const state = await mockApi(page, staff(['finance.sales_invoice.view', 'finance.proforma.manage']));
  seed(state, r3);
  await signInReal(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });
  const sales = nav.getByRole('button', { name: 'Sales', exact: true });
  if ((await sales.getAttribute('aria-expanded')) === 'false') await sales.click();
  await nav.getByRole('link', { name: 'Pro-forma invoices', exact: true }).click();
  await expect(page).toHaveURL(/\/finance\/pro-forma$/);
  await expect(h1(page, /pro-forma invoices/i)).toBeVisible();

  const table = page.getByRole('table', { name: 'Pro-forma invoices' });
  // Newest first; 25 rows on page 1 from the server.
  await expect(table.getByRole('row', { name: /PF-0030/ })).toContainText('Sales order');
  await expect(table.getByRole('row', { name: /PF-0030/ })).toContainText('QT-2026-001');
  await expect(table.getByRole('row', { name: /PF-0029/ })).toContainText('See detail');
  await expect(table.getByRole('row', { name: /PF-0005/ })).toHaveCount(0);
  expect(r3.reads).toContain('/api/v1/accounts/pro-forma?page=1&pageSize=25');
  await page.getByRole('link', { name: 'Pro-forma invoices', exact: true }).waitFor();
  await page.waitForTimeout(400);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(table.getByRole('row', { name: /PF-0005/ })).toBeVisible();
  expect(r3.reads).toContain('/api/v1/accounts/pro-forma?page=2&pageSize=25');

  // Status view goes to the server and resets to page 1.
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Draft');
  await expect(table.getByRole('row', { name: /PF-0030/ })).toHaveCount(0);
  await expect(table.getByRole('row', { name: /PF-0027/ })).toBeVisible();
  expect(r3.reads).toContain('/api/v1/accounts/pro-forma?status=Draft&page=1&pageSize=25');

  // Sort by total, ascending, and an issue-date range.
  await page.getByRole('button', { name: /^Filter/ }).click();
  const filters = page.getByRole('dialog', { name: 'Filters' });
  await filters.getByLabel('Issued from').fill('2026-12-03');
  await filters.getByRole('combobox', { name: 'Sort by' }).selectOption('grossAmount');
  await filters.getByRole('combobox', { name: 'Order' }).selectOption('asc');
  await filters.getByRole('button', { name: 'Done' }).click();
  await expect(table.getByRole('row').nth(1)).toContainText('PF-0003');
  expect(
    r3.reads.some(
      (q) =>
        q.includes('status=Draft') &&
        q.includes('dateFrom=2026-12-03') &&
        q.includes('sortBy=grossAmount&sortDir=asc'),
    ),
  ).toBe(true);

  // Reopen a row through the existing detail page.
  await table.getByRole('row', { name: /PF-0003/ }).click();
  await expect(page).toHaveURL(/\/finance\/pro-forma\/pf-03$/);
  await expect(h1(page, 'Pro-forma PF-0003')).toBeVisible();
  await expect(page.getByRole('button', { name: /convert/i })).toHaveCount(0);
  expect(r3.reads).toContain('/api/v1/accounts/pro-forma/pf-03');

  // Empty answer.
  r3.proFormas = [];
  await page.goto('/finance/pro-forma');
  await expect(page.getByText('No pro-forma invoices')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New pro-forma' })).toBeVisible();
});

test('pro-forma register: no permission shows a denial and never calls the list', async ({ page }) => {
  const r3 = r3conMock({ proFormas: [proForma(1)] });
  const state = await mockApi(page, staff(['finance.invoice.view']));
  seed(state, r3);
  await signInReal(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Pro-forma invoices' })).toHaveCount(0);
  await page.goto('/finance/pro-forma');
  await expect(page.getByText(/do not have (permission|access)/i).first()).toBeVisible();
  expect(r3.reads.filter((q) => q.startsWith('/api/v1/accounts/pro-forma'))).toEqual([]);
});

const grnDoc = {
  header: {
    id: 'grn-9',
    grnNumber: 'GRN-0009',
    customerId: 'cust-1',
    warehouseId: 'wh-1',
    receiptStatus: 'FullyReceived',
    verificationStatus: 'Verified',
    postingStatus: 'Posted',
    concurrencyStamp: 'g1',
  },
  lines: [],
  allocations: [],
  verificationEvents: [],
};
const podDoc = {
  header: {
    id: 'pod-4',
    podNumber: 'POD-0004',
    dispatchId: 'dsp-1',
    verificationStatus: 'Verified',
    concurrencyStamp: 'p1',
  },
  lines: [],
};
const grnOut = (v: number) => ({
  id: `out-g${v}`,
  grnId: 'grn-9',
  documentNumber: 'AEN-CGRN-GRN-0009',
  documentType: 'CustomerGrn',
  fileName: `AEN-CGRN-GRN-0009-v${v}.json`,
  contentType: 'application/json',
  outputVersion: v,
  grnVersion: v + 1,
  customerId: 'cust-1',
  warehouseId: 'wh-1',
  pdfRenderingStatus: 'PreviewOnlyPendingP10',
  generatedByUserId: 'u-1',
  generatedAtUtc: '2026-12-28T09:15:00Z',
  retrievalPath: `/api/v1/operations/warehouse/customer-outputs/out-g${v}`,
});

test('warehouse: GRN and POD output history lists saved outputs, reopens them, and never generates', async ({
  page,
}) => {
  const W = (s: string) => `operations.warehouse.${s}`;
  const r3 = r3conMock({
    docs: { 'grns/grn-9': grnDoc, 'pods/pod-4': podDoc },
    outputs: { 'grns/grn-9': [grnOut(2), grnOut(1)] },
    saved: {
      'out-g2': {
        id: 'out-g2',
        customerGrnNumber: 'AEN-CGRN-GRN-0009',
        outputVersion: 2,
        grnVersion: 3,
        customerId: 'cust-1',
        warehouseId: 'wh-1',
        payloadSnapshotJson: JSON.stringify({ grnNumber: 'GRN-0009' }),
        pdfRenderingStatus: 'PreviewOnlyPendingP10',
        generatedAtUtc: '2026-12-28T09:15:00Z',
      },
    },
  });
  const state = await mockApi(
    page,
    staff(['view', 'grn_view', 'customer_grn_output', 'outbound_view', 'delivery_output'].map(W)),
  );
  seed(state, r3);
  await signInReal(page);

  await page.goto('/ops/warehouse/grns/grn-9');
  await expect(h1(page, 'GRN GRN-0009')).toBeVisible();
  const outputs = page.getByRole('table', { name: 'Customer GRN outputs' });
  await expect(outputs.getByRole('row')).toHaveCount(3);
  await expect(outputs).toContainText('AEN-CGRN-GRN-0009-v2.json');
  await expect(outputs).toContainText('Preview Only Pending P10');
  // DEC30-CHK (FE-04): the stored content type is shown as sent, not as a PDF.
  await expect(outputs).toContainText('application/json');
  await expect(page.getByRole('link', { name: /download/i })).toHaveCount(0);
  expect(r3.reads).toContain('/api/v1/operations/warehouse/grns/grn-9/customer-outputs');
  await page.waitForTimeout(400);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await outputs.getByRole('button', { name: 'Open AEN-CGRN-GRN-0009 version 2' }).click();
  const dlg = page.getByRole('dialog', { name: 'Customer GRN' });
  await expect(dlg.getByText('Saved copy read back from the server.')).toBeVisible();
  expect(r3.reads).toContain('/api/v1/operations/warehouse/customer-outputs/out-g2');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Close', exact: true }).click();

  // POD with no outputs yet.
  await page.goto('/ops/warehouse/pods/pod-4');
  await expect(h1(page, 'POD POD-0004')).toBeVisible();
  await expect(page.getByText('No generated outputs')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  expect(r3.reads).toContain('/api/v1/operations/warehouse/pods/pod-4/customer-outputs');
  // Listing and reopening never generate.
  expect(r3.writes).toEqual([]);
});

// ---------------------------------------------------------------- C5 vendor portal
const vendor = {
  userCategory: 'VendorPortal' as const,
  mfa: 'none' as const,
  permissions: portalState('vendor').permissions,
};
const DIRECT = 'aa000000-0000-4000-8000-000000000001';
const VIA_JOB = 'aa000000-0000-4000-8000-000000000002';
const JOB = '30000000-0000-4000-8000-000000000009';
const vendorData = () =>
  r3conMock({
    warehouses: [
      {
        id: DIRECT,
        code: 'JAFZA',
        name: 'Jebel Ali DC',
        sourceRelation: 'WarehouseOperator',
        requiresJobId: false,
      },
      { id: VIA_JOB, code: 'DIP', name: 'DIP Store', sourceRelation: 'AssignedJob', requiresJobId: true },
    ],
    jobOnly: [VIA_JOB],
    jobsByWarehouse: {
      [VIA_JOB]: [
        {
          id: JOB,
          jobNumber: 'JOB-0099',
          purchaseOrderId: null,
          vendorSafeStatus: 'Assigned',
          scheduledDate: '2026-12-31',
          serviceScopeSummary: 'Inbound handling',
          warehouseId: null,
          warehouseName: null,
        },
      ],
    },
  });

test('vendor portal: GRN upload to a directly operated warehouse needs no job; retry reuses the key', async ({
  page,
}) => {
  const r3 = vendorData();
  r3.failNextUploads = 1;
  const state = await mockApi(page, vendor, { portal: portalState('vendor') });
  seed(state, r3);
  await signInReal(page);
  await page.goto('/vendor-portal/grn');
  await expect(h1(page, 'Goods received notes')).toBeVisible();
  const form = page.getByRole('form', { name: 'Goods received note' });
  await pick(form.getByRole('combobox', { name: 'Warehouse' }), DIRECT);
  await expect(form.getByText('You operate this warehouse — a job is optional.')).toBeVisible();
  await form.getByRole('textbox', { name: 'Your GRN reference' }).fill('VGRN-77');
  await form.getByRole('textbox', { name: 'Quantity received (optional)' }).fill('12');
  await page.waitForTimeout(300);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // First answer is lost on the way back; the retry sends the same idempotency key.
  await form.getByRole('button', { name: 'Submit for review' }).click();
  await expect(form.getByRole('button', { name: 'Try again' })).toBeVisible();
  await form.getByRole('button', { name: 'Try again' }).click();
  await expect(
    page.getByText('submitted for review — stock is not received until the warehouse confirms.'),
  ).toBeVisible();
  const uploads = r3.writes.filter((w) => w.path.endsWith('/grn-uploads'));
  expect(uploads).toHaveLength(2);
  expect(uploads[0].body.idempotencyKey).toBeTruthy();
  expect(uploads[1].body.idempotencyKey).toBe(uploads[0].body.idempotencyKey);
  expect(uploads[1].body).toMatchObject({
    warehouseId: DIRECT,
    jobId: null,
    referenceNumber: 'VGRN-77',
    quantity: 12,
    attachmentDocumentId: null,
  });
  // The job picker for a warehouse is its own query.
  expect(r3.reads).toContain(`/api/v1/portal/vendor/jobs?warehouseId=${DIRECT}&page=1&pageSize=100`);
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('vendor portal: a job-linked warehouse requires the job; the server reason is shown on refusal', async ({
  page,
}) => {
  const r3 = vendorData();
  const state = await mockApi(page, vendor, { portal: portalState('vendor') });
  seed(state, r3);
  await signInReal(page);
  await page.goto('/vendor-portal/grn');
  const form = page.getByRole('form', { name: 'Goods received note' });
  await pick(form.getByRole('combobox', { name: 'Warehouse' }), VIA_JOB);
  await expect(form.getByText('Linked through a job assigned to you — choose the job.')).toBeVisible();
  await form.getByRole('textbox', { name: 'Your GRN reference' }).fill('VGRN-88');
  await form.getByRole('button', { name: 'Submit for review' }).click();
  await expect(form.getByText('Choose the job the goods belong to')).toBeVisible();
  expect(r3.writes).toEqual([]);

  await pick(form.getByRole('combobox', { name: 'Job' }), JOB);
  // Changing the warehouse clears the job.
  await pick(form.getByRole('combobox', { name: 'Warehouse' }), DIRECT);
  await pick(form.getByRole('combobox', { name: 'Warehouse' }), VIA_JOB);
  await expect(form.getByRole('combobox', { name: 'Job' })).toHaveValue('');

  // Server-side refusal (simulate a stale form that lost the job): the reason is shown.
  r3.jobOnly = [VIA_JOB];
  r3.warehouses[1].requiresJobId = false;
  await page.reload();
  await pick(form.getByRole('combobox', { name: 'Warehouse' }), VIA_JOB);
  await form.getByRole('textbox', { name: 'Your GRN reference' }).fill('VGRN-88');
  await form.getByRole('button', { name: 'Submit for review' }).click();
  await expect(
    form.getByText('This warehouse needs a job. Choose the job the goods belong to.'),
  ).toBeVisible();
  await expect(form.getByText(/JobIdRequiredForWarehouseGrn/)).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await pick(form.getByRole('combobox', { name: 'Job (optional)' }), JOB);
  await form.getByRole('button', { name: 'Try again' }).click();
  await expect(
    page.getByText('submitted for review — stock is not received until the warehouse confirms.'),
  ).toBeVisible();
  const last = r3.writes.filter((w) => w.path.endsWith('/grn-uploads')).at(-1)!;
  expect(last.body).toMatchObject({ warehouseId: VIA_JOB, jobId: JOB, referenceNumber: 'VGRN-88' });
  expect(r3.reads).toContain(`/api/v1/portal/vendor/jobs?warehouseId=${VIA_JOB}&page=1&pageSize=100`);
});
