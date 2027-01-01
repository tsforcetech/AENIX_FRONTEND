import { useNavigate, useParams } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { AccessErrorNote } from './AccessForms';
import { buildRolePermissionCodes } from './access-rules';
import { ActionDialog, Loadable, type ActionSpec } from '@/features/ops-shared/ops-ui';
import { ID, rolePath, useAdminWrite, useIdGet, type Permission, type Role } from './admin-api';
import { actionsColumn } from '@/shared/ui/RowActions';

/** M077 roles (live): GET/POST /identity/roles (RoleDto, CreateRoleRequest). */
/** PUT /roles/{id} — rename/describe a custom role (list row and role page). */
const editRoleSpec = (r: Role): ActionSpec => ({
  title: `Edit ${r.name}`,
  schema: 'UpdateRoleRequest',
  required: ['name'],
  initial: { ...r },
  method: 'put',
  path: rolePath(r.id),
  submitLabel: 'Save',
  done: 'Role saved',
});

/** DELETE /roles/{id}, confirmed. The server refuses a role that active users still hold. */
function DeleteRoleDialog({
  role,
  onClose,
  onDeleted,
}: {
  role: Role;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const write = useAdminWrite();
  const toast = useToast();
  return (
    <Dialog open onClose={onClose} title={`Delete role ${role.name}?`}>
      <div className="space-y-4">
        <p className="text-body-s">
          This cannot be undone. The server refuses to delete a role that active users still hold.
        </p>
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button
            variant="danger"
            disabled={write.isPending}
            onClick={() =>
              write.mutate(
                { method: 'delete', path: rolePath(role.id) },
                {
                  onSuccess: () => {
                    toast({ title: 'Role deleted' });
                    onClose();
                    onDeleted?.();
                  },
                },
              )
            }
          >
            Delete role
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Keep role
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function RolesPage() {
  const { principal } = useSession();
  const navigate = useNavigate();
  const q = useIdGet<Role[]>(`${ID}/roles`, hasPermission(principal, 'identity.roles.view'));
  const write = useAdminWrite();
  const [action, setAction] = useState<ActionSpec>();
  const [deleting, setDeleting] = useState<Role>();
  const canManage = hasPermission(principal, 'identity.roles.manage');
  if (!hasPermission(principal, 'identity.roles.view'))
    return (
      <div>
        <PageHeader title="Roles & permissions" />
        <StatusMessage kind="denied" title="You do not have permission to view roles" />
      </div>
    );
  return (
    <div>
      <PageHeader
        title="Roles & permissions"
        description="Roles bundle permissions; users get roles. System roles cannot be renamed or deleted."
        actions={
          hasPermission(principal, 'identity.roles.manage') ? (
            <Button
              icon={<Plus aria-hidden="true" />}
              onClick={() =>
                setAction({
                  title: 'New role',
                  schema: 'CreateRoleRequest',
                  required: ['name'],
                  path: `${ID}/roles`,
                  submitLabel: 'Create role',
                  done: 'Role created',
                  onDone: (r) => {
                    if (typeof r?.id === 'string')
                      void navigate({ to: '/admin/roles/$roleId', params: { roleId: r.id } });
                  },
                })
              }
            >
              New role
            </Button>
          ) : null
        }
      />
      <Card>
        <Loadable q={q}>
          {(rows) => (
            <DataTable
              caption="Roles"
              rows={rows}
              rowKey={(r) => r.id}
              onRowClick={(r) => void navigate({ to: '/admin/roles/$roleId', params: { roleId: r.id } })}
              emptyTitle="No roles"
              columns={[
                { key: 'n', header: 'Role', cell: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'd', header: 'Description', hideOnMobile: true, cell: (r) => r.description ?? '—' },
                {
                  key: 's',
                  header: 'Kind',
                  cell: (r) => (
                    <Badge tone={r.isSystem ? 'info' : 'neutral'}>{r.isSystem ? 'System' : 'Custom'}</Badge>
                  ),
                },
                actionsColumn<Role>(
                  (r) => r.name,
                  (r) => [
                    { kind: 'open', to: '/admin/roles/$roleId', params: { roleId: r.id } },
                    // Same rule as the role page: custom roles only, identity.roles.manage.
                    canManage && !r.isSystem && { kind: 'edit', onClick: () => setAction(editRoleSpec(r)) },
                    canManage && !r.isSystem && { kind: 'delete', onClick: () => setDeleting(r) },
                  ],
                ),
              ]}
            />
          )}
        </Loadable>
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      {deleting ? <DeleteRoleDialog role={deleting} onClose={() => setDeleting(undefined)} /> : null}
    </div>
  );
}

/** Role detail: rename/describe (not system), delete (not system, not assigned), permission set. */
export function RoleDetailPage() {
  const { roleId } = useParams({ strict: false });
  const id = String(roleId ?? '');
  const { principal } = useSession();
  const navigate = useNavigate();
  const canManage = hasPermission(principal, 'identity.roles.manage');
  const role = useIdGet<Role>(rolePath(id));
  const write = useAdminWrite();
  const [action, setAction] = useState<ActionSpec>();
  const [deleting, setDeleting] = useState(false);
  if (role.error)
    return (
      <div>
        <PageHeader
          title="Role"
          crumbs={[{ label: 'Roles & permissions', to: '/admin/roles' }, { label: 'Role' }]}
        />
        <ErrorNote error={role.error} />
      </div>
    );
  if (!role.data) return <StatusMessage kind="loading" title="Loading role…" />;
  const r = role.data;
  return (
    <div className="space-y-5">
      <PageHeader
        title={r.name}
        description={r.description ?? undefined}
        crumbs={[{ label: 'Roles & permissions', to: '/admin/roles' }, { label: r.name }]}
        meta={
          <Badge tone={r.isSystem ? 'info' : 'neutral'}>{r.isSystem ? 'System role' : 'Custom role'}</Badge>
        }
        actions={
          canManage && !r.isSystem ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setAction(editRoleSpec(r))}>
                Edit
              </Button>
              <Button
                variant="danger"
                disabled={write.isPending}
                onClick={() => {
                  write.reset();
                  setDeleting(true);
                }}
              >
                Delete
              </Button>
            </div>
          ) : null
        }
      />
      {deleting ? (
        <DeleteRoleDialog
          role={r}
          onClose={() => setDeleting(false)}
          onDeleted={() => void navigate({ to: '/admin/roles' })}
        />
      ) : null}
      <PermissionMatrix
        roleId={id}
        canManage={canManage}
        heldByMe={!!principal?.roles?.some((x) => x.toUpperCase() === r.name.toUpperCase())}
      />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

/**
 * GET/PUT /roles/{id}/permissions (codes) against the catalogue GET /identity/permissions. Save sends the
 * complete list directly, high-risk codes included (isHighRisk is only a badge; backend 1121f58). A refusal
 * is explained; HighRiskPermissionRequiresApproval has no privilege-request form (the request needs a target
 * user), so it is explained without an approval offer.
 */
function PermissionMatrix({
  roleId,
  canManage,
  heldByMe,
}: {
  roleId: string;
  canManage: boolean;
  heldByMe: boolean;
}) {
  const catalogue = useIdGet<Permission[]>(`${ID}/permissions`);
  const held = useIdGet<string[]>(rolePath(roleId, '/permissions'));
  const write = useAdminWrite();
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>();
  const [filter, setFilter] = useState('');
  const [saved, setSaved] = useState(false);
  const current = picked ?? held.data ?? [];
  const groups = useMemo(() => {
    const m = new Map<string, Permission[]>();
    for (const p of catalogue.data ?? []) {
      if (filter && !`${p.code} ${p.description}`.toLowerCase().includes(filter.toLowerCase())) continue;
      m.set(p.module, [...(m.get(p.module) ?? []), p]);
    }
    return [...m.entries()];
  }, [catalogue.data, filter]);
  const changed =
    picked !== undefined && picked.slice().sort().join('|') !== (held.data ?? []).slice().sort().join('|');
  const toggle = (code: string) => {
    setSaved(false);
    write.reset();
    setPicked(current.includes(code) ? current.filter((c) => c !== code) : [...current, code]);
  };
  return (
    <Card>
      <CardBody>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-title-s font-semibold">Permissions</h2>
            <p className="text-body-s text-fg-muted">
              {current.length} selected. Tick or untick and press Save permissions. Everyone holding this role
              is signed out and gets the new access at their next sign-in.
            </p>
          </div>
          <div className="w-64">
            <TextField
              label="Find a permission"
              placeholder="e.g. invoice, fleet"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        </div>
        {heldByMe && canManage ? (
          <p className="mb-3 text-body-s text-warning">
            You hold this role yourself. You can remove permissions, but the server refuses adding permissions
            you don’t already have.
          </p>
        ) : null}
        {catalogue.error || held.error ? <ErrorNote error={catalogue.error ?? held.error} /> : null}
        {!catalogue.data || !held.data ? (
          <StatusMessage kind="loading" title="Loading permissions…" />
        ) : (
          <div className="space-y-5">
            {groups.map(([module, perms]) => (
              <fieldset key={module}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-body font-semibold capitalize">
                    {module}{' '}
                    <span className="text-caption font-normal text-fg-muted">
                      ({perms.filter((p) => current.includes(p.code)).length} of {perms.length})
                    </span>
                  </legend>
                  {canManage ? (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Tick all ${module} permissions`}
                        onClick={() => setPicked([...new Set([...current, ...perms.map((p) => p.code)])])}
                      >
                        Tick all
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Clear ${module} permissions`}
                        onClick={() => setPicked(current.filter((c) => !perms.some((p) => p.code === c)))}
                      >
                        Clear
                      </Button>
                    </div>
                  ) : null}
                </div>
                <ul className="grid gap-2 md:grid-cols-2">
                  {perms.map((p) => (
                    <li key={p.code}>
                      <label className="flex items-start gap-2 text-body-s">
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4"
                          disabled={!canManage}
                          checked={current.includes(p.code)}
                          onChange={() => toggle(p.code)}
                        />
                        <span>
                          <span className="font-medium">{p.description || p.code}</span>
                          {p.isHighRisk ? (
                            <Badge tone="warning" className="ml-2">
                              High risk
                            </Badge>
                          ) : null}
                          <code className="block text-caption text-fg-muted">{p.code}</code>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            ))}
            {groups.length === 0 ? <p className="text-body-s text-fg-muted">No permissions match.</p> : null}
          </div>
        )}
        {saved ? (
          <p role="status" className="mt-3 text-body-s text-success">
            Permissions saved. Users holding this role had their sessions ended; they must sign in again to
            get the new access.
          </p>
        ) : null}
        {write.error ? (
          <div className="mt-3">
            <AccessErrorNote error={write.error} />
          </div>
        ) : null}
        {canManage ? (
          <div className="mt-4 flex gap-2">
            <Button
              disabled={!changed || write.isPending}
              onClick={() =>
                write.mutate(
                  {
                    method: 'put',
                    path: rolePath(roleId, '/permissions'),
                    body: { permissionCodes: buildRolePermissionCodes(held.data ?? [], current) },
                  },
                  {
                    onSuccess: () => {
                      toast({ title: 'Permissions saved' });
                      setSaved(true);
                      setPicked(undefined);
                    },
                  },
                )
              }
            >
              Save permissions
            </Button>
            <Button variant="secondary" disabled={!changed} onClick={() => setPicked(undefined)}>
              Undo changes
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
