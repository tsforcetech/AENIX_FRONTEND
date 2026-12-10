import { FileText, Paperclip } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { FieldShell, SelectField, TextareaField, TextField, inputClasses } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import {
  AUDIENCE_LABEL,
  AUDIENCES,
  DEFAULT_RETENTION,
  PERM,
  docPaths,
  fetchFile,
  useDocCan,
  useDocWrite,
  type DocumentAttachment,
} from './documents-api';
import { DocError, DocStatus } from './docs-ui';
import {
  ATTACHMENT_EXTENSIONS,
  attachmentProblem,
  contentTypeFor,
  fileToBase64,
  formatBytes,
  sanitizeFileName,
} from './files';
import { useFileDownload } from './docs-ui';

/**
 * Reusable attachments panel for any record (FE-INT-07-B). Upload is JSON with Base64 content
 * (UploadDocumentAttachmentRequest — the contract has no multipart form), download is a Blob, revoke
 * needs a reason. The API has no "list attachments of a record" read (API-ISS-022 item 1), so the panel
 * shows the attachments its host already knows (`known`) plus those uploaded during this visit.
 *
 *   <AttachmentsPanel sourceResourceType="Job" sourceResourceId={job.id} />
 */
export function AttachmentsPanel({
  sourceResourceType,
  sourceResourceId,
  known = [],
  title = 'Attachments',
}: {
  sourceResourceType: string;
  sourceResourceId: string;
  known?: DocumentAttachment[];
  title?: string;
}) {
  const can = useDocCan();
  const toast = useToast();
  const [added, setAdded] = useState<DocumentAttachment[]>([]);
  const [revoked, setRevoked] = useState<Record<string, true>>({});
  const [uploadOpen, setUploadOpen] = useState(false);
  const [revoking, setRevoking] = useState<DocumentAttachment>();
  const download = useFileDownload();
  const rows = [...added, ...known.filter((k) => !added.some((a) => a.id === k.id))].map((a) =>
    revoked[a.id] ? { ...a, status: 'Revoked' } : a,
  );
  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title-s font-semibold">{title}</h2>
        {can(PERM.attachmentUpload) ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Paperclip aria-hidden="true" className="size-4" />}
            onClick={() => setUploadOpen(true)}
          >
            Attach a file
          </Button>
        ) : null}
      </div>
      {download.error ? <DocError error={download.error} /> : null}
      {rows.length === 0 ? (
        <StatusMessage
          kind="empty"
          title="No files attached during this visit"
          description={
            can(PERM.attachmentUpload)
              ? 'Use “Attach a file” to add a PDF, image, spreadsheet or text file (up to 10 MB).'
              : 'Files attached by others are listed on the record they belong to.'
          }
        />
      ) : (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-brand" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-s font-medium">{a.safeDisplayFileName}</p>
                <p className="text-caption text-fg-muted">
                  {a.documentCategory} · {formatBytes(a.sizeBytes)} · version {a.attachmentVersion} ·{' '}
                  {formatDateTime(a.uploadedAtUtc)} · {AUDIENCE_LABEL[a.allowedAudience] ?? a.allowedAudience}
                </p>
              </div>
              <DocStatus status={a.status} />
              {can(PERM.attachmentView) && a.status === 'Active' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  busy={download.busy === a.id}
                  aria-label={`Download ${a.safeDisplayFileName}`}
                  onClick={() =>
                    void download.run(a.id, () => fetchFile.attachment(a.id), a.safeDisplayFileName)
                  }
                >
                  Download
                </Button>
              ) : null}
              {can(PERM.attachmentRevoke) && a.status === 'Active' ? (
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Withdraw ${a.safeDisplayFileName}`}
                  onClick={() => setRevoking(a)}
                >
                  Withdraw
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <UploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        sourceResourceType={sourceResourceType}
        sourceResourceId={sourceResourceId}
        onUploaded={(a) => {
          setAdded((xs) => [a, ...xs]);
          toast({ title: `${a.safeDisplayFileName} attached` });
        }}
      />
      <RevokeAttachmentDialog
        attachment={revoking}
        onClose={() => setRevoking(undefined)}
        onRevoked={(a) => {
          setRevoked((r) => ({ ...r, [a.id]: true }));
          toast({ title: `${a.safeDisplayFileName} withdrawn` });
        }}
      />
    </section>
  );
}

function UploadDialog({
  open,
  onClose,
  sourceResourceType,
  sourceResourceId,
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  sourceResourceType: string;
  sourceResourceId: string;
  onUploaded: (a: DocumentAttachment) => void;
}) {
  const write = useDocWrite<DocumentAttachment>();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [category, setCategory] = useState('');
  const [audience, setAudience] = useState('Internal');
  const [problem, setProblem] = useState<string>();
  const [reading, setReading] = useState(false);
  const close = () => {
    write.reset();
    setFile(undefined);
    setCategory('');
    setAudience('Internal');
    setProblem(undefined);
    onClose();
  };
  const submit = async () => {
    if (write.isPending || reading) return;
    if (!file) return setProblem('Choose a file to attach.');
    const bad = attachmentProblem(file);
    if (bad) return setProblem(bad);
    if (!category.trim()) return setProblem('Say what kind of file this is, for example “Delivery note”.');
    setProblem(undefined);
    setReading(true);
    let base64: string;
    try {
      base64 = await fileToBase64(file);
    } finally {
      setReading(false);
    }
    write.mutate(
      {
        method: 'post',
        path: docPaths.attachments,
        body: {
          sourceResourceType,
          sourceResourceId,
          documentCategory: category.trim(),
          fileName: sanitizeFileName(file.name, 'attachment'),
          contentType: contentTypeFor(file),
          base64Content: base64,
          allowedAudience: audience,
          retentionClass: DEFAULT_RETENTION,
        },
      },
      {
        onSuccess: (a) => {
          if (a) onUploaded(a);
          close();
        },
      },
    );
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Attach a file"
      description="PDF, PNG, JPG, CSV, XLSX or TXT, up to 10 MB."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <FieldShell label="File" required>
          {({ id, describedBy }) => (
            <input
              ref={fileRef}
              id={id}
              aria-describedby={describedBy}
              type="file"
              accept={ATTACHMENT_EXTENSIONS.join(',')}
              className={`${inputClasses} py-2`}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? undefined);
                setProblem(undefined);
              }}
            />
          )}
        </FieldShell>
        <TextField
          label="Kind of file"
          required
          placeholder="e.g. Delivery note, Customs declaration"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
        <SelectField
          label="Who may see it"
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          options={AUDIENCES.map((a) => ({ value: a, label: AUDIENCE_LABEL[a] ?? a }))}
          hint="Internal files are never shown in the customer or vendor portal."
        />
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <DocError error={write.error} /> : null}
        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" busy={write.isPending || reading}>
            Attach
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RevokeAttachmentDialog({
  attachment,
  onClose,
  onRevoked,
}: {
  attachment?: DocumentAttachment;
  onClose: () => void;
  onRevoked: (a: DocumentAttachment) => void;
}) {
  const write = useDocWrite();
  const [reason, setReason] = useState('');
  const close = () => {
    write.reset();
    setReason('');
    onClose();
  };
  return (
    <Dialog
      open={!!attachment}
      onClose={close}
      title="Withdraw this file?"
      description={
        attachment
          ? `${attachment.safeDisplayFileName} can no longer be downloaded by anyone. The record of it is kept.`
          : undefined
      }
    >
      {attachment ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim() || write.isPending) return;
            write.mutate(
              {
                method: 'post',
                path: docPaths.attachmentRevoke(attachment.id),
                body: { reason: reason.trim() },
              },
              {
                onSuccess: () => {
                  onRevoked(attachment);
                  close();
                },
              },
            );
          }}
        >
          <TextareaField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} />
          {write.error ? <DocError error={write.error} /> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Keep file
            </Button>
            <Button type="submit" variant="danger" busy={write.isPending} disabled={!reason.trim()}>
              Withdraw file
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
