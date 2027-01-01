import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mockApi, signInReal, type MockState, pick } from './mock-api';

/** FE-INT-02-C: identity administration (M076 users, M077 roles) against a simulated AENIX API. */
const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const SELF = '9a1b2c3d-0000-0000-0000-000000000001';
const admin = {
  userCategory: 'Internal' as const,
  mfa: 'none' as const,
  permissions: [
    'identity.users.view',
    'identity.users.manage',
    'identity.roles.view',
    'identity.roles.manage',
    'identity.scopes.manage',
    'identity.assignments.manage',
    'identity.grants.manage',
    'identity.parties.bind',
    'identity.approvals.manage',
    'identity.audit.view',
  ],
};

function seed(state: MockState) {
  state.masters['id-roles'] = [
    {
      id: 'role-1',
      name: 'Dispatcher',
      description: 'Plans trips',
      isSystem: false,
      codes: ['operations.fleet.trip_view'],
    },
    { id: 'role-2', name: 'Finance Admin', description: null, isSystem: false, highRisk: true, codes: [] },
    { id: 'role-3', name: 'System Administrator', description: null, isSystem: true, codes: [] },
  ];
  state.masters['id-permissions'] = [
    {
      id: 'p1',
      code: 'operations.fleet.trip_view',
      module: 'operations',
      resource: 'fleet',
      action: 'trip_view',
      description: 'View trips',
      isHighRisk: false,
    },
    {
      id: 'p2',
      code: 'operations.fleet.dispatch',
      module: 'operations',
      resource: 'fleet',
      action: 'dispatch',
      description: 'Dispatch trips',
      isHighRisk: false,
    },
    {
      id: 'p3',
      code: 'identity.users.manage',
      module: 'identity',
      resource: 'users',
      action: 'manage',
      description: 'Manage users',
      isHighRisk: true,
    },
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
      scopes: [{ scopeType: 'Company', scopeValue: 'DEFAULT', isAllowed: true }],
      createdAtUtc: '2026-11-01T08:00:00Z',
    },
    {
      id: 'usr-cp',
      userName: 'acme.portal',
      email: 'ops@acme.example',
      firstName: 'Acme',
      lastName: 'Ops',
      userCategory: 'CustomerPortal',
      isActive: true,
      twoFactorEnabled: false,
      roles: [],
      scopes: [],
      createdAtUtc: '2026-11-02T08:00:00Z',
    },
  ];
}

test('users: invite, give a role, high-risk role goes to approval, data scope, record access, deactivate', async ({
  page,
}) => {
  const state = await mockApi(page, admin);
  seed(state);
  await signInReal(page);
  await page.goto('/home');
  // User administration is reached from Settings (UX-002-A).
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Users', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /acme\.portal · / })).toBeVisible();

  await page.getByRole('button', { name: 'Invite user' }).click();
  const dlg = page.getByRole('dialog');
  // DEC-019: email delivery is not accepted yet — the dialog never claims an email is sent.
  await expect(dlg).toContainText('Email delivery isn’t confirmed yet');
  await expect(dlg).not.toContainText('gets an email');
  await dlg.getByRole('button', { name: 'Send invitation' }).click();
  await expect(dlg.getByText('Enter user name')).toBeVisible();
  await dlg.getByRole('textbox', { name: 'User name' }).fill('sara.k');
  await dlg.getByRole('textbox', { name: 'Email' }).fill('not-an-email');
  await dlg.getByRole('textbox', { name: 'First name' }).fill('Sara');
  await dlg.getByRole('textbox', { name: 'Last name' }).fill('Khan');
  await dlg.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText('Enter a valid email')).toBeVisible();
  await dlg.getByRole('textbox', { name: 'Email' }).fill('sara@example.com');
  await dlg.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sara Khan' })).toBeVisible();
  await expect(page.getByText(/^Invitation created\. Email delivery isn’t confirmed yet/)).toBeVisible();
  await expect(page.getByText(/token/i)).toHaveCount(0);
  expect(state.posts.find((p) => p.url.endsWith('/users/invite'))?.body).toEqual({
    userName: 'sara.k',
    email: 'sara@example.com',
    firstName: 'Sara',
    lastName: 'Khan',
    userCategory: 'Internal',
    roles: null,
  });

  await page.getByRole('checkbox', { name: /Dispatcher/ }).check();
  await page.getByRole('button', { name: 'Save roles' }).click();
  await expect(page.getByText('Roles saved', { exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'must sign in again' })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/usr-3/roles'))?.body).toEqual({
    roleNames: ['Dispatcher'],
  });

  await page.getByRole('checkbox', { name: /Finance Admin/ }).check();
  await page.getByRole('button', { name: 'Save roles' }).click();
  // DEC30-ADM: no up-front approval gate; the offer appears only after the server's HighRisk refusal.
  await expect(page.getByText(/contains high-risk privileges/)).toBeVisible();
  await page.getByRole('button', { name: 'Ask for approval: Finance Admin' }).click();
  await page.getByRole('textbox', { name: 'Notes for the approver' }).fill('Month-end cover');
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.getByText('Sent for approval')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/privilege-requests'))?.body).toMatchObject({
    targetUserId: 'usr-3',
    roleId: 'role-2',
    requestType: 'RoleAssignment',
    notes: 'Month-end cover',
  });

  await page.getByRole('tab', { name: /Data scopes/ }).click();
  await page.getByRole('button', { name: 'Add scope' }).click();
  await pick(page.getByRole('combobox', { name: 'Scope type' }), 'Job');
  await page.getByRole('button', { name: 'Save scopes' }).click();
  await expect(page.getByText('Choose the record')).toBeVisible();
  await page.getByRole('textbox', { name: 'Record' }).fill('job-1');
  await page.getByRole('button', { name: 'Save scopes' }).click();
  await expect(page.getByText('Data scopes saved')).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/usr-3/scopes'))?.body).toEqual({
    scopes: [{ scopeType: 'Job', scopeValue: 'job-1', isAllowed: true }],
  });

  await page.getByRole('tab', { name: 'Record access' }).click();
  await page.getByRole('button', { name: 'Assign record' }).click();
  await pick(page.getByRole('combobox', { name: 'Record type' }), 'Job');
  await page.getByRole('textbox', { name: 'Record' }).fill('job-7');
  await page.getByRole('button', { name: 'Assign', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'job-7' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Inactive', { exact: true })).toBeVisible();
});

test('roles, approvals, portal link and audit: permission matrix, delete refusal, approve request', async ({
  page,
}) => {
  const state = await mockApi(page, admin);
  seed(state);
  state.masters['id-requests'] = [
    {
      id: 'pr-1',
      requesterUserName: 'ops.lead',
      targetUserId: 'usr-cp',
      targetUserName: 'acme.portal',
      roleId: null,
      roleName: null,
      permissionCode: 'operations.fleet.trip_view',
      scopeType: 'Customer',
      scopeValue: 'cu-1',
      requestType: 'BoundGrant',
      status: 'Pending',
      requestedAtUtc: '2026-12-07T09:00:00Z',
      reviewedAtUtc: null,
      reviewNotes: null,
    },
  ];
  state.masters['id-audit'] = [
    {
      EventId: 'ev-1',
      TimestampUtc: '2026-12-08T09:00:00Z',
      Action: 'identity.user.roles_assigned',
      Decision: 'Allow',
      ActorUserId: SELF,
      ResourceType: 'user',
      ResourceId: 'usr-cp',
      ReasonCode: 'RolesAssigned',
    },
  ];
  await signInReal(page);
  await page.goto('/admin/roles');
  await page.getByRole('button', { name: 'New role' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Name' }).fill('Fleet supervisor');
  await page.getByRole('dialog').getByRole('button', { name: 'Create role' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fleet supervisor' })).toBeVisible();
  await expect(page.getByText('High risk')).toBeVisible();
  await page.getByRole('checkbox', { name: /operations\.fleet\.dispatch/ }).check();
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect(page.getByText('Permissions saved', { exact: true })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/role-4/permissions'))?.body).toEqual({
    permissionCodes: ['operations.fleet.dispatch'],
  });

  await page.goto('/admin/roles/role-3');
  await expect(page.getByText('System role')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await page.goto('/admin/roles/role-1');
  state.masters['id-users']![1]!.roles = ['Dispatcher'];
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete role' }).click();
  await expect(page.getByText(/currently assigned to one or more active users/)).toBeVisible();
  await page.getByRole('button', { name: 'Keep role' }).click();

  await page.goto('/settings');
  await page.getByRole('main').getByRole('link', { name: 'Privilege approvals' }).click();
  await expect(
    page.getByRole('cell', { name: /operations\.fleet\.trip_view on Customer cu-1/ }),
  ).toBeVisible();
  // UX-004: decisions are coloured buttons with an icon and a visible word, named after the record.
  const requests = page.getByRole('region', { name: 'Privilege requests' });
  const approve = requests.getByRole('button', { name: 'Approve request for acme.portal' });
  const reject = requests.getByRole('button', { name: 'Reject request for acme.portal' });
  const cancelReq = requests.getByRole('button', { name: 'Cancel request for acme.portal' });
  await expect(approve).toHaveText('Approve');
  await expect(reject).toHaveText('Reject');
  await expect(cancelReq).toHaveText('Cancel request');
  for (const b of [approve, reject, cancelReq]) await expect(b.locator('svg')).toBeVisible();
  await expect(approve).toHaveAttribute('data-decision', 'approve');
  await expect(reject).toHaveAttribute('data-decision', 'reject');
  expect((await axe(page).include('main').analyze()).violations).toEqual([]);
  await approve.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(
    page.getByRole('region', { name: 'Privilege requests' }).getByText('Approved', { exact: true }),
  ).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/pr-1/decision'))?.body).toEqual({
    approve: true,
    notes: null,
  });

  await page.goto('/admin/users/usr-cp');
  await page.getByRole('tab', { name: 'Portal link' }).click();
  await page.getByRole('textbox', { name: 'Customer' }).fill('cu-1');
  await page.getByRole('button', { name: 'Link', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Customer cu-1' })).toBeVisible();
  expect(state.posts.find((p) => p.url.endsWith('/party-bindings'))?.body).toEqual({
    userId: 'usr-cp',
    partyType: 'Customer',
    partyId: 'cu-1',
  });

  await page.goto('/admin/security-audit');
  await expect(page.getByRole('cell', { name: 'identity.user.roles_assigned' })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test('admins cannot change their own scopes; without identity rights the menu and pages are closed', async ({
  page,
}) => {
  const state = await mockApi(page, admin);
  seed(state);
  await signInReal(page);
  await page.goto(`/admin/users/${SELF}`);
  await page.getByRole('tab', { name: /Data scopes/ }).click();
  await expect(page.getByText('You cannot change your own scopes.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add scope' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);

  const p2 = await page.context().newPage();
  const s2 = await mockApi(p2, {
    userCategory: 'Internal',
    mfa: 'none',
    permissions: ['operations.job.view'],
  });
  await signInReal(p2);
  await p2.goto('/admin/users');
  await expect(p2.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible();
  await p2.goto('/settings');
  await expect(p2.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(p2.getByRole('main').getByRole('link', { name: 'Users', exact: true })).toHaveCount(0);
  expect(s2.listQueries.filter((q) => q.startsWith('users'))).toEqual([]);
});
