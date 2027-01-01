import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { RowActions } from '@/shared/ui/RowActions';
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, Loadable, Section, d, dt, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  AccessErrorNote,
  InlineForm,
  RequestApproval,
  ResourceName,
  ResourceValueField,
} from './AccessForms';
import {
  SESSIONS_ENDED,
  addedRoles,
  describeAccessError,
  isExternalCategory,
  isProtectedSystemIdentity,
  refusedRoles,
  roleSaveBody,
} from './access-rules';
import { GrantPermissionsDialog } from './GrantPermissions';
import {
  ASSIGNABLE_TYPES,
  COMPANY_SCOPE,
  ID,
  PARTY_TYPES,
  SCOPE_TYPES,
  categoryLabel,
  useAdminWrite,
  useIdGet,
  userPath,
  type AdminUser,
  type BoundGrant,
  type IdPaged,
  type PartyBinding,
  type Permission,
  type ResourceAssignment,
  type Role,
  type UserScope,
} from './admin-api';
import { OpenEditorFromLink } from '@/shared/ui/edit-link';

/** GET /users/{id} (IdentityEndpoints.cs L753–L766): the user plus roles and scopes. */
type UserDetail = AdminUser & { scopes: UserScope[]; createdAtUtc: string };

/** A no-body user action (POST users/{id}/activate|deactivate|revoke-sessions), confirmed in a dialog. */
export const userAction = (
  id: string,
  title: string,
  sub: string,
  done: string,
  description: string,
): ActionSpec => ({
  title,
  description,
  schema: 'RevokePartyBindingRequest', // no body is read; an empty object is sent
  include: [],
  extra: {},
  path: userPath(id, sub),
  submitLabel: title.split(' ')[0] ?? title,
  done,
});

export const deactivateUser = (id: string) =>
  userAction(id, 'Deactivate user', '/deactivate', 'User deactivated', 'The user can no longer sign in.');
export const activateUser = (id: string) =>
  userAction(id, 'Activate user', '/activate', 'User activated', 'The user can sign in again.');

export function UserDetailPage() {
  const { userId } = useParams({ strict: false });
  const id = String(userId ?? '');
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, p);
  const q = useIdGet<UserDetail>(userPath(id));
  const write = useAdminWrite();
  const [tab, setTab] = useState('roles');
  const [action, setAction] = useState<ActionSpec>();

  if (q.error)
    return (
      <div>
        <PageHeader title="User" crumbs={[{ label: 'Users', to: '/admin/users' }, { label: 'User' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  if (!q.data) return <StatusMessage kind="loading" title="Loading user…" />;
  const u = q.data;
  const self = principal?.userId === u.id;
  const name = `${u.firstName} ${u.lastName}`.trim() || u.userName;
  const portal = u.userCategory === 'CustomerPortal' || u.userCategory === 'VendorPortal';
  const simple = (title: string, sub: string, done: string, description: string) =>
    userAction(id, title, sub, done, description);
  // The Edit button and a list row's Edit link (UX-006) open the same editor, on the same rule.
  const openEdit = can('identity.users.manage')
    ? () =>
        setAction({
          title: `Edit ${name}`,
          description:
            'The saved phone number is not shown. Leave it blank to keep it, type a new one to replace it, or tick "Clear phone number" to remove it.',
          schema: 'UpdateUserRequest',
          required: ['firstName', 'lastName'],
          initial: { ...u, phoneNumber: '', clearPhoneNumber: false },
          method: 'put',
          path: userPath(id),
          submitLabel: 'Save',
          done: 'User saved',
          check: (b) => (self && b.isActive === false ? 'You cannot deactivate your own account' : undefined),
        })
    : undefined;

  return (
    <div className="space-y-5">
      <OpenEditorFromLink onOpen={openEdit} />
      <PageHeader
        title={name}
        crumbs={[{ label: 'Users', to: '/admin/users' }, { label: name }]}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={u.isActive ? 'success' : 'neutral'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
            <Badge tone="neutral">{categoryLabel(u.userCategory)}</Badge>
            {u.twoFactorEnabled ? <Badge tone="info">Two-step sign-in</Badge> : null}
          </div>
        }
        actions={
          can('identity.users.manage') ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => openEdit?.()}>
                Edit
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  setAction(
                    simple(
                      'Sign out everywhere',
                      '/revoke-sessions',
                      'All sessions ended',
                      'Ends every open session of this user. They must sign in again.',
                    ),
                  )
                }
              >
                Sign out everywhere
              </Button>
              {u.isActive ? (
                self ? null : (
                  <Button
                    variant="danger"
                    onClick={() =>
                      setAction(
                        simple(
                          'Deactivate user',
                          '/deactivate',
                          'User deactivated',
                          'The user can no longer sign in.',
                        ),
                      )
                    }
                  >
                    Deactivate
                  </Button>
                )
              ) : (
                <Button
                  onClick={() =>
                    setAction(
                      simple('Activate user', '/activate', 'User activated', 'The user can sign in again.'),
                    )
                  }
                >
                  Activate
                </Button>
              )}
            </div>
          ) : null
        }
      />
      <Card>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'User name', value: u.userName },
              { label: 'Email', value: u.email },
              { label: 'Created', value: dt(u.createdAtUtc) },
            ]}
          />
        </CardBody>
      </Card>
      <Card>
        <div className="px-5 pt-3">
          <Tabs
            label="Access"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'roles', label: 'Roles', count: u.roles.length },
              { value: 'scopes', label: 'Data scopes', count: u.scopes.length },
              { value: 'records', label: 'Record access' },
              { value: 'grants', label: 'Permissions' },
              ...(portal ? [{ value: 'portal', label: 'Portal link' }] : []),
            ]}
          />
        </div>
        <div className="p-5">
          {tab === 'roles' ? <RolesTab user={u} self={self} /> : null}
          {tab === 'scopes' ? <ScopesTab user={u} self={self} /> : null}
          {tab === 'records' ? <RecordsTab userId={id} internal={u.userCategory === 'Internal'} /> : null}
          {tab === 'grants' ? <GrantsTab user={u} self={self} /> : null}
          {tab === 'portal' ? <PortalTab user={u} /> : null}
        </div>
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

/**
 * PUT /users/{id}/roles replaces the whole set (AssignRolesRequest). Save is the default for every role,
 * System Administrator included: the server decides (backend 1121f58, ADMIN-SIMPLIFICATION-002). Only a
 * 403 HighRiskRoleRequiresApproval offers “Ask for approval”, prefilled with the refused role.
 */
function RolesTab({ user, self }: { user: UserDetail; self: boolean }) {
  const { principal } = useSession();
  const protectedSystem = isProtectedSystemIdentity(user);
  const external = isExternalCategory(user.userCategory);
  const canManage = hasPermission(principal, 'identity.roles.manage') && !self && !protectedSystem;
  const roles = useIdGet<Role[]>(`${ID}/roles`, hasPermission(principal, 'identity.roles.view'));
  const write = useAdminWrite();
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>(user.roles);
  const [approval, setApproval] = useState<Role>();
  const [saved, setSaved] = useState(false);
  const body = roleSaveBody(user, picked);
  const refused = write.error
    ? refusedRoles(addedRoles(user.roles, picked), describeAccessError(write.error).detail)
    : [];
  const roleByName = (n: string) => roles.data?.find((r) => r.name.toUpperCase() === n.toUpperCase());
  return (
    <Section title="Roles">
      {self ? (
        <p className="text-body-s text-warning">
          You can’t change your own roles. Another administrator must do it.
        </p>
      ) : protectedSystem ? (
        <p className="text-body-s text-warning">
          This is a protected system account. Its roles can’t be changed here.
        </p>
      ) : (
        <p className="text-body-s text-fg-muted">
          Tick the roles this person should have and press Save roles. Saving replaces all roles; untick every
          role to remove them all. The person is signed out and gets the new access at their next sign-in.
          {external ? ' Portal accounts cannot hold internal staff roles.' : ''}
        </p>
      )}
      <Loadable q={roles}>
        {(list) => (
          <ul className="grid gap-2 sm:grid-cols-2">
            {list.map((r) => {
              const on = picked.some((p) => p.toUpperCase() === r.name.toUpperCase());
              return (
                <li key={r.id} className="rounded-lg border border-border-subtle p-3">
                  <label className="flex items-start gap-2 text-body-s">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4"
                      disabled={!canManage}
                      checked={on}
                      onChange={() => {
                        setSaved(false);
                        write.reset();
                        setApproval(undefined);
                        setPicked(
                          on
                            ? picked.filter((x) => x.toUpperCase() !== r.name.toUpperCase())
                            : [...picked, r.name],
                        );
                      }}
                    />
                    <span>
                      <span className="font-medium">{r.name}</span>
                      {r.isSystem ? <span className="text-fg-muted"> · system</span> : null}
                      {r.description ? (
                        <span className="block text-caption text-fg-muted">{r.description}</span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </Loadable>
      {saved ? (
        <p role="status" className="text-body-s text-success">
          Roles saved. {SESSIONS_ENDED}
        </p>
      ) : null}
      {write.error ? (
        <AccessErrorNote
          error={write.error}
          approvals={refused.flatMap((n) => {
            const r = roleByName(n);
            return r ? [{ label: `Ask for approval: ${r.name}`, onClick: () => setApproval(r) }] : [];
          })}
        />
      ) : null}
      {canManage ? (
        <div className="flex gap-2">
          <Button
            disabled={!body || write.isPending}
            onClick={() =>
              body &&
              write.mutate(
                { method: 'put', path: userPath(user.id, '/roles'), body },
                {
                  onSuccess: () => {
                    setSaved(true);
                    toast({ title: 'Roles saved' });
                  },
                },
              )
            }
          >
            Save roles
          </Button>
          <Button
            variant="secondary"
            disabled={!body}
            onClick={() => {
              write.reset();
              setPicked(user.roles);
            }}
          >
            Undo changes
          </Button>
        </div>
      ) : null}
      {approval ? (
        <RequestApproval
          targetUserId={user.id}
          roleId={approval.id}
          what={`role ${approval.name}`}
          onDone={() => setApproval(undefined)}
        />
      ) : null}
    </Section>
  );
}

/** PUT /users/{id}/scopes replaces the whole list (AssignScopesRequest of UserScopeDto). */
function ScopesTab({ user, self }: { user: UserDetail; self: boolean }) {
  const { principal } = useSession();
  const canManage =
    (hasPermission(principal, 'identity.scopes.manage') ||
      hasPermission(principal, 'identity.users.manage')) &&
    !self;
  const write = useAdminWrite();
  const toast = useToast();
  const [rows, setRows] = useState<UserScope[]>(user.scopes);
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState('Branch');
  const [value, setValue] = useState('');
  const [allowed, setAllowed] = useState(true);
  const [problem, setProblem] = useState('');
  const save = (next: UserScope[]) =>
    write.mutate(
      {
        method: 'put',
        path: userPath(user.id, '/scopes'),
        body: {
          scopes: next.map((s) => ({
            scopeType: s.scopeType,
            scopeValue: s.scopeValue,
            isAllowed: s.isAllowed,
          })),
        },
      },
      {
        onSuccess: () => {
          setRows(next);
          setAdding(false);
          setValue('');
          toast({ title: 'Data scopes saved' });
        },
      },
    );
  return (
    <Section
      title="Data scopes"
      action={
        canManage && !adding ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            Add scope
          </Button>
        ) : null
      }
    >
      <p className="text-body-s text-fg-muted">
        Which branches, warehouses, customers or jobs this user’s permissions apply to.
        {self ? ' You cannot change your own scopes.' : ''}
      </p>
      <DataTable
        caption="Data scopes"
        rows={rows}
        rowKey={(s) => `${s.scopeType}:${s.scopeValue}:${String(s.isAllowed)}`}
        emptyTitle="No data scopes"
        columns={[
          { key: 't', header: 'Type', cell: (s) => s.scopeType },
          {
            key: 'v',
            header: 'Applies to',
            cell: (s) => <ResourceName type={s.scopeType} id={s.scopeValue} />,
          },
          {
            key: 'a',
            header: 'Effect',
            cell: (s) => (
              <Badge tone={s.isAllowed ? 'success' : 'danger'}>{s.isAllowed ? 'Allow' : 'Deny'}</Badge>
            ),
          },
          {
            key: 'by',
            header: 'Assigned',
            hideOnMobile: true,
            cell: (s) => `${dt(s.assignedAtUtc)} · ${d(s.assignedBy)}`,
          },
          {
            key: 'x',
            header: '',
            cell: (s) =>
              canManage ? (
                <RowActions
                  record={`${s.scopeType} scope`}
                  actions={[
                    {
                      kind: 'remove',
                      disabled: write.isPending,
                      onClick: () => save(rows.filter((r) => r !== s)),
                    },
                  ]}
                />
              ) : null,
          },
        ]}
      />
      {write.error && !adding ? <AccessErrorNote error={write.error} /> : null}
      {adding ? (
        <InlineForm
          accessError
          title="Add data scope"
          submitLabel="Save scopes"
          pending={write.isPending}
          error={write.error}
          problem={problem}
          onCancel={() => setAdding(false)}
          onSubmit={() => {
            if (!value.trim()) return setProblem('Choose the record');
            if (rows.some((r) => r.scopeType === type && r.scopeValue === value.trim()))
              return setProblem('This scope is already in the list');
            setProblem('');
            save([...rows, { scopeType: type, scopeValue: value.trim(), isAllowed: allowed }]);
          }}
        >
          <SelectField
            label="Scope type"
            required
            options={SCOPE_TYPES.map((t) => ({ value: t, label: t }))}
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setValue('');
            }}
          />
          <ResourceValueField type={type} value={value} onChange={setValue} allowAll />
          <label className="flex items-center gap-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={allowed}
              onChange={(e) => setAllowed(e.target.checked)}
            />
            Allow (untick to deny)
          </label>
        </InlineForm>
      ) : null}
    </Section>
  );
}

/** Internal resource assignments (InternalResourceAssignmentService): staff only, never Company. */
function RecordsTab({ userId, internal }: { userId: string; internal: boolean }) {
  const { principal } = useSession();
  const canManage =
    hasPermission(principal, 'identity.assignments.manage') ||
    hasPermission(principal, 'identity.users.manage');
  const q = useIdGet<ResourceAssignment[]>(userPath(userId, '/resource-assignments'));
  const write = useAdminWrite();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [revoking, setRevoking] = useState<ResourceAssignment>();
  const [reason, setReason] = useState('');
  const [type, setType] = useState('Branch');
  const [value, setValue] = useState('');
  const [problem, setProblem] = useState('');
  const cols: Column<ResourceAssignment>[] = [
    { key: 't', header: 'Type', cell: (r) => r.resourceType },
    { key: 'v', header: 'Record', cell: (r) => <ResourceName type={r.resourceType} id={r.resourceId} /> },
    {
      key: 'when',
      header: 'Assigned',
      hideOnMobile: true,
      cell: (r) => `${dt(r.assignedAtUtc)} · ${r.assignedBy}`,
    },
    {
      key: 's',
      header: 'Status',
      cell: (r) =>
        r.isActive ? (
          <Badge tone="success">Active</Badge>
        ) : (
          <div className="flex flex-col items-start gap-1">
            <Badge tone="neutral">Revoked</Badge>
            <span className="text-caption text-fg-muted">{d(r.revokeReason)}</span>
          </div>
        ),
    },
    {
      key: 'x',
      header: '',
      cell: (r) =>
        r.isActive && canManage ? (
          <RowActions
            record={`${r.resourceType} assignment`}
            actions={[{ kind: 'cancel', verb: 'Revoke', onClick: () => setRevoking(r) }]}
          />
        ) : null,
    },
  ];
  return (
    <Section
      title="Record access"
      action={
        canManage && internal && !adding ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            Assign record
          </Button>
        ) : null
      }
    >
      <p className="text-body-s text-fg-muted">
        Named records this staff member works on (for example a branch or a customer account).
        {internal ? '' : ' Only staff accounts can have record assignments.'}
      </p>
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Record access"
            rows={rows}
            rowKey={(r) => r.id}
            emptyTitle="No record assignments"
            columns={cols}
          />
        )}
      </Loadable>
      {adding ? (
        <InlineForm
          accessError
          title="Assign record"
          submitLabel="Assign"
          pending={write.isPending}
          error={write.error}
          problem={problem}
          onCancel={() => setAdding(false)}
          onSubmit={() => {
            if (!value.trim()) return setProblem('Choose the record');
            setProblem('');
            write.mutate(
              {
                method: 'post',
                path: userPath(userId, '/resource-assignments'),
                body: { resourceType: type, resourceId: value.trim() },
              },
              {
                onSuccess: () => {
                  toast({ title: 'Record assigned' });
                  setAdding(false);
                  setValue('');
                },
              },
            );
          }}
        >
          <SelectField
            label="Record type"
            required
            options={ASSIGNABLE_TYPES.map((t) => ({ value: t, label: t }))}
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setValue('');
            }}
          />
          <ResourceValueField type={type} value={value} onChange={setValue} />
        </InlineForm>
      ) : null}
      {revoking ? (
        <InlineForm
          accessError
          title={`Revoke ${revoking.resourceType} ${revoking.resourceId}`}
          submitLabel="Revoke"
          pending={write.isPending}
          error={write.error}
          onCancel={() => setRevoking(undefined)}
          onSubmit={() =>
            write.mutate(
              {
                method: 'post',
                path: `${ID}/resource-assignments/${encodeURIComponent(revoking.id)}/revoke`,
                body: { reason: reason.trim() || null },
              },
              {
                onSuccess: () => {
                  toast({ title: 'Record access revoked' });
                  setRevoking(undefined);
                  setReason('');
                },
              },
            )
          }
        >
          <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </InlineForm>
      ) : null}
    </Section>
  );
}

/** Bound grants (BoundGrantService): permissions given to the user, each limited to one scope. */
function GrantsTab({ user, self }: { user: UserDetail; self: boolean }) {
  const userId = user.id;
  const { principal } = useSession();
  const protectedSystem = isProtectedSystemIdentity(user);
  const canManage =
    hasPermission(principal, 'identity.grants.manage') || hasPermission(principal, 'identity.users.manage');
  const canGrant = canManage && !self && !protectedSystem;
  const q = useIdGet<BoundGrant[]>(userPath(userId, '/bound-grants'));
  const perms = useIdGet<Permission[]>(`${ID}/permissions`, canManage);
  const roles = useIdGet<Role[]>(`${ID}/roles`, canManage && hasPermission(principal, 'identity.roles.view'));
  const write = useAdminWrite();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [showRevoked, setShowRevoked] = useState(false);
  const [revoking, setRevoking] = useState<BoundGrant>();
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  // Removing an explicit deny restores access (R2): labelled and confirmed differently from a revoke.
  const restriction = revoking ? !revoking.isAllowed : false;
  return (
    <Section
      title="Permissions"
      action={
        canGrant ? (
          <Button
            size="sm"
            onClick={() => {
              setNotice('');
              setAdding(true);
            }}
            disabled={!perms.data}
          >
            Grant permissions
          </Button>
        ) : null
      }
    >
      <p className="text-body-s text-fg-muted">
        Permissions given to this person directly (or through one of their roles), each for the whole company
        or for one branch, warehouse, customer, vendor or job. A role on its own gives access only if the role
        has permissions mapped to it. A deny blocks a permission even if a role allows it. Changes apply after
        the person signs in again.
      </p>
      {self ? (
        <p className="text-body-s text-warning">
          You can’t grant yourself permissions or remove a restriction (deny) on your own account. Another
          administrator must do it.
        </p>
      ) : protectedSystem ? (
        <p className="text-body-s text-warning">
          This is a protected system account. Its permissions can’t be changed here.
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-body-s text-success">
          {notice}
        </p>
      ) : null}
      <label className="flex items-center gap-2 text-body-s">
        <input
          type="checkbox"
          className="size-4"
          checked={showRevoked}
          onChange={(e) => setShowRevoked(e.target.checked)}
        />
        Show revoked
      </label>
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Permissions granted"
            rows={rows.filter((r) => showRevoked || r.isActive)}
            rowKey={(r) => r.id}
            emptyTitle="No permissions granted yet"
            emptyDescription={canManage ? 'Use “Grant permissions” to give access.' : undefined}
            columns={[
              {
                key: 'p',
                header: 'Permission',
                cell: (r) => <code className="text-caption">{r.permissionCode}</code>,
              },
              {
                key: 's',
                header: 'Scope',
                cell: (r) =>
                  r.scopeType === 'Company' && r.scopeValue === COMPANY_SCOPE
                    ? 'Whole company'
                    : `${r.scopeType}: ${r.scopeValue === '*' ? 'All' : r.scopeValue}`,
              },
              { key: 'r', header: 'Via role', hideOnMobile: true, cell: (r) => d(r.roleName) },
              {
                key: 'g',
                header: 'Granted',
                hideOnMobile: true,
                cell: (r) => `${dt(r.grantedAtUtc)} · ${r.grantedBy}`,
              },
              {
                key: 'e',
                header: 'Status',
                cell: (r) => (
                  <div className="flex flex-col items-start gap-1">
                    <Badge tone={!r.isActive ? 'neutral' : r.isAllowed ? 'success' : 'danger'}>
                      {!r.isActive ? 'Revoked' : r.isAllowed ? 'Allow' : 'Deny'}
                    </Badge>
                    {r.isActive ? null : (
                      <span className="text-caption text-fg-muted">{d(r.revokeReason)}</span>
                    )}
                  </div>
                ),
              },
              {
                key: 'x',
                header: <span className="sr-only">Actions</span>,
                cell: (r) =>
                  // Own denies cannot be removed (SelfEscalationForbidden); own allows may still be given up.
                  r.isActive && canManage && !protectedSystem && (r.isAllowed || !self) ? (
                    <RowActions
                      record={r.permissionCode}
                      actions={[
                        {
                          kind: 'cancel',
                          verb: r.isAllowed ? 'Revoke' : 'Remove restriction',
                          onClick: () => {
                            write.reset();
                            setNotice('');
                            setReason('');
                            setRevoking(r);
                          },
                        },
                      ]}
                    />
                  ) : r.isActive && !r.isAllowed && self ? (
                    <span className="text-caption text-fg-muted">Another administrator must remove this</span>
                  ) : null,
              },
            ]}
          />
        )}
      </Loadable>
      {adding && perms.data ? (
        <GrantPermissionsDialog
          open={adding}
          onClose={() => setAdding(false)}
          userId={userId}
          userName={`${user.firstName} ${user.lastName}`.trim() || user.userName}
          permissions={perms.data}
          roles={roles.data ?? []}
          grants={q.data ?? []}
          onSaved={() => setNotice(`Permissions saved. ${SESSIONS_ENDED}`)}
        />
      ) : null}
      {revoking ? (
        <InlineForm
          accessError
          tone={restriction ? undefined : 'danger'}
          title={
            restriction
              ? `Remove restriction: ${revoking.permissionCode}`
              : `Revoke ${revoking.permissionCode}`
          }
          submitLabel={restriction ? 'Remove restriction' : 'Revoke'}
          pending={write.isPending}
          error={write.error}
          onCancel={() => setRevoking(undefined)}
          onSubmit={() =>
            write.mutate(
              {
                method: 'post',
                path: `${ID}/bound-grants/${encodeURIComponent(revoking.id)}/revoke`,
                body: { reason: reason.trim() || null },
              },
              {
                onSuccess: () => {
                  toast({ title: restriction ? 'Restriction removed' : 'Permission revoked' });
                  setNotice(
                    `${restriction ? 'Restriction removed.' : 'Permission revoked.'} ${SESSIONS_ENDED}`,
                  );
                  setRevoking(undefined);
                  setReason('');
                },
              },
            )
          }
        >
          {restriction ? (
            <p className="text-body-s sm:col-span-2">
              This deny currently blocks <code className="text-caption">{revoking.permissionCode}</code> for{' '}
              {user.firstName || user.userName}. Removing it gives back any access their roles or grants
              allow.
            </p>
          ) : null}
          <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </InlineForm>
      ) : null}
    </Section>
  );
}

/** Portal users act for exactly one customer or vendor (PartyBindingService). */
function PortalTab({ user }: { user: UserDetail }) {
  const { principal } = useSession();
  const canBind = hasPermission(principal, 'identity.parties.bind');
  const q = useIdGet<IdPaged<PartyBinding>>(`${ID}/party-bindings?page=1&pageSize=100`);
  const write = useAdminWrite();
  const toast = useToast();
  const party = user.userCategory === 'VendorPortal' ? PARTY_TYPES[1] : PARTY_TYPES[0];
  const [value, setValue] = useState('');
  const [revoking, setRevoking] = useState<PartyBinding>();
  const [reason, setReason] = useState('');
  const mine = (q.data?.items ?? []).filter((b) => b.userId === user.id);
  const active = mine.find((b) => b.isActive);
  return (
    <Section title="Portal link">
      <p className="text-body-s text-fg-muted">
        This portal user sees only the {party.toLowerCase()} it is linked to. A user can be linked to one{' '}
        {party.toLowerCase()} at a time.
      </p>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Portal links"
        rows={mine}
        loading={q.isPending}
        rowKey={(b) => b.id}
        emptyTitle="Not linked yet"
        columns={[
          {
            key: 'p',
            header: 'Linked to',
            cell: (b) => <ResourceName type={b.partyType} id={b.partyId} prefix />,
          },
          {
            key: 'w',
            header: 'Linked',
            hideOnMobile: true,
            cell: (b) => `${dt(b.boundAtUtc)} · ${b.boundBy}`,
          },
          {
            key: 's',
            header: 'Status',
            cell: (b) =>
              b.isActive ? (
                <Badge tone="success">Active</Badge>
              ) : (
                <Badge tone="neutral">Revoked {dt(b.revokedAtUtc)}</Badge>
              ),
          },
          {
            key: 'x',
            header: '',
            cell: (b) =>
              b.isActive && canBind ? (
                <RowActions
                  record={`${b.partyType} link`}
                  actions={[{ kind: 'cancel', verb: 'Revoke', onClick: () => setRevoking(b) }]}
                />
              ) : null,
          },
        ]}
      />
      {canBind && !active && q.data ? (
        <InlineForm
          title={`Link to a ${party.toLowerCase()}`}
          submitLabel="Link"
          pending={write.isPending}
          error={write.error}
          onCancel={() => setValue('')}
          onSubmit={() =>
            value &&
            write.mutate(
              {
                method: 'post',
                path: `${ID}/party-bindings`,
                body: { userId: user.id, partyType: party, partyId: value },
              },
              { onSuccess: () => toast({ title: 'Portal user linked' }) },
            )
          }
        >
          <ResourceValueField type={party} value={value} onChange={setValue} label={party} />
        </InlineForm>
      ) : null}
      {revoking ? (
        <InlineForm
          title="Revoke portal link"
          submitLabel="Revoke"
          pending={write.isPending}
          error={write.error}
          onCancel={() => setRevoking(undefined)}
          onSubmit={() =>
            write.mutate(
              {
                method: 'post',
                path: `${ID}/party-bindings/${encodeURIComponent(revoking.id)}/revoke`,
                body: { reason: reason.trim() || null },
              },
              {
                onSuccess: () => {
                  toast({ title: 'Portal link revoked' });
                  setRevoking(undefined);
                },
              },
            )
          }
        >
          <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </InlineForm>
      ) : null}
    </Section>
  );
}
