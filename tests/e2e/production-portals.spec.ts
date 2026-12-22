import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, pick, signInReal } from './mock-api';
import { portalState } from './mock-portal';

/** FE-INT-07-E: customer and vendor portals, invitation acceptance and portal admin (simulated API). */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const customer = {
  userCategory: 'CustomerPortal' as const,
  mfa: 'none' as const,
  permissions: [] as string[],
};
const vendor = { userCategory: 'VendorPortal' as const, mfa: 'none' as const, permissions: [] as string[] };
const staff = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'portal.admin.view',
    'portal.admin.invitations.manage',
    'portal.admin.memberships.manage',
    'portal.admin.submissions.view',
    'portal.admin.submissions.review',
    'portal.admin.submissions.process',
    'portal.documents.view',
    'master.customer.view',
    'master.vendor.view',
    'identity.roles.view',
  ],
};
// Identity permissions drive the menu (the role union); /portal/me drives each page.
customer.permissions = portalState('customer').permissions;
vendor.permissions = portalState('vendor').permissions;
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

test('customer portal: dashboard, menu, quotation acceptance with confirmation', async ({ page }) => {
  const state = await mockApi(page, customer, { portal: portalState('customer') });
  await signInReal(page);
  await expect(page).toHaveURL(/\/portal$/);
  await expect(h1(page, 'Dashboard')).toBeVisible();
  await expect(page.getByText('Acting for')).toBeVisible();
  await expect(page.getByText('AED 1,050.00').first()).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const item of ['Quotations', 'My stock', 'Invoices', 'Documents', 'Messages'])
    await expect(nav.getByRole('link', { name: item, exact: true })).toBeVisible();
  // No vendor or staff menu items for a customer.
  await expect(nav.getByRole('link', { name: 'Purchase orders' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Portal administration' })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await nav.getByRole('link', { name: 'Quotations', exact: true }).click();
  await expect(h1(page, 'Quotations')).toBeVisible();
  await page.getByRole('link', { name: 'QT-0001' }).click();
  await expect(h1(page, 'Quotation QT-0001')).toBeVisible();
  await expect(page.getByText('FCL import clearance')).toBeVisible();
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Accept quotation QT-0001?')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dialog.getByRole('button', { name: 'Accept quotation' }).click();
  await expect(page.getByText('Quotation accepted')).toBeVisible();
  const post = state.posts.find((p) => p.url.endsWith('/respond'));
  expect(post?.body).toMatchObject({ action: 'Accept', expectedRevisionNumber: 2, notes: null });
  expect(post?.csrf).toBe('tok');
  // No party headers unless the user explicitly switches company.
  expect(state.portal!.partyHeadersSeen.every((h) => h === '-')).toBe(true);
});

test('customer portal: enquiry, stock download and document download', async ({ page }) => {
  const state = await mockApi(page, customer, { portal: portalState('customer') });
  await signInReal(page);
  await page.goto('/portal/enquiries');
  await expect(h1(page, 'Enquiries')).toBeVisible();
  await page.getByRole('button', { name: 'New enquiry' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(dialog.getByText('Enter a subject')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Subject' }).fill('Reefer storage');
  await dialog.getByRole('textbox', { name: 'What do you need?' }).fill('Two pallets for a week');
  await dialog.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(page.getByText('Enquiry sent')).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/portal/customer/enquiries')?.body).toMatchObject({
    subject: 'Reefer storage',
    description: 'Two pallets for a week',
  });

  await page.goto('/portal/stock');
  await expect(h1(page, 'My stock')).toBeVisible();
  await expect(page.getByText('Frozen peas 1 kg')).toBeVisible();
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe('stock.csv');

  await page.goto('/portal/documents');
  await expect(h1(page, 'Documents')).toBeVisible();
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Download Delivery note/ }).click(),
  ]);
  // Content-Disposition is not exposed cross-origin here, so the listed (cleaned) file name is used.
  expect(pdf.suggestedFilename()).toBe('delivery-note.pdf');
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('customer portal: switching company sends only an own membership and refetches', async ({ page }) => {
  const state = await mockApi(page, customer, { portal: portalState('customer') });
  await signInReal(page);
  await page.goto('/portal/quotations');
  await expect(page.getByRole('link', { name: 'QT-0001' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Switch company' }).selectOption({ label: 'Bravo Foods' });
  await expect(page.getByRole('link', { name: 'QT-BRAVO-9' })).toBeVisible();
  // The first party's rows are gone, not just hidden behind the new ones.
  await expect(page.getByRole('link', { name: 'QT-0001' })).toHaveCount(0);
  expect(state.portal!.partyHeadersSeen).toContain('Customer:c0000000-0000-4000-8000-000000000002');
  expect(
    state.portal!.partyHeadersSeen.filter((h) => h !== '-').every((h) => h.startsWith('Customer:')),
  ).toBe(true);
});

test('vendor portal: acknowledge an order, update work status, upload proof of delivery', async ({
  page,
}) => {
  const state = await mockApi(page, vendor, { portal: portalState('vendor') });
  await signInReal(page);
  await expect(page).toHaveURL(/\/vendor-portal$/);
  await expect(h1(page, 'Dashboard')).toBeVisible();
  await expect(page.getByText('Swift Haulage').first()).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.goto('/vendor-portal/purchase-orders');
  await page.getByRole('link', { name: 'PO-0001' }).click();
  await expect(h1(page, 'Purchase order PO-0001')).toBeVisible();
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Accept order' }).click();
  await expect(page.getByText(/accepted|confirmed/i).first()).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/acknowledge'))?.body).toMatchObject({
    action: 'Accept',
    expectedVersionNumber: 3,
  });

  await page.goto('/vendor-portal/jobs');
  await page.getByRole('button', { name: 'Update status of JOB-0042' }).click();
  const dialog = page.getByRole('dialog');
  await pick(dialog.getByRole('combobox', { name: 'Status' }), 'Completed');
  await dialog.getByRole('button', { name: 'Send update' }).click();
  await expect(page.getByText('Status update sent')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/work-status'))?.body).toMatchObject({
    progressStatus: 'Completed',
    evidenceDocumentId: null,
  });

  await page.goto('/vendor-portal/release-orders');
  await expect(page.getByText('REL-0007')).toBeVisible();
  await page
    .getByRole('button', { name: /proof of delivery/i })
    .first()
    .click();
  const pod = page.getByRole('dialog');
  await pod.getByRole('textbox', { name: 'Quantity delivered' }).fill('10');
  await pod.getByRole('textbox', { name: 'Delivered on' }).fill('2026-12-09');
  await pod.getByLabel('Signed delivery note').setInputFiles({
    name: 'pod.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 pod'),
  });
  await pod.getByRole('button', { name: 'Upload proof of delivery' }).click();
  await expect(pod).toHaveCount(0);
  const up = state.posts.find((p) => p.url === '/api/v1/portal/documents/upload');
  expect(up?.body).toMatchObject({ sourceEntityType: 'WarehouseRelease', fileName: 'pod.pdf' });
  expect(state.posts.find((p) => p.url.endsWith('/pod-uploads'))).toBeTruthy();
});

test('a customer cannot open vendor or staff portal screens', async ({ page }) => {
  const state = await mockApi(page, customer, { portal: portalState('customer') });
  await signInReal(page);
  await expect(page).toHaveURL(/\/portal$/);
  for (const path of ['/vendor-portal', '/vendor-portal/purchase-orders', '/admin/portal']) {
    await page.goto(path);
    await expect(h1(page, 'Access denied')).toBeVisible();
    await expect(page.getByText('PO-0001')).toHaveCount(0);
  }
  // The pages never asked the API for vendor or admin data.
  expect(state.posts).toEqual([]);
});

test('a vendor cannot open customer portal screens', async ({ page }) => {
  await mockApi(page, vendor, { portal: portalState('vendor') });
  await signInReal(page);
  await expect(page).toHaveURL(/\/vendor-portal$/);
  for (const path of ['/portal', '/portal/quotations', '/portal/stock']) {
    await page.goto(path);
    await expect(h1(page, 'Access denied')).toBeVisible();
    await expect(page.getByText('QT-0001')).toHaveCount(0);
  }
});

test('a 403 from the server shows no data', async ({ page }) => {
  await mockApi(page, customer, { portal: portalState('customer', { forbidden: ['^customer/quotations'] }) });
  await signInReal(page);
  await page.goto('/portal/quotations');
  await expect(page.getByText('You do not have access to this')).toBeVisible();
  await expect(page.getByText('QT-0001')).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('a page the active membership lacks permission for is denied without a request', async ({ page }) => {
  const portal = portalState('customer', {
    permissions: portalState('customer').permissions.filter((p) => p !== 'portal.customer.warehouse.view'),
  });
  await mockApi(page, customer, { portal });
  await signInReal(page);
  await page.goto('/portal/stock');
  await expect(page.getByText('You do not have access to this')).toBeVisible();
  await expect(page.getByText('Frozen peas 1 kg')).toHaveCount(0);
});

test('invitation acceptance is public, hides the code from the address bar and reports a bad code', async ({
  page,
}) => {
  const state = await mockApi(page, customer, { portal: portalState('customer') });
  await page.goto('/accept-invitation?token=WRONG');
  await expect(h1(page, 'Accept your portal invitation')).toBeVisible();
  await expect(page).not.toHaveURL(/token=/);
  expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('textbox', { name: 'First name' }).fill('Ali');
  await page.getByRole('textbox', { name: 'Last name' }).fill('Buyer');
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill('long-enough-1');
  await page.getByRole('textbox', { name: 'Repeat password' }).fill('long-enough-1');
  await page.getByRole('button', { name: /Accept/ }).click();
  await expect(page.getByText('This invitation cannot be accepted.', { exact: false })).toBeVisible();
  expect(state.posts.at(-1)?.body).toMatchObject({
    token: 'WRONG',
    firstName: 'Ali',
    existingPassword: null,
  });
  expect(state.authenticated).toBe(false);
});

test('staff portal admin: invite, cancel with a reason, review a submission (text only)', async ({
  page,
}) => {
  const state = await mockApi(page, staff, { portal: portalState('staff') });
  state.masters.customers = [{ id: 'cu-9', code: 'ACME', name: 'Acme Trading', status: 'Active' }];
  state.masters['id-roles'] = [
    { id: 'r-portal', name: 'Customer portal user', description: null, isSystem: false },
  ];
  await signInReal(page);
  await page.goto('/admin/portal');
  await expect(h1(page, 'Portal administration')).toBeVisible();
  await expect(page.getByText('buyer@acme.example')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Cancel invitation to Ali Buyer' }).click();
  const confirm = page.getByRole('dialog');
  await confirm.getByRole('button', { name: 'Cancel invitation' }).click();
  await expect(confirm.getByText(/reason/i).first()).toBeVisible();
  expect(state.posts.some((p) => p.url.endsWith('/cancel'))).toBe(false);
  await confirm.getByRole('textbox').fill('Sent to the wrong person');
  await confirm.getByRole('button', { name: 'Cancel invitation' }).click();
  await expect(page.getByText('Invitation cancelled')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/cancel'))?.body).toEqual({
    reason: 'Sent to the wrong person',
  });

  await page.getByRole('button', { name: 'Invite someone' }).click();
  const invite = page.getByRole('dialog');
  await pick(invite.getByRole('combobox', { name: 'Portal' }), 'Customer');
  await pick(invite.getByRole('combobox', { name: 'Customer' }), 'cu-9');
  await invite.getByRole('textbox', { name: 'Name' }).fill('Sara Ops');
  await invite.getByRole('textbox', { name: 'Email' }).fill('sara@acme.example');
  await pick(invite.getByRole('combobox', { name: 'Role' }), 'r-portal');
  await invite.getByRole('button', { name: 'Send invitation' }).click();
  // BE-008: the email is queued, not sent, when the server answers.
  await expect(
    page.getByText('Invitation queued — the email is sent in the background', { exact: true }),
  ).toBeVisible();
  expect(state.posts.find((p) => p.url === '/api/v1/portal/admin/invitations')?.body).toMatchObject({
    partyType: 'Customer',
    partyId: 'cu-9',
    invitedEmail: 'sara@acme.example',
    roleId: 'r-portal',
  });

  await page.getByRole('tab', { name: 'Submissions inbox' }).click();
  await page.getByRole('cell', { name: 'Reported problem' }).click();
  await expect(h1(page, 'Reported problem')).toBeVisible();
  // Submitted content is shown as text, never as markup.
  await expect(page.getByText('<img src=x onerror=alert(1)>', { exact: false })).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  const review = page.getByRole('dialog');
  await pick(review.getByRole('combobox', { name: 'Decision' }), 'ApproveForProcessing');
  await review.getByRole('button', { name: 'Continue' }).click();
  await review.getByRole('button', { name: 'Yes, approve for processing' }).click();
  await expect(page.getByText('Review saved')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/review'))?.body).toMatchObject({
    action: 'ApproveForProcessing',
  });
});

test('portal users never see staff portal administration', async ({ page }) => {
  await mockApi(
    page,
    { ...customer, permissions: [...customer.permissions, 'portal.admin.view'] },
    {
      portal: portalState('customer'),
    },
  );
  await signInReal(page);
  await expect(page).toHaveURL(/\/portal$/);
  await expect(page.getByRole('link', { name: 'Portal administration' })).toHaveCount(0);
  await page.goto('/admin/portal/submissions/90000000-0000-4000-8000-000000000001');
  await expect(h1(page, 'Access denied')).toBeVisible();
  await expect(page.getByText('onerror')).toHaveCount(0);
});
