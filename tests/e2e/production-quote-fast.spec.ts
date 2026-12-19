import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';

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

test('quote fast: "Chiller storage" fills the proposal and the lines; saved as text; reopens as sections', async ({
  page,
}) => {
  const { state, form } = await start(page);
  // Services load with the table; the template matches them by name.
  await expect(form.getByRole('combobox', { name: 'Service line 1' })).toBeEnabled();
  await form.getByRole('button', { name: 'Chiller storage' }).click();
  await expect(form.getByRole('button', { name: 'Chiller storage' })).toHaveAttribute('aria-pressed', 'true');

  // Lines: storage, inbound, outbound and deposit found; the rest are listed as missing.
  await expect(form.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Chiller food storage');
  await expect(form.getByRole('textbox', { name: 'Description line 4' })).toHaveValue(
    'Refundable security deposit',
  );
  await expect(form.getByRole('combobox', { name: 'Service line 5' })).toHaveCount(0);
  await expect(form.getByText(/^Not in your services: Wrapping charges, Sorting charges/)).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Price line 1', exact: true })).toHaveValue('12.5');
  await expect(form.getByText('Agreed rate · Selling Negotiated').first()).toBeVisible();

  // Sections collapse to one-line summaries; Requirements is open.
  const sub = (name: string) => form.getByRole('button', { name: new RegExp(`^${name}`) });
  await expect(sub('Requirements')).toHaveAttribute('aria-expanded', 'true');
  await expect(sub('Scope of services')).toHaveAttribute('aria-expanded', 'false');
  await expect(sub('Scope of services')).toContainText('6 included · 4 excluded');
  await expect(sub('Commercial conditions')).toContainText('minimum AED 1,500 per month');
  await expect(sub('General terms')).toContainText('11 clauses · valid until 1 Jan 2027');
  await form.getByRole('textbox', { name: 'Cargo type' }).fill('Fresh produce');
  await expect(sub('Requirements')).toContainText(
    'Chiller +7 °C · Fresh produce · TBD volume · starts immediately',
  );

  // Open the rest and adjust: a custom inclusion, a shorter notice, one clause fewer.
  await sub('Offered facility').click();
  await form.getByRole('combobox', { name: 'Location' }).fill('Main warehouse');
  await sub('Scope of services').click();
  await form.getByRole('textbox', { name: 'Add item to included' }).fill('Temperature log on request');
  await form.getByRole('textbox', { name: 'Add item to included' }).press('Enter');
  await sub('Commercial conditions').click();
  await sub('Required documents').click();
  await sub('General terms').click();
  await form.getByRole('textbox', { name: 'Termination notice (days)' }).fill('30');
  await form.getByRole('button', { name: 'Remove clause 11' }).click();
  await form.getByRole('button', { name: 'Move clause 2 down' }).click();
  await form.getByRole('textbox', { name: 'Notes' }).fill('Rates agreed on the site visit.');
  await expect(form.getByText(/^Proposal text [\d,]+ \/ 2,000$/)).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  // Ctrl+S works even with focus on an open section's toggle.
  await sub('General terms').focus();
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  const body = created(state);
  const remarks = String(body.remarks);
  expect(remarks).toContain(
    'REQUIREMENTS\n- Start date: Immediate\n- Cargo type: Fresh produce\n- Volume: TBD',
  );
  expect(remarks).toContain('FACILITY\n- Storage type: Chiller +7 °C\n- Location: Main warehouse');
  expect(remarks).toContain('- Temperature log on request');
  expect(remarks).toContain(
    'COMMERCIAL CONDITIONS\n- Minimum billing: AED 1,500 per month\n- Invoice cycle: Month end',
  );
  expect(remarks).toContain('REQUIRED DOCUMENTS\n- Trade licence and VAT certificate');
  expect(remarks.endsWith('NOTES\nRates agreed on the site visit.')).toBe(true);
  const terms = String(body.commercialTerms).split('\n');
  expect(terms[0]).toBe('1. Validity: This quotation is valid until 1 Jan 2027.');
  expect(terms[1]).toBe('2. We keep a single SKU and a single expiry on one pallet.');
  expect(terms[2]).toBe('3. All space is subject to availability.');
  expect(terms).toContain("4. Either party can terminate this contract by giving 30 days' written notice.");
  expect(terms).toHaveLength(10);
  expect(body.lines).toMatchObject([
    { serviceId: 'svc-cs', description: 'Chiller food storage', remarks: 'Per pallet per day occupied' },
    { serviceId: 'svc-in' },
    { serviceId: 'svc-out' },
    { serviceId: 'svc-dep', unitOfMeasure: 'UNIT' },
  ]);

  // The detail page shows the sections, not one block of text.
  const view = page.locator('[data-proposal-view]');
  await expect(view.getByRole('heading', { name: 'Requirements' })).toBeVisible();
  await expect(view).toContainText('Fresh produce');
  await expect(view.getByRole('heading', { name: 'Scope — excluded' })).toBeVisible();
  await expect(view.getByRole('listitem').filter({ hasText: 'Customs clearance and duties' })).toBeVisible();
  await expect(view).toContainText('Within 30 days of the invoice date');
  await expect(view).not.toContainText('REQUIREMENTS');
  expect((await axe(page).analyze()).violations).toEqual([]);

  // Copy to a new quotation: the sections round-trip into the editor.
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Copy to new quotation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New quotation' })).toBeVisible();
  await expect(sub('Requirements')).toContainText('Chiller +7 °C · Fresh produce');
  await expect(sub('Scope of services')).toContainText('7 included · 4 excluded');
  await expect(page.getByRole('textbox', { name: 'Notes' })).toHaveValue('Rates agreed on the site visit.');
  await sub('General terms').click();
  await expect(page.getByRole('textbox', { name: 'Termination notice (days)' })).toHaveValue('30');
});

test('quote fast: one price box — agreed rate, type over (reason optional), back to agreed, price later', async ({
  page,
}) => {
  const { state, form } = await start(page);
  await pick(form.getByRole('combobox', { name: 'Service line 1' }), 'svc-cs');
  const price = form.getByRole('textbox', { name: 'Price line 1', exact: true });
  await expect(price).toHaveValue('12.5');
  await expect(form.getByRole('textbox', { name: 'Reason for this price (line 1)' })).toHaveCount(0);

  // Typing a different price makes it manual: an optional reason box appears, showing the default reason.
  await price.fill('9.75');
  const reason = form.getByRole('textbox', { name: 'Reason for this price (line 1)' });
  await expect(reason).toBeVisible();
  await expect(reason).toHaveValue('');
  await expect(reason).toHaveAttribute('placeholder', 'Reason (optional): Edited from rate 12.50');

  // Typing the agreed rate back returns the line to the agreed rate.
  await price.fill('12.5');
  await expect(reason).toHaveCount(0);
  await price.fill('9.75');
  await form.getByRole('button', { name: 'Use agreed rate 12.50 line 1' }).click();
  await expect(price).toHaveValue('12.5');
  await price.fill('9.75');
  await reason.fill('Volume commitment');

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
    {
      serviceId: 'svc-cs',
      unitSellingPrice: 9.75,
      rateSourceType: 'Manual',
      rateCardId: null,
      isUnpriced: false,
      manualPriceReason: 'Volume commitment',
    },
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

test('quote fast: proposal text over 2,000 characters blocks saving and says what to shorten', async ({
  page,
}) => {
  const { state, form } = await start(page);
  await form.getByRole('button', { name: 'Ambient food storage' }).click();
  await form.getByRole('textbox', { name: 'Notes' }).fill('x'.repeat(1500));
  await expect(form.getByText(/^Proposal text 2,\d{3} \/ 2,000$/)).toBeVisible();
  await page.getByRole('button', { name: 'Save as draft' }).click();
  const summary = page.locator('[data-error-summary]');
  await expect(summary).toContainText(
    /The proposal text is 2,\d{3} characters; the limit is 2,000\. Shorten Notes/,
  );
  expect(state.posts.some((x) => x.url === '/api/v1/commercial/quotations')).toBe(false);
  await form.getByRole('textbox', { name: 'Notes' }).fill('Short note.');
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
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
      description: 'Dry storage',
      rateSourceType: 'SellingNegotiated',
      unitSellingPrice: 12.5,
    },
    { serviceId: 'svc-in', rateSourceType: 'SellingNegotiated' },
    { serviceId: 'svc-out', rateSourceType: 'SellingNegotiated' },
    { serviceId: 'svc-dep', rateSourceType: 'SellingNegotiated' },
  ]);
  expect(String(body.remarks)).toContain('SCOPE — INCLUDED\n- Receipt, put-away and rack/floor storage');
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

  // Line 2: overwrite the agreed rate straight away; the default reason is sent.
  await page.getByRole('button', { name: 'Add new row' }).click();
  await pick(form.getByRole('combobox', { name: 'Service line 2' }), 'svc-in');
  const price2 = form.getByRole('textbox', { name: 'Price line 2', exact: true });
  await expect(price2).toHaveValue('12.5');
  await price2.fill('11');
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
      serviceId: 'svc-in',
      unitSellingPrice: 11,
      rateSourceType: 'Manual',
      manualPriceReason: 'Edited from rate 12.50',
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
