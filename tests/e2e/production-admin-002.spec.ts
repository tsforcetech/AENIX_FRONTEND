import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';

/**
 * DEC30-ADM (backend 1121f58, BACKEND-ADMIN-SIMPLIFICATION-002 + R1/R2): authorized administrators save
 * roles, role permissions and grants directly; “Ask for approval” appears only after a 403
 * HighRisk*RequiresApproval. Rules simulated in tests/e2e/mocks/admin-002.ts.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const SELF = '9a1b2c3d-0000-0000-0000-000000000001';
const BASE = [
  'identity.users.view',
  'identity.users.manage',
  'identity.roles.view',
  'identity.roles.manage',
  'identity.grants.manage',
];
const actor = (extra: string[]) => ({
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [...BASE, ...extra, 'operations.fleet.trip_view'],
});
const systemAdmin = actor(['identity.privilege.delegate', 'identity.approvals.manage']);
const companyAdmin = actor(['identity.privilege.delegate']);
const noDelegate = actor([]);

const perm = (code: string, description: string, isHighRisk = false) => {
  const [module, resource, action] = code.split('.') as [string, string, string];
  return { id: code, code, module, resource, action, description, isHighRisk };
};
const person = (id: string, first: string, userCategory: string, roles: string[]) => ({
  id,
  userName: first.toLowerCase(),
  email: `${first.toLowerCase()}@example.com`,
  firstName: first,
  lastName: 'Test',
  userCategory,
  isActive: true,
  twoFactorEnabled: true,
  roles,
  scopes: [],
  createdAtUtc: '2026-11-02T08:00:00Z',
});
const denyGrant = (id: string, userId: string, code: string) => ({
  id,
  userId,
  roleName: null,
  permissionCode: code,
  scopeType: 'Company',
  scopeValue: 'DEFAULT',
  isAllowed: false,
  isActive: true,
  grantedAtUtc: '2026-12-01T08:00:00Z',
  grantedBy: 'other.admin',
  revokedAtUtc: null,
  revokeReason: null,
});

function seed(state: MockState) {
  state.masters['id-roles'] = [
    {
      id: 'role-1',
      name: 'Dispatcher',
      description: 'Plans trips',
      isSystem: false,
      codes: ['operations.fleet.trip_view'],
    },
    {
      id: 'role-2',
      name: 'System Administrator',
      description: 'Everything',
      isSystem: true,
      highRisk: true,
      codes: ['identity.approvals.manage', 'identity.privilege.delegate'],
    },
    { id: 'role-3', name: 'Finance Approver', description: null, isSystem: true, highRisk: true, codes: [] },
    { id: 'role-4', name: 'Warehouse Lead', description: null, isSystem: false, codes: [] },
  ];
  state.masters['id-permissions'] = [
    perm('operations.fleet.trip_view', 'View trips'),
    perm('finance.variance.resolve', 'Resolve variances', true),
    perm('identity.users.manage', 'Manage users', true),
  ];
  state.masters['id-users'] = [
    person(SELF, 'Tester', 'Internal', ['Test role']),
    person('usr-emp', 'Sara', 'Internal', ['Dispatcher']),
    person('usr-sys', 'Integration', 'System', ['Service']),
  ];
  state.masters['id-grants'] = [
    denyGrant('bg-self', SELF, 'finance.variance.resolve'),
    denyGrant('bg-sara', 'usr-emp', 'finance.variance.resolve'),
  ];
}

async function openRoles(page: Page, id = 'usr-emp') {
  await page.goto(`/admin/users/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

const rolePuts = (s: MockState) => s.posts.filter((p) => p.url.endsWith('/roles'));
const requests = (s: MockState) => s.posts.filter((p) => p.url.endsWith('/privilege-requests'));

test('system admin assigns System Administrator directly: one PUT, no privilege request', async ({
  page,
}) => {
  const state = await mockApi(page, systemAdmin);
  seed(state);
  await signInReal(page);
  await openRoles(page);
  await expect(page.getByRole('button', { name: /Ask for approval/ })).toHaveCount(0);
  await page.getByRole('checkbox', { name: /System Administrator/ }).check();
  await page.getByRole('button', { name: 'Save roles' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'must sign in again' })).toContainText(
    'This user’s sessions were ended; they must sign in again to get the new access.',
  );
  expect(rolePuts(state)).toEqual([
    expect.objectContaining({
      url: '/api/v1/identity/users/usr-emp/roles',
      body: { roleNames: ['Dispatcher', 'System Administrator'] },
    }),
  ]);
  expect(requests(state)).toHaveLength(0);
  await expect(page.getByRole('tab', { name: /Roles/ })).toContainText('2');
  expect((await axe(page).analyze()).violations).toEqual([]);

  // [] removes every role from an ordinary user.
  await page.getByRole('checkbox', { name: /Dispatcher/ }).uncheck();
  await page.getByRole('checkbox', { name: /System Administrator/ }).uncheck();
  await page.getByRole('button', { name: 'Save roles' }).click();
  await expect(page.getByRole('tab', { name: /Roles/ })).toContainText('0');
  expect(rolePuts(state).at(-1)!.body).toEqual({ roleNames: [] });
});

test('company admin gets ScopeDelegationExceeded: plain message, server text, no approval offer', async ({
  page,
}) => {
  const state = await mockApi(page, companyAdmin);
  seed(state);
  await signInReal(page);
  await openRoles(page);
  await page.getByRole('checkbox', { name: /System Administrator/ }).check();
  await page.getByRole('button', { name: 'Save roles' }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'beyond what you can give' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Caller lacks system-level administrative authority');
  await expect(page.getByRole('button', { name: /Ask for approval/ })).toHaveCount(0);
  expect(requests(state)).toHaveLength(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('without delegation authority a high-risk role is refused, then approval is offered and sent', async ({
  page,
}) => {
  const state = await mockApi(page, noDelegate);
  seed(state);
  await signInReal(page);
  await openRoles(page);
  await expect(page.getByRole('button', { name: /Ask for approval/ })).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Finance Approver/ }).check();
  await page.getByRole('button', { name: 'Save roles' }).click();
  await expect(page.getByText(/can’t give this high-risk role directly/)).toBeVisible();
  await page.getByRole('button', { name: 'Ask for approval: Finance Approver' }).click();
  await page.getByRole('textbox', { name: 'Notes for the approver' }).fill('Month-end cover');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.getByText('Sent for approval')).toBeVisible();
  expect(requests(state)).toEqual([
    expect.objectContaining({
      body: expect.objectContaining({
        targetUserId: 'usr-emp',
        roleId: 'role-3',
        requestType: 'RoleAssignment',
        notes: 'Month-end cover',
      }),
    }),
  ]);
});

test('own access: roles and grants locked, own deny cannot be removed', async ({ page }) => {
  const state = await mockApi(page, systemAdmin);
  seed(state);
  await signInReal(page);
  await openRoles(page, SELF);
  await expect(page.getByText('You can’t change your own roles.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Dispatcher/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save roles' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await expect(page.getByRole('cell', { name: 'finance.variance.resolve' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Grant permissions' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Remove restriction/ })).toHaveCount(0);
  await expect(page.getByText('Another administrator must remove this')).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  expect(state.posts.filter((p) => p.url.includes('/revoke'))).toHaveLength(0);
});

test('another user’s deny is removed directly as “Remove restriction”, distinct from revoke', async ({
  page,
}) => {
  const state = await mockApi(page, systemAdmin);
  seed(state);
  await signInReal(page);
  await openRoles(page);
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await expect(page.getByRole('button', { name: 'Revoke finance.variance.resolve' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove restriction finance.variance.resolve' }).click();
  const form = page.locator('form').filter({ hasText: 'Remove restriction:' });
  await expect(form).toContainText('gives back any access');
  expect((await axe(page).analyze()).violations).toEqual([]);
  await form.getByRole('button', { name: 'Remove restriction' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Restriction removed.' })).toContainText(
    'must sign in again',
  );
  expect(state.posts.at(-1)).toMatchObject({ url: '/api/v1/identity/bound-grants/bg-sara/revoke' });
  expect(requests(state)).toHaveLength(0);

  // Revoking it again (stale list) answers 409 BoundGrantAlreadyRevoked: explained, no approval.
  state.masters['id-grants']!.push({ ...denyGrant('bg-x', 'usr-emp', 'operations.fleet.trip_view') });
  await page.reload();
  await page.getByRole('tab', { name: 'Permissions' }).click();
  state.masters['id-grants']!.at(-1)!.isActive = false;
  await page.getByRole('button', { name: 'Remove restriction operations.fleet.trip_view' }).click();
  await page.locator('form').getByRole('button', { name: 'Remove restriction' }).click();
  await expect(page.getByText('This permission grant was already revoked.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ask for approval/ })).toHaveCount(0);
});

test('a protected system identity’s roles cannot be edited and no role list is sent', async ({ page }) => {
  const state = await mockApi(page, systemAdmin);
  seed(state);
  await signInReal(page);
  await openRoles(page, 'usr-sys');
  await expect(page.getByText('This is a protected system account.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Dispatcher/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save roles' })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
  expect(rolePuts(state)).toHaveLength(0);
});

test('role permission save with a high-risk code goes straight to PUT, keeping unchanged codes', async ({
  page,
}) => {
  const state = await mockApi(page, systemAdmin);
  seed(state);
  await signInReal(page);
  await page.goto('/admin/roles/role-1');
  await expect(page.getByRole('heading', { level: 1, name: 'Dispatcher' })).toBeVisible();
  await page.getByRole('checkbox', { name: /finance\.variance\.resolve/ }).check();
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Permissions saved.' })).toBeVisible();
  expect(state.posts.filter((p) => p.url.endsWith('/permissions'))).toEqual([
    expect.objectContaining({
      url: '/api/v1/identity/roles/role-1/permissions',
      body: { permissionCodes: ['operations.fleet.trip_view', 'finance.variance.resolve'] },
    }),
  ]);
  expect(requests(state)).toHaveLength(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('create a staff user with initial roles; a refused initial role is explained', async ({ page }) => {
  const state = await mockApi(page, companyAdmin);
  seed(state);
  await signInReal(page);
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'Create user with a password' });
  await dlg.getByRole('textbox', { name: 'User name' }).fill('omar');
  await dlg.getByRole('textbox', { name: 'Email' }).fill('omar@example.com');
  await dlg.getByRole('textbox', { name: 'First name' }).fill('Omar');
  await dlg.getByRole('textbox', { name: 'Last name' }).fill('Ali');
  await dlg.getByLabel('Password').fill('S3cure!pass');
  await dlg.getByRole('checkbox', { name: /System Administrator/ }).check();
  await dlg.getByRole('checkbox', { name: /Dispatcher/ }).check();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Create user' }).click();
  await expect(dlg.getByText(/beyond what you can give/)).toBeVisible();
  await expect(dlg.getByRole('button', { name: /Ask for approval/ })).toHaveCount(0);
  await dlg.getByRole('checkbox', { name: /System Administrator/ }).uncheck();
  await dlg.getByRole('button', { name: 'Create user' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Omar Ali' })).toBeVisible();
  expect(state.posts.filter((p) => p.url === '/api/v1/identity/users').at(-1)!.body).toEqual({
    userName: 'omar',
    email: 'omar@example.com',
    password: 'S3cure!pass',
    firstName: 'Omar',
    lastName: 'Ali',
    userCategory: 'Internal',
    roles: ['Dispatcher'],
  });
});
