import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Download, Printer } from 'lucide-react';
import clsx from 'clsx';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { ApiFile } from '@/shared/api/http';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { inputClasses, SelectField } from '@/shared/ui/Field';
import {
  AUDIENCE_LABEL,
  AUDIENCES,
  LANGUAGES,
  PERM,
  fetchFile,
  useDocCan,
  useDocumentTypes,
  useTemplates,
  words,
} from './documents-api';
import { DocError, Hint, PreviewFrame } from './docs-ui';
import { saveBlob, sanitizeFileName } from './files';
import {
  effectiveLayout,
  initialChoice,
  layoutOptions,
  printRequest,
  readPrintChoice,
  writePrintChoice,
  type PrintChoice,
} from './print-choice';
import { chooseAudience, generatePdf, printPdfBlob } from './quick-print';

/**
 * The one Print dialog for a record (UX-005): choose the layout and language (and, if needed, the copy),
 * then Print. Print generates the final PDF (POST /documents/generate, isDraftPreview false), fetches it,
 * opens the browser's print window and closes this dialog — there is no second step. Download PDF saves
 * the same final document. "Preview (watermarked draft)" is optional (POST /documents/preview).
 * The last choice per document type is remembered on this device (print-choice.ts).
 */
export function PrintDialog({
  open,
  onClose,
  documentTypeCode,
  sourceResourceId,
  sourceLabel,
}: {
  open: boolean;
  onClose: () => void;
  documentTypeCode: string;
  sourceResourceId: string;
  sourceLabel: string;
}) {
  const can = useDocCan();
  const types = useDocumentTypes(open && can(PERM.typeView));
  const type = types.data?.find((t) => t.code.toUpperCase() === documentTypeCode.toUpperCase());
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Print ${sourceLabel}`}
      description={type?.name ?? words(documentTypeCode)}
      size="md"
    >
      {open ? (
        <PrintForm
          onClose={onClose}
          documentTypeCode={documentTypeCode}
          sourceResourceId={sourceResourceId}
          sourceLabel={sourceLabel}
        />
      ) : null}
    </Dialog>
  );
}

function PrintForm({
  onClose,
  documentTypeCode,
  sourceResourceId,
  sourceLabel,
}: {
  onClose: () => void;
  documentTypeCode: string;
  sourceResourceId: string;
  sourceLabel: string;
}) {
  const can = useDocCan();
  const qc = useQueryClient();
  const canTypes = can(PERM.typeView);
  const canTemplates = can(PERM.templateView);
  const canFinal = can(PERM.generate) && can(PERM.download);
  const canPreview = can(PERM.preview);
  const types = useDocumentTypes(canTypes);
  const [saved] = useState(() => readPrintChoice(documentTypeCode));
  const [audienceChoice, setAudience] = useState<string>();
  const [languageChoice, setLanguage] = useState<string>();
  // undefined = not changed in this dialog: the remembered layout (if still offered) is used.
  const [templateChoice, setTemplate] = useState<string>();
  const [busy, setBusy] = useState<'print' | 'download'>();
  const [error, setError] = useState<unknown>();
  const [preview, setPreview] = useState<ApiFile>();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<unknown>();
  const formRef = useRef<HTMLFormElement>(null);
  const audienceId = useId();

  const type = types.data?.find((t) => t.code.toUpperCase() === documentTypeCode.toUpperCase());
  const audiences: string[] = type?.supportedAudiences.length
    ? AUDIENCES.filter((a) => type.supportedAudiences.includes(a))
    : [...AUDIENCES];
  const start = initialChoice(saved, audiences, chooseAudience(types.data, documentTypeCode));
  const audience = audienceChoice ?? start.audience;
  const language = languageChoice ?? start.language;
  const templates = useTemplates(
    { documentTypeCode, audience, status: 'Active', page: 1, pageSize: 100 },
    canTemplates,
  );
  const options = layoutOptions(canTemplates ? (templates.data?.items ?? []) : [], language);
  const layout = effectiveLayout(templateChoice ?? saved?.templateId, options);
  const loading = types.isLoading || templates.isLoading || templates.isPlaceholderData;
  const choice: PrintChoice = { templateId: layout || null, language, audience };
  const target = { documentTypeCode, sourceResourceId };

  // The primary button takes focus once the choices are ready, so a repeat print is "Print → Enter".
  useEffect(() => {
    if (loading) return;
    const t = window.setTimeout(() =>
      formRef.current?.closest('dialog')?.querySelector<HTMLButtonElement>('[data-print-primary]')?.focus(),
    );
    return () => window.clearTimeout(t);
  }, [loading]);

  const changed = () => {
    setError(undefined);
    setPreview(undefined);
    setPreviewOpen(false);
    setPreviewError(undefined);
  };

  const final = async (mode: 'print' | 'download') => {
    if (busy || loading || !canFinal) return;
    setBusy(mode);
    setError(undefined);
    try {
      const { artifact, file } = await generatePdf(printRequest(target, choice, false));
      const pdf = new Blob([file.blob], { type: 'application/pdf' });
      writePrintChoice(documentTypeCode, choice);
      void qc.invalidateQueries({ queryKey: ['documents', 'artifacts'] });
      if (mode === 'print') printPdfBlob(pdf);
      else saveBlob(pdf, sanitizeFileName(artifact.fileName || `${sourceLabel}.pdf`, `${sourceLabel}.pdf`));
      onClose();
    } catch (e) {
      setError(e);
      setBusy(undefined);
    }
  };

  const showPreview = async () => {
    if (previewBusy || loading) return;
    setPreviewOpen(true);
    setPreviewBusy(true);
    setPreviewError(undefined);
    try {
      setPreview(await fetchFile.preview(printRequest(target, choice, true)));
    } catch (e) {
      setPreview(undefined);
      setPreviewError(e);
    } finally {
      setPreviewBusy(false);
    }
  };
  const togglePreview = () => {
    if (previewOpen) setPreviewOpen(false);
    else if (preview) setPreviewOpen(true);
    else void showPreview();
  };

  // Enter on a select prints too (browsers only submit forms from text inputs).
  const onKeyDown = (e: KeyboardEvent<HTMLSelectElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  const layoutLabel = options.find((o) => o.value === layout)?.label ?? 'Company default layout';
  return (
    <form
      ref={formRef}
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canFinal) void final('print');
        else if (canPreview) void showPreview();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {options.length > 1 ? (
          <SelectField
            label="Layout"
            value={layout}
            disabled={templates.isLoading}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              changed();
              setTemplate(e.target.value);
            }}
            options={options}
          />
        ) : (
          <div className="space-y-1.5">
            <p className="text-body-s font-medium">Layout</p>
            <p className="flex h-10 items-center text-body-s" data-testid="print-layout">
              {templates.isLoading ? 'Loading…' : layoutLabel}
            </p>
          </div>
        )}
        <SelectField
          label="Language"
          value={language}
          onKeyDown={onKeyDown}
          onChange={(e) => {
            changed();
            setLanguage(e.target.value);
          }}
          options={LANGUAGES.map((l) => ({ value: l.value, label: l.label }))}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {audiences.length > 1 ? (
          <div className="flex items-center gap-2">
            <label htmlFor={audienceId} className="whitespace-nowrap text-caption text-fg-muted">
              Copy for
            </label>
            <select
              id={audienceId}
              className={clsx(inputClasses, 'h-8 w-auto pr-8 text-caption')}
              value={audience}
              onKeyDown={onKeyDown}
              onChange={(e) => {
                changed();
                setAudience(e.target.value);
              }}
            >
              {audiences.map((a) => (
                <option key={a} value={a}>
                  {AUDIENCE_LABEL[a] ?? a}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="text-caption text-fg-muted">{AUDIENCE_LABEL[audience] ?? audience}</p>
        )}
        {canPreview && canFinal ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            busy={previewBusy}
            aria-expanded={previewOpen}
            icon={previewOpen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            onClick={togglePreview}
          >
            Preview (watermarked draft)
          </Button>
        ) : null}
      </div>

      {!canFinal ? (
        <Hint>
          You can preview this document. Printing or downloading the final copy needs permission to generate
          and download documents — ask your administrator.
        </Hint>
      ) : null}
      {previewOpen && previewError ? <DocError error={previewError} /> : null}
      {previewOpen && preview ? <PreviewFrame file={preview} title="Document preview" /> : null}
      {error ? <DocError error={error} /> : null}

      <div className="flex flex-col-reverse gap-2 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end [&>button]:w-full sm:[&>button]:w-auto">
        <Button type="button" variant="secondary" onClick={onClose}>
          {canFinal ? 'Cancel' : 'Close'}
        </Button>
        {canFinal ? (
          <>
            <Button
              type="button"
              variant="secondary"
              icon={<Download aria-hidden="true" />}
              busy={busy === 'download'}
              disabled={loading || !!busy}
              onClick={() => void final('download')}
            >
              Download PDF
            </Button>
            <Button
              type="submit"
              data-print-primary=""
              icon={<Printer aria-hidden="true" />}
              busy={busy === 'print'}
              disabled={loading || !!busy}
            >
              Print
            </Button>
          </>
        ) : canPreview ? (
          <Button type="submit" data-print-primary="" busy={previewBusy} disabled={loading}>
            Preview (watermarked draft)
          </Button>
        ) : null}
      </div>
    </form>
  );
}
