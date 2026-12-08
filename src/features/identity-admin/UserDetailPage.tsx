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
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, Loadable, Section, d, dt, type ActionSpec } from '@/features/ops-shared/ops-ui';
import { InlineForm, RequestApproval, ResourceValueField } from './AccessForms';
import {
  ASSIGNABLE_TYPES,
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

/** GET /users/{id} (IdentityEndpoints.cs L753–L766): the user plus roles and scopes. */
type UserDetail = AdminUser & { scopes: UserScope[]; createdAtUtc: string };

const isHighRiskRefusal = (e: unknown) =>
  !!e &&
  typeof e === 'object' &&
  'problem' in e &&
  /RequiresApproval/.test(String((e as { problem: { code?: string } }).problem.code));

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
  const simple = (title: string, sub: string, done: string, description: string): ActionSpec => ({
    title,
    description,
    schema: 'RevokePartyBindingRequest', // no body is read; an empty object is sent
    include: [],
    extra: {},
    path: userPath(id, sub),
    submitLabel: title.split(' ')[0] ?? title,
    done,
  });

  return (
    <div className="space-y-5">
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
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: `Edit ${name}`,
                    description:
                      'The server does not return the current phone number, so saving replaces it with what you enter here (blank clears it).',
                    schema: 'UpdateUserRequest',
                    required: ['firstName', 'lastName'],
                    initial: { ...u, phoneNumber: '' },
                    method: 'put',
                    path: userPath(id),
                    submitLabel: 'Save',
                    done: 'User saved',
                    check: (b) =>
                      self && b.isActive === false ? 'You cannot deactivate your own account' : undefined,
                  })
                }
              >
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
              { value: 'grants', label: 'Scoped permissions' },
              ...(portal ? [{ value: 'portal', label: 'Portal link' }] : []),
            ]}
          />
        </div>
        <div className="p-5">
          {tab === 'roles' ? <RolesTab user={u} self={self} /> : null}
          {tab === 'scopes' ? <ScopesTab user={u} self={self} /> : null}
          {tab === 'records' ? <RecordsTab userId={id} internal={u.userCategory === 'Internal'} /> : null}
          {tab === 'grants' ? <GrantsTab userId={id} /> : null}
          {tab === 'portal' ? <PortalTab user={u} /> : null}
        </div>
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

/** PUT /users/{id}/roles replaces the whole set (AssignRolesRequest). */
function RolesTab({ user, self }: { user: UserDetail; self: boolean }) {
  const { principal } = useSession();
  const canManage = hasPermission(principal, 'identity.roles.manage');
  const roles = useIdGet<Role[]>(`${ID}/roles`, hasPermission(principal, 'identity.roles.view'));
  const write = useAdminWrite();
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>(user.roles);
  const [approval, setApproval] = useState<Role>();
  const changed = picked.slice().sort().join('|') !== user.roles.slice().sort().join('|');
  const refusedHighRisk = isHighRiskRefusal(write.error);
  return (
    <Section title="Roles">
      <p className="text-body-s text-fg-muted">
        Saving replaces all roles and signs the user out of open sessions. Roles with high-risk permissions
        need independent approval: use “Ask for approval”.{self ? ' You cannot raise your own access.' : ''}
      </p>
      <Loadable q={roles}>
        {(list) => (
          <ul className="grid gap-2 sm:grid-cols-2">
            {list.map((r) => {
              const on = picked.includes(r.name);
              return (
                <li
                  key={r.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-border-subtle p-3"
                >
                  <label className="flex items-start gap-2 text-body-s">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4"
                      disabled={!canManage}
                      checked={on}
                      onChange={() =>
                        setPicked(on ? picked.filter((x) => x !== r.name) : [...picked, r.name])
                      }
                    />
                    <span>
                      <span className="font-medium">{r.name}</span>
                      {r.isSystem ? <span className="text-fg-muted"> · system</span> : null}
                      {r.description ? (
                        <span className="block text-caption text-fg-muted">{r.description}</span>
                      ) : null}
                    </span>
                  </label>
                  {!user.roles.includes(r.name) && canManage && !self ? (
                    <Button size="sm" variant="ghost" onClick={() => setApproval(r)}>
                      Ask for approval
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Loadable>
      {write.error ? <ErrorNote error={write.error} /> : null}
      {refusedHighRisk ? (
        <p className="text-body-s text-fg-muted">Use “Ask for approval” on the high-risk role instead.</p>
      ) : null}
      {canManage ? (
        <div className="flex gap-2">
          <Button
            disabled={!changed || write.isPending}
            onClick={() =>
              write.mutate(
                { method: 'put', path: userPath(user.id, '/roles'), body: { roleNames: picked } },
                { onSuccess: () => toast({ title: 'Roles saved' }) },
              )
            }
          >
            Save roles
          </Button>
          <Button variant="secondary" disabled={!changed} onClick={() => setPicked(user.roles)}>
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
          { key: 'v', header: 'Value', cell: (s) => (s.scopeValue === '*' ? 'All' : s.scopeValue) },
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
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={write.isPending}
                  onClick={() => save(rows.filter((r) => r !== s))}
                >
                  Remove
                </Button>
              ) : null,
          },
        ]}
      />
      {write.error && !adding ? <ErrorNote error={write.error} /> : null}
      {adding ? (
        <InlineForm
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
    { key: 'v', header: 'Record', cell: (r) => r.resourceId },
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
          <Button size="sm" variant="ghost" onClick={() => setRevoking(r)}>
            Revoke
          </Button>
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

/** Bound grants (BoundGrantService): one permission limited to one scope, allow or deny. */
function GrantsTab({ userId }: { userId: string }) {
  const { principal } = useSession();
  const canManage =
    hasPermission(principal, 'identity.grants.manage') || hasPermission(principal, 'identity.users.manage');
  const q = useIdGet<BoundGrant[]>(userPath(userId, '/bound-grants'));
  const perms = useIdGet<Permission[]>(`${ID}/permissions`, canManage);
  const roles = useIdGet<Role[]>(`${ID}/roles`, canManage && hasPermission(principal, 'identity.roles.view'));
  const write = useAdminWrite();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [approval, setApproval] = useState(false);
  const [revoking, setRevoking] = useState<BoundGrant>();
  const [reason, setReason] = useState('');
  const [form, setForm] = useState({
    roleId: '',
    permissionCode: '',
    scopeType: 'Branch',
    scopeValue: '',
    isAllowed: true,
  });
  const [problem, setProblem] = useState('');
  const highRisk = perms.data?.find((p) => p.code === form.permissionCode)?.isHighRisk;
  return (
    <Section
      title="Scoped permissions"
      action={
        canManage && !adding ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            Grant permission
          </Button>
        ) : null
      }
    >
      <p className="text-body-s text-fg-muted">
        A single permission limited to one record, for example “approve purchase orders” for one branch only.
      </p>
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Scoped permissions"
            rows={rows}
            rowKey={(r) => r.id}
            emptyTitle="No scoped permissions"
            columns={[
              {
                key: 'p',
                header: 'Permission',
                cell: (r) => <code className="text-caption">{r.permissionCode}</code>,
              },
              {
                key: 's',
                header: 'Scope',
                cell: (r) => `${r.scopeType}: ${r.scopeValue === '*' ? 'All' : r.scopeValue}`,
              },
              { key: 'r', header: 'Via role', hideOnMobile: true, cell: (r) => d(r.roleName) },
              {
                key: 'e',
                header: 'Status',
                cell: (r) => (
                  <div className="flex flex-col items-start gap-1">
                    <Badge tone={r.isAllowed ? 'success' : 'danger'}>{r.isAllowed ? 'Allow' : 'Deny'}</Badge>
                    {r.isActive ? null : (
                      <span className="text-caption text-fg-muted">Revoked: {d(r.revokeReason)}</span>
                    )}
                  </div>
                ),
              },
              {
                key: 'x',
                header: '',
                cell: (r) =>
                  r.isActive && canManage ? (
                    <Button size="sm" variant="ghost" onClick={() => setRevoking(r)}>
                      Revoke
                    </Button>
                  ) : null,
              },
            ]}
          />
        )}
      </Loadable>
      {adding ? (
        <InlineForm
          title="Grant a scoped permission"
          submitLabel="Grant"
          pending={write.isPending}
          error={write.error}
          problem={problem}
          onCancel={() => setAdding(false)}
          onSubmit={() => {
            if (!form.permissionCode || !form.scopeValue.trim())
              return setProblem('Choose the permission and the record');
            setProblem('');
            write.mutate(
              {
                method: 'post',
                path: userPath(userId, '/bound-grants'),
                body: { ...form, roleId: form.roleId || null, scopeValue: form.scopeValue.trim() },
              },
              {
                onSuccess: () => {
                  toast({ title: 'Permission granted' });
                  setAdding(false);
                },
              },
            );
          }}
        >
          <SelectField
            label="Permission"
            required
            placeholder={perms.isPending ? 'Loading…' : 'Choose…'}
            options={(perms.data ?? []).map((p) => ({
              value: p.code,
              label: `${p.code}${p.isHighRisk ? ' (high risk)' : ''}`,
            }))}
            value={form.permissionCode}
            onChange={(e) => setForm({ ...form, permissionCode: e.target.value })}
            hint={
              highRisk
                ? 'High-risk: the server may require independent approval — use “Ask for approval”.'
                : undefined
            }
          />
          <SelectField
            label="Via role (optional)"
            options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))}
            value={form.roleId}
            onChange={(e) => setForm({ ...form, roleId: e.target.value })}
          />
          <SelectField
            label="Scope type"
            required
            options={SCOPE_TYPES.map((t) => ({ value: t, label: t }))}
            value={form.scopeType}
            onChange={(e) => setForm({ ...form, scopeType: e.target.value, scopeValue: '' })}
          />
          <ResourceValueField
            type={form.scopeType}
            value={form.scopeValue}
            onChange={(v) => setForm({ ...form, scopeValue: v })}
          />
          <label className="flex items-center gap-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={form.isAllowed}
              onChange={(e) => setForm({ ...form, isAllowed: e.target.checked })}
            />
            Allow (untick to deny)
          </label>
          {form.permissionCode && form.scopeValue ? (
            <div className="sm:col-span-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setApproval(true)}>
                Ask for approval instead
              </Button>
            </div>
          ) : null}
        </InlineForm>
      ) : null}
      {approval ? (
        <RequestApproval
          targetUserId={userId}
          permissionCode={form.permissionCode}
          scopeType={form.scopeType}
          scopeValue={form.scopeValue}
          what={`${form.permissionCode} on ${form.scopeType} ${form.scopeValue}`}
          onDone={() => {
            setApproval(false);
            setAdding(false);
          }}
        />
      ) : null}
      {revoking ? (
        <InlineForm
          title={`Revoke ${revoking.permissionCode}`}
          submitLabel="Revoke"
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
                  toast({ title: 'Permission revoked' });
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
          { key: 'p', header: 'Linked to', cell: (b) => `${b.partyType} ${b.partyId}` },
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
                <Button size="sm" variant="ghost" onClick={() => setRevoking(b)}>
                  Revoke
                </Button>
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
