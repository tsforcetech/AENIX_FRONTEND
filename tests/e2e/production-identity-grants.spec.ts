import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState } from './mock-api';

/**
 * Handoff v1.6 (backend 433978c): grant many permissions at once (non-atomic batch), cancel a pending
 * request, no self-approval. DEC30-ADM (backend 1121f58): every permission can be picked; independent
 * approval is offered only after the server refuses with HighRiskGrantRequiresApproval.
 */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const SELF = '9a1b2c3d-0000-0000-0000-000000000001';
const admin = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'identity.users.view',
    'identity.users.manage',
    'identity.roles.view',
    'identity.grants.manage',
    'identity.approvals.manage',
  ],
};
const perm = (code: string, description: string, isHighRisk = false) => {
  const [module, resource, action] = code.split('.') as [string, string, string];
  return { id: code, code, module, resource, action, description, isHighRisk };
};

function seed(state: MockState) {
  state.masters['id-roles'] = [
    { id: 'role-1', name: 'Dispatcher', description: null, isSystem: false, codes: [] },
  ];
  state.masters['id-permissions'] = [
    perm('master.customer.view', 'View customers'),
    perm('master.customer.manage', 'Manage customers', true),
    perm('operations.fleet.trip_view', 'View trips'),
    perm('identity.users.manage', 'Manage users', true),
  ];
  state.masters['id-users'] = [
    {
      id: SELF,
      userName: 'tester',
      email: 'tester@example.com',
      firstName: 'Test',
      lastName: 'User',
      userCategory: 'Internal',
      isActive: true,
      twoFactorEnabled: true,
      roles: ['System Administrator'],
      scopes: [],
      createdAtUtc: '2026-11-01T08:00:00Z',
    },
    {
      id: 'usr-emp',
      userName: 'sara',
      email: 'sara@example.com',
      firstName: 'Sara',
      lastName: 'Khan',
      userCategory: 'Internal',
      isActive: true,
      twoFactorEnabled: true,
      roles: ['Dispatcher'],
      scopes: [],
      createdAtUtc: '2026-11-02T08:00:00Z',
    },
  ];
}

async function openGrants(page: Page) {
  await page.goto('/admin/users/usr-emp');
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await page.getByRole('button', { name: 'Grant permissions' }).click();
  return page.getByRole('dialog', { name: 'Grant permissions to Sara Khan' });
}

test('grant several permissions for the whole company in one batch; approval only after a refusal', async ({
  page,
}) => {
  const state = await mockApi(page, admin);
  seed(state);
  await signInReal(page);
  const dlg = await openGrants(page);
  await expect(dlg.getByRole('textbox', { name: 'Company' })).toHaveValue('This company (DEFAULT)');
  await expect(dlg.getByRole('button', { name: /Ask for approval/ })).toHaveCount(0);
  await expect(dlg.getByRole('checkbox', { name: /identity\.users\.manage/ })).toBeEnabled();
  await dlg.getByRole('searchbox', { name: /Search permissions/ }).fill('customer');
  await dlg.getByRole('button', { name: 'Select all shown' }).click();
  await expect(dlg.getByText('2 selected', { exact: true })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await dlg.getByRole('button', { name: 'Grant 2 permissions' }).click();
  await expect(dlg).toBeHidden();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/identity/users/usr-emp/bound-grants/batch',
    body: {
      grants: [
        {
          roleId: null,
          permissionCode: 'master.customer.manage',
          scopeType: 'Company',
          scopeValue: 'DEFAULT',
          isAllowed: true,
        },
        {
          roleId: null,
          permissionCode: 'master.customer.view',
          scopeType: 'Company',
          scopeValue: 'DEFAULT',
          isAllowed: true,
        },
      ],
    },
  });
  await expect(page.getByRole('cell', { name: 'Whole company' })).toHaveCount(2);

  // One permission goes to the single endpoint; already-granted ones cannot be picked again.
  const again = await openGrants(page);
  await expect(again.getByText('Already granted')).toHaveCount(2);
  await again.getByRole('checkbox', { name: /operations\.fleet\.trip_view/ }).check();
  await again.getByRole('button', { name: 'Grant permission' }).click();
  await expect(again).toBeHidden();
  expect(state.posts.at(-1)!.url).toBe('/api/v1/identity/users/usr-emp/bound-grants');

  // Security permission: this admin has no delegation authority, so the server refuses with
  // HighRiskGrantRequiresApproval; only then is approval offered. Nobody can approve yet → bootstrap notice.
  state.eligibleApprovers = 0;
  const third = await openGrants(page);
  await third.getByRole('checkbox', { name: /identity\.users\.manage/ }).check();
  await third.getByRole('button', { name: 'Grant permission' }).click();
  await expect(third.getByText(/can’t give this security permission directly/)).toBeVisible();
  await expect(third.getByText(/requires independent privilege approval/)).toBeVisible();
  await third.getByRole('button', { name: 'Ask for approval: identity.users.manage' }).click();
  await third.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.getByText(/no independent approver exists yet/)).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/identity/privilege-requests',
    body: {
      targetUserId: 'usr-emp',
      permissionCode: 'identity.users.manage',
      scopeType: 'Company',
      scopeValue: 'DEFAULT',
      requestType: 'BoundGrant',
    },
  });
});

test('a failing batch keeps what was granted, names the failing permission and leaves only the rest', async ({
  page,
}) => {
  const state = await mockApi(page, admin);
  seed(state);
  await signInReal(page);
  const dlg = await openGrants(page);
  await dlg.getByRole('checkbox', { name: /master\.customer\.view/ }).check();
  await dlg.getByRole('checkbox', { name: /operations\.fleet\.trip_view/ }).check();
  // The server no longer knows one permission: the batch stops there (non-atomic, handoff §4.3).
  state.masters['id-permissions'] = state.masters['id-permissions']!.filter(
    (p) => p.code !== 'operations.fleet.trip_view',
  );
  await dlg.getByRole('button', { name: 'Grant 2 permissions' }).click();
  await expect(dlg.getByText('1 granted, then it stopped.')).toBeVisible();
  await expect(dlg.getByRole('alert').getByText('operations.fleet.trip_view')).toBeVisible();
  await expect(dlg.getByText('1 selected', { exact: true })).toBeVisible();
  await expect(dlg.getByText('Already granted')).toHaveCount(1);
  expect(state.posts.filter((p) => p.url.endsWith('/batch'))).toHaveLength(1);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('approvals: own request cannot be decided, a pending request can be cancelled', async ({ page }) => {
  const state = await mockApi(page, admin);
  seed(state);
  state.masters['id-requests'] = [
    {
      id: 'pr-1',
      requesterUserId: SELF,
      requesterUserName: 'tester',
      targetUserId: 'usr-emp',
      targetUserName: 'sara',
      roleId: 'role-9',
      roleName: 'Finance Approver',
      permissionCode: null,
      scopeType: null,
      scopeValue: null,
      requestType: 'RoleAssignment',
      status: 'Pending',
      requestedAtUtc: '2026-12-09T08:00:00Z',
      reviewedAtUtc: null,
      reviewNotes: null,
    },
  ];
  await signInReal(page);
  await page.goto('/admin/privilege-requests');
  await expect(page.getByText(/Raised by you/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Cancel request' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: /Notes/ }).fill('Revised permission assignment');
  await dlg.getByRole('button', { name: 'Cancel request' }).click();
  await expect(
    page.getByRole('region', { name: 'Privilege requests' }).getByText('Cancelled', { exact: true }),
  ).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({
    url: '/api/v1/identity/privilege-requests/pr-1/cancel',
    body: { notes: 'Revised permission assignment' },
  });
});
