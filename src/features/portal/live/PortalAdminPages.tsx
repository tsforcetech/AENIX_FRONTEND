import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { MailPlus, PauseCircle, Send, Share2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge, StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SelectField, TextareaField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { RowActions } from '@/shared/ui/RowActions';
import { formatDate, formatDateTime } from '@/shared/utils/format';
import { newIdempotencyKey, useOpsWrite } from '@/features/ops-shared/ops-ui';
import { canResendInvitation, deliveryState } from '@/features/notifications/delivery-state';
import { PickField } from '@/features/master-data/master-ui';
import { useLookup } from '@/features/master-data/master-api';
import { ResourceName } from '@/features/identity-admin/AccessForms';
import { ID, type AdminUser, type IdPaged, type Role } from '@/features/identity-admin/admin-api';
import { JOBS, type JobListItem } from '@/features/ops-jobs/jobs-api';
import { POS, type PurchaseOrderListItem } from '@/features/ops-purchase-orders/po-api';
import {
  PORTAL,
  qs,
  readFileBase64,
  type Paged,
  type PortalMembership,
  type SharedDocument,
} from './portal-api';
import {
  canProcess,
  canReview,
  contentTypeFor,
  fileSize,
  num,
  REVIEW_ACTIONS,
  safeFileName,
  submissionTypeLabel,
  uploadProblem,
} from './portal-logic';
import {
  ConfirmDialog,
  FileField,
  FormDialog,
  PortalError,
  formGrid,
  orNull,
  type ConfirmSpec,
} from './portal-ui';

/**
 * Internal portal administration (FE-INT-07-E) — staff only; /api/v1/portal/admin/* refuses
 * external users (ExternalUserIsolationMiddleware + PortalAuthorizationService). Permission codes
 * (V000033) only shape the UI; the server authorises every call.
 */
export const PA = {
  view: 'portal.admin.view',
  invitations: 'portal.admin.invitations.manage',
  memberships: 'portal.admin.memberships.manage',
  documents: 'portal.admin.documents.manage',
  documentsView: 'portal.documents.view',
  submissionsView: 'portal.admin.submissions.view',
  submissionsReview: 'portal.admin.submissions.review',
  submissionsProcess: 'portal.admin.submissions.process',
} as const;

const KEY = ['portal-admin'] as const;
const A = `${PORTAL}/admin`;

interface Invitation {
  id: string;
  companyId: string;
  partyType: string;
  partyId: string;
  invitedEmail: string;
  invitedName: string;
  userCategory: string;
  roleId: string;
  status: string;
  expiresAtUtc: string;
  targetUserId: string | null;
  acceptedAtUtc: string | null;
  resentCount: number | string;
  lastSentAtUtc: string | null;
  deliveryOutcome: string;
  createdAtUtc: string;
}

export interface SubmissionDetail {
  id: string;
  companyId: string;
  partyType: string;
  partyId: string;
  submissionType: string;
  sourceEntityType: string | null;
  sourceEntityId: string | null;
  sourceVersion: number | string | null;
  status: string;
  payloadJson: string;
  submittedByUserId: string;
  submittedAtUtc: string;
  assignedReviewerUserId: string | null;
  reviewedByUserId: string | null;
  reviewedAtUtc: string | null;
  reviewNotes: string | null;
  clarificationPrompt: string | null;
  rejectionReason: string | null;
  processedByUserId: string | null;
  processedAtUtc: string | null;
  resultingEntityType: string | null;
  resultingEntityId: string | null;
  resultingDocumentNumber: string | null;
  processingError: string | null;
  processingAttemptCount: number | string;
}

function useAdminGet<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: [...KEY, path],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

function useCan() {
  const { principal } = useSession();
  return (code: string) => hasPermission(principal, code);
}

const PARTY_TYPES = [
  { value: 'Customer', label: 'Customer' },
  { value: 'Vendor', label: 'Vendor' },
];

function PartyPicker({
  type,
  value,
  onChange,
  error,
}: {
  type: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const can = useCan();
  const resource = type === 'Vendor' ? 'vendors' : 'customers';
  const lookup = useLookup(
    resource,
    'id',
    !!type && can(type === 'Vendor' ? 'master.vendor.view' : 'master.customer.view'),
  );
  if (!type) return null;
  return (
    <PickField
      label={type}
      required
      searchable
      error={error ?? (lookup.isError ? 'The list could not be loaded.' : undefined)}
      placeholder={lookup.isPending ? 'Loading…' : 'Type to search…'}
      hint={lookup.data?.truncated ? 'Showing the first 100 — type to search them.' : undefined}
      options={(lookup.data?.options ?? []).filter((o) => !o.inactive)}
      value={value}
      onChange={onChange}
    />
  );
}

function Denied({ title }: { title: string }) {
  return (
    <div>
      <PageHeader title={title} />
      <StatusMessage
        kind="denied"
        title="You do not have access to this"
        description="Portal administration needs a portal administration permission."
      />
    </div>
  );
}

// ---------------------------------------------------------------- page
type Tab = 'invitations' | 'memberships' | 'documents' | 'submissions';

export function PortalAdminPage() {
  const can = useCan();
  const tabs = [
    { value: 'invitations', label: 'Invitations', ok: can(PA.view) },
    { value: 'memberships', label: 'Portal users', ok: can(PA.view) },
    { value: 'documents', label: 'Shared documents', ok: can(PA.documentsView) || can(PA.documents) },
    { value: 'submissions', label: 'Submissions inbox', ok: can(PA.submissionsView) },
  ].filter((t) => t.ok);
  const [tab, setTab] = useState<Tab>((tabs[0]?.value as Tab) ?? 'invitations');
  if (!tabs.length) return <Denied title="Portal administration" />;
  return (
    <div>
      <PageHeader
        title="Portal administration"
        description="Invite customers and vendors, manage their portal access, share documents and review what they send."
      />
      <Tabs label="Portal administration" items={tabs} value={tab} onChange={(v) => setTab(v as Tab)} />
      <div className="mt-4">
        {tab === 'invitations' ? <InvitationsTab /> : null}
        {tab === 'memberships' ? <MembershipsTab /> : null}
        {tab === 'documents' ? <DocumentsTab /> : null}
        {tab === 'submissions' ? <SubmissionsTab /> : null}
      </div>
    </div>
  );
}

function Filters({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3 border-b border-border-subtle p-4">{children}</div>;
}

// ---------------------------------------------------------------- invitations
function InvitationsTab() {
  const can = useCan();
  const write = useOpsWrite(KEY);
  const [status, setStatus] = useState('');
  const [partyType, setPartyType] = useState('');
  const [page, setPage] = useState(1);
  const [spec, setSpec] = useState<ConfirmSpec>();
  const [open, setOpen] = useState(false);
  const q = useAdminGet<Paged<Invitation>>(
    `${A}/invitations${qs({ status, partyType, page, pageSize: 25 })}`,
  );
  const manage = can(PA.invitations);
  return (
    <Card>
      <CardHeader
        title="Invitations"
        description="People invited to the customer or vendor portal."
        actions={
          manage ? (
            <Button icon={<MailPlus />} onClick={() => setOpen(true)}>
              Invite someone
            </Button>
          ) : null
        }
      />
      <Filters>
        <SelectField
          label="Status"
          placeholder="All"
          options={['Pending', 'Accepted', 'Cancelled', 'Expired'].map((s) => ({ value: s, label: s }))}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        />
        <SelectField
          label="Portal"
          placeholder="Both"
          options={PARTY_TYPES}
          value={partyType}
          onChange={(e) => {
            setPartyType(e.target.value);
            setPage(1);
          }}
        />
      </Filters>
      {q.error ? (
        <div className="p-5">
          <PortalError error={q.error} what="invitations" />
        </div>
      ) : (
        <DataTable
          caption="Invitations"
          rows={q.data?.items}
          loading={q.isPending}
          rowKey={(i) => i.id}
          emptyTitle="No invitations"
          emptyDescription={
            manage ? 'Use “Invite someone” to give a customer or vendor contact portal access.' : undefined
          }
          columns={[
            {
              key: 'p',
              header: 'Person',
              cell: (i) => (
                <div>
                  <div className="font-medium">{i.invitedName}</div>
                  <div className="text-caption text-fg-muted">{i.invitedEmail}</div>
                </div>
              ),
            },
            {
              key: 'f',
              header: 'For',
              cell: (i) => <ResourceName type={i.partyType} id={i.partyId} prefix />,
            },
            { key: 'e', header: 'Expires', hideOnMobile: true, cell: (i) => formatDateTime(i.expiresAtUtc) },
            {
              key: 'd',
              header: 'Email',
              hideOnMobile: true,
              cell: (i) => {
                const st = deliveryState(i.deliveryOutcome);
                return (
                  <span title={st.note}>
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {st.ambiguous ? (
                      <span className="block text-caption text-fg-muted">
                        Check with the email provider before resending.
                      </span>
                    ) : null}
                  </span>
                );
              },
            },
            { key: 's', header: 'Status', cell: (i) => <StatusBadge status={i.status} /> },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (i) =>
                manage && i.status === 'Pending' ? (
                  <RowActions
                    record={`invitation to ${i.invitedName}`}
                    actions={[
                      canResendInvitation(i) && {
                        kind: 'other',
                        verb: 'Resend',
                        icon: <Send />,
                        onClick: () =>
                          setSpec({
                            title: `Resend the invitation to ${i.invitedName}?`,
                            description: `A new invitation email is queued for ${i.invitedEmail}. The earlier link stops working.`,
                            confirm: 'Resend invitation',
                            path: `${A}/invitations/${encodeURIComponent(i.id)}/resend`,
                            body: () => undefined,
                            done: 'Invitation queued to be sent again',
                          }),
                      },
                      {
                        kind: 'cancel',
                        onClick: () =>
                          setSpec({
                            title: `Cancel the invitation to ${i.invitedName}?`,
                            description: 'The invitation link will stop working. This cannot be undone.',
                            confirm: 'Cancel invitation',
                            danger: true,
                            note: 'required',
                            path: `${A}/invitations/${encodeURIComponent(i.id)}/cancel`,
                            body: (reason) => ({ reason }),
                            done: 'Invitation cancelled',
                          }),
                      },
                    ]}
                  />
                ) : null,
            },
          ]}
          footer={
            q.data && num(q.data.totalCount) > 25 ? (
              <Pagination page={page} pageSize={25} total={num(q.data.totalCount)} onPageChange={setPage} />
            ) : null
          }
        />
      )}
      <ConfirmDialog spec={spec} onClose={() => setSpec(undefined)} write={write} />
      <InviteDialog open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const can = useCan();
  const write = useOpsWrite(KEY);
  const toast = useToast();
  const roles = useAdminGet<Role[]>(`${ID}/roles`, open && can('identity.roles.view'));
  const [partyType, setPartyType] = useState('');
  const [partyId, setPartyId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('');
  const [hours, setHours] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const close = () => {
    write.reset();
    setPartyType('');
    setPartyId('');
    setName('');
    setEmail('');
    setRoleId('');
    setHours('');
    setErrs({});
    setKey(newIdempotencyKey());
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title="Invite someone to the portal"
      description="They get an email with a link to set up their access. Their access is limited to the customer or vendor you choose."
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit="Send invitation"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (!partyType) e.partyType = 'Choose the portal';
        if (partyType && !partyId) e.partyId = `Choose the ${partyType.toLowerCase()}`;
        if (!name.trim()) e.name = 'Enter their name';
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) e.email = 'Enter a valid email address';
        if (!roleId) e.roleId = 'Choose what they can do';
        if (hours && !(Number.isInteger(Number(hours)) && Number(hours) > 0))
          e.hours = 'Enter a whole number of hours';
        setErrs(e);
        if (Object.keys(e).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${A}/invitations`,
            body: {
              partyType,
              partyId,
              invitedEmail: email.trim(),
              invitedName: name.trim(),
              roleId,
              ...(hours ? { expiresInHours: Number(hours) } : {}),
              idempotencyKey: key,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Invitation queued — the email is sent in the background' });
              close();
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        <SelectField
          label="Portal"
          required
          placeholder="Choose…"
          options={PARTY_TYPES}
          value={partyType}
          error={errs.partyType}
          onChange={(e) => {
            setPartyType(e.target.value);
            setPartyId('');
          }}
        />
        <PartyPicker type={partyType} value={partyId} onChange={setPartyId} error={errs.partyId} />
        <TextField
          label="Name"
          required
          value={name}
          error={errs.name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="Email"
          required
          type="email"
          value={email}
          error={errs.email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <PickField
          label="Role"
          required
          searchable
          error={errs.roleId ?? (roles.error ? 'Roles could not be loaded.' : undefined)}
          hint={
            can('identity.roles.view')
              ? 'Choose a portal role. The server refuses staff roles.'
              : 'You need permission to view roles.'
          }
          options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))}
          value={roleId}
          onChange={setRoleId}
        />
        <TextField
          label="Link valid for (hours)"
          inputMode="numeric"
          hint="Leave empty for the standard period."
          value={hours}
          error={errs.hours}
          onChange={(e) => setHours(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- memberships
function MembershipsTab() {
  const can = useCan();
  const write = useOpsWrite(KEY);
  const [partyType, setPartyType] = useState('');
  const [active, setActive] = useState('true');
  const [page, setPage] = useState(1);
  const [spec, setSpec] = useState<ConfirmSpec>();
  const q = useAdminGet<Paged<PortalMembership>>(
    `${A}/memberships${qs({ partyType, isActive: active || undefined, page, pageSize: 25 })}`,
  );
  const manage = can(PA.memberships);
  const confirm = (m: PortalMembership, kind: 'revoke' | 'suspend' | 'reactivate'): ConfirmSpec =>
    kind === 'revoke'
      ? {
          title: `Remove ${m.userFullName}'s access to ${m.partyName}?`,
          description:
            'They can no longer see this company in the portal. This cannot be undone; invite them again if needed.',
          confirm: 'Remove access',
          danger: true,
          note: 'required',
          path: `${A}/memberships/${encodeURIComponent(m.id)}/revoke`,
          body: (reason) => ({ reason }),
          done: 'Access removed',
        }
      : kind === 'suspend'
        ? {
            title: `Suspend ${m.userFullName}?`,
            description:
              'They cannot sign in to the portal until reactivated. This affects every company they act for.',
            confirm: 'Suspend user',
            danger: true,
            note: 'required',
            path: `${A}/users/${encodeURIComponent(m.userId)}/suspend`,
            body: (reason) => ({ reason }),
            done: 'User suspended',
          }
        : {
            title: `Reactivate ${m.userFullName}?`,
            description: 'They can sign in to the portal again.',
            confirm: 'Reactivate user',
            note: 'required',
            path: `${A}/users/${encodeURIComponent(m.userId)}/reactivate`,
            body: (reason) => ({ reason }),
            done: 'User reactivated',
          };
  return (
    <Card>
      <CardHeader title="Portal users" description="Who can act for which customer or vendor." />
      <Filters>
        <SelectField
          label="Portal"
          placeholder="Both"
          options={PARTY_TYPES}
          value={partyType}
          onChange={(e) => {
            setPartyType(e.target.value);
            setPage(1);
          }}
        />
        <SelectField
          label="Access"
          options={[
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Removed' },
            { value: '', label: 'All' },
          ]}
          value={active}
          onChange={(e) => {
            setActive(e.target.value);
            setPage(1);
          }}
        />
      </Filters>
      {q.error ? (
        <div className="p-5">
          <PortalError error={q.error} what="portal users" />
        </div>
      ) : (
        <DataTable
          caption="Portal users"
          rows={q.data?.items}
          loading={q.isPending}
          rowKey={(m) => m.id}
          emptyTitle="No portal users"
          emptyDescription="Portal users appear here once they accept an invitation."
          columns={[
            {
              key: 'u',
              header: 'User',
              cell: (m) => (
                <div>
                  <div className="font-medium">{m.userFullName}</div>
                  <div className="text-caption text-fg-muted">{m.userEmail}</div>
                </div>
              ),
            },
            {
              key: 'p',
              header: 'Acts for',
              cell: (m) => (
                <span>
                  {m.partyName} <span className="text-caption text-fg-muted">({m.partyType})</span>
                  {m.isPrimary ? (
                    <Badge tone="info" className="ml-2">
                      Primary
                    </Badge>
                  ) : null}
                </span>
              ),
            },
            { key: 'r', header: 'Role', hideOnMobile: true, cell: (m) => m.roleName },
            { key: 'f', header: 'Since', hideOnMobile: true, cell: (m) => formatDate(m.effectiveFromUtc) },
            {
              key: 's',
              header: 'Access',
              cell: (m) =>
                m.isActive ? (
                  <Badge tone="success">Active</Badge>
                ) : (
                  <div className="flex flex-col items-start gap-1">
                    <Badge tone="neutral">Removed</Badge>
                    {m.revokeReason ? (
                      <span className="text-caption text-fg-muted">{m.revokeReason}</span>
                    ) : null}
                  </div>
                ),
            },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (m) =>
                manage ? (
                  <RowActions
                    record={m.userFullName}
                    actions={[
                      m.isActive && {
                        kind: 'remove',
                        label: `Remove access of ${m.userFullName}`,
                        onClick: () => setSpec(confirm(m, 'revoke')),
                      },
                      {
                        kind: 'other',
                        verb: 'Suspend',
                        icon: <PauseCircle />,
                        onClick: () => setSpec(confirm(m, 'suspend')),
                      },
                      {
                        kind: 'activate',
                        verb: 'Reactivate',
                        onClick: () => setSpec(confirm(m, 'reactivate')),
                      },
                    ]}
                  />
                ) : null,
            },
          ]}
          footer={
            q.data && num(q.data.totalCount) > 25 ? (
              <Pagination page={page} pageSize={25} total={num(q.data.totalCount)} onPageChange={setPage} />
            ) : null
          }
        />
      )}
      <ConfirmDialog spec={spec} onClose={() => setSpec(undefined)} write={write} />
    </Card>
  );
}

// ---------------------------------------------------------------- shared documents
function DocumentsTab() {
  const can = useCan();
  const write = useOpsWrite(KEY);
  const [page, setPage] = useState(1);
  const [spec, setSpec] = useState<ConfirmSpec>();
  const [open, setOpen] = useState(false);
  const q = useAdminGet<Paged<SharedDocument>>(
    `${PORTAL}/documents${qs({ page, pageSize: 25 })}`,
    can(PA.documentsView),
  );
  const manage = can(PA.documents);
  return (
    <Card>
      <CardHeader
        title="Shared documents"
        description="Files shared with customers and vendors, and the files they sent."
        actions={
          manage ? (
            <Button icon={<Share2 />} onClick={() => setOpen(true)}>
              Share a document
            </Button>
          ) : null
        }
      />
      {!can(PA.documentsView) ? (
        <div className="p-5">
          <StatusMessage
            kind="denied"
            title="You cannot list shared documents"
            description="You can still share a new document."
          />
        </div>
      ) : q.error ? (
        <div className="p-5">
          <PortalError error={q.error} what="shared documents" />
        </div>
      ) : (
        <DataTable
          caption="Shared documents"
          rows={q.data?.items}
          loading={q.isPending}
          rowKey={(d) => d.id}
          emptyTitle="Nothing shared yet"
          columns={[
            {
              key: 't',
              header: 'Document',
              cell: (d) => (
                <div>
                  <div className="font-medium">{d.title}</div>
                  <div className="text-caption text-fg-muted">
                    {d.fileName} · {fileSize(d.sizeBytes)}
                  </div>
                </div>
              ),
            },
            {
              key: 'p',
              header: 'With',
              cell: (d) => <ResourceName type={d.partyType} id={d.partyId} prefix />,
            },
            { key: 'w', header: 'Shared', hideOnMobile: true, cell: (d) => formatDate(d.sharedAtUtc) },
            {
              key: 'x',
              header: 'Downloads',
              align: 'right',
              hideOnMobile: true,
              cell: (d) => num(d.downloadCount),
            },
            { key: 's', header: 'Status', cell: (d) => <StatusBadge status={d.sharingState} /> },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (d) =>
                manage && d.sharingState !== 'Revoked' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Stop sharing ${d.title}`}
                    onClick={() =>
                      setSpec({
                        title: `Stop sharing “${d.title}”?`,
                        description: 'The customer or vendor can no longer see or download it.',
                        confirm: 'Stop sharing',
                        danger: true,
                        note: 'required',
                        path: `${A}/documents/${encodeURIComponent(d.id)}/revoke`,
                        body: (reason) => ({ reason }),
                        done: 'Document no longer shared',
                      })
                    }
                  >
                    Stop sharing
                  </Button>
                ) : null,
            },
          ]}
          footer={
            q.data && num(q.data.totalCount) > 25 ? (
              <Pagination page={page} pageSize={25} total={num(q.data.totalCount)} onPageChange={setPage} />
            ) : null
          }
        />
      )}
      <ConfirmDialog spec={spec} onClose={() => setSpec(undefined)} write={write} />
      <ShareDialog open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

/** Records a document can be shared against, with a staff list to pick from (no typed ids). */
function SourcePicker({
  partyType,
  partyId,
  type,
  onType,
  value,
  onChange,
  errors,
}: {
  partyType: string;
  partyId: string;
  type: string;
  onType: (v: string) => void;
  value: string;
  onChange: (v: string) => void;
  errors: Record<string, string>;
}) {
  const can = useCan();
  const types = [
    { value: 'Job', label: 'Job', ok: can('operations.job.view') },
    {
      value: 'PurchaseOrder',
      label: 'Purchase order',
      ok: partyType === 'Vendor' && can('operations.procurement.po_view'),
    },
    { value: 'Warehouse', label: 'Warehouse', ok: can('master.warehouse.view') },
  ].filter((t) => t.ok);
  const [search, setSearch] = useState('');
  const jobs = useAdminGet<Paged<JobListItem>>(
    `${JOBS}${qs({ search, page: 1, pageSize: 50 })}`,
    type === 'Job',
  );
  const pos = useAdminGet<Paged<PurchaseOrderListItem>>(
    `${POS}${qs({ vendorId: partyId, page: 1, pageSize: 50 })}`,
    type === 'PurchaseOrder' && !!partyId,
  );
  const wh = useLookup('warehouses', 'id', type === 'Warehouse');
  const options =
    type === 'Job'
      ? (jobs.data?.items ?? [])
          .filter((j) => partyType !== 'Customer' || j.customerId === partyId)
          .map((j) => ({ value: j.id, label: `${j.jobNumber} · ${j.customerName ?? ''}` }))
      : type === 'PurchaseOrder'
        ? (pos.data?.items ?? []).map((p) => ({
            value: p.id,
            label: `${p.poNumber} · ${formatDate(p.poDate)}`,
          }))
        : type === 'Warehouse'
          ? (wh.data?.options ?? []).filter((o) => !o.inactive)
          : [];
  return (
    <>
      <SelectField
        label="Share it against"
        required
        placeholder="Choose…"
        hint={types.length ? undefined : 'You need access to jobs, purchase orders or warehouses to share.'}
        options={types}
        value={type}
        error={errors.type}
        onChange={(e) => {
          onType(e.target.value);
          onChange('');
        }}
      />
      {type ? (
        <div className="space-y-2">
          {type === 'Job' ? (
            <SearchInput
              value={search}
              onChange={setSearch}
              label="Search jobs"
              placeholder="Search jobs by number…"
            />
          ) : null}
          <PickField
            label="Record"
            required
            searchable
            options={options}
            value={value}
            onChange={onChange}
            error={errors.id}
          />
        </div>
      ) : null}
    </>
  );
}

function ShareDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const write = useOpsWrite(KEY);
  const toast = useToast();
  const [partyType, setPartyType] = useState('');
  const [partyId, setPartyId] = useState('');
  const [type, setType] = useState('');
  const [id, setId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [expires, setExpires] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [reading, setReading] = useState(false);
  const close = () => {
    write.reset();
    setPartyType('');
    setPartyId('');
    setType('');
    setId('');
    setTitle('');
    setCategory('');
    setExpires('');
    setFile(null);
    setErrs({});
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title="Share a document"
      description="The customer or vendor sees it under Documents in their portal and gets a notification."
      onClose={close}
      error={write.error}
      busy={write.isPending || reading}
      submit="Share document"
      onSubmit={async () => {
        const e: Record<string, string> = {};
        if (!partyType) e.partyType = 'Choose customer or vendor';
        if (partyType && !partyId) e.partyId = 'Choose who to share with';
        if (!type) e.type = 'Choose what it is shared against';
        if (type && !id) e.id = 'Choose the record';
        if (!title.trim()) e.title = 'Enter a title';
        if (!file) e.file = 'Choose a file';
        else if (uploadProblem(file)) e.file = uploadProblem(file)!;
        setErrs(e);
        if (Object.keys(e).length || !file) return;
        setReading(true);
        let base64Content: string;
        try {
          base64Content = await readFileBase64(file);
        } finally {
          setReading(false);
        }
        write.mutate(
          {
            method: 'post',
            path: `${A}/documents/share`,
            body: {
              sourceEntityType: type,
              sourceEntityId: id,
              partyType,
              partyId,
              title: title.trim(),
              category: category.trim() || 'General',
              fileName: safeFileName(file.name, 'document'),
              contentType: contentTypeFor(file),
              base64Content,
              expiresAtUtc: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Document shared' });
              close();
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        <SelectField
          label="Share with a"
          required
          placeholder="Choose…"
          options={PARTY_TYPES}
          value={partyType}
          error={errs.partyType}
          onChange={(e) => {
            setPartyType(e.target.value);
            setPartyId('');
            setType('');
            setId('');
          }}
        />
        <PartyPicker type={partyType} value={partyId} onChange={setPartyId} error={errs.partyId} />
        {partyId ? (
          <SourcePicker
            partyType={partyType}
            partyId={partyId}
            type={type}
            onType={setType}
            value={id}
            onChange={setId}
            errors={errs}
          />
        ) : null}
        <TextField
          label="Title"
          required
          value={title}
          error={errs.title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <TextField
          label="Category"
          hint="Leave empty for “General”."
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
        <TextField
          label="Available until (optional)"
          type="date"
          value={expires}
          onChange={(e) => setExpires(e.target.value)}
        />
        <div className="sm:col-span-2">
          <FileField label="File" required file={file} onChange={setFile} error={errs.file} />
        </div>
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- submissions inbox
const SUBMISSION_STATUSES = [
  'Submitted',
  'PendingReview',
  'ClarificationRequested',
  'ApprovedForProcessing',
  'Processing',
  'ProcessingFailed',
  'Processed',
  'Rejected',
  'Cancelled',
];
const SUBMISSION_TYPES = [
  'EnquiryRequest',
  'QuotationResponse',
  'ProductListUpload',
  'ReleaseRequest',
  'PaymentEvidence',
  'ExceptionClaim',
  'PoAcknowledgement',
  'VendorCompletionClaim',
  'VendorGrnUpload',
  'VendorPodUpload',
  'VendorInvoiceSubmission',
];
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

function SubmissionsTab() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('PendingReview');
  const [partyType, setPartyType] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useAdminGet<Paged<SubmissionDetail>>(
    `${A}/submissions${qs({ status, partyType, submissionType: type, search, page, pageSize: 25 })}`,
  );
  const reset =
    <T,>(f: (v: T) => void) =>
    (v: T) => {
      f(v);
      setPage(1);
    };
  return (
    <Card>
      <CardHeader
        title="Submissions inbox"
        description="What customers and vendors sent through the portal. Open one to review it."
      />
      <Filters>
        <SelectField
          label="Status"
          placeholder="All"
          options={SUBMISSION_STATUSES.map((s) => ({ value: s, label: words(s) }))}
          value={status}
          onChange={(e) => reset(setStatus)(e.target.value)}
        />
        <SelectField
          label="Portal"
          placeholder="Both"
          options={PARTY_TYPES}
          value={partyType}
          onChange={(e) => reset(setPartyType)(e.target.value)}
        />
        <SelectField
          label="Type"
          placeholder="All"
          options={SUBMISSION_TYPES.map((s) => ({ value: s, label: submissionTypeLabel(s) }))}
          value={type}
          onChange={(e) => reset(setType)(e.target.value)}
        />
        <SearchInput
          value={search}
          onChange={reset(setSearch)}
          label="Search submissions"
          className="w-full max-w-xs"
        />
      </Filters>
      {q.error ? (
        <div className="p-5">
          <PortalError error={q.error} what="submissions" />
        </div>
      ) : (
        <DataTable
          caption="Submissions"
          rows={q.data?.items}
          loading={q.isPending}
          rowKey={(s) => s.id}
          onRowClick={(s) => navigate({ to: '/admin/portal/submissions/$id', params: { id: s.id } })}
          rowLabel={(s) =>
            `Open ${submissionTypeLabel(s.submissionType)} submitted ${formatDateTime(s.submittedAtUtc)}`
          }
          emptyTitle="Nothing to review"
          emptyDescription="Change the status filter to see older submissions."
          columns={[
            {
              key: 't',
              header: 'What',
              cell: (s) => <span className="font-medium">{submissionTypeLabel(s.submissionType)}</span>,
            },
            {
              key: 'p',
              header: 'From',
              cell: (s) => <ResourceName type={s.partyType} id={s.partyId} prefix />,
            },
            { key: 'd', header: 'Sent', cell: (s) => formatDateTime(s.submittedAtUtc) },
            {
              key: 'r',
              header: 'Reviewer',
              hideOnMobile: true,
              cell: (s) => (s.assignedReviewerUserId ? 'Assigned' : 'Not assigned'),
            },
            { key: 's', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
          ]}
          footer={
            q.data && num(q.data.totalCount) > 25 ? (
              <Pagination page={page} pageSize={25} total={num(q.data.totalCount)} onPageChange={setPage} />
            ) : null
          }
        />
      )}
    </Card>
  );
}

/** Payload as plain label/value text (never HTML). Nested values are shown as compact text. */
function PayloadView({ json }: { json: string }) {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return <p className="whitespace-pre-wrap break-words font-mono text-caption">{json}</p>;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return <p className="font-mono text-caption">{String(json)}</p>;
  const entries = Object.entries(data as Record<string, unknown>).filter(
    ([k, v]) => v != null && v !== '' && k !== 'idempotencyKey' && k !== 'IdempotencyKey',
  );
  return (
    <DescriptionList
      items={entries.map(([k, v]) => ({
        label: words(k),
        value:
          typeof v === 'object' ? (
            <pre className="whitespace-pre-wrap break-words font-mono text-caption">
              {JSON.stringify(v, null, 2)}
            </pre>
          ) : (
            String(v)
          ),
      }))}
    />
  );
}

export function PortalSubmissionPage() {
  const { id } = useParams({ strict: false }) as { id: string };
  const can = useCan();
  const write = useOpsWrite(KEY);
  const q = useAdminGet<SubmissionDetail>(
    `${A}/submissions/${encodeURIComponent(id)}`,
    can(PA.submissionsView),
  );
  const [dialog, setDialog] = useState<'assign' | 'review' | 'process'>();
  const s = q.data;
  if (!can(PA.submissionsView)) return <Denied title="Submission" />;
  return (
    <div>
      <PageHeader
        title={s ? submissionTypeLabel(s.submissionType) : 'Submission'}
        crumbs={[{ label: 'Portal administration', to: '/admin/portal' }, { label: 'Submission' }]}
        actions={
          s ? (
            <>
              {can(PA.submissionsReview) && canReview(s.status) ? (
                <>
                  <Button variant="secondary" onClick={() => setDialog('assign')}>
                    Assign reviewer
                  </Button>
                  <Button variant="secondary" onClick={() => setDialog('review')}>
                    Review
                  </Button>
                </>
              ) : null}
              {can(PA.submissionsProcess) && canProcess(s.status) ? (
                <Button onClick={() => setDialog('process')}>Process</Button>
              ) : null}
            </>
          ) : null
        }
      />
      {q.error ? (
        <PortalError error={q.error} what="this submission" />
      ) : !s ? (
        <StatusMessage kind="loading" title="Loading…" />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardBody>
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Status', value: <StatusBadge status={s.status} /> },
                  { label: 'From', value: <ResourceName type={s.partyType} id={s.partyId} prefix /> },
                  { label: 'Sent', value: formatDateTime(s.submittedAtUtc) },
                  { label: 'About', value: s.sourceEntityType ? words(s.sourceEntityType) : '—' },
                  {
                    label: 'Reviewer',
                    value: s.assignedReviewerUserId ? (
                      <UserName id={s.assignedReviewerUserId} />
                    ) : (
                      'Not assigned'
                    ),
                  },
                  { label: 'Reviewed', value: s.reviewedAtUtc ? formatDateTime(s.reviewedAtUtc) : '—' },
                  { label: 'Review notes', value: s.reviewNotes },
                  { label: 'Clarification asked', value: s.clarificationPrompt },
                  { label: 'Rejection reason', value: s.rejectionReason },
                  { label: 'Processed', value: s.processedAtUtc ? formatDateTime(s.processedAtUtc) : '—' },
                  {
                    label: 'Result',
                    value:
                      s.resultingDocumentNumber ??
                      (s.resultingEntityType ? words(s.resultingEntityType) : null),
                  },
                  { label: 'Processing attempts', value: String(num(s.processingAttemptCount)) },
                ]}
              />
              {s.processingError ? (
                <div className="mt-4">
                  <StatusMessage kind="error" title="Processing failed" description={s.processingError} />
                </div>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="What they sent" />
            <CardBody>
              <PayloadView json={s.payloadJson} />
            </CardBody>
          </Card>
        </div>
      )}
      {s ? (
        <>
          <AssignDialog
            open={dialog === 'assign'}
            id={s.id}
            onClose={() => setDialog(undefined)}
            write={write}
          />
          <ReviewDialog
            open={dialog === 'review'}
            id={s.id}
            onClose={() => setDialog(undefined)}
            write={write}
          />
          <ProcessDialog
            open={dialog === 'process'}
            s={s}
            onClose={() => setDialog(undefined)}
            write={write}
          />
        </>
      ) : null}
    </div>
  );
}

function UserName({ id }: { id: string }) {
  const can = useCan();
  const q = useAdminGet<AdminUser>(`${ID}/users/${encodeURIComponent(id)}`, can('identity.users.view'));
  return <>{q.data ? `${q.data.firstName} ${q.data.lastName}`.trim() || q.data.userName : 'Assigned'}</>;
}

type W = ReturnType<typeof useOpsWrite>;

function AssignDialog({
  open,
  id,
  onClose,
  write,
}: {
  open: boolean;
  id: string;
  onClose: () => void;
  write: W;
}) {
  const can = useCan();
  const toast = useToast();
  const users = useAdminGet<IdPaged<AdminUser>>(
    `${ID}/users${qs({ category: 'Internal', page: 1, pageSize: 100 })}`,
    open && can('identity.users.view'),
  );
  const [reviewer, setReviewer] = useState('');
  const [err, setErr] = useState<string>();
  const close = () => {
    write.reset();
    setReviewer('');
    setErr(undefined);
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title="Assign a reviewer"
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit="Assign"
      size="md"
      onSubmit={() => {
        if (!reviewer) {
          setErr('Choose a reviewer');
          return;
        }
        write.mutate(
          {
            method: 'post',
            path: `${A}/submissions/${encodeURIComponent(id)}/assign`,
            body: { reviewerUserId: reviewer },
          },
          {
            onSuccess: () => {
              toast({ title: 'Reviewer assigned' });
              close();
            },
          },
        );
      }}
    >
      <PickField
        label="Reviewer"
        required
        searchable
        error={err}
        hint={can('identity.users.view') ? 'Active staff users only.' : 'You need permission to view users.'}
        options={(users.data?.items ?? [])
          .filter((u) => u.isActive)
          .map((u) => ({
            value: u.id,
            label: `${`${u.firstName} ${u.lastName}`.trim() || u.userName} · ${u.email}`,
          }))}
        value={reviewer}
        onChange={setReviewer}
      />
    </FormDialog>
  );
}

const REVIEW_LABEL: Record<string, string> = {
  ApproveForProcessing: 'Approve for processing',
  RequestClarification: 'Ask for clarification',
  Reject: 'Reject',
  Cancel: 'Cancel submission',
};

function ReviewDialog({
  open,
  id,
  onClose,
  write,
}: {
  open: boolean;
  id: string;
  onClose: () => void;
  write: W;
}) {
  const toast = useToast();
  const [action, setAction] = useState('');
  const [notes, setNotes] = useState('');
  const [prompt, setPrompt] = useState('');
  const [reason, setReason] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const close = () => {
    write.reset();
    setAction('');
    setNotes('');
    setPrompt('');
    setReason('');
    setErrs({});
    setConfirming(false);
    onClose();
  };
  const final = action === 'Reject' || action === 'Cancel';
  return (
    <FormDialog
      open={open}
      title="Review submission"
      description={
        confirming
          ? `Confirm: ${REVIEW_LABEL[action]?.toLowerCase()}. ${final ? 'This cannot be undone.' : ''}`
          : undefined
      }
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit={confirming ? `Yes, ${REVIEW_LABEL[action]?.toLowerCase()}` : 'Continue'}
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (!action) e.action = 'Choose a decision';
        if (action === 'RequestClarification' && !prompt.trim()) e.prompt = 'Write what you need to know';
        if (action === 'Reject' && !reason.trim()) e.reason = 'Enter the reason';
        setErrs(e);
        if (Object.keys(e).length) return;
        if (!confirming) {
          setConfirming(true);
          return;
        }
        write.mutate(
          {
            method: 'post',
            path: `${A}/submissions/${encodeURIComponent(id)}/review`,
            body: {
              action,
              notes: orNull(notes),
              clarificationPrompt: action === 'RequestClarification' ? prompt.trim() : null,
              rejectionReason: action === 'Reject' ? reason.trim() : null,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Review saved' });
              close();
            },
          },
        );
      }}
    >
      <fieldset disabled={confirming} className="grid gap-4">
        <SelectField
          label="Decision"
          required
          placeholder="Choose…"
          options={REVIEW_ACTIONS.map((a) => ({ value: a, label: REVIEW_LABEL[a]! }))}
          value={action}
          error={errs.action}
          onChange={(e) => setAction(e.target.value)}
        />
        {action === 'RequestClarification' ? (
          <TextareaField
            label="Question for the customer or vendor"
            required
            value={prompt}
            error={errs.prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        ) : null}
        {action === 'Reject' ? (
          <TextareaField
            label="Reason (they will see it)"
            required
            value={reason}
            error={errs.reason}
            onChange={(e) => setReason(e.target.value)}
          />
        ) : null}
        <TextareaField
          label="Internal notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </fieldset>
      {confirming ? (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
          Change the decision
        </Button>
      ) : null}
    </FormDialog>
  );
}

function ProcessDialog({
  open,
  s,
  onClose,
  write,
}: {
  open: boolean;
  s: SubmissionDetail;
  onClose: () => void;
  write: W;
}) {
  const toast = useToast();
  const can = useCan();
  const invoice = s.submissionType === 'VendorInvoiceSubmission';
  const vatTypes = useLookup('vat-types', 'id', open && invoice && can('tax.config.view'));
  const vatRates = useLookup('vat-rates', 'id', open && invoice && can('tax.config.view'));
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState('');
  const [vatType, setVatType] = useState('');
  const [vatRate, setVatRate] = useState('');
  const [recover, setRecover] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const close = () => {
    write.reset();
    setNotes('');
    setDate('');
    setVatType('');
    setVatRate('');
    setRecover(false);
    setErrs({});
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title="Process submission"
      description={
        invoice
          ? 'Creates a draft purchase invoice from the vendor’s submission for the accounts team. Nothing is posted to the ledger.'
          : 'Hands the submission to its workflow. It is then marked as processed.'
      }
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit="Process"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (invoice) {
          if (!date) e.date = 'Enter the accounting date';
          if (!vatType) e.vatType = 'Choose the VAT type';
          if (!vatRate) e.vatRate = 'Choose the VAT rate';
        }
        setErrs(e);
        if (Object.keys(e).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${A}/submissions/${encodeURIComponent(s.id)}/process`,
            body: {
              notes: orNull(notes),
              accountingDate: invoice ? date : null,
              vatTypeId: invoice ? vatType : null,
              vatRateId: invoice ? vatRate : null,
              verifiedLines: null,
              recoverStaleProcessing: recover,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Submission processed' });
              close();
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        {invoice ? (
          <>
            <TextField
              label="Accounting date"
              required
              type="date"
              value={date}
              error={errs.date}
              onChange={(e) => setDate(e.target.value)}
            />
            <span />
            <PickField
              label="VAT type"
              required
              searchable
              options={(vatTypes.data?.options ?? []).filter((o) => !o.inactive)}
              value={vatType}
              error={errs.vatType ?? (vatTypes.isError ? 'VAT types could not be loaded.' : undefined)}
              onChange={setVatType}
            />
            <PickField
              label="VAT rate"
              required
              searchable
              options={(vatRates.data?.options ?? []).filter((o) => !o.inactive)}
              value={vatRate}
              error={errs.vatRate ?? (vatRates.isError ? 'VAT rates could not be loaded.' : undefined)}
              onChange={setVatRate}
            />
          </>
        ) : null}
        <TextareaField
          label="Notes (optional)"
          className="sm:col-span-2"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {s.status === 'Processing' || s.status === 'ProcessingFailed' ? (
          <label className="flex items-center gap-2 text-body-s sm:col-span-2">
            <input
              type="checkbox"
              className="size-4"
              checked={recover}
              onChange={(e) => setRecover(e.target.checked)}
            />
            Retry a stuck earlier attempt
          </label>
        ) : null}
      </div>
    </FormDialog>
  );
}
