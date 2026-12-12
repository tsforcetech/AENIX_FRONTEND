import { Link } from '@tanstack/react-router';
import { FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ApiFile } from '@/shared/api/http';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import {
  AUDIENCE_LABEL,
  AUDIENCES,
  LANGUAGES,
  PERM,
  docPaths,
  fetchFile,
  newKey,
  useDocCan,
  useDocWrite,
  useDocumentTypes,
  useTemplates,
  words,
  type DocumentArtifact,
  type GenerateRequest,
} from './documents-api';
import { DocError, Hint, PreviewFrame, RecordPicker, useFileDownload } from './docs-ui';
import { printPdfBlob } from './quick-print';
import { recordSourceFor } from './source-records';

/**
 * Reusable "Print / generate" dialog (FE-INT-07-B). Other screens open it with the record they show:
 *
 *   <GenerateDocumentDialog open={open} onClose={…} documentTypeCode="JOB_CARD"
 *     sourceResourceId={job.id} sourceLabel={job.jobNumber} />
 *
 * Without a record it lets the user search one (only for document types with a searchable list).
 * Preview → POST /documents/preview (PDF shown in the app); Generate → POST /documents/generate
 * (stored, numbered output with an idempotency key), then the PDF opens straight in the print dialog
 * and the dialog closes (UX-003); "Prepare in background" → POST /generation-jobs.
 */
export function GenerateDocumentDialog({
  open,
  onClose,
  documentTypeCode,
  sourceResourceId,
  sourceLabel,
  onGenerated,
}: {
  open: boolean;
  onClose: () => void;
  documentTypeCode?: string;
  sourceResourceId?: string;
  sourceLabel?: string;
  onGenerated?: (artifact: DocumentArtifact) => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={sourceLabel ? `Print ${sourceLabel}` : 'Print or generate a document'}
      description={
        sourceLabel
          ? 'Choose the copy, language and layout. Preview it, or generate and print it.'
          : 'Choose what to print, preview it, then generate and print it.'
      }
      size={sourceResourceId ? 'lg' : 'xl'}
    >
      {open ? (
        <GenerateForm
          onClose={onClose}
          fixedType={documentTypeCode}
          fixedSource={sourceResourceId}
          fixedSourceLabel={sourceLabel}
          onGenerated={onGenerated}
        />
      ) : null}
    </Dialog>
  );
}

function GenerateForm({
  onClose,
  fixedType,
  fixedSource,
  fixedSourceLabel,
  onGenerated,
}: {
  onClose: () => void;
  fixedType?: string;
  fixedSource?: string;
  fixedSourceLabel?: string;
  onGenerated?: (artifact: DocumentArtifact) => void;
}) {
  const can = useDocCan();
  const toast = useToast();
  const types = useDocumentTypes(can(PERM.typeView));
  const [typeCode, setTypeCode] = useState(fixedType ?? '');
  const [audience, setAudience] = useState<string>('Internal');
  const [language, setLanguage] = useState('en');
  // undefined = not chosen yet: the only active layout is then preselected.
  const [templateChoice, setTemplateId] = useState<string>();
  const [sourceId, setSourceId] = useState(fixedSource ?? '');
  const [sourceName, setSourceName] = useState(fixedSourceLabel ?? '');
  const [key] = useState(newKey);
  const [preview, setPreview] = useState<ApiFile>();
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<unknown>();
  const [done, setDone] = useState<DocumentArtifact>();
  const [problem, setProblem] = useState<string>();
  const [printing, setPrinting] = useState(false);
  const write = useDocWrite<DocumentArtifact>();
  const queue = useDocWrite<{ id: string; status: string }>();
  const download = useFileDownload();

  const activeTypes = (types.data ?? []).filter((t) => t.isActive);
  const type = activeTypes.find((t) => t.code === typeCode);
  const audiences = type?.supportedAudiences.length
    ? AUDIENCES.filter((a) => type.supportedAudiences.includes(a))
    : AUDIENCES;
  const source = recordSourceFor(typeCode);
  const templates = useTemplates(
    { documentTypeCode: typeCode, audience, status: 'Active', page: 1, pageSize: 100 },
    !!typeCode && can(PERM.templateView),
  );
  const templateOptions = useMemo(
    () =>
      (templates.data?.items ?? [])
        .filter((t) => t.language === language)
        .map((t) => ({ value: t.id, label: `${t.name}${t.isDefault ? ' (default)' : ''}` })),
    [templates.data, language],
  );
  const templateId = templateChoice ?? (templateOptions.length === 1 ? templateOptions[0]!.value : '');

  const reset = () => {
    setPreview(undefined);
    setPreviewError(undefined);
    setDone(undefined);
    setProblem(undefined);
    write.reset();
  };

  const body = (draft: boolean): GenerateRequest | undefined => {
    const missing = !typeCode
      ? 'Choose what to print.'
      : !sourceId
        ? 'Choose the record to print.'
        : undefined;
    setProblem(missing);
    if (missing) return undefined;
    return {
      documentTypeCode: typeCode,
      sourceResourceId: sourceId,
      audience,
      outputFormat: 'PDF',
      language,
      templateId: templateId || null,
      isDraftPreview: draft,
      idempotencyKey: draft ? null : key,
    };
  };

  const runPreview = async () => {
    const b = body(true);
    if (!b || previewBusy) return;
    setPreviewBusy(true);
    setPreviewError(undefined);
    try {
      setPreview(await fetchFile.preview(b));
    } catch (e) {
      setPreview(undefined);
      setPreviewError(e);
    } finally {
      setPreviewBusy(false);
    }
  };

  const generate = () => {
    const b = body(false);
    if (!b) return;
    write.mutate(
      { method: 'post', path: docPaths.generate, body: b },
      {
        onSuccess: async (art) => {
          if (art) onGenerated?.(art);
          // UX-003: printed from a record → straight to the print dialog, no "ready" step (Download PDF
          // is in that record's Print menu). The Documents centre keeps the ready step with Download.
          if (art && fixedSource && can(PERM.download)) {
            setPrinting(true);
            try {
              const f = await fetchFile.artifact(art.id);
              printPdfBlob(new Blob([f.blob], { type: 'application/pdf' }));
              onClose();
              return;
            } catch {
              // Fall through to the ready step, which offers Download.
            } finally {
              setPrinting(false);
            }
          }
          setDone(art);
          toast({ title: 'Document generated' });
        },
      },
    );
  };

  const queueJob = () => {
    const b = body(false);
    if (!b) return;
    queue.mutate(
      {
        method: 'post',
        path: docPaths.generationJobs,
        body: {
          documentTypeCode: b.documentTypeCode,
          sourceResourceId: b.sourceResourceId,
          audience: b.audience,
          language: b.language,
          templateId: b.templateId,
        },
      },
      {
        onSuccess: () => {
          toast({
            title: 'Document is being prepared',
            body: 'It will appear in Generated documents when it is ready.',
          });
          onClose();
        },
      },
    );
  };

  if (done)
    return (
      <div className="space-y-4">
        <StatusMessage
          kind="empty"
          title={`${done.fileName} is ready`}
          description={`${words(done.documentTypeCode)} for ${done.sourceDocumentNumber ?? sourceName ?? 'the record'}${
            done.isDraft ? ' — marked as a draft because the record is not final yet.' : '.'
          }`}
        />
        {download.error ? <DocError error={download.error} /> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Link
            to="/documents/$artifactId"
            params={{ artifactId: done.id }}
            className="inline-flex h-10 items-center rounded-lg px-4 text-body-s font-medium text-brand hover:underline"
          >
            Open details
          </Link>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {can(PERM.download) ? (
            <Button
              busy={download.busy === 'gen'}
              onClick={() => void download.run('gen', () => fetchFile.artifact(done.id), done.fileName)}
            >
              Download
            </Button>
          ) : null}
        </div>
      </div>
    );

  const canTypes = can(PERM.typeView);
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!write.isPending && !printing) generate();
      }}
    >
      {fixedType && fixedSource ? (
        <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface-muted px-4 py-3">
          <FileText aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
          <div className="min-w-0">
            <p className="text-body-s font-semibold">{type?.name ?? words(fixedType)}</p>
            <p className="truncate text-caption text-fg-muted">{fixedSourceLabel ?? 'This record'}</p>
          </div>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        {fixedType && fixedSource ? null : fixedType ? (
          <div>
            <p className="text-body-s font-medium">Document</p>
            <p className="mt-2 text-body-s">{type?.name ?? words(fixedType)}</p>
          </div>
        ) : !canTypes ? (
          <StatusMessage
            kind="denied"
            title="You cannot see the list of documents"
            description="Open the record and print it from there."
          />
        ) : (
          <SelectField
            label="Document"
            required
            placeholder={types.isPending ? 'Loading…' : 'Choose…'}
            value={typeCode}
            onChange={(e) => {
              reset();
              setTypeCode(e.target.value);
              setTemplateId(undefined);
              if (!fixedSource) {
                setSourceId('');
                setSourceName('');
              }
              const t = activeTypes.find((x) => x.code === e.target.value);
              if (t?.supportedAudiences.length && !t.supportedAudiences.includes(audience))
                setAudience(t.supportedAudiences[0]!);
            }}
            options={activeTypes.map((t) => ({ value: t.code, label: t.name }))}
          />
        )}
        <SelectField
          label="Copy for"
          value={audience}
          onChange={(e) => {
            reset();
            setAudience(e.target.value);
            setTemplateId(undefined);
          }}
          options={audiences.map((a) => ({ value: a, label: AUDIENCE_LABEL[a] ?? a }))}
        />
        <SelectField
          label="Language"
          value={language}
          onChange={(e) => {
            reset();
            setLanguage(e.target.value);
            setTemplateId(undefined);
          }}
          options={LANGUAGES.map((l) => ({ value: l.value, label: l.label }))}
        />
        {can(PERM.templateView) && typeCode ? (
          <SelectField
            label="Layout"
            hint="Company default if left unchanged."
            value={templateId}
            onChange={(e) => {
              reset();
              setTemplateId(e.target.value);
            }}
            options={[{ value: '', label: 'Default layout' }, ...templateOptions]}
          />
        ) : null}
      </div>
      {types.error && !fixedType ? <DocError error={types.error} /> : null}

      {fixedSource ? (
        fixedType ? null : (
          <div>
            <p className="text-body-s font-medium">Record</p>
            <p className="mt-1 text-body-s">{fixedSourceLabel ?? 'This record'}</p>
          </div>
        )
      ) : typeCode && source ? (
        <RecordPicker
          source={source}
          legend={`Which ${source.noun}?`}
          required
          value={sourceId}
          onChange={(id, label) => {
            reset();
            setSourceId(id);
            setSourceName(label);
          }}
        />
      ) : typeCode ? (
        <StatusMessage
          kind="empty"
          title="Print this document from its own screen"
          description="Records of this kind cannot be searched here yet. Open the record and use Print there."
        />
      ) : (
        <Hint>Choose a document first, then the record to print it from.</Hint>
      )}

      {problem ? (
        <p role="alert" className="text-body-s text-danger">
          {problem}
        </p>
      ) : null}
      {previewError ? <DocError error={previewError} /> : null}
      {preview ? <PreviewFrame file={preview} title="Document preview" /> : null}
      {write.error ? <DocError error={write.error} /> : null}
      {queue.error ? <DocError error={queue.error} /> : null}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-border-subtle bg-surface pt-4">
        {can(PERM.generateAsync) && can(PERM.generate) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            busy={queue.isPending}
            onClick={queueJob}
            title="For large documents: it is prepared while you keep working and appears in Documents."
          >
            Prepare in background
          </Button>
        ) : null}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {can(PERM.preview) ? (
            <Button type="button" variant="secondary" busy={previewBusy} onClick={() => void runPreview()}>
              Preview
            </Button>
          ) : null}
          {can(PERM.generate) ? (
            <Button type="submit" busy={write.isPending || printing}>
              {fixedSource && can(PERM.download) ? 'Generate and print' : 'Generate PDF'}
            </Button>
          ) : null}
        </div>
      </div>
      {!can(PERM.generate) && !can(PERM.preview) ? (
        <StatusMessage kind="denied" title="You do not have permission to print documents" />
      ) : null}
    </form>
  );
}
