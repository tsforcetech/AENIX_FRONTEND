import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';
import { seedTemplates } from './proposal-seed';

/** QUOTE-FAST: a storage proposal in seconds — templates, proposal sections and the one price box. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const perms = (manual: boolean) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'quotation.view',
      'quotation.manage',
      'quotation.submit',
      ...(manual ? ['quotation.manual_price'] : []),
    ].map(C),
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
    'master.warehouse.view',
    'commercial.config.view',
    'document.config.view',
  ],
});

function seed(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'C001',
      name: 'Sample Foods',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
  state.masters.services = [
    {
      id: 'svc-cs',
      code: 'CHL',
      name: 'Chiller storage',
      status: 'Active',
      uomCode: 'PLT',
      concurrencyStamp: 's',
    },
    {
      id: 'svc-in',
      code: 'HIN',
      name: 'Inbound handling',
      status: 'Active',
      uomCode: 'PLT',
      concurrencyStamp: 's',
    },
    {
      id: 'svc-out',
      code: 'HOUT',
      name: 'Outbound handling',
      status: 'Active',
      uomCode: 'PLT',
      concurrencyStamp: 's',
    },
    {
      id: 'svc-dep',
      code: 'DEP',
      name: 'Security deposit',
      status: 'Active',
      uomCode: 'UNIT',
      concurrencyStamp: 's',
    },
  ];
  state.masters.uoms = [
    { id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true },
    { id: 'u-2', code: 'UNIT', name: 'Unit', isActive: true },
  ];
  state.masters.warehouses = [{ id: 'wh-1', code: 'WH1', name: 'Main warehouse', status: 'Active' }];
  state.masters['document-types'] = [
    { id: 'dt-tl', code: 'TL', name: 'Trade licence', isActive: true },
    { id: 'dt-vat', code: 'VAT', name: 'VAT certificate', isActive: true },
  ];
  seedTemplates(state, [
    {
      id: 'pdr-1',
      partyType: 'Customer',
      partyCategoryCode: null,
      documentTypeId: 'dt-tl',
      isRequired: true,
      applicableStage: 'Quotation',
      isActive: true,
    },
  ]);
}

async function start(page: Page, manual = true, more?: (state: MockState) => Promise<void>) {
  const state = await mockApi(page, perms(manual));
  await page.clock.setFixedTime(new Date(2026, 11, 17, 10, 0, 0));
  seed(state);
  await more?.(state);
  await signInReal(page);
  await page.goto('/crm/quotations/new');
  const form = page.getByRole('form', { name: 'New quotation' });
  await expect(form).toBeVisible();
  await pick(form.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await form.getByRole('button', { name: 'Valid for 15 days' }).click();
  return { state, form };
}

const created = (state: MockState) =>
  state.posts.find((x) => x.url === '/api/v1/commercial/quotations')!.body as Record<string, unknown>;

test('quote fast: a server template fills the proposal and the lines; saved structured; reopens as sections', async ({
  page,
}) => {
  const { state, form } = await start(page);
  await expect(form.getByRole('combobox', { name: 'Service line 1' })).toBeEnabled();
  // BE-142: the company's active server templates are offered; retired ones are not.
  await expect(form.getByRole('button', { name: 'Retired template' })).toHaveCount(0);
  await form.getByRole('button', { name: 'Chiller storage' }).click();
  await expect(form.getByRole('button', { name: 'Chiller storage' })).toHaveAttribute('aria-pressed', 'true');

  // Lines: the template's services; a service not in the list is reported, never invented.
  await expect(form.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Chiller storage');
  await expect(form.getByRole('textbox', { name: 'Description line 4' })).toHaveValue('Security deposit');
  await expect(form.getByRole('combobox', { name: 'Service line 5' })).toHaveCount(0);
  await expect(form.getByText('Not added: Wrapping charges.')).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Price line 1', exact: true })).toHaveValue('12.5');

  // Sections collapse to one-line summaries filled from the template.
  const sub = (name: string) => form.getByRole('button', { name: new RegExp(`^${name}`) });
  await expect(sub('Requirements')).toHaveAttribute('aria-expanded', 'true');
  await expect(sub('Commercial conditions')).toContainText('minimum AED 1,500 per month');
  await expect(sub('General terms')).toContainText('4 clauses · valid until 1 Jan 2027');
  await form.getByRole('textbox', { name: 'Cargo type' }).fill('Fresh produce');
  await expect(sub('Requirements')).toContainText(
    'Chiller +7 °C · Fresh produce · TBD volume · starts immediately',
  );

  // Facility from the warehouse master, a custom inclusion, documents from the master, ordered clauses.
  await sub('Offered facility').click();
  await form.getByRole('combobox', { name: 'Warehouse' }).selectOption({ label: 'Main warehouse' });
  await sub('Scope of services').click();
  await form.getByRole('textbox', { name: 'Add item to included' }).fill('Temperature log on request');
  await form.getByRole('textbox', { name: 'Add item to included' }).press('Enter');
  await sub('Required documents').click();
  await form.getByRole('checkbox', { name: 'Trade licence' }).check();
  await form.getByRole('combobox', { name: 'Add another document type' }).selectOption({
    label: 'VAT certificate',
  });
  await sub('General terms').click();
  await form.getByRole('textbox', { name: 'Termination notice (days)' }).fill('30');
  await form.getByRole('button', { name: 'Move clause 2 down' }).click();
  await form.getByRole('button', { name: 'Remove clause 3' }).click();
  await form.getByRole('textbox', { name: 'Notes', exact: true }).fill('Rates agreed on the site visit.');
  // TEXT_LIMIT is gone: no character counter.
  await expect(form.getByText(/^Proposal text/)).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);

  // Ctrl+S works even with focus on an open section's toggle.
  await sub('General terms').focus();
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  const body = created(state);
  expect(body).toMatchObject({
    templateId: 'tpl-cs',
    remarks: null,
    warehouseId: 'wh-1',
    proposalDetails: {
      serviceStartNote: 'Immediate',
      cargoType: 'Fresh produce',
      estimatedVolumeUnit: 'TBD',
      storageType: 'Chiller +7 °C',
      offeredWarehouseId: 'wh-1',
      minimumBillingAmount: 1500,
      minimumBillingPeriod: 'month',
      invoiceCycle: 'Month end',
      additionalNotes: 'Rates agreed on the site visit.',
    },
  });
  const details = body.proposalDetails as Record<string, unknown>;
  expect(details.scopeInclusions).toEqual(expect.arrayContaining(['Temperature log on request']));
  expect(details.scopeExclusions).toEqual(expect.arrayContaining(['Customs clearance and duties']));
  expect(body.commercialTermClauses).toEqual([
    {
      commercialTermsId: null,
      title: 'Validity',
      formattedText: 'This quotation is valid until 1 Jan 2027.',
      displayOrder: 1,
    },
    {
      commercialTermsId: null,
      title: 'Insurance',
      formattedText: 'Goods are stored at the owner’s risk.',
      displayOrder: 2,
    },
    {
      commercialTermsId: null,
      title: '',
      formattedText: "Either party can terminate this contract by giving 30 days' written notice.",
      displayOrder: 3,
    },
  ]);
  expect(body.requiredDocuments).toMatchObject([
    { partyDocumentRequirementId: 'pdr-1', documentTypeId: 'dt-tl', documentName: 'Trade licence' },
    { partyDocumentRequirementId: null, documentTypeId: 'dt-vat', documentName: 'VAT certificate' },
  ]);
  expect(String(body.commercialTerms).split('\n')[0]).toBe(
    '1. Validity: This quotation is valid until 1 Jan 2027.',
  );
  expect(body.lines).toMatchObject([
    {
      serviceId: 'svc-cs',
      description: 'Chiller storage',
      remarks: 'Per pallet per day occupied',
      chargeKind: 'Recurring',
      rateDisplayText: 'per pallet / day',
    },
    { serviceId: 'svc-in', chargeKind: 'OneTime' },
    { serviceId: 'svc-out', chargeKind: 'OneTime' },
    { serviceId: 'svc-dep', unitOfMeasure: 'UNIT', chargeKind: 'RefundableDeposit' },
  ]);

  // The detail page shows the sections, not one block of text.
  const view = page.locator('[data-proposal-view]');
  await expect(view.getByRole('heading', { name: 'Requirements' })).toBeVisible();
  await expect(view).toContainText('Fresh produce');
  await expect(view.getByRole('heading', { name: 'Scope — excluded' })).toBeVisible();
  await expect(view.getByRole('listitem').filter({ hasText: 'Customs clearance and duties' })).toBeVisible();
  await expect(view.getByRole('heading', { name: 'Required documents' })).toBeVisible();
  await expect(view).toContainText('VAT certificate');
  await expect(view).toContainText('Insurance');
  expect((await axe(page).analyze()).violations).toEqual([]);

  // Copy to a new quotation: the sections round-trip into the editor.
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Copy to new quotation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New quotation' })).toBeVisible();
  await expect(sub('Requirements')).toContainText('Chiller +7 °C · Fresh produce');
  await expect(sub('Required documents')).toContainText('2 documents');
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue(
    'Rates agreed on the site visit.',
  );
  await sub('General terms').click();
  await expect(page.getByRole('textbox', { name: 'Termination notice (days)' })).toHaveValue('30');
});

test('quote fast: one price box — the agreed rate is fixed (BE-153), price later', async ({ page }) => {
  const { state, form } = await start(page);
  await pick(form.getByRole('combobox', { name: 'Service line 1' }), 'svc-cs');
  const price = form.getByRole('textbox', { name: 'Price line 1', exact: true });
  await expect(price).toHaveValue('12.5');
  // The server rejects a manual price over an agreed rate without an approved override: the box is read-only.
  await expect(price).toHaveAttribute('readonly', '');
  await expect(form.getByText('Agreed rate · Selling Negotiated')).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Reason for this price (line 1)' })).toHaveCount(0);

  // Line 2: price later, then undo, then later again.
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(form.getByRole('combobox', { name: 'Service line 2' }), 'svc-in');
  await expect(form.getByRole('textbox', { name: 'Price line 2', exact: true })).toHaveValue('12.5');
  await form.getByRole('button', { name: 'Price later line 2' }).click();
  await expect(form.getByRole('textbox', { name: 'Price line 2', exact: true })).toHaveValue('Later');
  await expect(form.getByRole('textbox', { name: 'Price line 2', exact: true })).toBeDisabled();
  await form.getByRole('button', { name: 'Price now line 2' }).click();
  await expect(form.getByRole('textbox', { name: 'Price line 2', exact: true })).toHaveValue('12.5');
  await form.getByRole('button', { name: 'Price later line 2' }).click();
  await expect(page.getByText('1 line is not priced yet.')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  expect(created(state).lines).toMatchObject([
    { serviceId: 'svc-cs', unitSellingPrice: 12.5, isUnpriced: false, manualPriceReason: null },
    { serviceId: 'svc-in', unitSellingPrice: 0, rateSourceType: 'UnpricedDraft', isUnpriced: true },
  ]);
});

test('quote fast: without the manual-price permission the agreed rate is read-only', async ({ page }) => {
  const { state, form } = await start(page, false);
  await pick(form.getByRole('combobox', { name: 'Service line 1' }), 'svc-cs');
  const price = form.getByRole('textbox', { name: 'Price line 1', exact: true });
  await expect(price).toHaveValue('12.5');
  await expect(price).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  expect(created(state).lines).toMatchObject([
    {
      unitSellingPrice: 12.5,
      rateSourceType: 'SellingNegotiated',
      rateLineId: 'rl-1',
      manualPriceReason: null,
    },
  ]);
});

test('quote fast: a long proposal saves in full — no 2,000-character limit', async ({ page }) => {
  const { state, form } = await start(page);
  await expect(form.getByRole('combobox', { name: 'Service line 1' })).toBeEnabled();
  await form.getByRole('button', { name: 'Dry storage (CBM)' }).click();
  await form.getByRole('textbox', { name: 'Notes', exact: true }).fill('x'.repeat(3000));
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  const details = created(state).proposalDetails as Record<string, unknown>;
  expect(String(details.additionalNotes)).toHaveLength(3000);
});

test('quote fast: customer, template, save — saving straight away waits for the agreed rates', async ({
  page,
}) => {
  const { state, form } = await start(page);
  await expect(form.getByRole('combobox', { name: 'Service line 1' })).toBeEnabled();
  await form.getByRole('button', { name: 'Dry storage (CBM)' }).click();
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  const body = created(state);
  expect(body.lines).toMatchObject([
    {
      serviceId: 'svc-cs',
      description: 'Chiller storage',
      unitOfMeasure: 'CBM',
      rateSourceType: 'SellingNegotiated',
      unitSellingPrice: 12.5,
    },
    { serviceId: 'svc-in', rateSourceType: 'SellingNegotiated' },
    { serviceId: 'svc-out', rateSourceType: 'SellingNegotiated' },
    { serviceId: 'svc-dep', rateSourceType: 'SellingNegotiated' },
  ]);
  expect(body).toMatchObject({ templateId: 'tpl-dry', proposalDetails: { storageCondition: 'Ambient' } });
  expect(String(body.commercialTerms)).toMatch(/^1\. Validity: This quotation is valid until 1 Jan 2027\./);
});

test('quote fast: with no agreed rate the service standard price fills the box at once and stays editable', async ({
  page,
}) => {
  const { state, form } = await start(page, true, async (st) => {
    st.masters.services.push({
      id: 'svc-std',
      code: 'LBL',
      name: 'Pallet labelling',
      status: 'Active',
      uomCode: 'PLT',
      standardSellingPrice: 4.5,
      currencyCode: null,
      concurrencyStamp: 's',
    });
    // This service has no agreed rate for the customer.
    await page.route('**/api/v1/commercial/quotations/select-rate', async (route) => {
      const b = route.request().postDataJSON() as { serviceId?: string };
      if (b.serviceId !== 'svc-std') return route.fallback();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ isMatch: false, unitRate: 0, candidates: [], errorMessage: 'No rate' }),
      });
    });
  });
  await pick(form.getByRole('combobox', { name: 'Service line 1' }), 'svc-std');
  const price = form.getByRole('textbox', { name: 'Price line 1', exact: true });
  await expect(price).toHaveValue('4.5');
  await expect(form.getByText('Standard price · from the service')).toBeVisible();
  await expect(price).toBeEditable();

  // Line 2: the same service — its standard price is typed over; the default reason is sent.
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(form.getByRole('combobox', { name: 'Service line 2' }), 'svc-std');
  const price2 = form.getByRole('textbox', { name: 'Price line 2', exact: true });
  await expect(price2).toHaveValue('4.5');
  await price2.fill('5');
  await expect(form.getByRole('textbox', { name: 'Reason for this price (line 2)' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  expect(created(state).lines).toMatchObject([
    {
      serviceId: 'svc-std',
      unitSellingPrice: 4.5,
      rateSourceType: 'StandardServicePrice',
      rateCardId: null,
      rateLineId: null,
      rateVersion: null,
      isUnpriced: false,
      manualPriceReason: null,
    },
    {
      serviceId: 'svc-std',
      unitSellingPrice: 5,
      rateSourceType: 'Manual',
      manualPriceReason: 'Edited from rate 4.50',
    },
  ]);
});

test('quote fast: with no agreed rate and no standard price the price is simply typed — no reason box', async ({
  page,
}) => {
  const { state, form } = await start(page, true, async (st) => {
    st.masters.services.push({
      id: 'svc-new',
      code: 'FUM',
      name: 'Fumigation',
      status: 'Active',
      uomCode: 'PLT',
      standardSellingPrice: null,
      currencyCode: null,
      concurrencyStamp: 's',
    });
    await page.route('**/api/v1/commercial/quotations/select-rate', async (route) => {
      const b = route.request().postDataJSON() as { serviceId?: string };
      if (b.serviceId !== 'svc-new') return route.fallback();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ isMatch: false, unitRate: 0, candidates: [], errorMessage: 'No rate' }),
      });
    });
  });
  await pick(form.getByRole('combobox', { name: 'Service line 1' }), 'svc-new');
  await expect(form.getByText('No agreed rate — type the price for this quotation.')).toBeVisible();
  const price = form.getByRole('textbox', { name: 'Price line 1', exact: true });
  await price.fill('35');
  await expect(form.getByText('Price entered for this quotation')).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Reason for this price (line 1)' })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  expect(created(state).lines).toMatchObject([
    {
      serviceId: 'svc-new',
      unitSellingPrice: 35,
      rateSourceType: 'Manual',
      manualPriceReason: 'Price entered by hand',
    },
  ]);
});
