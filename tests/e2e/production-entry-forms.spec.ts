import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockApi, pick, signInReal, type MockState } from './mock-api';

/**
 * UX-008-A entry screens, shared behaviour, on the new quotation editor:
 * validation on blur, the error summary, Ctrl/⌘+S, Esc with "Discard changes?", spreadsheet paste
 * and Enter on the last cell adding a line.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const C = (s: string) => `commercial.${s}`;
const seller = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    ...[
      'config.view',
      'enquiry.view',
      'quotation.view',
      'quotation.manage',
      'quotation.submit',
      'quotation.manual_price',
    ].map(C),
    'master.customer.view',
    'master.service.view',
    'master.reference.view',
  ],
};

function seed(state: MockState) {
  state.masters.customers = [
    {
      id: 'cust-1',
      code: 'ACME',
      name: 'Acme Trading',
      status: 'Active',
      concurrencyStamp: 'c',
      contacts: [],
      addresses: [],
    },
  ];
  state.masters.services = [
    { id: 'svc-1', code: 'STOR', name: 'Storage', status: 'Active', concurrencyStamp: 's' },
    { id: 'svc-2', code: 'HAND', name: 'Handling', status: 'Active', concurrencyStamp: 's' },
  ];
  state.masters.uoms = [{ id: 'u-1', code: 'PLT', name: 'Pallet', isActive: true }];
}

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  const state = await mockApi(page, seller);
  seed(state);
  await signInReal(page);
  await page.goto('/crm/quotations/new');
  await expect(page.getByRole('heading', { level: 1, name: 'New quotation' })).toBeVisible();
  return state;
}

/** Paste text into a control the way a browser does after Ctrl/⌘+V from Excel. */
async function pasteInto(target: Locator, text: string) {
  await target.focus();
  await target.evaluate((el, t) => {
    // The e2e tsconfig has no DOM library: reach the browser classes through globalThis.
    type Ctor<T> = new (...a: unknown[]) => T;
    const g = globalThis as unknown as {
      DataTransfer: Ctor<{ setData: (type: string, data: string) => void }>;
      ClipboardEvent: Ctor<object>;
    };
    const dt = new g.DataTransfer();
    dt.setData('text/plain', t);
    const ev = new g.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    (el as unknown as { dispatchEvent: (e: object) => boolean }).dispatchEvent(ev);
  }, text);
}

test('entry forms: a field is checked when it is left and follows changes after that', async ({ page }) => {
  await open(page);
  const customer = page.getByRole('combobox', { name: 'Customer' });
  await customer.focus();
  await expect(page.getByText('Choose the customer.')).toHaveCount(0);
  await page.keyboard.press('Tab');
  const msg = page.getByText('Choose the customer.');
  await expect(msg).toBeVisible();
  await expect(customer).toHaveAttribute('aria-invalid', 'true');
  const errId = await msg.getAttribute('id');
  expect(await customer.getAttribute('aria-describedby')).toContain(errId!);
  // Required fields carry no asterisk; optional ones say "(optional)" (not part of the accessible name).
  await expect(page.locator('[data-field-name="customerId"] [data-field-label]')).toHaveText('Customer');
  await expect(page.locator('[data-field-name="contactPerson"] [data-field-label]')).toHaveText(
    'Attention(optional)',
  );
  await expect(page.getByRole('textbox', { name: 'Attention', exact: true })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await pick(customer, 'cust-1');
  await expect(msg).toHaveCount(0);
  await expect(customer).not.toHaveAttribute('aria-invalid', 'true');
});

test('entry forms: saving with problems shows the summary, focuses it, and each link focuses its field', async ({
  page,
}) => {
  const state = await open(page);
  await page.getByRole('button', { name: 'Save as draft' }).click();
  const summary = page.locator('[data-error-summary]');
  await expect(summary).toBeVisible();
  await expect(summary).toBeFocused();
  await expect(summary).toContainText('5 things need fixing');
  await expect(summary.getByRole('link', { name: 'Choose the customer.' })).toBeVisible();
  await expect(summary.getByRole('link', { name: 'Line 1: choose the service.' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await summary.getByRole('link', { name: 'Choose the customer.' }).click();
  await expect(page.getByRole('combobox', { name: 'Customer' })).toBeFocused();
  await summary.getByRole('link', { name: 'Line 1: choose the service.' }).click();
  await expect(page.getByRole('combobox', { name: 'Service line 1' })).toBeFocused();
  // Nothing was sent.
  expect(state.posts.some((p) => p.url.includes('/quotations') && !p.url.includes('select-rate'))).toBe(
    false,
  );
});

test('entry forms: Ctrl+S saves as draft and never submits', async ({ page }) => {
  const state = await open(page);
  await expect(page.getByRole('button', { name: 'Save as draft' })).toHaveAttribute(
    'aria-keyshortcuts',
    /Control\+S/,
  );
  await pick(page.getByRole('combobox', { name: 'Customer' }), 'cust-1');
  await page.getByRole('button', { name: 'Valid for 30 days' }).click();
  await pick(page.getByRole('combobox', { name: 'Service line 1' }), 'svc-1');
  await pick(page.getByRole('combobox', { name: 'Unit line 1' }), 'PLT');
  await page.getByRole('textbox', { name: 'Quantity line 1' }).fill('40');
  await expect(page.getByRole('group', { name: 'Totals' })).toContainText('500.00');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('heading', { level: 1, name: /^Quotation QT-/ })).toBeVisible();
  const created = state.posts.find((p) => /\/quotations$/.test(p.url));
  expect(created?.body).toMatchObject({
    customerId: 'cust-1',
    lines: [{ serviceId: 'svc-1', quantity: 40 }],
  });
  expect(state.posts.some((p) => p.url.endsWith('/submit'))).toBe(false);
});

test('entry forms: Esc cancels, asking "Discard changes?" when something changed', async ({ page }) => {
  await open(page);
  await page.getByRole('textbox', { name: 'Attention', exact: true }).fill('Ms Rao');
  await page.keyboard.press('Escape');
  const ask = page.getByRole('dialog', { name: 'Discard changes?' });
  await expect(ask).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Attention', exact: true })).toHaveValue('Ms Rao');
  // The Cancel link asks too.
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page).toHaveURL(/\/crm\/quotations$/);
});

test('entry forms: Esc on an untouched form leaves at once', async ({ page }) => {
  await open(page);
  await page.getByRole('textbox', { name: 'Attention', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/crm\/quotations$/);
});

test('entry forms: pasting 3 rows from a spreadsheet fills across and down, adding lines', async ({
  page,
}) => {
  await open(page);
  await pick(page.getByRole('combobox', { name: 'Customer' }), 'cust-1');
  await pasteInto(
    page.getByRole('combobox', { name: 'Service line 1' }),
    'STOR\tPallet storage\t40\tPLT\r\nHAND\tInbound handling\t1,200\tPLT\r\n"stor"\t"Long-term, ""bulk"""\t3\tPallet\r\n',
  );
  await expect(page.getByText('Pasted 3 rows')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Service line 3' })).toHaveValue('STOR · Storage');
  await expect(page.getByRole('combobox', { name: 'Service line 2' })).toHaveValue('HAND · Handling');
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Pallet storage');
  await expect(page.getByRole('textbox', { name: 'Description line 3' })).toHaveValue('Long-term, "bulk"');
  await expect(page.getByRole('textbox', { name: 'Quantity line 2' })).toHaveValue('1200');
  await expect(page.getByRole('combobox', { name: 'Unit line 3' })).toHaveValue('PLT · Pallet');
  await expect(page.getByRole('combobox', { name: 'Service line 4' })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('entry forms: Enter on the last cell of the last line adds a line and focuses its first cell', async ({
  page,
}) => {
  await open(page);
  const last = page.getByRole('combobox', { name: 'Pricing line 1' });
  await last.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Service line 2' })).toBeFocused();
  // Enter elsewhere moves to the next cell and never submits the form.
  await page.getByRole('textbox', { name: 'Description line 2' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Line note 2' })).toBeFocused();
  await expect(page.locator('[data-error-summary]')).toHaveCount(0);
  // Shift+Enter adds a line below; Ctrl+Backspace removes an empty one again.
  await page.keyboard.press('Shift+Enter');
  await expect(page.getByRole('combobox', { name: 'Service line 3' })).toBeFocused();
  await page.keyboard.press('Control+Backspace');
  await expect(page.getByRole('combobox', { name: 'Service line 3' })).toHaveCount(0);
  // Lines can be reordered with Alt+↑ / Alt+↓ (the order of a new quotation's lines is kept as typed).
  await page.getByRole('textbox', { name: 'Description line 2' }).fill('Second');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toHaveValue('Second');
  await expect(page.getByRole('textbox', { name: 'Description line 1' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Move line 1', exact: true })).toBeVisible();
});
