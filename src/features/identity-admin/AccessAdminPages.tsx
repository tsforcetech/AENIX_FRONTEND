import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { DecisionButton } from '@/shared/ui/DecisionButton';
import { RowActions } from '@/shared/ui/RowActions';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ActionDialog, Loadable, d, dt, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  ID,
  useAdminWrite,
  useIdGet,
  type IdPaged,
  type PartyBinding,
  type PrivilegeRequest,
} from './admin-api';
import { ResourceName } from './AccessForms';

const tone = (s: string): Tone =>
  (
    ({
      Pending: 'warning',
      Approved: 'success',
      Rejected: 'danger',
      Cancelled: 'neutral',
      Expired: 'neutral',
    }) as Record<string, Tone>
  )[s] ?? 'neutral';

const Denied = ({ title, what }: { title: string; what: string }) => (
  <div>
    <PageHeader title={title} />
    <StatusMessage kind="denied" title={`You do not have permission to view ${what}`} />
  </div>
);

/** Privilege approval queue — GET /privilege-requests, POST /{id}/decision. */
export function PrivilegeRequestsPage() {
  const { principal } = useSession();
  const allowed = hasPermission(principal, 'identity.approvals.manage');
  const q = useIdGet<PrivilegeRequest[]>(`${ID}/privilege-requests`, allowed);
  const write = useAdminWrite();
  const [action, setAction] = useState<ActionSpec>();
  const [status, setStatus] = useState('');
  if (!allowed) return <Denied title="Privilege approvals" what="privilege requests" />;
  const me = principal?.userId;
  const cancel = (r: PrivilegeRequest): ActionSpec => ({
    title: `Cancel request for ${r.targetUserName}`,
    description: 'The request is closed without granting anything. It stays in the history.',
    schema: 'CancelPrivilegeApprovalRequest',
    include: ['notes'],
    path: `${ID}/privilege-requests/${encodeURIComponent(r.id)}/cancel`,
    submitLabel: 'Cancel request',
    done: 'Request cancelled',
  });
  const decide = (r: PrivilegeRequest, approve: boolean): ActionSpec => ({
    title: `${approve ? 'Approve' : 'Reject'} request for ${r.targetUserName}`,
    description: approve
      ? 'Approving applies the access at once. It is refused if the role or the user changed since the request. You must have signed in with MFA.'
      : 'The requester sees your notes.',
    schema: 'PrivilegeApprovalDecisionRequest',
    include: ['notes'],
    required: approve ? [] : ['notes'],
    extra: { approve },
    path: `${ID}/privilege-requests/${encodeURIComponent(r.id)}/decision`,
    submitLabel: approve ? 'Approve' : 'Reject',
    done: approve ? 'Request approved' : 'Request rejected',
  });
  return (
    <div>
      <PageHeader
        title="Privilege approvals"
        description="Protected roles (System Administrator, Management, Finance Approver) and security permissions are applied only after an independent administrator approves them. Ordinary permissions are granted directly on the user’s Permissions tab."
      />
      <Card>
        <div className="flex flex-wrap items-end gap-3 p-4">
          <SelectField
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={[
              { value: '', label: 'All' },
              ...['Pending', 'Approved', 'Rejected', 'Cancelled'].map((s) => ({ value: s, label: s })),
            ]}
          />
        </div>
        <Loadable q={q}>
          {(rows) => (
            <DataTable
              caption="Privilege requests"
              rows={rows
                .filter((r) => !status || r.status === status)
                .sort((a, b) => Number(b.status === 'Pending') - Number(a.status === 'Pending'))}
              rowKey={(r) => r.id}
              emptyTitle="No privilege requests"
              columns={[
                {
                  key: 'who',
                  header: 'For',
                  cell: (r) => (
                    <Link
                      to="/admin/users/$userId"
                      params={{ userId: r.targetUserId }}
                      className="font-medium text-brand underline"
                    >
                      {r.targetUserName}
                    </Link>
                  ),
                },
                {
                  key: 'what',
                  header: 'Access asked',
                  cell: (r) =>
                    r.roleName
                      ? `Role ${r.roleName}`
                      : `${d(r.permissionCode)} on ${d(r.scopeType)} ${r.scopeValue === '*' ? 'All' : d(r.scopeValue)}`,
                },
                {
                  key: 'by',
                  header: 'Asked by',
                  hideOnMobile: true,
                  cell: (r) => `${r.requesterUserName} · ${dt(r.requestedAtUtc)}`,
                },
                {
                  key: 's',
                  header: 'Status',
                  cell: (r) => (
                    <div className="flex flex-col items-start gap-1">
                      <Badge tone={tone(r.status)}>{r.status}</Badge>
                      {r.reviewNotes ? (
                        <span className="text-caption text-fg-muted">{r.reviewNotes}</span>
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: 'x',
                  header: '',
                  cell: (r) => (
                    <div className="flex flex-nowrap items-center justify-end gap-1.5">
                      <RowActions
                        record={r.targetUserName}
                        actions={[
                          { kind: 'open', to: '/admin/users/$userId', params: { userId: r.targetUserId } },
                        ]}
                      />
                      {r.status === 'Pending' ? (
                        <div className="flex flex-nowrap items-center justify-end gap-1.5">
                          {r.requesterUserId === me || r.targetUserId === me ? (
                            <span className="max-w-56 text-caption text-fg-muted">
                              {r.targetUserId === me ? 'About you' : 'Raised by you'} — another administrator
                              decides
                            </span>
                          ) : (
                            <>
                              <DecisionButton
                                kind="approve"
                                label={`Approve request for ${r.targetUserName}`}
                                onClick={() => setAction(decide(r, true))}
                              />
                              <DecisionButton
                                kind="reject"
                                label={`Reject request for ${r.targetUserName}`}
                                onClick={() => setAction(decide(r, false))}
                              />
                            </>
                          )}
                          <DecisionButton
                            kind="cancel"
                            verb="Cancel request"
                            label={`Cancel request for ${r.targetUserName}`}
                            onClick={() => setAction(cancel(r))}
                          />
                        </div>
                      ) : null}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Loadable>
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

/** All portal links — GET /party-bindings (paged). Linking happens on the portal user's page. */
export function PortalAccessPage() {
  const { principal } = useSession();
  const allowed =
    hasPermission(principal, 'identity.parties.bind') || hasPermission(principal, 'identity.users.view');
  const [page, setPage] = useState(1);
  const q = useIdGet<IdPaged<PartyBinding>>(`${ID}/party-bindings?page=${page}&pageSize=25`, allowed);
  if (!allowed) return <Denied title="Portal access" what="portal links" />;
  return (
    <div>
      <PageHeader
        title="Portal access"
        description="Which customer or vendor each portal user acts for. Open a portal user to link or revoke."
      />
      <Card>
        <Loadable q={q}>
          {(p) => (
            <DataTable
              caption="Portal links"
              rows={p.items}
              rowKey={(b) => b.id}
              emptyTitle="No portal users are linked yet"
              columns={[
                {
                  key: 'u',
                  header: 'Portal user',
                  cell: (b) => (
                    <Link
                      to="/admin/users/$userId"
                      params={{ userId: b.userId }}
                      className="font-medium text-brand underline"
                    >
                      {b.userName}
                    </Link>
                  ),
                },
                {
                  key: 'p',
                  header: 'Acts for',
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
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone="neutral">Revoked</Badge>
                        <span className="text-caption text-fg-muted">{d(b.revokeReason)}</span>
                      </div>
                    ),
                },
              ]}
              footer={<Pagination page={page} pageSize={25} total={p.totalCount} onPageChange={setPage} />}
            />
          )}
        </Loadable>
      </Card>
    </div>
  );
}

/** Security audit — GET /identity/audit?actor=&action= (SecurityAuditEvents rows). */
export function SecurityAuditPage() {
  const { principal } = useSession();
  const allowed = hasPermission(principal, 'identity.audit.view');
  const [page, setPage] = useState(1);
  const [actor, setActor] = useState('');
  const [act, setAct] = useState('');
  const [applied, setApplied] = useState({ actor: '', action: '' });
  const qs = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (applied.actor) qs.set('actor', applied.actor);
  if (applied.action) qs.set('action', applied.action);
  const q = useIdGet<IdPaged<Row>>(`${ID}/audit?${qs.toString()}`, allowed);
  if (!allowed) return <Denied title="Security audit" what="the security audit" />;
  return (
    <div>
      <PageHeader
        title="Security audit"
        description="Sign-ins, access changes and refusals recorded by the server. Read only."
      />
      <Card>
        <form
          className="flex flex-wrap items-end gap-3 border-b border-border-subtle p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setApplied({ actor: actor.trim(), action: act.trim() });
          }}
        >
          <div className="w-72">
            <TextField label="Actor user id" value={actor} onChange={(e) => setActor(e.target.value)} />
          </div>
          <div className="w-72">
            <TextField
              label="Action"
              value={act}
              onChange={(e) => setAct(e.target.value)}
              hint="Exact code, e.g. identity.user.roles_assigned"
            />
          </div>
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        <Loadable q={q}>
          {(p) => (
            <DataTable
              caption="Security audit events"
              rows={p.items}
              rowKey={(r) => String(r.EventId ?? r.eventId ?? r.Id ?? r.id)}
              emptyTitle="No events"
              columns={[
                { key: 't', header: 'When', cell: (r) => dt(r.TimestampUtc ?? r.timestampUtc) },
                {
                  key: 'a',
                  header: 'Action',
                  cell: (r) => <code className="text-caption">{d(r.Action ?? r.action)}</code>,
                },
                {
                  key: 'd',
                  header: 'Decision',
                  cell: (r) => {
                    const v = String(r.Decision ?? r.decision ?? '');
                    return (
                      <Badge tone={v === 'Allow' ? 'success' : v ? 'danger' : 'neutral'}>{v || '—'}</Badge>
                    );
                  },
                },
                {
                  key: 'who',
                  header: 'Actor',
                  hideOnMobile: true,
                  cell: (r) => d(r.ActorUserId ?? r.actorUserId),
                },
                {
                  key: 'res',
                  header: 'Resource',
                  hideOnMobile: true,
                  cell: (r) => `${d(r.ResourceType ?? r.resourceType)} ${d(r.ResourceId ?? r.resourceId)}`,
                },
                {
                  key: 'why',
                  header: 'Reason',
                  hideOnMobile: true,
                  cell: (r) => d(r.ReasonCode ?? r.reasonCode),
                },
              ]}
              footer={<Pagination page={page} pageSize={25} total={p.totalCount} onPageChange={setPage} />}
            />
          )}
        </Loadable>
      </Card>
    </div>
  );
}
