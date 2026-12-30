import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';
import type { DocsMock } from './mock-documents';

/** FE-INT-07-B: documents library, print/generate, attachments, exports and document settings. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

const ALL = [
  'documents.history.view',
  'documents.download',
  'documents.generate',
  'documents.generation_jobs.create',
  'documents.preview',
  'documents.reprint',
  'documents.share',
  'documents.share.revoke',
  'documents.delivery.request',
  'documents.attachment.upload',
  'documents.attachment.view',
  'documents.attachment.revoke',
  'documents.export.xlsx',
  'documents.export.csv',
  'documents.type.view',
  'documents.type.manage',
  'documents.branding.view',
  'documents.branding.manage',
  'documents.template.view',
  'documents.template.create',
  'documents.template.edit',
  'documents.template.activate',
  'operations.job.view',
  'master.customer.view',
];
const staff = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions,
});

const JOB = '0b000000-0000-0000-0000-000000000001';
const CUST = '0c000000-0000-0000-0000-000000000001';
const artifact = (over: Record<string, unknown>) => ({
  id: 'art-a',
  documentTypeCode: 'JOB_CARD',
  sourceResourceType: 'Job',
  sourceResourceId: JOB,
  sourceDocumentNumber: 'JOB-0001',
  sourceVersion: 2,
  audience: 'Customer',
  templateId: null,
  templateVersionId: null,
  templateVersionNumber: 0,
  outputFormat: 'PDF',
  language: 'en',
  isDraft: false,
  isReprint: false,
  reprintOfArtifactId: null,
  status: 'Generated',
  fileName: 'JOB-0001.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  sha256Hash: '0123456789abcdef0123456789abcdef',
  storageProvider: 'Database',
  generatedByUserId: 'u',
  generatedAtUtc: '2026-12-09T08:00:00Z',
  createdAtUtc: '2026-12-09T08:00:00Z',
  ...over,
});

function seed(state: MockState): DocsMock {
  state.documents = {
    types: [
      {
        id: 'type-1',
        code: 'JOB_CARD',
        name: 'Job card',
        module: 'Operations',
        sourceResourceType: 'Job',
        allowedSourceStates: [],
        supportedAudiences: ['Internal', 'Customer'],
        requiredPermissionCode: 'operations.job.view',
        templateFamily: 'JOB',
        numberingDocumentType: null,
        supportedFormats: ['PDF'],
        retentionClass: 'Standard7Years',
        isShareableExternally: true,
        isActive: true,
        concurrencyStamp: 'ts-1',
      },
    ],
    branding: [
      {
        id: 'brand-1',
        code: 'MAIN',
        name: 'Main letterhead',
        logoFileName: 'logo.png',
        logoContentType: 'image/png',
        logoWidthPx: 200,
        logoHeightPx: 80,
        headerText: 'AENIX Logistics',
        footerText: null,
        arabicHeaderText: null,
        arabicFooterText: null,
        paymentInstructions: null,
        defaultTermsAndConditions: null,
        isDefault: true,
        isActive: true,
        concurrencyStamp: 'bs-1',
        updatedAtUtc: '2026-12-01T08:00:00Z',
      },
    ],
    templates: [],
    versions: [],
    artifacts: [
      artifact({}),
      artifact({
        id: 'art-b',
        audience: 'Internal',
        sourceVersion: 1,
        fileName: 'JOB-0001-int.pdf',
        generatedAtUtc: '2026-12-08T08:00:00Z',
      }),
      artifact({
        id: 'art-c',
        documentTypeCode: 'QUOTATION',
        sourceResourceType: 'Quotation',
        sourceResourceId: '0d000000-0000-0000-0000-000000000001',
        sourceDocumentNumber: 'QT-0009',
        fileName: 'QT-0009.pdf',
      }),
    ],
    exports: [
      {
        id: 'exp-0',
        exportType: 'SalesInvoices',
        outputFormat: 'XLSX',
        audience: 'Internal',
        partyType: null,
        partyId: null,
        rowCount: 12,
        totalAmount: null,
        status: 'Completed',
        artifactId: null,
        fileName: 'SalesInvoices.xlsx',
        sha256Hash: 'h',
        failureReason: null,
        requestedAtUtc: '2026-12-08T10:00:00Z',
        durationMs: 40,
      },
    ],
    attachments: [],
    jobs: [
      {
        id: JOB,
        jobNumber: 'JOB-0001',
        jobDate: '2026-12-01',
        customerName: 'Gulf Trading',
        operationalStatus: 'Confirmed',
      },
      {
        id: '0b000000-0000-0000-0000-000000000002',
        jobNumber: 'JOB-0002',
        jobDate: '2026-12-02',
        customerName: 'Desert Foods',
        operationalStatus: 'Draft',
      },
    ],
    customers: [{ id: CUST, code: 'C-001', name: 'Gulf Trading', city: 'Dubai' }],
    artifactQueries: [],
    calls: [],
  };
  return state.documents;
}

async function start(page: Page, permissions = ALL) {
  const state = await mockApi(page, staff(permissions));
  const docs = seed(state);
  await signInReal(page);
  await page.waitForURL('**/home');
  return { state, docs };
}

test('documents library: filter, open, download, reprint, share, stop sharing and email', async ({
  page,
}) => {
  const { state, docs } = await start(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Documents', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Documents' })).toBeVisible();
  const table = page.getByRole('table', { name: 'Generated documents' });
  await expect(table.getByText('QT-0009')).toBeVisible();
  await page.getByLabel('Record').selectOption('Job');
  await expect(table.getByText('QT-0009')).toHaveCount(0);
  expect(docs.artifactQueries.at(-1)).toContain('sourceResourceType=Job');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Download straight from the list: Blob with the server's file name.
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    table.getByRole('button', { name: 'Download JOB-0001.pdf' }).click(),
  ]);
  expect(dl.suggestedFilename()).toBe('JOB-0001.pdf');

  await table
    .getByRole('row', { name: /JOB-0001 Job card/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'JOB-0001' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'All copies of this record' }).getByRole('row')).toHaveCount(
    3,
  );
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Share the customer copy with a customer from the searchable list.
  await page.getByRole('button', { name: 'Share in portal' }).click();
  let d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Share' }).click();
  await expect(d.getByText('Choose the customer.')).toBeVisible();
  await d.getByRole('radio', { name: 'Gulf Trading' }).check();
  await d.getByLabel('Portal folder').fill('Job cards');
  await d.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByText('Shared with Gulf Trading')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/artifacts/art-a/share',
    body: { partyType: 'Customer', partyId: CUST, category: 'Job cards', title: null, expiresAtUtc: null },
  });

  // Stop sharing needs a reason.
  await page.getByRole('button', { name: 'Stop sharing' }).click();
  d = page.getByRole('dialog');
  await expect(d.getByRole('button', { name: 'Stop sharing' })).toBeDisabled();
  await d.getByLabel('Reason').fill('Sent to the wrong customer');
  await d.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(page.getByText('Sharing stopped')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/artifacts/art-a/revoke-share',
    body: { reason: 'Sent to the wrong customer' },
  });

  // Email: validate, confirm, send.
  await page.getByRole('button', { name: 'Send by email' }).click();
  d = page.getByRole('dialog');
  await d.getByLabel('Recipient email').fill('not-an-email');
  await d.getByRole('button', { name: 'Continue' }).click();
  await expect(d.getByText('Enter a valid email address.')).toBeVisible();
  await d.getByLabel('Recipient email').fill('ops@gulf.example');
  await d.getByRole('button', { name: 'Continue' }).click();
  await expect(d.getByRole('heading', { name: 'Send this email?' })).toBeVisible();
  await d.getByRole('button', { name: 'Send email' }).click();
  await expect(page.getByText('Email queued')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/artifacts/art-a/deliver',
    body: {
      intendedRecipientEmail: 'ops@gulf.example',
      intendedRecipientName: null,
      deliveryChannel: 'Email',
    },
  });

  // Reprint with a reason opens the new copy.
  await page.getByRole('button', { name: 'Reprint', exact: true }).click();
  d = page.getByRole('dialog');
  await d.getByLabel('Reason for reprinting').fill('Customer lost the original');
  await d.getByRole('button', { name: 'Reprint' }).click();
  await expect(page.getByText('Reprint ready')).toBeVisible();
  await expect(page.getByText('Job card · Customer copy · reprint')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Original copy' })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/artifacts/art-a/reprint',
    body: { reason: 'Customer lost the original' },
  });
});

test('internal copies are not offered for portal sharing', async ({ page }) => {
  await start(page);
  await page.goto('/documents/art-b');
  await expect(page.getByRole('heading', { level: 1, name: 'JOB-0001' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share in portal' })).toHaveCount(0);
  await expect(page.getByText('Internal copies cannot be shared')).toBeVisible();
});

test('print / generate: choose document and job, preview, generate and download', async ({ page }) => {
  const { state, docs } = await start(page);
  await page.goto('/documents');
  await page.getByRole('button', { name: 'Print / generate' }).first().click();
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Generate' }).click();
  await expect(d.getByText('Choose what to print.')).toBeVisible();
  await d.getByLabel('Document').selectOption('JOB_CARD');
  await d.getByLabel('Copy for').selectOption('Customer');
  await d.getByRole('searchbox', { name: 'Search jobs' }).fill('0002');
  await expect(d.getByRole('radio', { name: 'JOB-0001' })).toHaveCount(0);
  await d.getByRole('searchbox', { name: 'Search jobs' }).fill('');
  await d.getByRole('radio', { name: 'JOB-0001' }).check();
  expect(docs.calls.some((c) => c.includes('/api/v1/operations/jobs?search=0002'))).toBe(true);

  await d.getByRole('button', { name: 'Preview' }).click();
  await expect(d.getByTestId('document-preview')).toBeAttached();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/preview',
    body: { documentTypeCode: 'JOB_CARD', sourceResourceId: JOB, audience: 'Customer', isDraftPreview: true },
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await d.getByRole('button', { name: 'Generate' }).click();
  await expect(d.getByText('JOB-0001.pdf is ready')).toBeVisible();
  const gen = state.posts.at(-1)!;
  expect(gen).toMatchObject({
    url: '/api/v1/documents/generate',
    body: { documentTypeCode: 'JOB_CARD', sourceResourceId: JOB, outputFormat: 'PDF', isDraftPreview: false },
  });
  expect(String((gen.body as { idempotencyKey: string }).idempotencyKey)).toMatch(/.{8,}/);
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    d.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(dl.suggestedFilename()).toBe('JOB-0001.pdf');
  await d.getByRole('link', { name: 'Open details' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'JOB-0001' })).toBeVisible();
});

test('attachments: upload as Base64 JSON, refuse unsupported files, download and withdraw with a reason', async ({
  page,
}) => {
  const { state } = await start(page);
  await page.goto('/documents');
  await page.getByRole('tab', { name: 'Attachments' }).click();
  await page.getByRole('radio', { name: 'JOB-0001' }).check();
  await page.getByRole('button', { name: 'Attach a file' }).click();
  const d = page.getByRole('dialog');
  await d
    .locator('input[type="file"]')
    .setInputFiles({ name: 'tool.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') });
  await d.getByLabel('Kind of file').fill('Other');
  await d.getByRole('button', { name: 'Attach' }).click();
  await expect(d.getByText('Choose a PDF, PNG, JPG, CSV, XLSX or TXT file.')).toBeVisible();
  await d
    .locator('input[type="file"]')
    .setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await d.getByLabel('Kind of file').fill('Delivery note');
  await d.getByRole('button', { name: 'Attach' }).click();
  await expect(page.getByText('note.txt attached')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/attachments',
    body: {
      sourceResourceType: 'Job',
      sourceResourceId: JOB,
      documentCategory: 'Delivery note',
      fileName: 'note.txt',
      contentType: 'text/plain',
      base64Content: 'aGVsbG8=',
      allowedAudience: 'Internal',
    },
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download note.txt' }).click(),
  ]);
  expect(dl.suggestedFilename()).toBe('note.txt');
  await page.getByRole('button', { name: 'Withdraw note.txt' }).click();
  const w = page.getByRole('dialog');
  await w.getByLabel('Reason').fill('Wrong file');
  await w.getByRole('button', { name: 'Withdraw file' }).click();
  await expect(page.getByText('note.txt withdrawn')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/attachments/att-1/revoke',
    body: { reason: 'Wrong file' },
  });
  await expect(page.getByRole('button', { name: 'Download note.txt' })).toHaveCount(0);
});

test('exports: history and a stock statement that needs a customer', async ({ page }) => {
  const { state } = await start(page);
  await page.goto('/documents');
  await page.getByRole('tab', { name: 'Exports' }).click();
  const table = page.getByRole('table', { name: 'Export history' });
  await expect(table.getByText('Sales invoices')).toBeVisible();
  await page.getByRole('button', { name: 'New export' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('combobox', { name: 'Export' }).selectOption('StockStatement');
  await d.getByRole('button', { name: 'Download export' }).click();
  await expect(d.getByText('Choose the customer whose stock to export.')).toBeVisible();
  await d.getByRole('radio', { name: 'Gulf Trading' }).check();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    d.getByRole('button', { name: 'Download export' }).click(),
  ]);
  expect(dl.suggestedFilename()).toBe('StockStatement-20261210.xlsx');
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/exports',
    body: { exportType: 'StockStatement', outputFormat: 'XLSX', partyId: CUST, fromDate: null, toDate: null },
  });
  await expect(table.getByText('Stock statement')).toBeVisible();
});

test('document settings: types, letterhead with logo, layout create, edit draft, preview and activate', async ({
  page,
}) => {
  const { state, docs } = await start(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.locator('#main-content').getByRole('link', { name: 'Document settings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Document settings' })).toBeVisible();

  // Document type
  await page.getByRole('tab', { name: 'Document types' }).click();
  await page.getByRole('button', { name: 'New document type' }).click();
  let d = page.getByRole('dialog');
  await d.getByRole('combobox', { name: 'Document' }).selectOption('PURCHASE_ORDER');
  await d.getByLabel('Area').fill('Procurement');
  await d.getByLabel('Printed from (record)').fill('PurchaseOrder');
  await d.getByLabel('Permission needed to print').fill('operations.procurement.po_view');
  await d.getByLabel('Layout family').fill('PO');
  await d.getByRole('checkbox', { name: 'Vendor copy' }).check();
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Purchase order saved')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/types',
    body: { code: 'PURCHASE_ORDER', supportedAudiences: ['Internal', 'Vendor'], supportedFormats: ['PDF'] },
  });

  // Letterhead: new logo is sent as Base64 with its size.
  await page.getByRole('tab', { name: 'Letterhead & branding' }).click();
  await page.getByRole('row', { name: /Main letterhead/ }).click();
  d = page.getByRole('dialog');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGP4z8AARAAI/gH/xp559wAAAABJRU5ErkJggg==',
    'base64',
  );
  await d.getByLabel('Logo').setInputFiles({ name: 'new-logo.png', mimeType: 'image/png', buffer: png });
  await expect(d.getByText('Logo size 2 × 1 pixels')).toBeVisible();
  await d.getByLabel('Footer', { exact: true }).fill('Thank you for your business');
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Main letterhead saved')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/branding',
    body: {
      code: 'MAIN',
      logoFileName: 'new-logo.png',
      logoContentType: 'image/png',
      logoWidthPx: 2,
      logoHeightPx: 1,
      footerText: 'Thank you for your business',
    },
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // Layout
  await page.getByRole('tab', { name: 'Layouts' }).click();
  await expect(page.getByText('No layouts yet')).toBeVisible();
  await page.getByRole('button', { name: 'New layout' }).click();
  d = page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Code' }).fill('JOB-STD');
  await d.getByRole('textbox', { name: 'Name', exact: true }).fill('Standard job card');
  await d.getByRole('combobox', { name: 'Document' }).selectOption('JOB_CARD');
  await d.getByRole('checkbox', { name: 'Document number' }).check();
  await d.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Standard job card' })).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/templates',
    body: {
      code: 'JOB-STD',
      documentTypeCode: 'JOB_CARD',
      audience: 'Internal',
      permittedFields: ['DocumentNumber'],
    },
  });

  await page.getByRole('button', { name: 'Edit draft' }).click();
  d = page.getByRole('dialog');
  await d.getByLabel('Watermark').fill('DRAFT');
  await d.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/templates/tpl-1/versions/1',
    body: { concurrencyStamp: 'tpl-s1', watermarkText: 'DRAFT', permittedFields: ['DocumentNumber'] },
  });

  await page.getByRole('button', { name: 'Preview' }).click();
  d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Preview with sample data' }).click();
  await expect(d.getByTestId('document-preview')).toBeAttached();
  await d.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Make active' }).click();
  d = page.getByRole('dialog');
  await d.getByRole('checkbox').check();
  await d.getByRole('button', { name: 'Make active' }).click();
  await expect(page.getByText('Version 1 is now in use')).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/documents/templates/tpl-1/activate',
    body: { versionNumber: 1, concurrencyStamp: 'tpl-s2', setAsDefault: true },
  });
  await expect(page.getByRole('button', { name: 'Edit draft' })).toHaveCount(0);
  expect(docs.calls.some((c) => /\/post|\/reverse/.test(c))).toBe(false);
});

test('HTML previews are sandboxed and never run inside the app', async ({ page }) => {
  const { docs } = await start(page);
  docs.previewHtml = true;
  docs.templates.push({
    id: 'tpl-x',
    code: 'X',
    name: 'Html layout',
    documentTypeCode: 'JOB_CARD',
    audience: 'Internal',
    language: 'en',
    pageSize: 'A4',
    orientation: 'Portrait',
    activeVersionId: null,
    currentVersionNumber: 1,
    status: 'Draft',
    isDefault: false,
    concurrencyStamp: 's',
    createdAtUtc: '2026-12-09T08:00:00Z',
    updatedAtUtc: '2026-12-09T08:00:00Z',
  });
  await page.goto('/admin/documents/templates/tpl-x');
  await page.getByRole('button', { name: 'Preview' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Preview with sample data' }).click();
  const frame = d.getByTestId('document-preview');
  await expect(frame).toHaveAttribute('sandbox', '');
  await expect(
    page.frameLocator('[data-testid="document-preview"]').getByRole('heading', { name: 'Layout preview' }),
  ).toBeVisible();
  expect(await page.evaluate('globalThis.__pwned === undefined')).toBe(true);
  await expect(page.locator('main h1', { hasText: 'Layout preview' })).toHaveCount(0);
});

test('read-only users get no print, reprint, share or settings; settings without rights are denied', async ({
  page,
}) => {
  await start(page, ['documents.history.view', 'documents.download']);
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'Documents', exact: true }),
  ).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.locator('#main-content').getByRole('link', { name: 'Document settings' })).toHaveCount(0);
  await page.goto('/documents');
  await expect(page.getByRole('table', { name: 'Generated documents' }).getByText('QT-0009')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print / generate' })).toHaveCount(0);
  await page.goto('/documents/art-a');
  await expect(page.getByRole('heading', { level: 1, name: 'JOB-0001' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
  for (const name of ['Reprint', 'Share in portal', 'Stop sharing', 'Send by email'])
    await expect(page.getByRole('button', { name })).toHaveCount(0);
  await page.goto('/admin/documents');
  // R3-PERM: the route itself now refuses a user with none of the template/type/branding view codes.
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await page.goto('/documents');
  await page.getByRole('tab', { name: 'Attachments' }).click();
  await expect(page.getByText('You do not have permission to work with attached files')).toBeVisible();
});

test('a server refusal is shown in plain words, without its machine code', async ({ page }) => {
  const { docs } = await start(page);
  docs.templates.push({
    id: 'tpl-x',
    code: 'JOB-STD',
    name: 'Existing',
    documentTypeCode: 'JOB_CARD',
    audience: 'Internal',
    language: 'en',
    pageSize: 'A4',
    orientation: 'Portrait',
    activeVersionId: null,
    currentVersionNumber: 1,
    status: 'Draft',
    isDefault: false,
    concurrencyStamp: 's',
    createdAtUtc: '2026-12-09T08:00:00Z',
    updatedAtUtc: '2026-12-09T08:00:00Z',
  });
  await page.goto('/admin/documents');
  await page.getByRole('button', { name: 'New layout' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Code' }).fill('JOB-STD');
  await d.getByRole('textbox', { name: 'Name', exact: true }).fill('Another');
  await d.getByRole('combobox', { name: 'Document' }).selectOption('JOB_CARD');
  await d.getByRole('button', { name: 'Create draft' }).click();
  await expect(d.getByText("Template code 'JOB-STD' already exists.")).toBeVisible();
  await expect(d.getByText(/DuplicateTemplateCode/)).toHaveCount(0);
});
