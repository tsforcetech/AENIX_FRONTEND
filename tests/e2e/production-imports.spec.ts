import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';

/** FE-INT-07-D: shared import centre (OperationalImportEndpoints) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const I = (s: string) => `operations.imports.${s}`;
const M = (s: string) => `master.import_mappings.${s}`;
const LOOKUPS = ['master.customer.view', 'master.warehouse.view', 'master.reference.view'];
const importer = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...['view', 'stage', 'validate', 'resolve', 'confirm', 'cancel', 'evidence_download', 'error_export'].map(
      I,
    ),
    ...['view', 'manage', 'activate'].map(M),
    'operations.warehouse.grn_manage',
    'operations.warehouse.pod_manage',
    ...LOOKUPS,
  ],
};
const viewer = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [I('view'), ...LOOKUPS],
};
const outsider = { userCategory: 'Internal' as const, mfa: 'none' as const, permissions: LOOKUPS };

const batch = (over: Record<string, unknown>) => ({
  customerId: 'cust-1',
  warehouseId: 'wh-1',
  vendorId: null,
  sourceDocumentRef: null,
  mappingProfileVersion: null,
  validationStatus: 'Validated',
  confirmationStatus: 'Pending',
  totalRows: 1,
  validRows: 1,
  errorRows: 0,
  acceptedRows: 0,
  rejectedRows: 0,
  validationRevision: 1,
  validationFingerprint: 'fp-seed',
  concurrencyStamp: 'st-seed',
  createdAtUtc: '2026-12-09T10:00:00Z',
  confirmedAtUtc: null,
  cancelledAtUtc: null,
  cancelReason: null,
  ...over,
});
const row = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  rowNumber: 2,
  rawValuesJson: '{"Values":{"SKU":"SKU-100","Qty":"4"},"Meta":{}}',
  normalizedSku: 'SKU-100',
  quantity: 4,
  sourceUomCode: 'CTN',
  isValid: true,
  isNewSku: false,
  structuredErrorsJson: null,
  sourceMatchStatus: 'NotApplicable',
  acceptedStatus: 'Pending',
  ...over,
});

function seed(state: MockState) {
  state.masters.warehouses = [
    { id: 'wh-1', code: 'JAFZA', name: 'Jebel Ali DC', status: 'Active', concurrencyStamp: 'w' },
  ];
  state.masters.uoms = [
    { id: 'u-1', code: 'CTN', name: 'Carton', isActive: true },
    { id: 'u-2', code: 'PCS', name: 'Pieces', isActive: true },
  ];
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
  state.imports = {
    seq: 100,
    batches: [
      batch({
        id: 'pod-1',
        documentType: 'POD',
        sourceFileName: 'pod-acme.csv',
        validationStatus: 'ResolutionRequired',
        validRows: 0,
        errorRows: 1,
        ambiguousRows: 1,
      }),
      batch({ id: 'cpl-1', documentType: 'CustomerPriceList', sourceFileName: 'prices.csv' }),
    ],
    rows: {
      'pod-1': [
        row('pod-1-r1', {
          isValid: false,
          sourceMatchStatus: 'Ambiguous',
          structuredErrorsJson:
            '[{"Code":"AmbiguousSourceLine","Severity":"Error","Message":"Several dispatch lines match this item.","Field":"ExternalLineRef"}]',
        }),
      ],
      'cpl-1': [row('cpl-1-r1')],
    },
    mappings: [],
    versions: [],
    candidates: {
      'pod-1-r1': [
        {
          id: 'dl-1',
          lineNumber: 1,
          batchLot: 'B1',
          serialNumber: null,
          remainingDeliverableBaseQuantity: 2,
        },
        {
          id: 'dl-2',
          lineNumber: 2,
          batchLot: 'B2',
          serialNumber: null,
          remainingDeliverableBaseQuantity: 10,
        },
      ],
    },
  };
}

const posts = (s: MockState, part: string) => s.posts.filter((p) => p.url.includes(part));
const noFinance = (s: MockState) =>
  expect(s.posts.filter((p) => /\/post\b|\/reverse\b|ledger|journal/.test(p.url))).toEqual([]);

test('import wizard: upload, match columns, fix a row inline, export errors, check again and confirm', async ({
  page,
}) => {
  const state = await mockApi(page, importer);
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  // Data imports are reached from Settings (UX-002-A).
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Data imports' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Data imports' })).toBeVisible();
  await expect(page.getByText('pod-acme.csv')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('link', { name: 'New import' }).click();
  await expect(page.getByRole('list', { name: 'Import steps' })).toBeVisible();
  await page.getByRole('radio', { name: /Goods receipt \(GRN\)/ }).click();
  await pick(page.getByRole('combobox', { name: 'Customer (stock owner)' }), 'cust-1');
  await pick(page.getByRole('combobox', { name: 'Warehouse' }), 'wh-1');
  await page.getByLabel('Spreadsheet').setInputFiles({
    name: 'acme-grn.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Item Code,Qty,Unit,Colour\nSKU-100,5,CTN,Red\nSKU-200,0,BOX,Blue\n'),
  });
  await expect(page.getByText(/Found 4 columns and 2 rows/)).toBeVisible();
  await expect(page.getByRole('cell', { name: 'SKU-200' })).toBeVisible();
  expect(posts(state, '/imports/inspect')[0]!.body).toMatchObject({
    sourceFileName: 'acme-grn.csv',
    fileFormat: 'CSV',
    base64FileContent: null,
  });
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Next: match columns' }).click();

  // Auto-matched from the server's own aliases; Colour is not imported.
  await expect(page.getByRole('combobox', { name: 'Import Item Code as' })).toHaveValue('SKU');
  await expect(page.getByRole('combobox', { name: 'Import Qty as' })).toHaveValue('Quantity');
  await expect(page.getByRole('combobox', { name: 'Import Colour as' })).toHaveValue('');
  await page.getByRole('combobox', { name: 'Import Unit as' }).selectOption('');
  await expect(page.getByText('Match a column to Unit before you continue.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload and check rows' })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Import Unit as' }).selectOption('UOM');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Upload and check rows' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'acme-grn.csv' })).toBeVisible();
  expect(posts(state, '/imports/batches')[0]!.body).toMatchObject({
    documentType: 'GRN',
    customerId: 'cust-1',
    warehouseId: 'wh-1',
    fileFormat: 'CSV',
    headerRowIndex: 1,
    firstDataRowIndex: 2,
  });
  expect(posts(state, '/validate')[0]!.body).toMatchObject({
    columnMappings: { SKU: 'Item Code', Quantity: 'Qty', UOM: 'Unit' },
  });
  const r3 = page.locator('tr[data-row="3"]');
  await expect(r3.getByText('Quantity must be greater than zero.')).toBeVisible();
  await expect(r3.getByText("Unit 'BOX' is not known.")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm import' })).toBeDisabled();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Errors as CSV' }).click(),
  ]);
  expect(dl.suggestedFilename()).toBe('import-errors.csv');

  await page.getByRole('button', { name: 'Fix row 3' }).click();
  const fix = page.getByRole('dialog', { name: 'Fix row 3' });
  await fix.getByRole('textbox', { name: 'Quantity', exact: true }).fill('4');
  await pick(fix.getByRole('combobox', { name: 'Unit', exact: true }), 'CTN');
  await fix.getByRole('button', { name: 'Save correction' }).click();
  await expect(fix.getByText('Say why the row is being corrected.')).toBeVisible();
  await fix.getByRole('textbox', { name: 'Reason for the correction' }).fill('Customer confirmed by phone');
  await fix.getByRole('button', { name: 'Save correction' }).click();
  await expect(page.getByText('Rows were changed — check again before confirming')).toBeVisible();
  expect(posts(state, '/correct')[0]!.body).toMatchObject({
    quantity: 4,
    sourceUomCode: 'CTN',
    normalizedSku: null,
    reason: 'Customer confirmed by phone',
  });

  await page.getByRole('button', { name: 'Check again' }).first().click();
  await expect(page.getByText('All 2 rows are ready.')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm import' }).click();
  const cd = page.getByRole('dialog', { name: 'Confirm import: Goods receipt (GRN)' });
  await expect(cd.getByText('No accounting entries are made by this import.')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await cd.getByRole('textbox', { name: 'Vendor GRN reference (optional)' }).fill('V-GRN-9');
  await cd.getByRole('button', { name: 'Import 2 rows' }).click();
  await expect(page.getByText('2 rows imported as GRN-000077.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the Goods receipt (GRN)' })).toHaveAttribute(
    'href',
    /\/ops\/warehouse\/grns\/grn-77$/,
  );
  const confirm = posts(state, '/confirm')[0]!.body as Record<string, unknown>;
  expect(confirm).toMatchObject({
    partialAcceptance: false,
    vendorGrnReference: 'V-GRN-9',
    submitImmediately: false,
  });
  expect(String(confirm.expectedValidationFingerprint)).toMatch(/^fp-/);
  expect(String(confirm.idempotencyKey).length).toBeGreaterThan(8);
  noFinance(state);
});

test('import batch: match a proof of delivery row to a dispatch line', async ({ page }) => {
  const state = await mockApi(page, importer);
  seed(state);
  await signInReal(page);
  await page.goto('/imports/batches/pod-1');
  await expect(page.getByText('Several dispatch lines match this item.')).toBeVisible();
  await page.getByRole('button', { name: 'Match line for row 2' }).click();
  const d = page.getByRole('dialog', { name: 'Match row 2 to the dispatch' });
  await expect(d.getByRole('cell', { name: 'Line 2', exact: true })).toBeVisible();
  await d.getByRole('button', { name: 'Save match' }).click();
  await expect(d.getByText('Choose the dispatch line.')).toBeVisible();
  await d.getByRole('radio', { name: 'Split across lines' }).check();
  await d.getByRole('textbox', { name: 'Quantity from line 1' }).fill('1');
  await d.getByRole('button', { name: 'Save match' }).click();
  await expect(d.getByText('The split must add up to 4 (now 1).')).toBeVisible();
  await d.getByRole('radio', { name: 'One line' }).check();
  await d.getByRole('radio', { name: 'Use line 2' }).check();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await d.getByRole('button', { name: 'Save match' }).click();
  await expect(page.getByText('Row 2 matched to the dispatch')).toBeVisible();
  expect(posts(state, '/resolve-source')[0]!.body).toMatchObject({
    concurrencyStamp: 'st-seed',
    selectedSourceLineId: 'dl-2',
    allocations: null,
  });
});

test('import batch: unreviewed import type cannot be confirmed; original file download; cancel with reason', async ({
  page,
}) => {
  const state = await mockApi(page, importer);
  seed(state);
  await signInReal(page);
  await page.goto('/imports/batches/cpl-1');
  await expect(page.getByText('This kind of import cannot be confirmed here')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm import' })).toHaveCount(0);
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download the original file' }).click(),
  ]);
  expect(dl.suggestedFilename()).toBe('prices.csv');
  await page.getByRole('button', { name: 'Cancel import' }).click();
  const d = page.getByRole('dialog', { name: 'Cancel this import?' });
  await d.getByRole('button', { name: 'Cancel import' }).click();
  await expect(d.getByText('Give a reason for cancelling.')).toBeVisible();
  await d.getByRole('textbox', { name: 'Reason' }).fill('Wrong customer file');
  await d.getByRole('button', { name: 'Cancel import' }).click();
  await expect(page.getByText('This import was cancelled')).toBeVisible();
  expect(posts(state, '/cancel')[0]!.url).toContain('concurrencyStamp=st-seed&reason=Wrong+customer+file');
  expect(posts(state, '/confirm')).toEqual([]);
});

test('mapping profiles: build from column names, check, activate, new draft, deactivate', async ({
  page,
}) => {
  const state = await mockApi(page, importer);
  seed(state);
  await signInReal(page);
  await page.goto('/imports');
  await page.getByRole('link', { name: 'Mapping profiles', exact: true }).click();
  await expect(page.getByText('No mapping profiles yet')).toBeVisible();
  await page.getByRole('link', { name: 'New mapping profile' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Acme GRN layout');
  await page.getByRole('combobox', { name: 'Used for', exact: true }).selectOption('GRN');
  for (const h of ['Item', 'Qty', 'Unit']) {
    await page.getByRole('textbox', { name: 'Add a column by its heading' }).fill(h);
    await page.getByRole('button', { name: 'Add column' }).click();
  }
  await page.getByRole('combobox', { name: 'Import Item as' }).selectOption('SKU');
  await page.getByRole('combobox', { name: 'Import Qty as' }).selectOption('Quantity');
  await page.getByRole('combobox', { name: 'Clean-up for Qty' }).selectOption('ParseDecimal');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Save as draft' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Acme GRN layout' })).toBeVisible();
  const created = posts(state, '/imports/mappings')[0]!.body as Record<string, unknown>;
  expect(created).toMatchObject({
    name: 'Acme GRN layout',
    documentType: 'GRN',
    activateImmediately: false,
    columnMappings: [
      { targetField: 'SKU', sourceHeader: 'Item', transformation: null, required: true },
      { targetField: 'Quantity', sourceHeader: 'Qty', transformation: 'ParseDecimal', required: true },
    ],
  });
  expect(String(created.code)).toMatch(/^ACME-GRN-LAYOUT-/);
  await page.getByRole('button', { name: 'Check mapping' }).click();
  await expect(page.getByText("Required field 'UOM' for 'GRN' is not mapped.")).toBeVisible();
  // Unmatched columns are not stored, so add the heading again on the draft.
  await page.getByRole('textbox', { name: 'Add a column by its heading' }).fill('Unit');
  await page.getByRole('button', { name: 'Add column' }).click();
  await page.getByRole('combobox', { name: 'Import Unit as' }).selectOption('UOM');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved')).toBeVisible();
  await page.getByRole('button', { name: 'Check mapping' }).click();
  await expect(page.getByText('This mapping is ready to use')).toBeVisible();
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
  const ad = page.getByRole('dialog', { name: 'Use version 1 from now on?' });
  await ad.getByRole('button', { name: 'Activate', exact: true }).click();
  await expect(page.getByText('Version 1 is now in use')).toBeVisible();
  expect(posts(state, '/activate')[0]!.url).toMatch(
    /\/versions\/ver-\d+\/activate\?concurrencyStamp=st-\d+$/,
  );
  await expect(page.getByRole('combobox', { name: 'Import Item as' })).toBeDisabled();

  await page.getByRole('button', { name: 'New draft from this version' }).click();
  await expect(page.getByRole('button', { name: 'Version 2 · Draft' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('combobox', { name: 'Import Item as' })).toBeEnabled();
  await page.getByRole('button', { name: 'Deactivate profile' }).click();
  const dd = page.getByRole('dialog', { name: 'Deactivate “Acme GRN layout”?' });
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dd.getByRole('button', { name: 'Deactivate', exact: true }).click();
  await expect(page.getByText('Profile deactivated')).toBeVisible();
  expect(posts(state, '/deactivate')).toHaveLength(1);
});

test('imports permissions: view-only sees history without actions; no permission sees no menu', async ({
  page,
}) => {
  const state = await mockApi(page, viewer);
  seed(state);
  await signInReal(page);
  await page.goto('/imports');
  await expect(page.getByText('prices.csv')).toBeVisible();
  await expect(page.getByRole('link', { name: 'New import' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Mapping profiles', exact: true })).toHaveCount(0);
  await page.getByText('prices.csv').click();
  await expect(page.getByRole('heading', { level: 1, name: 'prices.csv' })).toBeVisible();
  for (const name of ['Confirm import', 'Cancel import', 'Check again', 'Download the original file'])
    await expect(page.getByRole('button', { name })).toHaveCount(0);
  await page.goto('/imports/new');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  await page.goto('/imports/mappings');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  expect(state.posts.filter((p) => p.url.startsWith('/api/v1/imports'))).toEqual([]);
});

test('imports permissions: a user without import rights has no menu entry and is denied', async ({
  page,
}) => {
  const state = await mockApi(page, outsider);
  seed(state);
  await signInReal(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Data imports' })).toHaveCount(0);
  await page.goto('/imports');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});
