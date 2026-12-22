import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { Download, Mail, Printer, Share2, ShieldOff } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import { AttachmentsPanel } from './AttachmentsPanel';
import { DeliveryHistory } from './DeliveryHistory';
import {
  AUDIENCE_LABEL,
  PERM,
  docPaths,
  fetchFile,
  languageLabel,
  useArtifact,
  useArtifacts,
  useDocCan,
  useDocWrite,
  words,
  type DeliveryRequest,
  type DocumentArtifact,
} from './documents-api';
import { DocError, DocStatus, RecordPicker, useFileDownload } from './docs-ui';
import { formatBytes } from './files';
import { RECORD_SOURCES } from './source-records';

const crumbs = [{ label: 'Documents', to: '/documents' }];
type Action = 'reprint' | 'share' | 'revoke' | 'deliver';

/** One generated document: details, other copies of the same record, and its actions. */
export function ArtifactPage() {
  const { artifactId } = useParams({ strict: false }) as { artifactId: string };
  const can = useDocCan();
  const navigate = useNavigate();
  const q = useArtifact(artifactId);
  const download = useFileDownload();
  const [action, setAction] = useState<Action>();
  if (q.error)
    return (
      <div>
        <PageHeader title="Document" crumbs={crumbs} />
        <DocError error={q.error} />
      </div>
    );
  if (!q.data)
    return (
      <div>
        <PageHeader title="Document" crumbs={crumbs} />
        <StatusMessage kind="loading" title="Loading document…" />
      </div>
    );
  const a = q.data;
  const generated = a.status === 'Generated';
  const external = a.audience === 'Customer' || a.audience === 'Vendor';
  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={crumbs}
        title={a.sourceDocumentNumber ?? a.fileName}
        meta={<DocStatus status={a.status} />}
        description={`${words(a.documentTypeCode)} · ${AUDIENCE_LABEL[a.audience] ?? a.audience}${
          a.isDraft ? ' · draft copy' : ''
        }${a.isReprint ? ' · reprint' : ''}`}
        actions={
          <>
            {can(PERM.download) && generated ? (
              <Button
                icon={<Download aria-hidden="true" className="size-4" />}
                busy={download.busy === 'main'}
                onClick={() => void download.run('main', () => fetchFile.artifact(a.id), a.fileName)}
              >
                Download
              </Button>
            ) : null}
            {can(PERM.reprint) && generated ? (
              <Button
                variant="secondary"
                icon={<Printer aria-hidden="true" className="size-4" />}
                onClick={() => setAction('reprint')}
              >
                Reprint
              </Button>
            ) : null}
            {can(PERM.deliver) && generated ? (
              <Button
                variant="secondary"
                icon={<Mail aria-hidden="true" className="size-4" />}
                onClick={() => setAction('deliver')}
              >
                Send by email
              </Button>
            ) : null}
            {can(PERM.share) && generated && external ? (
              <Button
                variant="secondary"
                icon={<Share2 aria-hidden="true" className="size-4" />}
                onClick={() => setAction('share')}
              >
                Share in portal
              </Button>
            ) : null}
            {can(PERM.shareRevoke) && external ? (
              <Button
                variant="danger"
                icon={<ShieldOff aria-hidden="true" className="size-4" />}
                onClick={() => setAction('revoke')}
              >
                Stop sharing
              </Button>
            ) : null}
          </>
        }
      />
      {download.error ? <DocError error={download.error} /> : null}
      {!external && can(PERM.share) ? (
        <p className="text-body-s text-fg-muted">
          Internal copies cannot be shared in the customer or vendor portal. Print a customer or vendor copy
          to share it.
        </p>
      ) : null}
      <Card>
        <CardHeader title="Details" />
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Document', value: words(a.documentTypeCode) },
              { label: 'Record', value: `${words(a.sourceResourceType)} ${a.sourceDocumentNumber ?? ''}` },
              { label: 'Record version', value: String(a.sourceVersion) },
              { label: 'Copy for', value: AUDIENCE_LABEL[a.audience] ?? a.audience },
              { label: 'Language', value: languageLabel(a.language) },
              {
                label: 'Layout version',
                value: a.templateVersionNumber ? `Version ${a.templateVersionNumber}` : 'Default layout',
              },
              { label: 'File', value: a.fileName },
              { label: 'Size', value: formatBytes(a.sizeBytes) },
              { label: 'Format', value: a.outputFormat },
              { label: 'Generated', value: formatDateTime(a.generatedAtUtc ?? a.createdAtUtc) },
              { label: 'Kind', value: a.isReprint ? 'Reprint' : a.isDraft ? 'Draft copy' : 'Original' },
              {
                label: 'Reprint of',
                value: a.reprintOfArtifactId ? (
                  <Link
                    to="/documents/$artifactId"
                    params={{ artifactId: a.reprintOfArtifactId }}
                    className="text-brand hover:underline"
                  >
                    Original copy
                  </Link>
                ) : (
                  '—'
                ),
              },
              {
                label: 'Fingerprint',
                value: a.sha256Hash ? (
                  <span className="font-mono text-caption" title={a.sha256Hash}>
                    {a.sha256Hash.slice(0, 16)}…
                  </span>
                ) : (
                  '—'
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
      {can(PERM.historyView) ? (
        <Copies
          artifact={a}
          onOpen={(id) => void navigate({ to: '/documents/$artifactId', params: { artifactId: id } })}
        />
      ) : null}
      {can(PERM.historyView) ? <DeliveryHistory artifactId={a.id} /> : null}
      {can(PERM.attachmentUpload) || can(PERM.attachmentView) ? (
        <Card>
          <CardBody>
            <AttachmentsPanel
              sourceResourceType={a.sourceResourceType}
              sourceResourceId={a.sourceResourceId}
              title="Files attached to this record"
            />
          </CardBody>
        </Card>
      ) : null}
      <ReprintDialog open={action === 'reprint'} artifact={a} onClose={() => setAction(undefined)} />
      <ShareDialog open={action === 'share'} artifact={a} onClose={() => setAction(undefined)} />
      <RevokeShareDialog open={action === 'revoke'} artifact={a} onClose={() => setAction(undefined)} />
      <DeliverDialog open={action === 'deliver'} artifact={a} onClose={() => setAction(undefined)} />
    </div>
  );
}

/** Every copy printed from the same record (versions, reprints, other audiences). */
function Copies({ artifact, onOpen }: { artifact: DocumentArtifact; onOpen: (id: string) => void }) {
  const q = useArtifacts({
    sourceResourceType: artifact.sourceResourceType,
    sourceResourceId: artifact.sourceResourceId,
    page: 1,
    pageSize: 50,
  });
  const columns: Column<DocumentArtifact>[] = [
    {
      key: 'when',
      header: 'Generated',
      cell: (x) => (
        <span className="font-medium text-brand">
          {formatDateTime(x.generatedAtUtc ?? x.createdAtUtc)}
          {x.id === artifact.id ? <span className="ml-2 text-caption text-fg-muted">(this copy)</span> : null}
        </span>
      ),
    },
    { key: 'doc', header: 'Document', cell: (x) => words(x.documentTypeCode) },
    { key: 'for', header: 'Copy for', cell: (x) => AUDIENCE_LABEL[x.audience] ?? x.audience },
    { key: 'ver', header: 'Record version', cell: (x) => String(x.sourceVersion), hideOnMobile: true },
    {
      key: 'kind',
      header: 'Kind',
      cell: (x) => (x.isReprint ? 'Reprint' : x.isDraft ? 'Draft' : 'Original'),
    },
    { key: 'status', header: 'Status', cell: (x) => <DocStatus status={x.status} /> },
  ];
  return (
    <Card>
      <CardHeader
        title="All copies of this record"
        description="Earlier versions, reprints and other copies."
      />
      <DataTable
        caption="All copies of this record"
        columns={columns}
        rows={q.data?.items}
        rowKey={(x) => x.id}
        loading={q.isPending}
        error={q.error}
        onRowClick={(x) => x.id !== artifact.id && onOpen(x.id)}
        rowLabel={(x) => `Copy generated ${formatDateTime(x.generatedAtUtc ?? x.createdAtUtc)}`}
        emptyTitle="No other copies"
      />
    </Card>
  );
}

function ActionForm({
  onSubmit,
  onCancel,
  cancel = 'Cancel',
  submit,
  busy,
  error,
  danger,
  disabled,
  children,
}: {
  onSubmit: () => void;
  onCancel: () => void;
  cancel?: string;
  submit: string;
  busy: boolean;
  error: unknown;
  danger?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !disabled) onSubmit();
      }}
    >
      {children}
      {error ? <DocError error={error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onCancel}>
          {cancel}
        </Button>
        <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy} disabled={disabled}>
          {submit}
        </Button>
      </div>
    </form>
  );
}

function ReprintDialog({
  open,
  artifact,
  onClose,
}: {
  open: boolean;
  artifact: DocumentArtifact;
  onClose: () => void;
}) {
  const write = useDocWrite<DocumentArtifact>();
  const toast = useToast();
  const navigate = useNavigate();
  const [reason, setReason] = useState('');
  const close = () => {
    write.reset();
    setReason('');
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Reprint this document?"
      description="A new copy is made from the same content and marked as a reprint. The original stays as it is."
    >
      {open ? (
        <ActionForm
          submit="Reprint"
          busy={write.isPending}
          error={write.error}
          onCancel={close}
          onSubmit={() =>
            write.mutate(
              {
                method: 'post',
                path: docPaths.reprint(artifact.id),
                body: { reason: reason.trim() || null },
              },
              {
                onSuccess: (r) => {
                  toast({ title: 'Reprint ready' });
                  close();
                  if (r?.id) void navigate({ to: '/documents/$artifactId', params: { artifactId: r.id } });
                },
              },
            )
          }
        >
          <TextareaField
            label="Reason for reprinting"
            hint="Recorded in the audit trail, e.g. “Customer lost the original”."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </ActionForm>
      ) : null}
    </Dialog>
  );
}

function ShareDialog({
  open,
  artifact,
  onClose,
}: {
  open: boolean;
  artifact: DocumentArtifact;
  onClose: () => void;
}) {
  const write = useDocWrite<{ shareId: string }>();
  const toast = useToast();
  const party = artifact.audience === 'Vendor' ? 'Vendor' : 'Customer';
  const source = party === 'Vendor' ? RECORD_SOURCES.vendor! : RECORD_SOURCES.customer!;
  const [partyId, setPartyId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [expires, setExpires] = useState('');
  const [problem, setProblem] = useState<string>();
  const close = () => {
    write.reset();
    setPartyId('');
    setTitle('');
    setCategory('');
    setExpires('');
    setProblem(undefined);
    onClose();
  };
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Dialog
      open={open}
      onClose={close}
      size="lg"
      title={`Share with a ${party.toLowerCase()}`}
      description={`The ${party.toLowerCase()} can download this copy from their portal until you stop sharing it.`}
    >
      {open ? (
        <ActionForm
          submit="Share"
          busy={write.isPending}
          error={write.error}
          onCancel={close}
          onSubmit={() => {
            if (!partyId) return setProblem(`Choose the ${party.toLowerCase()}.`);
            if (expires && expires < today) return setProblem('The end date cannot be in the past.');
            setProblem(undefined);
            write.mutate(
              {
                method: 'post',
                path: docPaths.share(artifact.id),
                body: {
                  partyType: party,
                  partyId,
                  title: title.trim() || null,
                  category: category.trim() || null,
                  // End of the chosen day in the business time zone (UTC+4).
                  expiresAtUtc: expires ? `${expires}T23:59:59+04:00` : null,
                },
              },
              {
                onSuccess: () => {
                  toast({ title: `Shared with ${partyName || party.toLowerCase()}` });
                  close();
                },
              },
            );
          }}
        >
          <RecordPicker
            source={source}
            legend={party}
            required
            value={partyId}
            onChange={(id, label) => {
              setPartyId(id);
              setPartyName(label);
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Title shown in the portal"
              placeholder={artifact.sourceDocumentNumber ?? artifact.fileName}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <TextField
              label="Portal folder"
              placeholder="e.g. Invoices"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <TextField
              label="Available until"
              type="date"
              min={today}
              hint="Leave empty to keep it available until you stop sharing."
              value={expires}
              onChange={(e) => setExpires(e.target.value)}
            />
          </div>
          {problem ? (
            <p role="alert" className="text-body-s text-danger">
              {problem}
            </p>
          ) : null}
        </ActionForm>
      ) : null}
    </Dialog>
  );
}

function RevokeShareDialog({
  open,
  artifact,
  onClose,
}: {
  open: boolean;
  artifact: DocumentArtifact;
  onClose: () => void;
}) {
  const write = useDocWrite();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const close = () => {
    write.reset();
    setReason('');
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Stop sharing this document?"
      description="It is removed from every portal it was shared to. Copies already downloaded are not affected."
    >
      {open ? (
        <ActionForm
          submit="Stop sharing"
          cancel="Keep sharing"
          danger
          disabled={!reason.trim()}
          busy={write.isPending}
          error={write.error}
          onCancel={close}
          onSubmit={() =>
            write.mutate(
              { method: 'post', path: docPaths.revokeShare(artifact.id), body: { reason: reason.trim() } },
              {
                onSuccess: () => {
                  toast({ title: 'Sharing stopped' });
                  close();
                },
              },
            )
          }
        >
          <TextareaField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} />
        </ActionForm>
      ) : null}
    </Dialog>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function DeliverDialog({
  open,
  artifact,
  onClose,
}: {
  open: boolean;
  artifact: DocumentArtifact;
  onClose: () => void;
}) {
  const write = useDocWrite<DeliveryRequest>();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string>();
  const close = () => {
    write.reset();
    setEmail('');
    setName('');
    setConfirming(false);
    setProblem(undefined);
    onClose();
  };
  const label = artifact.sourceDocumentNumber ?? artifact.fileName;
  return (
    <Dialog
      open={open}
      onClose={close}
      title={confirming ? 'Send this email?' : 'Send by email'}
      description={
        confirming
          ? `${label} will be emailed to ${name.trim() ? `${name.trim()} <${email.trim()}>` : email.trim()}. This cannot be recalled once sent.`
          : 'The email is queued and sent by the server in the background; check “Email deliveries” for the outcome. Drafts and unapproved financial documents cannot be emailed.'
      }
    >
      {open ? (
        confirming ? (
          <ActionForm
            submit="Send email"
            cancel="Back"
            busy={write.isPending}
            error={write.error}
            onCancel={() => setConfirming(false)}
            onSubmit={() =>
              write.mutate(
                {
                  method: 'post',
                  path: docPaths.deliver(artifact.id),
                  body: {
                    intendedRecipientEmail: email.trim(),
                    intendedRecipientName: name.trim() || null,
                    deliveryChannel: 'Email',
                  },
                },
                {
                  onSuccess: () => {
                    toast({ title: 'Email queued — not sent yet', body: `To ${email.trim()}` });
                    close();
                  },
                },
              )
            }
          >
            <StatusMessage
              kind="empty"
              title={`Recipient: ${email.trim()}`}
              description={`Document: ${label}`}
            />
          </ActionForm>
        ) : (
          <ActionForm
            submit="Continue"
            busy={false}
            error={undefined}
            onCancel={close}
            onSubmit={() => {
              if (!EMAIL.test(email.trim())) return setProblem('Enter a valid email address.');
              setProblem(undefined);
              setConfirming(true);
            }}
          >
            <TextField
              label="Recipient email"
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={problem}
            />
            <TextField label="Recipient name" value={name} onChange={(e) => setName(e.target.value)} />
          </ActionForm>
        )
      ) : null}
    </Dialog>
  );
}
