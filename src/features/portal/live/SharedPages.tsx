import { blockedArtifactMessage } from '@/features/documents/documents-api';
import { useNavigate, useParams } from '@tanstack/react-router';
import { Download, MessageSquarePlus, Upload } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { TextareaField, TextField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate, formatDateTime } from '@/shared/utils/format';
import { newIdempotencyKey } from '@/features/ops-shared/ops-ui';
import {
  PORTAL,
  PP,
  usePortalCan,
  usePortalDownload,
  usePortalGet,
  usePortalUpload,
  usePortalWrite,
  type PortalNotification,
  type PortalSubmission,
  type SharedDocument,
  type Thread,
  type ThreadDetail,
} from './portal-api';
import { fileSize, uploadProblem } from './portal-logic';
import {
  BASE,
  CellLink,
  FileField,
  FormDialog,
  PagedTable,
  PortalError,
  PortalPage,
  RecordPicker,
  formGrid,
  type PortalKind,
} from './portal-ui';
import { RECORD_SOURCES, recordTypeLabel } from './records';

/**
 * Upload a file against one of the party's records first (POST /documents/upload) and return the
 * shared document id, which the submission endpoints take as `attachmentDocumentId`.
 */
export function useAttachment() {
  const upload = usePortalUpload();
  return {
    upload,
    attach: async (
      file: File | null,
      source: { type: string; id: string },
      title: string,
      category: string,
    ) =>
      file
        ? (
            await upload.mutateAsync({
              file,
              sourceEntityType: source.type,
              sourceEntityId: source.id,
              title,
              category,
            })
          ).id
        : null,
  };
}

function DownloadButton({ doc }: { doc: SharedDocument }) {
  const dl = usePortalDownload();
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="secondary"
      icon={<Download />}
      busy={dl.isPending}
      aria-label={`Download ${doc.title}`}
      onClick={() =>
        dl.mutate(
          { path: `${PORTAL}/documents/${encodeURIComponent(doc.id)}/download`, fallbackName: doc.fileName },
          {
            onError: (e) =>
              toast({
                title: blockedArtifactMessage(e) ?? 'The file could not be downloaded. Try again later.',
              }),
          },
        )
      }
    >
      Download
    </Button>
  );
}

// ---------------------------------------------------------------- documents
export function PortalDocumentsPage({ kind }: { kind: PortalKind }) {
  const can = usePortalCan();
  const [open, setOpen] = useState(false);
  return (
    <PortalPage
      kind={kind}
      title="Documents"
      description="Files shared with you and the files you have sent us."
      perm={PP.documentsView}
      what="documents"
      actions={
        can(PP.documentsUpload) ? (
          <Button icon={<Upload />} onClick={() => setOpen(true)}>
            Upload a document
          </Button>
        ) : null
      }
    >
      <PagedTable<SharedDocument>
        path={`${PORTAL}/documents`}
        caption="Documents"
        rowKey={(d) => d.id}
        emptyTitle="No documents yet"
        emptyDescription="Documents we share with you appear here. Use “Upload a document” to send us one."
        what="documents"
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
          { key: 'c', header: 'Category', hideOnMobile: true, cell: (d) => d.category },
          {
            key: 'r',
            header: 'About',
            hideOnMobile: true,
            cell: (d) => recordTypeLabel(kind, d.sourceEntityType),
          },
          { key: 'd', header: 'Shared', cell: (d) => formatDate(d.sharedAtUtc) },
          { key: 's', header: 'Status', cell: (d) => <StatusBadge status={d.sharingState} /> },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (d) =>
              can(PP.documentsDownload) && d.sharingState !== 'Revoked' ? <DownloadButton doc={d} /> : null,
          },
        ]}
      />
      <UploadDocumentDialog kind={kind} open={open} onClose={() => setOpen(false)} />
    </PortalPage>
  );
}

function UploadDocumentDialog({
  kind,
  open,
  onClose,
}: {
  kind: PortalKind;
  open: boolean;
  onClose: () => void;
}) {
  const upload = usePortalUpload();
  const toast = useToast();
  const [type, setType] = useState('');
  const [id, setId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const close = () => {
    upload.reset();
    setType('');
    setId('');
    setTitle('');
    setCategory('');
    setFile(null);
    setErrs({});
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title="Upload a document"
      description="Attach the file to one of your records so the right team sees it."
      onClose={close}
      error={upload.error}
      busy={upload.isPending}
      submit="Upload"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (!type) e.type = 'Choose what the document is about';
        if (type && !id) e.id = 'Choose the record';
        if (!title.trim()) e.title = 'Enter a title';
        if (!file) e.file = 'Choose a file';
        else if (uploadProblem(file)) e.file = uploadProblem(file)!;
        setErrs(e);
        if (Object.keys(e).length) return;
        upload.mutate(
          {
            file: file!,
            sourceEntityType: type,
            sourceEntityId: id,
            title: title.trim(),
            category: category.trim() || 'Evidence',
          },
          {
            onSuccess: () => {
              toast({ title: 'Document uploaded' });
              close();
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        <RecordPicker
          sources={RECORD_SOURCES[kind]}
          type={type}
          onType={setType}
          id={id}
          onId={setId}
          errors={{ type: errs.type, id: errs.id }}
        />
        <TextField
          label="Title"
          required
          value={title}
          error={errs.title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <TextField
          label="Category"
          hint="For example: delivery note, certificate. Leave empty for “Evidence”."
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
        <div className="sm:col-span-2">
          <FileField label="File" required file={file} onChange={setFile} error={errs.file} />
        </div>
      </div>
    </FormDialog>
  );
}

// ---------------------------------------------------------------- messages
export function PortalMessagesPage({ kind }: { kind: PortalKind }) {
  const can = usePortalCan();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const base = BASE[kind];
  return (
    <PortalPage
      kind={kind}
      title="Messages"
      description="Conversations with our team about your records."
      perm={PP.messagesView}
      what="messages"
      actions={
        can(PP.messagesPost) ? (
          <Button icon={<MessageSquarePlus />} onClick={() => setOpen(true)}>
            New message
          </Button>
        ) : null
      }
    >
      <PagedTable<Thread>
        path={`${PORTAL}/collaboration/threads`}
        caption="Conversations"
        rowKey={(t) => t.id}
        emptyTitle="No conversations yet"
        emptyDescription="Start one with “New message” — choose the job, order or invoice it is about."
        what="messages"
        onRowClick={(t) => navigate({ to: `${base}/messages/$threadId`, params: { threadId: t.id } })}
        columns={[
          {
            key: 's',
            header: 'Subject',
            cell: (t) => (
              <CellLink to={`${base}/messages/$threadId`} params={{ threadId: t.id }}>
                {t.subject}
              </CellLink>
            ),
          },
          {
            key: 'r',
            header: 'About',
            hideOnMobile: true,
            cell: (t) => recordTypeLabel(kind, t.resourceType),
          },
          { key: 'u', header: 'Last activity', cell: (t) => formatDateTime(t.updatedAtUtc) },
          { key: 'st', header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
        ]}
      />
      <NewThreadDialog kind={kind} open={open} onClose={() => setOpen(false)} />
    </PortalPage>
  );
}

function NewThreadDialog({ kind, open, onClose }: { kind: PortalKind; open: boolean; onClose: () => void }) {
  const write = usePortalWrite();
  const toast = useToast();
  const navigate = useNavigate();
  const [type, setType] = useState('');
  const [id, setId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const close = () => {
    write.reset();
    setType('');
    setId('');
    setSubject('');
    setBody('');
    setErrs({});
    onClose();
  };
  return (
    <FormDialog
      open={open}
      title="New message"
      onClose={close}
      error={write.error}
      busy={write.isPending}
      submit="Send"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (!type) e.type = 'Choose what the message is about';
        if (type && !id) e.id = 'Choose the record';
        if (!subject.trim()) e.subject = 'Enter a subject';
        if (!body.trim()) e.body = 'Write your message';
        setErrs(e);
        if (Object.keys(e).length) return;
        // Party, visibility: the server binds them to the caller's membership (never sent from here).
        write.mutate(
          {
            method: 'post',
            path: `${PORTAL}/collaboration/threads`,
            body: {
              resourceType: type,
              resourceId: id,
              subject: subject.trim(),
              initialMessage: body.trim(),
              partyType: null,
              partyId: null,
              visibility: null,
              attachmentDocumentId: null,
            },
          },
          {
            onSuccess: (t) => {
              toast({ title: 'Message sent' });
              close();
              if (t && typeof t.id === 'string')
                void navigate({ to: `${BASE[kind]}/messages/$threadId`, params: { threadId: t.id } });
            },
          },
        );
      }}
    >
      <div className={formGrid}>
        <RecordPicker
          sources={RECORD_SOURCES[kind]}
          type={type}
          onType={setType}
          id={id}
          onId={setId}
          errors={{ type: errs.type, id: errs.id }}
        />
        <TextField
          label="Subject"
          required
          className="sm:col-span-2"
          value={subject}
          error={errs.subject}
          onChange={(e) => setSubject(e.target.value)}
        />
        <TextareaField
          label="Message"
          required
          className="sm:col-span-2"
          rows={4}
          value={body}
          error={errs.body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}

export function PortalThreadPage({ kind }: { kind: PortalKind }) {
  const { threadId } = useParams({ strict: false }) as { threadId: string };
  const can = usePortalCan();
  const q = usePortalGet<ThreadDetail>(`${PORTAL}/collaboration/threads/${encodeURIComponent(threadId)}`);
  const write = usePortalWrite();
  const toast = useToast();
  const [reply, setReply] = useState('');
  const [err, setErr] = useState<string>();
  const base = BASE[kind];
  return (
    <PortalPage
      kind={kind}
      title={q.data?.thread.subject ?? 'Conversation'}
      perm={PP.messagesView}
      what="this conversation"
      crumbs={[{ label: 'Messages', to: `${base}/messages` }, { label: 'Conversation' }]}
    >
      {q.error ? (
        <PortalError error={q.error} what="this conversation" />
      ) : !q.data ? (
        <StatusMessage kind="loading" title="Loading…" />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardBody>
              <p className="text-body-s text-fg-muted">
                About a {recordTypeLabel(kind, q.data.thread.resourceType).toLowerCase()} · started{' '}
                {formatDateTime(q.data.thread.createdAtUtc)}
              </p>
            </CardBody>
          </Card>
          <ol className="space-y-3" aria-label="Messages">
            {q.data.messages.map((m) => {
              const ours = m.senderType === 'Internal';
              return (
                <li
                  key={m.id}
                  className={`max-w-2xl rounded-lg border p-4 ${ours ? 'border-border-subtle bg-surface' : 'ml-auto border-brand/30 bg-brand-subtle'}`}
                >
                  <p className="text-caption font-semibold text-fg-muted">
                    {ours ? 'Our team' : 'You'} · {formatDateTime(m.createdAtUtc)}
                  </p>
                  {/* Plain text only: server text is never rendered as HTML. */}
                  <p className="mt-1 whitespace-pre-wrap text-body-s">{m.body}</p>
                </li>
              );
            })}
          </ol>
          {can(PP.messagesPost) ? (
            <Card>
              <CardHeader title="Reply" />
              <CardBody>
                <form
                  noValidate
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!reply.trim()) {
                      setErr('Write your reply');
                      return;
                    }
                    setErr(undefined);
                    write.mutate(
                      {
                        method: 'post',
                        path: `${PORTAL}/collaboration/threads/${encodeURIComponent(threadId)}/messages`,
                        body: { body: reply.trim(), visibility: null, attachmentDocumentId: null },
                      },
                      {
                        onSuccess: () => {
                          setReply('');
                          toast({ title: 'Reply sent' });
                        },
                      },
                    );
                  }}
                >
                  <TextareaField
                    label="Your reply"
                    required
                    rows={3}
                    value={reply}
                    error={err}
                    onChange={(e) => setReply(e.target.value)}
                  />
                  {write.error ? <PortalError error={write.error} /> : null}
                  <div className="flex justify-end">
                    <Button type="submit" busy={write.isPending}>
                      Send reply
                    </Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          ) : null}
        </div>
      )}
    </PortalPage>
  );
}

// ---------------------------------------------------------------- notifications
export function PortalNotificationsPage({ kind }: { kind: PortalKind }) {
  const write = usePortalWrite();
  const toast = useToast();
  const [unread, setUnread] = useState(false);
  return (
    <PortalPage
      kind={kind}
      title="Notifications"
      description="Updates about your records."
      perm={PP.notifications}
      what="notifications"
    >
      <PagedTable<PortalNotification>
        key={String(unread)}
        path={`${PORTAL}/notifications`}
        params={{ unreadOnly: unread || undefined }}
        caption="Notifications"
        rowKey={(n) => n.id}
        emptyTitle={unread ? 'You have read everything' : 'No notifications yet'}
        what="notifications"
        toolbar={
          <label className="flex items-center gap-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={unread}
              onChange={(e) => setUnread(e.target.checked)}
            />
            Unread only
          </label>
        }
        columns={[
          {
            key: 't',
            header: 'Notification',
            cell: (n) => (
              <div>
                <div className={n.isRead ? '' : 'font-semibold'}>{n.title}</div>
                <div className="text-caption text-fg-muted">{n.summary}</div>
              </div>
            ),
          },
          { key: 'd', header: 'When', cell: (n) => formatDateTime(n.createdAtUtc) },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (n) =>
              n.isRead ? (
                <span className="text-caption text-fg-muted">Read</span>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Mark “${n.title}” as read`}
                  busy={write.isPending && write.variables?.path.includes(n.id)}
                  onClick={() =>
                    write.mutate(
                      { method: 'post', path: `${PORTAL}/notifications/${encodeURIComponent(n.id)}/read` },
                      { onError: () => toast({ title: 'Could not mark it as read. Try again.' }) },
                    )
                  }
                >
                  Mark as read
                </Button>
              ),
          },
        ]}
      />
    </PortalPage>
  );
}

// ---------------------------------------------------------------- report a problem
export function PortalReportProblemPage({ kind }: { kind: PortalKind }) {
  const perm = kind === 'customer' ? PP.c.exception : PP.v.exception;
  const write = usePortalWrite();
  const { attach, upload } = useAttachment();
  const can = usePortalCan();
  const [type, setType] = useState('');
  const [id, setId] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [key, setKey] = useState(newIdempotencyKey);
  const [done, setDone] = useState<PortalSubmission>();
  const busy = write.isPending || upload.isPending;
  return (
    <PortalPage
      kind={kind}
      title="Report a problem"
      description="Tell us about damaged goods, a delay, a wrong invoice or anything else that went wrong."
      perm={perm}
      what="problem reports"
    >
      {done ? (
        <StatusMessage
          kind="empty"
          title="Thank you — your report has been sent"
          description={`Submitted ${formatDateTime(done.submittedAtUtc)}. Status: ${done.status.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}. Our team will follow up.`}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                write.reset();
                setType('');
                setId('');
                setCategory('');
                setDescription('');
                setFile(null);
                setKey(newIdempotencyKey());
                setDone(undefined);
              }}
            >
              Report another problem
            </Button>
          }
        />
      ) : (
        <Card>
          <CardBody>
            <form
              noValidate
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const v: Record<string, string> = {};
                if (!type) v.type = 'Choose what the problem is about';
                if (type && !id) v.id = 'Choose the record';
                if (!category.trim()) v.category = 'Enter the kind of problem';
                if (!description.trim()) v.description = 'Describe the problem';
                if (file && uploadProblem(file)) v.file = uploadProblem(file)!;
                setErrs(v);
                if (Object.keys(v).length) return;
                try {
                  const attachmentDocumentId =
                    file && can(PP.documentsUpload)
                      ? await attach(file, { type, id }, `Problem report: ${category.trim()}`, 'Evidence')
                      : null;
                  const r = await write.mutateAsync({
                    method: 'post',
                    path: `${PORTAL}/${kind}/exceptions`,
                    body: {
                      resourceType: type,
                      resourceId: id,
                      category: category.trim(),
                      description: description.trim(),
                      attachmentDocumentId,
                      idempotencyKey: key,
                    },
                  });
                  setDone(r as unknown as PortalSubmission);
                } catch {
                  /* shown below */
                }
              }}
            >
              <div className={formGrid}>
                <RecordPicker
                  sources={RECORD_SOURCES[kind]}
                  type={type}
                  onType={setType}
                  id={id}
                  onId={setId}
                  errors={{ type: errs.type, id: errs.id }}
                />
                <TextField
                  label="Kind of problem"
                  required
                  hint="For example: damaged goods, late delivery, wrong amount."
                  value={category}
                  error={errs.category}
                  onChange={(e) => setCategory(e.target.value)}
                />
                <TextareaField
                  label="What happened?"
                  required
                  rows={4}
                  className="sm:col-span-2"
                  value={description}
                  error={errs.description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                {can(PP.documentsUpload) ? (
                  <div className="sm:col-span-2">
                    <FileField
                      label="Photo or document (optional)"
                      file={file}
                      onChange={setFile}
                      error={errs.file}
                    />
                  </div>
                ) : null}
              </div>
              {upload.error ? (
                <PortalError error={upload.error} />
              ) : write.error ? (
                <PortalError error={write.error} />
              ) : null}
              <div className="flex justify-end border-t border-border-subtle pt-4">
                <Button type="submit" busy={busy}>
                  Send report
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}
    </PortalPage>
  );
}
