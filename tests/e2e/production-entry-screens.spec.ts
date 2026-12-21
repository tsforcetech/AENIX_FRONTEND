import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';

/**
 * UX-008-B: entry screens in the standard document layout (numbered sections, sticky footer),
 * smart defaults from API data, and the customer picker with "+ Create new customer".
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const user = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'config.view',
      'enquiry.view',
      'enquiry.manage',
      'quotation.view',
      'quotation.manage',
      'quotation.submit',
      'contract.view',
      'contract.manage',
      'project.view',
      'project.manage',
    ].map(C),
    'master.customer.view',
    'master.customer.manage',
    'master.service.view',
    'master.reference.view',
    'master.company.view',
    'master.branch.view',
  ],
};

function seed(state: MockState) {
  state.company.currencyCode = 'USD';
  state.masters.currencies = [
    { id: 'cur-1', isoCode: 'AED', name: 'UAE Dirham', isActive: true },
    { id: 'cur-2', isoCode: 'USD', name: 'US Dollar', isActive: true },
  ];
  state.masters.branches = [
    { id: 'br-1', code: 'DXB', name: 'Dubai', status: 'Active', isActive: true, concurrencyStamp: 'b' },
  ];
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      name: 'Acme Trading',
      city: 'Dubai',
      countryCode: 'AE',
      paymentTermsDays: 45,
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [
        {
          id: 'ct-1',
          fullName: 'Rana Haddad',
          email: 'rana@acme.test',
          phone: '+971 4 000 0000',
          isPrimary: true,
          status: 'Active',
        },
      ],
      addresses: [
        {
          id: 'ad-1',
          addressType: 'Billing',
          addressLine1: 'Jebel Ali',
          city: 'Dubai',
          countryCode: 'AE',
          isDefault: true,
          status: 'Active',
        },
      ],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
}

async function start(page: Page) {
  const state = await mockApi(page, user);
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  await signInReal(page);
  return state;
}

test('enquiry: numbered sections, prospect switch, branch remembered, save', async ({ page }) => {
  const state = await start(page);
  await page.goto('/crm/enquiries/new');
  const form = page.getByRole('form', { name: 'New enquiry' });
  for (const h of ['Customer', 'Details', 'Services requested', 'Follow-up', 'More details'])
    await expect(form.getByRole('heading', { level: 2, name: new RegExp(`^\\d?\\s*${h}$`) })).toBeVisible();

  // "Existing customer" is chosen; the switch turns the customer picker into prospect fields.
  const who = form.getByRole('radiogroup', { name: 'Enquiry from' });
  await expect(who.getByRole('radio', { name: 'Existing customer' })).toBeChecked();
  await expect(form.getByRole('combobox', { name: /^Customer/ })).toBeVisible();
  await who.getByText('New prospect').click();
  await expect(who.getByRole('radio', { name: 'New prospect' })).toBeChecked();
  await expect(form.getByRole('combobox', { name: /^Customer/ })).toHaveCount(0);
  await form.getByRole('textbox', { name: 'Prospect name' }).fill('Nova Foods');
  await form.getByRole('textbox', { name: 'Company' }).fill('Nova Foods LLC');
  await form.getByRole('textbox', { name: 'Contact person' }).fill('Ali Noor');
  await form.getByRole('textbox', { name: 'Subject' }).fill('Cold storage for Ramadan');

  // Rarely used fields are collapsed under "More details".
  await expect(form.getByRole('combobox', { name: 'Branch' })).toHaveCount(0);
  await form.getByRole('button', { name: 'Show more details' }).click();
  await pick(form.getByRole('combobox', { name: 'Branch' }), 'br-1');
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Cold storage for Ramadan/ })).toBeVisible();
  expect(state.posts.at(-1)!).toMatchObject({
    url: '/api/v1/commercial/enquiries/enhanced',
    body: {
      customerId: null,
      isProspect: true,
      prospectName: 'Nova Foods',
      companyName: 'Nova Foods LLC',
      contactPerson: 'Ali Noor',
      branchId: 'br-1',
      requirements: null,
    },
  });

  // The next new enquiry starts with the branch this user chose last.
  await page.goto('/crm/enquiries/new');
  await page.getByRole('button', { name: 'Show more details' }).click();
  await expect(page.getByRole('combobox', { name: 'Branch' })).toHaveValue('DXB · Dubai');
});

test('enquiry: labels above on one grid, error summary on save, services grid keeps its columns and scrolls on a phone', async ({
  page,
}) => {
  await start(page);
  await page.goto('/crm/enquiries/new');
  const form = page.getByRole('form', { name: 'New enquiry' });
  // Labels above fields, "(optional)" instead of asterisks.
  await expect(form.locator('[data-field-name="subject"] [data-field-label]')).toHaveText('Subject');
  await expect(form.locator('[data-field-name="requiredByDate"] [data-field-label]')).toHaveText(
    'Needed by(optional)',
  );
  await expect(form.getByText('*', { exact: true })).toHaveCount(0);
  const label = (await form.locator('[data-field-name="subject"] label').boundingBox())!;
  const input = (await form.getByRole('textbox', { name: 'Subject' }).boundingBox())!;
  expect(label.y + label.height).toBeLessThanOrEqual(input.y + 1);

  // Save with nothing filled: the summary lists the problems and links to the fields.
  await page.getByRole('button', { name: 'Save enquiry' }).click();
  const summary = page.locator('[data-error-summary]');
  await expect(summary).toBeFocused();
  await expect(summary).toContainText('2 things need fixing');
  await summary.getByRole('link', { name: 'Enter a subject.' }).click();
  await expect(form.getByRole('textbox', { name: 'Subject' })).toBeFocused();
  await expect(form.getByRole('textbox', { name: 'Subject' })).toHaveAttribute('aria-invalid', 'true');

  // The Unit column is wide enough for its picker.
  const unit = (await form.getByRole('columnheader', { name: 'Unit' }).boundingBox())!;
  expect(unit.width).toBeGreaterThanOrEqual(140);

  // On a phone the grid scrolls sideways inside its card instead of squashing the columns.
  await page.setViewportSize({ width: 390, height: 844 });
  const grid = form.locator('[data-item-table] > [role=region]');
  const sizes = await grid.evaluate((el) => {
    const e = el as unknown as { scrollWidth: number; clientWidth: number };
    return { scroll: e.scrollWidth, client: e.clientWidth };
  });
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  expect(
    (await form.getByRole('columnheader', { name: 'Unit' }).boundingBox())!.width,
  ).toBeGreaterThanOrEqual(140);
  const overflow = await page.evaluate<number>('document.documentElement.scrollWidth - window.innerWidth');
  expect(overflow).toBeLessThanOrEqual(0);
});

test('quotation: choosing a customer fills payment terms and contact; currency is the company’s; validity chips', async ({
  page,
}) => {
  const state = await start(page);
  await page.goto('/crm/quotations/new');
  const form = page.getByRole('form', { name: 'New quotation' });
  // The document currency starts as the company currency; "Valid until" starts empty.
  await expect(form.getByRole('combobox', { name: /^Currency/ })).toHaveValue('USD · US Dollar');
  await expect(form.getByLabel(/^Valid until/)).toHaveValue('');
  await expect(form.getByRole('textbox', { name: /^Payment terms/ })).toHaveValue('30');

  // The picker shows code · name with one detail line.
  const customer = form.getByRole('combobox', { name: /^Customer/ });
  await customer.click();
  const option = page.getByRole('listbox').locator('[role="option"][data-value="cust-1"]');
  await expect(option).toContainText('ACME · Acme Trading');
  await expect(option).toContainText('Dubai, AE · 45 days credit');
  await option.click();
  await expect(form.getByRole('textbox', { name: /^Payment terms/ })).toHaveValue('45');
  await expect(form.getByRole('textbox', { name: 'Attention' })).toHaveValue('Rana Haddad');
  await expect(form.getByRole('textbox', { name: 'Email' })).toHaveValue('rana@acme.test');
  // The user can still override a default.
  await form.getByRole('textbox', { name: /^Payment terms/ }).fill('60');

  // Validity chips set "Valid until" from "Valid from".
  const chips = form.getByRole('group', { name: 'Quick validity' });
  await expect(chips.getByRole('button')).toHaveText(['7 days', '15 days', '30 days']);
  await chips.getByRole('button', { name: 'Valid for 15 days' }).click();
  await expect(form.getByLabel(/^Valid until/)).toHaveValue('2026-12-24');
  await expect(chips.getByRole('button', { name: 'Valid for 15 days' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await chips.getByRole('button', { name: 'Valid for 7 days' }).click();
  await expect(form.getByLabel(/^Valid until/)).toHaveValue('2026-12-16');

  await pick(form.getByRole('combobox', { name: 'Service line 1' }), 'svc-1');
  await pick(form.getByRole('combobox', { name: 'Unit line 1' }), 'PLT');
  await form.getByRole('button', { name: 'Price later line 1' }).click();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  expect(state.posts.find((x) => x.url === '/api/v1/commercial/quotations')!.body).toMatchObject({
    customerId: 'cust-1',
    currency: 'USD',
    paymentTermsDays: 60,
    contactPerson: 'Rana Haddad',
    validFrom: '2026-12-09',
    validUntil: '2026-12-16',
  });
});

test('customer picker: "+ Create new customer" opens the customer form and selects the new customer', async ({
  page,
}) => {
  const state = await start(page);
  await page.goto('/crm/quotations/new');
  const customer = page.getByRole('combobox', { name: /^Customer/ });
  await customer.click();
  await customer.fill('Beta');
  await expect(page.getByRole('listbox').getByText(/No matches/)).toBeVisible();
  await page.getByRole('option', { name: '+ Create new customer' }).click();
  const dialog = page.getByRole('dialog', { name: 'New customer' });
  await dialog.getByRole('textbox', { name: 'Code', exact: true }).fill('BETA');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Beta Freight');
  await pick(dialog.getByRole('combobox', { name: 'Category', exact: true }), 'RETAIL');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(customer).toHaveValue('BETA · Beta Freight');
  expect(state.posts.find((p) => p.url === '/api/v1/master/customers')?.body).toMatchObject({
    code: 'BETA',
    name: 'Beta Freight',
    categoryCode: 'RETAIL',
  });
  // Creating the customer did not save the quotation.
  expect(state.posts.some((p) => p.url === '/api/v1/commercial/quotations')).toBe(false);
  await expect(page.getByRole('heading', { level: 1, name: 'New quotation' })).toBeVisible();
});

test('contract and project headers are edited on their own page in the same layout', async ({ page }) => {
  const state = await start(page);
  // Contract: create a draft, then Edit from the list row.
  await page.goto('/crm/contracts/new');
  const cf = page.getByRole('form', { name: 'New contract' });
  for (const h of ['Customer', 'Details', 'Storage and surcharges', 'Terms and notes'])
    await expect(cf.getByRole('heading', { level: 2, name: new RegExp(`^\\d?\\s*${h}$`) })).toBeVisible();
  await pick(cf.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await expect(cf.getByRole('textbox', { name: /^Payment terms/ })).toHaveValue('45');
  await cf.getByRole('textbox', { name: 'Contract name' }).fill('Storage 2027');
  await cf.getByRole('group', { name: 'Quick period' }).getByRole('button', { name: '2 years' }).click();
  await expect(cf.getByLabel(/^Ends on/)).toHaveValue('2028-12-07');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contract CT-261209-143005' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({ currency: 'USD', paymentTermsDays: 45 });

  await page.goto('/crm/contracts');
  await page.getByRole('link', { name: 'Edit CT-261209-143005' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit CT-261209-143005' })).toBeVisible();
  const ef = page.getByRole('form', { name: 'Edit CT-261209-143005' });
  await expect(ef.getByRole('textbox', { name: 'Customer' })).toHaveValue(/Acme Trading/);
  await ef.getByRole('textbox', { name: 'Contract name' }).fill('Storage 2027–2028');
  await ef.getByRole('textbox', { name: 'Free storage days' }).fill('5');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contract CT-261209-143005' })).toBeVisible();
  expect(state.posts.at(-1)!).toMatchObject({
    url: '/api/v1/commercial/contracts/con-1',
    body: { contractName: 'Storage 2027–2028', storageFreeDays: 5, concurrencyStamp: 'cs-1' },
  });

  // Project: create, then Edit from the detail header.
  await page.goto('/crm/projects/new');
  const pf = page.getByRole('form', { name: 'New project' });
  for (const h of ['Customer', 'Details', 'Estimates', 'Notes', 'More details'])
    await expect(pf.getByRole('heading', { level: 2, name: new RegExp(`^\\d?\\s*${h}$`) })).toBeVisible();
  await pick(pf.getByRole('combobox', { name: /^Customer/ }), 'cust-1');
  await pf.getByRole('textbox', { name: 'Project name' }).fill('Expo fit-out');
  await pf.getByRole('textbox', { name: /^Estimated revenue/ }).fill('50000');
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Project PRJ-261209-143005' })).toBeVisible();
  expect(state.posts.at(-1)!.body).toMatchObject({ currency: 'USD', estimatedRevenue: 50000 });

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit PRJ-261209-143005' })).toBeVisible();
  const pe = page.getByRole('form', { name: 'Edit PRJ-261209-143005' });
  await expect(pe.getByRole('textbox', { name: /^Estimated revenue/ })).toHaveValue('50000');
  await pe.getByRole('textbox', { name: 'Project name' }).fill('Expo fit-out phase 1');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Project saved')).toBeVisible();
  expect(state.posts.at(-1)!).toMatchObject({
    url: '/api/v1/commercial/projects/prj-1',
    body: { projectName: 'Expo fit-out phase 1', estimatedRevenue: 50000, concurrencyStamp: 'ps-1' },
  });
  await expect(page.getByText('Expo fit-out phase 1').first()).toBeVisible();
});

test('quotation: internal cost & margin per line and in total, from the lowest vendor rate; hidden without buying-rate access', async ({
  page,
}) => {
  const state = await mockApi(page, {
    ...user,
    permissions: [...user.permissions, C('quotation.manual_price'), 'pricing.buying_rate.view'],
  });
  await page.clock.setFixedTime(new Date(2026, 11, 9, 14, 30, 5));
  seed(state);
  const card = (id: string, vendorName: string, rate: number) => ({
    id,
    code: id,
    name: `${vendorName} rates`,
    vendorId: `v-${id}`,
    vendorName,
    currency: 'USD',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    status: 'Active',
    version: 1,
    concurrencyStamp: 'x',
    lines: [{ id: `l-${id}`, serviceId: 'svc-1', unitOfMeasure: 'PLT', unitRate: rate, status: 'Active' }],
  });
  state.masters['buying-rate-cards'] = [card('bc-1', 'Gulf Haulage', 80), card('bc-2', 'Desert Freight', 70)];
  // No agreed selling rate: the price is typed directly (an agreed rate would be fixed, BE-153).
  state.noAgreedRate = ['svc-1'];
  await signInReal(page);
  await page.goto('/crm/quotations/new');
  const form = page.getByRole('form', { name: 'New quotation' });
  await pick(form.getByRole('combobox', { name: 'Customer' }), 'cust-1');
  await form
    .getByRole('group', { name: 'Quick validity' })
    .getByRole('button', { name: 'Valid for 15 days' })
    .click();
  await pick(form.getByRole('combobox', { name: 'Service line 1' }), 'svc-1');
  await pick(form.getByRole('combobox', { name: 'Unit line 1' }), 'PLT');
  await form.getByRole('textbox', { name: 'Quantity line 1' }).fill('2');
  await form.getByRole('textbox', { name: 'Price line 1' }).fill('100');

  const hint = form.locator('[data-line-margin="1"]');
  await expect(hint).toContainText('Cost 140.00');
  await expect(hint).toContainText('via Desert Freight');
  await expect(hint).toContainText('Margin 60.00 · 30.0%');
  const panel = page.getByRole('region', { name: 'Cost and margin (internal)' });
  await expect(panel).toContainText('Internal estimate, not saved yet');
  await expect(panel).toContainText('Estimated margin');
  await expect(panel).toContainText('30.0%');

  // The cost is editable: prefilled with the lowest vendor rate; margin and the panel follow the typed cost.
  const cost = form.getByRole('textbox', { name: 'Unit cost line 1' });
  await expect(cost).toHaveValue('70');
  await cost.fill('50');
  await expect(hint).toContainText('Cost 100.00 · edited');
  await expect(hint).toContainText('Margin 100.00 · 50.0%');
  await expect(panel).toContainText('50.0%');
  await form.getByRole('button', { name: 'Use estimate 70.00 line 1' }).click();
  await expect(cost).toHaveValue('70');
  await expect(hint).toContainText('Margin 60.00 · 30.0%');
  await cost.fill('55');

  // Hide is remembered; nothing about cost goes to the server.
  await panel.getByRole('button', { name: 'Hide' }).click();
  await expect(hint).toHaveCount(0);
  await panel.getByRole('button', { name: 'Show' }).click();
  await form.getByRole('textbox', { name: 'Price line 1' }).fill('60');
  await expect(hint).toContainText('Margin 10.00');
  await cost.fill('70');
  await expect(hint).toContainText('Loss 20.00');
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  const sent = JSON.stringify(state.posts.filter((p) => p.url.startsWith('/api/v1/commercial/quotations')));
  // No cost or margin field, and no vendor (the terms text may say "at its own cost").
  expect(sent).not.toMatch(/"[^"]*(cost|margin)[^"]*":|Desert Freight|Gulf Haulage/i);
});

test('quotation: no cost or margin for a user without buying-rate access', async ({ page }) => {
  await start(page);
  await page.goto('/crm/quotations/new');
  await expect(page.getByRole('form', { name: 'New quotation' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cost and margin (internal)' })).toHaveCount(0);
  await expect(page.locator('[data-line-margin]')).toHaveCount(0);
});
