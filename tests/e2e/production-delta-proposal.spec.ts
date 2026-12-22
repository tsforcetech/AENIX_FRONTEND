import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';
import { seedTemplates } from './proposal-seed';

/**
 * DELTA-1221 proposal (BE-199, BE-133…142): structured proposal edited on a saved quotation (legacy text
 * read back), masked remittance bank, acceptance signatory, duplicate, and the server quotation templates
 * settings page. All data is fake.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const user = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions,
});

function seed(state: MockState, status = 'Draft') {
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
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
  state.masters.warehouses = [{ id: 'wh-1', code: 'WH1', name: 'Main warehouse', status: 'Active' }];
  state.masters['acc-company-bank-accounts'] = [
    {
      id: 'bank-1',
      accountCode: 'OPS',
      accountName: 'Operating account',
      maskedAccountNumber: '****4321',
      currencyCode: 'AED',
      accountType: 'Bank',
      bankNameOverride: 'Sample Bank',
      isActive: true,
      concurrencyStamp: 'b-1',
    },
    {
      id: 'cash-1',
      accountCode: 'PETTY',
      accountName: 'Petty cash',
      maskedAccountNumber: null,
      currencyCode: 'AED',
      accountType: 'Cash',
      isActive: true,
      concurrencyStamp: 'b-2',
    },
  ];
  seedTemplates(state);
  // A quotation saved before the structured proposal: its sections are in the old free text.
  state.masters.quotations = [
    {
      id: 'qt-1',
      quotationNumber: 'QT-0001',
      quotationDate: '2026-12-10',
      customerId: 'cust-1',
      customerCode: 'C001',
      customerName: 'Sample Foods',
      currency: 'AED',
      validFrom: '2026-12-10',
      validUntil: '2027-01-10',
      paymentTermsDays: 30,
      status,
      currentRevisionNumber: 1,
      subtotalAmount: 125,
      concurrencyStamp: 'qs-1',
      contentFingerprint: 'f'.repeat(64),
      remarks: 'REQUIREMENTS\n- Cargo type: Steel coils\n\nNOTES\nOld site visit note',
      commercialTerms: '1. All space is subject to availability.',
      proposalDetails: null,
      commercialTermClauses: null,
      requiredDocuments: null,
      remittanceBankAccountId: null,
      lines: [
        {
          id: 'ql-1',
          revisionNumber: 1,
          serviceId: 'svc-cs',
          serviceCode: 'CHL',
          serviceName: 'Chiller storage',
          description: 'Chiller storage',
          quantity: 10,
          unitOfMeasure: 'PLT',
          unitSellingPrice: 12.5,
          lineAmount: 125,
          isUnpriced: false,
          rateSourceType: 'SellingNegotiated',
          chargeKind: 'Recurring',
          rateDisplayText: 'per pallet / day',
        },
      ],
    },
  ];
}

test('edit proposal: a legacy quotation opens as sections, gets a masked remittance bank and saves structured', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user([
      ...['quotation.view', 'quotation.manage', 'config.view'].map(C),
      'master.customer.view',
      'master.service.view',
      'master.warehouse.view',
      'finance.funding_account.select',
    ]),
  );
  await page.clock.setFixedTime(new Date(2026, 11, 17, 10, 0, 0));
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  const view = page.locator('[data-proposal-view]');
  await expect(view).toContainText('Steel coils');
  // BE-136: the line's charge kind and rate text show in plain words.
  await expect(page.getByText('per pallet / day').first()).toBeVisible();

  await page.getByRole('link', { name: 'Edit proposal' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Proposal for quotation QT-0001' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Edit proposal' });
  await expect(form.getByText(/written before the structured proposal/)).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Cargo type' })).toHaveValue('Steel coils');
  await expect(form.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue('Old site visit note');

  // BE-138: only bank accounts are offered, and only their masked numbers.
  await form.getByRole('button', { name: /^Payment and banking/ }).click();
  const bank = form.getByRole('combobox', { name: 'Remittance bank account' });
  await expect(bank.getByRole('option', { name: /Petty cash/ })).toHaveCount(0);
  await bank.selectOption({ label: 'Operating account · ****4321 · AED' });
  await form.getByRole('button', { name: /^General terms/ }).click();
  await form.getByRole('button', { name: 'Add validity clause' }).click();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await form.getByRole('button', { name: 'Save proposal' }).click();
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-1$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001', exact: true })).toBeVisible();
  const put = state.posts.find((x) => x.url === '/api/v1/commercial/quotations/qt-1')!.body as Record<
    string,
    unknown
  >;
  expect(put).toMatchObject({
    concurrencyStamp: 'qs-1',
    remittanceBankAccountId: 'bank-1',
    // The old section text is replaced by the structured proposal.
    remarks: '',
    proposalDetails: { cargoType: 'Steel coils', additionalNotes: 'Old site visit note' },
    commercialTermClauses: [
      { title: 'Validity', formattedText: 'This quotation is valid until 10 Jan 2027.', displayOrder: 1 },
      { title: '', formattedText: 'All space is subject to availability.', displayOrder: 2 },
    ],
    clearRequiredDocuments: true,
  });
  // The detail page shows the masked account, never a full number.
  await expect(view.getByRole('heading', { name: 'Payment and banking' })).toBeVisible();
  await expect(view).toContainText('****4321');
  await expect(view).toContainText('Validity: This quotation is valid until 10 Jan 2027.');
});

test('acceptance records who signed; Duplicate quotation makes a new draft through the server', async ({
  page,
}) => {
  const state = await mockApi(
    page,
    user([...['quotation.view', 'quotation.manage', 'quotation.accept'].map(C), 'master.customer.view']),
  );
  await page.clock.setFixedTime(new Date(2026, 11, 17, 10, 0, 0));
  seed(state, 'Approved');
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');

  // BE-141: acceptance signatory.
  await page.getByRole('button', { name: 'Record acceptance' }).click();
  const accept = page.getByRole('dialog', { name: 'Record customer acceptance' });
  await accept.getByRole('textbox', { name: /^Acceptance evidence/ }).fill('Signed copy ref SC-1');
  await accept.getByRole('textbox', { name: /^Signed by \(name\)/ }).fill('A. Buyer');
  await accept.getByRole('textbox', { name: /^Position/ }).fill('Purchasing manager');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await accept.getByRole('button', { name: 'Record acceptance' }).click();
  await expect(accept).toBeHidden();
  expect(
    state.posts.find((x) => x.url.startsWith('/api/v1/commercial/quotations/qt-1/accept'))?.body,
  ).toMatchObject({
    acceptanceEvidence: 'Signed copy ref SC-1',
    acceptedByName: 'A. Buyer',
    acceptedByDesignation: 'Purchasing manager',
    acceptedDate: '2026-12-17',
  });
  await expect(page.getByText('A. Buyer, Purchasing manager', { exact: false })).toBeVisible();

  // BE-199: Duplicate quotation (POST …/duplicate) opens the new draft.
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate quotation' }).click();
  const dup = page.getByRole('dialog', { name: 'Duplicate quotation' });
  await expect(dup.getByRole('checkbox', { name: 'Look up the rates again' })).toBeChecked();
  await dup.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page).toHaveURL(/\/crm\/quotations\/qt-2$/);
  expect(state.posts.find((x) => x.url.endsWith('/qt-1/duplicate'))?.body).toMatchObject({
    quotationDate: '2026-12-17',
    validFrom: '2026-12-17',
    revalidateRates: true,
  });
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation / })).toBeVisible();
});

test('quotation templates: list, create with lines and terms, deactivate', async ({ page }) => {
  const state = await mockApi(
    page,
    user([...['quotation.view', 'config.view', 'config.manage'].map(C), 'master.service.view']),
  );
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotation-templates');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation templates' })).toBeVisible();
  const row = (n: string) => page.getByRole('row').filter({ hasText: n });
  await expect(row('Chiller storage').getByText('Active')).toBeVisible();
  await expect(row('Retired template').getByText('Inactive')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('link', { name: 'New template' }).click();
  const form = page.getByRole('form', { name: 'New quotation template' });
  await form.getByRole('textbox', { name: /^Code/ }).fill('PHA');
  await form.getByRole('textbox', { name: /^Name/ }).fill('Pharma storage');
  await form.getByRole('textbox', { name: /^Valid for \(days\)/ }).fill('21');
  await form.getByRole('button', { name: 'Add line' }).click();
  await form
    .getByRole('combobox', { name: 'Service line 1' })
    .selectOption({ label: 'CHL · Chiller storage' });
  await form.getByRole('combobox', { name: 'Charge line 1' }).selectOption({ label: 'Recurring' });
  await form.getByRole('textbox', { name: 'Rate text line 1' }).fill('per pallet / day');
  await form.getByRole('textbox', { name: 'Cargo type' }).fill('Medicines');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await form.getByRole('button', { name: 'Save template' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation templates' })).toBeVisible();
  const post = state.posts.find((x) => x.url === '/api/v1/commercial/quotation-templates')!.body;
  expect(post).toMatchObject({
    code: 'PHA',
    name: 'Pharma storage',
    defaultValidityDays: 21,
    lines: [
      { serviceId: 'svc-cs', uomCode: 'PLT', chargeKind: 'Recurring', rateDisplayText: 'per pallet / day' },
    ],
    proposalDefaults: { cargoType: 'Medicines' },
    commercialTermClauses: [
      { title: 'Validity', formattedText: 'This quotation is valid for the period shown.' },
    ],
  });
  await expect(row('Pharma storage')).toBeVisible();

  await row('Chiller storage').getByRole('button', { name: 'Deactivate Chiller storage' }).click();
  const confirm = page.getByRole('dialog');
  if (await confirm.isVisible().catch(() => false))
    await confirm.getByRole('button', { name: 'Deactivate' }).click();
  await expect
    .poll(() => state.posts.at(-1)?.url)
    .toBe('/api/v1/commercial/quotation-templates/tpl-cs/deactivate');
  expect(state.posts.at(-1)?.body).toMatchObject({ concurrencyStamp: 't-1' });
  await expect(row('Chiller storage').getByText('Inactive')).toBeVisible();
});

test('denied: a quotation viewer cannot edit the proposal, duplicate, or see templates', async ({ page }) => {
  const state = await mockApi(page, user([C('quotation.view'), 'master.customer.view']));
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/qt-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Quotation QT-0001' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit proposal' })).toHaveCount(0);
  const more = page.getByRole('button', { name: 'More actions' });
  if (await more.count()) {
    await more.click();
    await expect(page.getByRole('menuitem', { name: 'Duplicate quotation' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await page.goto('/crm/quotations/qt-1/proposal');
  await expect(page.getByText('You do not have permission to change quotations')).toBeVisible();
  await page.goto('/crm/quotation-templates');
  // The route itself is permission-gated like its menu entry.
  await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  // Nothing was written, and the template list was never served to this user.
  expect(state.posts).toEqual([]);
});
