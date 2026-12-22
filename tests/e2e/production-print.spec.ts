import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Download, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState, type MockUser } from './mock-api';

/** The server document on quotation / sales-order pages: Print menu → "Print (system layout)…". */
async function systemPrint(page: Page) {
  await page.getByRole('button', { name: 'More print options' }).click();
  await page.getByRole('menuitem', { name: 'Print (system layout)…' }).click();
}

/**
 * FE-INT-07-F: Print everywhere. Every transaction row has a Print icon and every detail page a same-page
 * Print and Export (Excel / CSV / PDF). Documents are mocked by mock-documents.ts (state.documents).
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

const VIEW = [
  'commercial.quotation.view',
  'commercial.sales_order.view',
  'commercial.enquiry.view',
  'operations.job.view',
  'operations.procurement.po_view',
  'finance.sales_invoice.view',
  'finance.journal_voucher.view',
  'master.customer.view',
  'master.vendor.view',
  'master.service.view',
  'master.company.view',
];
const DOCS = [
  'documents.generate',
  'documents.preview',
  'documents.download',
  'documents.type.view',
  'documents.template.view',
  'documents.financial_report.print',
];
const printer: MockUser = { userCategory: 'Internal', mfa: 'none', permissions: [...VIEW, ...DOCS] };
const viewer: MockUser = { userCategory: 'Internal', mfa: 'none', permissions: VIEW };

const type = (code: string, name: string) => ({
  id: `type-${code}`,
  code,
  name,
  module: 'Any',
  sourceResourceType: 'Any',
  allowedSourceStates: [],
  supportedAudiences: ['Internal', 'Customer'],
  requiredPermissionCode: 'documents.generate',
  templateFamily: code,
  numberingDocumentType: null,
  supportedFormats: ['PDF'],
  retentionClass: 'Standard7Years',
  isShareableExternally: true,
  isActive: true,
  concurrencyStamp: 'ts',
});

const template = (id: string, name: string, language: string, isDefault: boolean) => ({
  id,
  code: id.toUpperCase(),
  name,
  documentTypeCode: 'QUOTATION',
  audience: 'Customer',
  language,
  pageSize: 'A4',
  orientation: 'Portrait',
  activeVersionId: `${id}-v1`,
  currentVersionNumber: 1,
  status: 'Active',
  isDefault,
  concurrencyStamp: 't',
  createdAtUtc: '2026-12-01T08:00:00Z',
  updatedAtUtc: '2026-12-01T08:00:00Z',
});

const customer = {
  id: 'cust-1',
  code: 'ACME',
  name: 'Acme Trading',
  status: 'Active',
  concurrencyStamp: 'c',
  contacts: [],
  addresses: [],
};

const job = {
  id: 'job-1',
  jobNumber: 'JOB-261209-143005',
  jobDate: '2026-12-01',
  customerId: 'cust-1',
  customerName: 'Acme Trading',
  sourceType: 'Direct',
  currency: 'AED',
  operationalStatus: 'Completed',
  billingStatus: 'Unavailable',
  completionProgressPercent: 100,
  serviceCategories: [],
  assignedEmployeeIds: [],
  concurrencyStamp: 'j1',
  services: [],
};

const finDoc = (over: Record<string, unknown>) => ({
  documentType: 'SalesInvoice',
  draftReference: 'DRAFT-1',
  internalDocumentNumber: 'SI-261209-0001',
  customerId: 'cust-1',
  accountingDate: '2026-12-09',
  transactionCurrencyCode: 'AED',
  documentStatus: 'Approved',
  approvalStatus: 'Approved',
  postingStatus: 'Posted',
  netAmount: 1000,
  taxAmount: 50,
  grossAmount: 1050,
  grossAmountAed: 1050,
  concurrencyStamp: 'f',
  createdAtUtc: '2026-12-09T08:00:00Z',
  ...over,
});

function seed(state: MockState) {
  state.masters.customers = [customer];
  state.masters.vendors = [
    { id: 'vn-1', code: 'GH', name: 'Gulf Haulage', status: 'Active', concurrencyStamp: 'v' },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.enquiries = [
    {
      id: 'enq-1',
      enquiryNumber: 'ENQ-261209-0001',
      subject: 'Cold storage for 40 pallets',
      customerId: 'cust-1',
      customerName: 'Acme Trading',
      isProspect: false,
      status: 'Open',
      enquiryDate: '2026-12-09',
      priority: 'Normal',
      concurrencyStamp: 'e',
      lines: [],
      requirements: [],
      activities: [],
    },
  ];
  state.masters.quotations = [
    {
      id: 'qt-1',
      quotationNumber: 'QT-261209-143005',
      customerId: 'cust-1',
      customerName: 'Acme Trading',
      customerCode: 'ACME',
      quotationDate: '2026-12-09',
      validUntil: '2026-12-31',
      currency: 'AED',
      status: 'Draft',
      currentRevisionNumber: 1,
      subtotalAmount: 250,
      concurrencyStamp: 'q',
      lines: [
        {
          id: 'ql-1',
          revisionNumber: 1,
          serviceId: 'svc-1',
          serviceCode: 'STOR',
          serviceName: 'Storage',
          description: '=Pallet storage',
          quantity: 20,
          unitOfMeasure: 'PLT',
          currency: 'AED',
          unitSellingPrice: 12.5,
          lineAmount: 250,
          rateSourceType: 'Manual',
          isUnpriced: false,
        },
      ],
    },
  ];
  state.masters.salesOrders = [
    {
      id: 'so-1',
      orderNumber: 'SO-261209-143005',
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
      subtotalAmount: 100,
      concurrencyStamp: 'ss',
      lines: [
        {
          id: 'sol-1',
          versionNumber: 1,
          serviceId: 'svc-1',
          serviceCode: 'STOR',
          serviceName: 'Storage',
          serviceCategory: 'Warehouse',
          description: 'Pallet storage',
          orderedQuantity: 10,
          unitOfMeasure: 'PLT',
          currency: 'AED',
          unitSellingPrice: 10,
          commercialAmount: 100,
          cancelledQuantity: 0,
          remainingQuantity: 10,
          rateSourceType: 'Manual',
          isUnpriced: false,
        },
      ],
    },
  ];
  state.masters.jobs = [job];
  state.masters['purchase-orders'] = [
    {
      id: 'po-7',
      poNumber: 'PO-0007',
      poDate: '2026-12-01',
      vendorId: 'vn-1',
      vendorName: 'Gulf Haulage',
      sourceType: 'DirectProcurement',
      procurementPurpose: 'Trucking',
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
      lines: [],
      vendorResponses: [],
      amendments: [],
      fulfillments: [],
    },
  ];
  state.masters['fin-sales-invoices'] = [
    {
      document: finDoc({ id: 'si-1' }),
      lines: [
        {
          id: 'l-1',
          lineNumber: 1,
          description: 'Storage December',
          quantity: 1,
          unitRate: 1000,
          netAmount: 1000,
          taxAmount: 50,
          grossAmount: 1050,
        },
      ],
      fundingLines: [],
      approvals: [],
    },
  ];
  state.masters['fin-journal-vouchers'] = [
    {
      document: finDoc({
        id: 'jv-1',
        documentType: 'JournalVoucher',
        internalDocumentNumber: 'JV-261209-0001',
        customerId: null,
        taxAmount: 0,
        journalId: 'jr-1',
      }),
      lines: [],
      fundingLines: [],
      approvals: [],
    },
  ];
  state.documents = {
    types: [
      type('QUOTATION', 'Quotation'),
      type('SALES_ORDER', 'Sales order'),
      type('JOB_CARD', 'Job card'),
      type('JOB_COMPLETION_CERTIFICATE', 'Job completion certificate'),
      type('PURCHASE_ORDER', 'Purchase order'),
      type('SALES_INVOICE', 'Sales invoice'),
      type('TAX_INVOICE', 'Tax invoice'),
      type('JOURNAL_VOUCHER', 'Journal voucher'),
    ],
    branding: [],
    templates: [
      template('tpl-std', 'Standard quotation', 'en', true),
      template('tpl-brand', 'Branded quotation', 'en', false),
      template('tpl-ar', 'Arabic quotation', 'ar', false),
      { ...template('tpl-int', 'Internal quotation', 'en', false), audience: 'Internal' },
    ],
    versions: [],
    artifacts: [],
    exports: [],
    attachments: [],
    jobs: [job],
    customers: [customer],
    artifactQueries: [],
    calls: [],
  };
}

async function start(page: Page, user: MockUser) {
  const state = await mockApi(page, user);
  await page.clock.setFixedTime(new Date(2026, 11, 10, 9, 30, 0));
  seed(state);
  await page.addInitScript(() => {
    (globalThis as unknown as { printed: number }).printed = 0;
    (globalThis as unknown as { print: () => void }).print = () => {
      (globalThis as unknown as { printed: number }).printed += 1;
    };
  });
  await signInReal(page);
  return state;
}

const saved = async (d: Download) => readFileSync((await d.path())!);

const generated = (state: MockState) =>
  state.posts
    .filter((p) => p.url.endsWith('/documents/generate'))
    .map((p) => p.body as Record<string, unknown>);
const quickFrame = (page: Page) => page.locator('iframe[data-quick-print]');

const printDialog = (page: Page) => page.getByRole('dialog');

/** Print in the open dialog: the final PDF goes to the print window and the dialog closes. */
async function printFromDialog(page: Page, state: MockState, how: 'click' | 'enter' = 'click') {
  const before = generated(state).length;
  if (how === 'enter') await page.keyboard.press('Enter');
  else await printDialog(page).getByRole('button', { name: 'Print', exact: true }).click();
  await expect.poll(() => generated(state).length).toBe(before + 1);
  await expect(quickFrame(page)).toBeAttached();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return generated(state).at(-1)!;
}

test('print: a row Print opens one dialog (layout, language); Print prints and closes it', async ({
  page,
}) => {
  const state = await start(page, printer);
  // Quotation rows print the company design (see the branded-print test); the system layout is on the
  // record's Print menu.
  await page.goto('/crm/quotations/qt-1');
  await systemPrint(page);
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-1$/);
  const d = printDialog(page);
  await expect(d.getByRole('heading', { name: 'Print QT-261209-143005' })).toBeVisible();
  // The company default layout is preselected; the copy defaults to the customer's.
  const layout = d.getByRole('combobox', { name: 'Layout' });
  await expect(layout).toHaveValue('');
  await expect(layout.locator('option')).toHaveText(['Standard quotation (default)', 'Branded quotation']);
  await expect(d.getByRole('combobox', { name: 'Language' })).toHaveValue('en');
  await expect(d.getByRole('combobox', { name: 'Copy for' })).toHaveValue('Customer');
  await expect(d.getByRole('button', { name: 'Print', exact: true })).toBeFocused();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  // Clicks inside the dialog never open the row.
  await d.getByText('Layout').click();
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-1$/);

  // Arabic lists the Arabic layouts; choose one and print.
  await d.getByRole('combobox', { name: 'Language' }).selectOption('ar');
  await expect(layout.locator('option')).toHaveText(['Company default layout', 'Arabic quotation']);
  await layout.selectOption('tpl-ar');
  const body = await printFromDialog(page, state);
  expect(body).toMatchObject({
    documentTypeCode: 'QUOTATION',
    sourceResourceId: 'qt-1',
    audience: 'Customer',
    outputFormat: 'PDF',
    language: 'ar',
    templateId: 'tpl-ar',
    isDraftPreview: false,
  });
  expect(String(body.idempotencyKey)).toMatch(/.{8,}/);
  expect(state.documents!.calls).toContain('GET /artifacts/art-1/download');
  expect(state.documents!.calls.filter((c) => c.endsWith('/preview'))).toEqual([]);
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-1$/);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Reopening preselects the remembered layout and language: the second print is Print → Enter.
  await page.reload();
  await systemPrint(page);
  await expect(printDialog(page).getByRole('combobox', { name: 'Language' })).toHaveValue('ar');
  await expect(printDialog(page).getByRole('combobox', { name: 'Layout' })).toHaveValue('tpl-ar');
  await expect(printDialog(page).getByRole('button', { name: 'Print', exact: true })).toBeFocused();
  const again = await printFromDialog(page, state, 'enter');
  expect(again).toMatchObject({ language: 'ar', templateId: 'tpl-ar', isDraftPreview: false });
  expect(again.idempotencyKey).not.toBe(body.idempotencyKey);
  const stored = await page.evaluate(() => globalThis.localStorage.getItem('aenix.print.QUOTATION'));
  expect(JSON.parse(stored!)).toEqual({ templateId: 'tpl-ar', language: 'ar', audience: 'Customer' });

  // A remembered layout that no longer exists falls back to the company default.
  await page.evaluate(() =>
    globalThis.localStorage.setItem(
      'aenix.print.QUOTATION',
      JSON.stringify({ templateId: 'tpl-gone', language: 'en', audience: 'Customer' }),
    ),
  );
  await systemPrint(page);
  await expect(printDialog(page).getByRole('combobox', { name: 'Layout' })).toHaveValue('');
  expect(await printFromDialog(page, state)).toMatchObject({ templateId: null, language: 'en' });

  // Every transaction list opens the same dialog; Print never opens the row.
  const lists: [string, string, string, RegExp][] = [
    ['/ops/jobs', 'Print JOB-261209-143005', 'job-1', /\/ops\/jobs$/],
    ['/ops/purchase-orders', 'Print PO-0007', 'po-7', /\/ops\/purchase-orders$/],
    ['/finance/docs/sales-invoices', 'Print SI-261209-0001', 'si-1', /\/finance\/docs\/sales-invoices$/],
    ['/finance/docs/journal-vouchers', 'Print JV-261209-0001', 'jr-1', /\/finance\/docs\/journal-vouchers$/],
  ];
  for (const [path, name, sourceId, stay] of lists) {
    await page.goto(path);
    await page.getByRole('button', { name }).click();
    await expect(printDialog(page).getByRole('combobox', { name: 'Language' })).toBeVisible();
    // No layouts for this type: the company default is shown as text.
    await expect(
      printDialog(page).getByRole('combobox', { name: 'Layout' }).locator('option:checked'),
    ).toHaveText('Company default layout');
    expect(await printFromDialog(page, state)).toMatchObject({
      sourceResourceId: sourceId,
      templateId: null,
      isDraftPreview: false,
    });
    await expect(page).toHaveURL(stay);
  }
  // Each print is its own document (a fresh idempotency key).
  expect(new Set(generated(state).map((g) => g.idempotencyKey)).size).toBe(generated(state).length);
});

test('print: detail Print opens the same dialog; preview, Download PDF and other documents', async ({
  page,
}) => {
  const state = await start(page, printer);
  const details: [string, string, string, string][] = [
    ['/crm/quotations/qt-1', 'Quotation QT-261209-143005', 'QUOTATION', 'qt-1'],
    ['/crm/sales-orders/so-1', 'Sales order SO-261209-143005', 'SALES_ORDER', 'so-1'],
    ['/ops/jobs/job-1', 'JOB-261209-143005', 'JOB_CARD', 'job-1'],
    ['/ops/purchase-orders/po-7', 'PO-0007', 'PURCHASE_ORDER', 'po-7'],
    ['/finance/docs/sales-invoices/si-1', 'Sales invoice SI-261209-0001', 'SALES_INVOICE', 'si-1'],
    ['/finance/docs/journal-vouchers/jv-1', 'Journal voucher JV-261209-0001', 'JOURNAL_VOUCHER', 'jr-1'],
  ];
  for (const [path, heading, code, sourceId] of details) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    // Quotations and sales orders print in the company design; the system layout is in the Print menu.
    if (/\/crm\/(quotations|sales-orders)\//.test(path)) await systemPrint(page);
    else await page.getByRole('button', { name: 'Print', exact: true }).click();
    await expect(printDialog(page).getByRole('combobox', { name: 'Language' })).toBeVisible();
    expect(await printFromDialog(page, state)).toMatchObject({
      documentTypeCode: code,
      sourceResourceId: sourceId,
      isDraftPreview: false,
    });
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }

  // The chevron menu has only the other documents and "Print this page".
  await page.goto('/crm/quotations/qt-1');
  await page.getByRole('button', { name: 'More print options' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Print (system layout)…', 'Print this page']);
  await page.keyboard.press('Escape');

  // Optional watermarked preview, then Download PDF saves the same final document and closes.
  await systemPrint(page);
  const d = printDialog(page);
  await d.getByRole('combobox', { name: 'Layout' }).selectOption('tpl-brand');
  // BE-150: net prices only (no discount column) is offered on quotations and sent when ticked.
  await d.getByRole('checkbox', { name: 'Net prices only (no discount column)' }).check();
  await d.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(d.getByTestId('document-preview')).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({
    sourceResourceId: 'qt-1',
    templateId: 'tpl-brand',
    isDraftPreview: true,
    showNetPricesOnly: true,
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);
  const before = generated(state).length;
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    d.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  expect((await saved(pdf)).subarray(0, 4).toString()).toBe('%PDF');
  expect(generated(state)).toHaveLength(before + 1);
  expect(generated(state).at(-1)).toMatchObject({ templateId: 'tpl-brand', isDraftPreview: false });
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A completed job also offers the completion certificate (same dialog); an invoice the tax invoice.
  await page.goto('/ops/jobs/job-1');
  await page.getByRole('button', { name: 'More print options' }).click();
  await page.getByRole('menuitem', { name: 'Print completion certificate' }).click();
  await expect(printDialog(page)).toContainText('Job completion certificate');
  expect(await printFromDialog(page, state)).toMatchObject({
    documentTypeCode: 'JOB_COMPLETION_CERTIFICATE',
    sourceResourceId: 'job-1',
  });
  await page.goto('/finance/docs/sales-invoices/si-1');
  await page.getByRole('button', { name: 'More print options' }).click();
  await expect(page.getByRole('menuitem', { name: 'Print tax invoice' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Print this page' })).toBeVisible();
});

test('print: preview-only users get the dialog with Preview only and a note', async ({ page }) => {
  const state = await start(page, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: [...VIEW, 'documents.preview', 'documents.type.view'],
  });
  await page.goto('/crm/quotations/qt-1');
  await systemPrint(page);
  const d = printDialog(page);
  await expect(d.getByText(/You can preview this document/)).toBeVisible();
  // Without the layouts permission the company default layout is used.
  await expect(d.getByRole('combobox', { name: 'Layout' }).locator('option:checked')).toHaveText(
    'Company default layout',
  );
  await expect(d.getByRole('button', { name: 'Print', exact: true })).toHaveCount(0);
  await expect(d.getByRole('button', { name: 'Download PDF' })).toHaveCount(0);
  await d.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(d.getByTestId('document-preview')).toBeVisible();
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-1$/);
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await d.getByRole('button', { name: 'Close', exact: true }).click();
  await page.goto('/crm/quotations/qt-1');
  await systemPrint(page);
  await expect(printDialog(page).getByRole('button', { name: 'Preview', exact: true })).toBeVisible();
  expect(generated(state)).toEqual([]);
});

test('print: an enquiry prints on the same page with a clean print layout', async ({ page }) => {
  await start(page, printer);
  await page.goto('/crm/enquiries/enq-1');
  await expect(page.getByRole('heading', { level: 1, name: /ENQ-261209-0001/ })).toBeVisible();
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as { printed: number }).printed))
    .toBe(1);
  await expect(page).toHaveURL(/\/crm\/enquiries\/enq-1$/);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('heading', { level: 1, name: /ENQ-261209-0001/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'More actions' })).toBeHidden();
  await expect(page.locator('[data-print-only]')).toBeVisible();
  await expect(page.locator('[data-print-only]')).toContainText('Printed');
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('[data-print-only]')).toBeHidden();
  await expect((await axe(page).analyze()).violations).toEqual([]);
});

test('print: Export downloads what each detail page shows as CSV, Excel and PDF', async ({ page }) => {
  await start(page, printer);
  const pages: [string, RegExp, string][] = [
    ['/crm/quotations/qt-1', /^QT-261209-143005-20261210\./, 'Acme Trading'],
    ['/crm/sales-orders/so-1', /^SO-261209-143005-20261210\./, 'Acme Trading'],
    ['/crm/enquiries/enq-1', /^ENQ-261209-0001-20261210\./, 'Cold storage'],
    ['/ops/jobs/job-1', /^JOB-261209-143005-20261210\./, 'JOB-261209-143005'],
    ['/ops/purchase-orders/po-7', /^PO-0007-20261210\./, 'PO-0007'],
    ['/finance/docs/sales-invoices/si-1', /^SI-261209-0001-20261210\./, 'SI-261209-0001'],
  ];
  for (const [path, name, text] of pages) {
    await page.goto(path);
    await page.getByRole('button', { name: 'More actions' }).click();
    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Export as CSV' }).click(),
    ]);
    expect(csv.suggestedFilename()).toMatch(new RegExp(`${name.source}csv$`));
    const body = (await saved(csv)).toString('utf8');
    expect(body.charCodeAt(0)).toBe(0xfeff);
    expect(body).toContain(text);
    await page.getByRole('button', { name: 'More actions' }).click();
    const [xlsx] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Export as Excel (.xlsx)' }).click(),
    ]);
    expect(xlsx.suggestedFilename()).toMatch(new RegExp(`${name.source}xlsx$`));
    expect((await saved(xlsx)).subarray(0, 2).toString()).toBe('PK');
  }
  // Quotation lines are exported with the formula guard.
  await page.goto('/crm/quotations/qt-1');
  await page.getByRole('button', { name: 'More actions' }).click();
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export as CSV' }).click(),
  ]);
  expect((await saved(csv)).toString('utf8')).toContain("'=Pallet storage");
  // PDF: the server rendering for records with a document type, the print dialog otherwise.
  await page.getByRole('button', { name: 'More actions' }).click();
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export as PDF', exact: true }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe('QT-261209-143005-20261210.pdf');
  expect((await saved(pdf)).subarray(0, 4).toString()).toBe('%PDF');
  await page.goto('/crm/enquiries/enq-1');
  await page.getByRole('button', { name: 'More actions' }).click();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('menuitem', { name: 'Export as PDF (via print)' }).click();
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as { printed: number }).printed))
    .toBe(1);
  // Lists export the rows shown.
  await page.goto('/crm/quotations');
  await page.getByRole('button', { name: 'More actions' }).click();
  const [list] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export list (CSV)' }).click(),
  ]);
  expect(list.suggestedFilename()).toBe('Quotations-20261210.csv');
  const rows = (await saved(list)).toString('utf8').slice(1).split('\r\n');
  expect(rows[0]).toBe('Date,Quotation,Reference,Customer,Status,Valid until,Amount (before VAT)');
  expect(rows[1]).toContain('QT-261209-143005');
});

test('print: without document permissions only the page print and export remain', async ({ page }) => {
  const state = await start(page, viewer);
  for (const path of ['/ops/jobs', '/finance/docs/sales-invoices']) {
    await page.goto(path);
    await page.getByRole('button', { name: 'More actions' }).click();
    await expect(page.getByRole('menuitem', { name: 'Export list (CSV)' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^Print / })).toHaveCount(0);
  }
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-261209-143005' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'More print options' })).toHaveCount(0);
  await page.getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Export as PDF (via print)' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Print this page' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // The company-design printout needs no document permission: it prints what the page already shows.
  const [tab] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Print / PDF', exact: true }).click(),
  ]);
  await expect(tab.getByRole('heading', { level: 1 })).toHaveText(/QUOTATION|STORAGE PROPOSAL/);
  await tab.close();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.documents!.calls.filter((c) => !c.includes('/api/v1/'))).toEqual([]);
});
