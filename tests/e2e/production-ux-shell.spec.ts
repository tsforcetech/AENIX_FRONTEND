import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal } from './mock-api';
import { openMenu } from './helpers';
import { seedUxShell, UX_ADMIN } from './ux-shell-seed';

/** UX-002-A: app shell (modules, quick create, top bar, settings hub), home tabs and the reports centre. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const staff = (permissions: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions,
});

async function start(page: Page, permissions = UX_ADMIN) {
  const state = await mockApi(page, staff(permissions));
  seedUxShell(state);
  await signInReal(page);
  return state;
}

test('sidebar: modules expand, the open page is highlighted, "+" opens a new-record form', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const m of ['Items & pricing', 'Sales', 'Operations', 'Purchases', 'Banking', 'Accountant'])
    await expect(nav.getByRole('button', { name: m, exact: true })).toBeVisible();
  for (const m of ['Home', 'Reports', 'Documents'])
    await expect(nav.getByRole('link', { name: m, exact: true })).toBeVisible();
  // Configuration is not in the module menu.
  await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');

  const sales = nav.getByRole('button', { name: 'Sales', exact: true });
  await expect(sales).toHaveAttribute('aria-expanded', 'false');
  await sales.click();
  await expect(nav.getByRole('link', { name: 'Payments received' })).toHaveAttribute(
    'href',
    '/finance/docs/receipts',
  );
  // Quick create only where the screen has its own new form and the user may create.
  await expect(nav.getByRole('link', { name: 'New quotation' })).toHaveAttribute(
    'href',
    '/crm/quotations/new',
  );
  await expect(nav.getByRole('link', { name: 'New contract' })).toHaveCount(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await nav.getByRole('link', { name: 'Quotations' }).hover();
  await nav.getByRole('link', { name: 'New quotation' }).click();
  await expect(page).toHaveURL(/\/crm\/quotations\/new$/);
  await expect(nav.getByRole('link', { name: 'Quotations' })).toHaveAttribute('aria-current', 'page');

  // The open state is remembered; closing a group hides its items.
  await sales.click();
  await expect(nav.getByRole('link', { name: 'Quotations' })).toHaveCount(0);
  await page.reload();
  await expect(nav.getByRole('button', { name: 'Sales', exact: true })).toHaveAttribute(
    'aria-expanded',
    'false',
  );

  // Collapsed rail: icons with labels; a module opens a flyout with its screens.
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await nav.getByRole('button', { name: 'Operations', exact: true }).click();
  await nav.getByRole('link', { name: 'Fleet & trips' }).click();
  await expect(page).toHaveURL(/\/ops\/fleet$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(nav.getByRole('link', { name: 'Fleet & trips' })).toHaveAttribute('aria-current', 'page');
});

test('top bar: quick add menu by module, settings gear, company name, account menu', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  await expect(page.getByText('Gulf Freight Services').first()).toBeVisible();
  await page.getByRole('button', { name: 'Quick add' }).click();
  const menu = page.getByRole('menu', { name: 'Quick add' });
  await expect(menu.getByRole('group', { name: 'Sales' })).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText(['New enquiry', 'New quotation', 'New sales order']);
  await menu.getByRole('menuitem', { name: 'New sales order' }).click();
  await expect(page).toHaveURL(/\/crm\/sales-orders\/new$/);

  await page.getByRole('button', { name: /Account menu/ }).click();
  await expect(page.getByRole('link', { name: 'Sign-in security' })).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
});

test('top search: one click opens the results panel; typing shows matches; a click opens the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  const top = page.getByRole('combobox', { name: /^Search/ });
  await top.click();
  const panel = page.getByRole('listbox', { name: 'Search results' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('option').first()).toBeVisible();
  await top.pressSequentially('sales ord');
  await expect(panel.getByRole('option', { name: /Sales orders/ }).first()).toBeVisible();
  await panel
    .getByRole('option', { name: /Sales orders/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/crm\/sales-orders$/);
  await expect(panel).toHaveCount(0);
  // Clicking elsewhere closes it.
  await top.click();
  await expect(panel).toBeVisible();
  await page.getByRole('main').click({ position: { x: 5, y: 5 } });
  await expect(panel).toHaveCount(0);
});

test('settings hub: grouped, searchable, permission-filtered; the top search filters it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  await page.goto('/settings');
  const main = page.getByRole('main');
  for (const s of ['Organisation', 'Users & access', 'Taxes', 'Sales & customers'])
    await expect(main.getByRole('heading', { level: 2, name: s })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Users', exact: true })).toHaveAttribute(
    'href',
    '/admin/users',
  );
  // No permission → not listed (privilege approvals need identity.approvals.manage).
  await expect(main.getByRole('link', { name: 'Privilege approvals' })).toHaveCount(0);
  await expect(main.getByRole('heading', { level: 2, name: 'Data import' })).toHaveCount(0);
  await expect((await axe(page).analyze()).violations).toEqual([]);

  // "/" focuses the top search, which searches in this page.
  await page.keyboard.press('/');
  const top = page.getByRole('combobox', { name: 'Search in Settings' });
  await expect(top).toBeFocused();
  // Focusing it opens the results panel at once — no Enter needed.
  await expect(top).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('listbox', { name: 'Search results' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  await top.fill('vat');
  await expect(main.getByRole('link', { name: 'VAT rates' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox', { name: 'Search results' })).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Users', exact: true })).toHaveCount(0);
  await main.getByRole('searchbox', { name: 'Search settings' }).fill('nothing-like-this');
  await expect(page.getByText('No settings match your search')).toBeVisible();
  await main.getByRole('searchbox', { name: 'Search settings' }).fill('number');
  await main.getByRole('link', { name: 'Document numbering' }).click();
  await expect(page).toHaveURL(/\/data\/numbering-series$/);
});

test('home: greeting, dashboard, getting started from the readiness report, recent updates', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await start(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Hello, Test' })).toBeVisible();
  const tabs = page.getByRole('tablist', { name: 'Home' });
  await expect(tabs.getByRole('tab')).toHaveText(['Dashboard', 'Getting started', 'Recent updates']);
  await expect(page.getByRole('heading', { name: 'This month at a glance' })).toBeVisible();
  await expect(page.getByText('Quotation win rate')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Executive dashboard', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'New quotation' })).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await tabs.getByRole('tab', { name: 'Getting started' }).click();
  // 8 steps; chart of accounts is restricted (Finance) so 7 count: company, users, services, VAT, bank done.
  await expect(page.getByText('71% completed')).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Set-up progress' })).toHaveAttribute(
    'aria-valuenow',
    '71',
  );
  await expect(page.getByText('Customers & vendors (to do)')).toBeVisible();
  await expect(page.getByText('Chart of accounts (not visible to you)')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Document numbering' })).toHaveAttribute(
    'href',
    '/data/numbering-series',
  );
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await tabs.getByRole('tab', { name: 'Recent updates' }).click();
  const updates = page.getByRole('list', { name: 'Recent updates' });
  await expect(updates.getByRole('listitem')).toHaveCount(3);
  await expect(updates.getByText('Quotation QT-0042 approved (unread)')).toBeVisible();
  await expect((await axe(page).analyze()).violations).toEqual([]);
  expect(state.posts.filter((p) => p.url.startsWith('/api/v1/notifications'))).toEqual([]);
});

test('home without set-up or notification rights: only the dashboard, no quick add', async ({ page }) => {
  await start(page, ['operations.job.view']);
  await expect(page.getByRole('heading', { level: 1, name: 'Hello, Test' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Home' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Quick add' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'This month at a glance' })).toHaveCount(0);
  await openMenu(page, 'Operations');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Home', 'Jobs']);
  await page.goto('/settings');
  // Only the user's own sign-in security is left in Settings.
  await expect(page.getByRole('main').getByRole('link')).toHaveText(['Sign-in security']);
});

test('reports centre: left panel, categories, favourites, dashboards, search', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reports' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
  const panel = page.getByRole('navigation', { name: 'Report categories' });
  const table = page.getByRole('table', { name: 'All reports' });
  await expect(table.getByRole('row')).toHaveCount(9);
  await expect(table.getByRole('link', { name: 'Job register' })).toHaveAttribute(
    'href',
    '/reports/RPT-OPS-JOB-REGISTER',
  );
  // Finance reports need reports.finance.view: listed, not openable.
  await expect(table.getByRole('link', { name: 'Receivables ageing' })).toHaveCount(0);
  await expect(table.getByText('No access')).toHaveCount(3);
  await expect(table.getByText('Not available')).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Scheduled reports' })).toHaveAttribute(
    'href',
    '/reports/schedules',
  );
  await expect((await axe(page).analyze()).violations).toEqual([]);

  await panel.getByRole('button', { name: /Sales & customers/ }).click();
  await expect(page).toHaveURL(/area=Commercial/);
  const sales = page.getByRole('table', { name: 'Sales & customers' });
  await expect(sales.getByRole('row')).toHaveCount(3);
  await sales.getByRole('button', { name: 'Favourite: Quotation pipeline' }).click();
  await panel.getByRole('button', { name: /Favourites/ }).click();
  const favs = page.getByRole('table', { name: 'Favourite reports' });
  await expect(favs.getByRole('link', { name: 'Quotation pipeline' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('table', { name: 'Favourite reports' }).getByRole('row')).toHaveCount(2);

  await panel.getByRole('button', { name: /Dashboards/ }).click();
  await expect(page.getByRole('table', { name: 'Dashboards' }).getByRole('link')).toHaveText([
    'Executive dashboard',
    'Operations dashboard',
  ]);
  await panel.getByRole('button', { name: /Home/ }).click();
  await page.getByRole('main').getByRole('searchbox', { name: 'Search reports' }).fill('stock');
  await expect(page.getByRole('table', { name: 'All reports' }).getByRole('row')).toHaveCount(2);
});

test('reports centre on a phone: categories above the list, no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await page.goto('/reports');
  await expect(page.getByRole('table', { name: 'All reports' })).toBeVisible();
  const overflow = Number(await page.evaluate('document.documentElement.scrollWidth - window.innerWidth'));
  expect(overflow).toBeLessThanOrEqual(0);
});
