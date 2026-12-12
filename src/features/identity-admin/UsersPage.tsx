import { useNavigate } from '@tanstack/react-router';
import { MailPlus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { ListToolbar } from '@/shared/ui/ListToolbar';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, type ActionSpec } from '@/features/ops-shared/ops-ui';
import { ID, USER_CATEGORIES, categoryLabel, useAdminWrite, useUsers, type AdminUser } from './admin-api';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH } from '@/shared/ui/edit-link';
import { activateUser, deactivateUser } from './UserDetailPage';

const PAGE_SIZE = 25;

const columns: Column<AdminUser>[] = [
  {
    key: 'user',
    header: 'User',
    cell: (u) => (
      <div>
        <p className="font-medium">{`${u.firstName} ${u.lastName}`.trim() || u.userName}</p>
        <p className="text-caption text-fg-muted">
          {u.userName} · {u.email}
        </p>
      </div>
    ),
  },
  { key: 'cat', header: 'Type', hideOnMobile: true, cell: (u) => categoryLabel(u.userCategory) },
  {
    key: 'roles',
    header: 'Roles',
    hideOnMobile: true,
    cell: (u) => (u.roles.length ? u.roles.join(', ') : <span className="text-fg-muted">None</span>),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (u) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={u.isActive ? 'success' : 'neutral'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
        {u.twoFactorEnabled ? <span className="text-caption text-fg-muted">Two-step sign-in on</span> : null}
      </div>
    ),
  },
];

const CATEGORY_TABS = ['All', ...USER_CATEGORIES].map((c) => ({
  value: c,
  label: c === 'All' ? 'All' : categoryLabel(c),
}));

const ROLES_HINT = 'Roles are given on the user page, which opens next.';

/** M076 user register (live). */
export function UsersPage() {
  const { principal } = useSession();
  const navigate = useNavigate();
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<ActionSpec>();
  const write = useAdminWrite();
  const list = useUsers({ search, category, page, pageSize: PAGE_SIZE });
  const canManage = hasPermission(principal, 'identity.users.manage');

  if (!hasPermission(principal, 'identity.users.view'))
    return (
      <div>
        <PageHeader title="Users" />
        <StatusMessage kind="denied" title="You do not have permission to view users" />
      </div>
    );

  const base = {
    choices: { userCategory: USER_CATEGORIES },
    initial: { userCategory: 'Internal' },
    required: ['userName', 'email', 'firstName', 'lastName', 'userCategory'],
    check: (b: Record<string, unknown>) =>
      typeof b.email === 'string' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)
        ? 'Enter a valid email'
        : undefined,
  };
  // Roles are set on the user page, where high-risk roles can be sent for independent approval.
  const open = (id: unknown) => {
    if (typeof id === 'string' && id) void navigate({ to: '/admin/users/$userId', params: { userId: id } });
  };

  return (
    <div>
      <PageHeader
        title="Users"
        description="Staff and portal accounts. Connected to the AENIX server."
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                icon={<UserPlus aria-hidden="true" />}
                onClick={() =>
                  setAction({
                    ...base,
                    title: 'Create user with a password',
                    description: `Use only when the person cannot receive an invitation email. ${ROLES_HINT}`,
                    schema: 'CreateUserRequest',
                    required: [...base.required, 'password'],
                    exclude: ['roles'],
                    extra: { roles: null },
                    path: `${ID}/users`,
                    submitLabel: 'Create user',
                    done: 'User created',
                    onDone: (r) => open(r?.id),
                  })
                }
              >
                Create
              </Button>
              <Button
                icon={<MailPlus aria-hidden="true" />}
                onClick={() =>
                  setAction({
                    ...base,
                    title: 'Invite user',
                    description: `The person gets an email to set their own password. ${ROLES_HINT}`,
                    schema: 'InviteUserRequest',
                    exclude: ['roles'],
                    extra: { roles: null },
                    path: `${ID}/users/invite`,
                    submitLabel: 'Send invitation',
                    done: 'Invitation created',
                    onDone: (r) => open(r?.userId),
                  })
                }
              >
                Invite user
              </Button>
            </div>
          ) : null
        }
      />
      <Card>
        <ListToolbar
          tabs={CATEGORY_TABS}
          status={category}
          onStatus={(s) => {
            setCategory(s);
            setPage(1);
          }}
          search={search}
          onSearch={(s) => {
            setSearch(s);
            setPage(1);
          }}
          searchPlaceholder="Search user name or email"
        />
        {list.error ? (
          <div className="p-5">
            <ErrorNote error={list.error} />
          </div>
        ) : (
          <DataTable
            caption="Users"
            columns={[
              ...columns,
              actionsColumn<AdminUser>(
                (u) => u.userName,
                (u) => [
                  { kind: 'open', to: '/admin/users/$userId', params: { userId: u.id } },
                  // Same rules as the user page: identity.users.manage; nobody deactivates themselves.
                  canManage && {
                    kind: 'edit',
                    to: '/admin/users/$userId',
                    params: { userId: u.id },
                    search: EDIT_SEARCH,
                  },
                  canManage &&
                    (u.isActive
                      ? principal?.userId !== u.id && {
                          kind: 'deactivate',
                          onClick: () => setAction(deactivateUser(u.id)),
                        }
                      : { kind: 'activate', onClick: () => setAction(activateUser(u.id)) }),
                ],
              ),
            ]}
            rows={list.data?.items}
            loading={list.isPending}
            rowKey={(u) => u.id}
            onRowClick={(u) => void navigate({ to: '/admin/users/$userId', params: { userId: u.id } })}
            emptyTitle={search || category !== 'All' ? 'No users match' : 'No users yet'}
            footer={
              list.data ? (
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={list.data.totalCount}
                  onPageChange={setPage}
                />
              ) : undefined
            }
          />
        )}
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}
