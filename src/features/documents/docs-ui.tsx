import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { api, type ApiFile } from '@/shared/api/http';
import { isProblemDetailsError } from '@/shared/api/problem-details';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { docMessage, useDocCan, words } from './documents-api';
import { previewKind, saveBlob, sanitizeFileName } from './files';
import { recordRows, recordSearchPath, type RecordSource } from './source-records';

/** Error panel for a documents call (plain server sentence, support reference). */
export function DocError({ error }: { error: unknown }) {
  const id = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <StatusMessage
      kind="error"
      title={docMessage(error)}
      description={id ? `Reference for support: ${id}` : undefined}
    />
  );
}

const TONE: Record<string, Tone> = {
  Generated: 'success',
  Failed: 'danger',
  Pending: 'warning',
  Queued: 'warning',
  Superseded: 'neutral',
  Revoked: 'neutral',
  Active: 'success',
  Draft: 'neutral',
  Published: 'success',
  Archived: 'neutral',
  Inactive: 'neutral',
  Completed: 'success',
  Succeeded: 'success',
  Verified: 'success',
  Rejected: 'danger',
};

export function DocStatus({ status }: { status: string | null | undefined }) {
  const s = status ?? '';
  return <Badge tone={TONE[s] ?? 'neutral'}>{words(s)}</Badge>;
}

/** Runs a file request, saves the file and keeps the busy/error state for the button that started it. */
export function useFileDownload() {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<unknown>();
  const run = async (key: string, load: () => Promise<ApiFile>, fallbackName: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(key);
    setError(undefined);
    try {
      const f = await load();
      saveBlob(
        f.contentType ? new Blob([f.blob], { type: f.contentType }) : f.blob,
        sanitizeFileName(f.fileName ?? fallbackName),
      );
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setBusy(undefined);
    }
  };
  return { busy, error, run, clear: () => setError(undefined) };
}

/**
 * Shows a server-rendered file inside the app without running it: PDFs and images through a short-lived
 * object URL (revoked on unmount); HTML only in an iframe with sandbox="" (no scripts, no same origin,
 * no forms) via srcdoc. Anything else is offered as a download.
 */
export function PreviewFrame({ file, title }: { file: ApiFile; title: string }) {
  const kind = previewKind(file.contentType);
  const [url, setUrl] = useState<string>();
  const [html, setHtml] = useState<string>();
  useEffect(() => {
    if (kind === 'pdf' || kind === 'image') {
      let live = true;
      let u: string | undefined;
      void file.blob.arrayBuffer().then((buf) => {
        if (!live) return;
        // Re-type the bytes so the object URL can only ever be a PDF or an image.
        u = URL.createObjectURL(new Blob([buf], { type: file.contentType }));
        setUrl(u);
      });
      return () => {
        live = false;
        if (u) URL.revokeObjectURL(u);
      };
    }
    if (kind === 'html') {
      let live = true;
      void file.blob.text().then((t) => live && setHtml(t));
      return () => {
        live = false;
      };
    }
    return undefined;
  }, [file, kind]);
  if (kind === 'pdf')
    return url ? (
      <iframe
        title={title}
        src={url}
        data-testid="document-preview"
        className="h-[60vh] w-full rounded-lg border border-border-subtle bg-white"
      />
    ) : null;
  if (kind === 'image')
    return url ? (
      <img
        src={url}
        alt={title}
        data-testid="document-preview"
        className="max-h-[60vh] rounded-lg border border-border-subtle"
      />
    ) : null;
  if (kind === 'html')
    return html !== undefined ? (
      <iframe
        title={title}
        sandbox=""
        srcDoc={html}
        data-testid="document-preview"
        className="h-[60vh] w-full rounded-lg border border-border-subtle bg-white"
      />
    ) : null;
  return (
    <StatusMessage
      kind="empty"
      title="This file cannot be shown here"
      description="Download it to open it on your computer."
    />
  );
}

/**
 * Find a record to print from or share with: type to search the server's list, then choose one result.
 * Results are a radio group, so the choice is keyboard- and screen-reader friendly.
 */
export function RecordPicker({
  source,
  value,
  onChange,
  legend,
  required,
}: {
  source: RecordSource;
  value: string;
  onChange: (id: string, label: string) => void;
  legend: string;
  required?: boolean;
}) {
  const can = useDocCan();
  const [text, setText] = useState('');
  const allowed = can(source.permission);
  const name = useId();
  const q = useQuery({
    queryKey: ['documents', 'record-search', source.key, text],
    enabled: allowed,
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) => api.get<unknown>(recordSearchPath(source, text), { signal }),
  });
  const rows = recordRows(source, q.data, text).filter((r) => typeof r.id === 'string');
  return (
    <fieldset className="space-y-2">
      <legend className="text-body-s font-medium text-fg">
        {legend}
        {required ? (
          <span aria-hidden="true" className="ml-0.5 text-brand">
            *
          </span>
        ) : null}
      </legend>
      {!allowed ? (
        <StatusMessage
          kind="denied"
          title={`You cannot search ${source.noun}s`}
          description={`Open the ${source.noun} and print it from there, or ask for access to ${source.noun}s.`}
        />
      ) : (
        <>
          <SearchInput
            value={text}
            onChange={setText}
            label={`Search ${source.noun}s`}
            placeholder={`Type a ${source.noun} number or name…`}
          />
          {q.error ? (
            <DocError error={q.error} />
          ) : q.data === undefined ? (
            <StatusMessage kind="loading" title={`Loading ${source.noun}s…`} />
          ) : rows.length === 0 ? (
            <StatusMessage
              kind="empty"
              title={`No ${source.noun}s found`}
              description="Try another number or name."
            />
          ) : (
            <ul className="max-h-56 divide-y divide-border-subtle overflow-y-auto rounded-lg border border-border-subtle">
              {rows.map((r) => {
                const id = String(r.id);
                const label = source.label(r);
                return (
                  <li key={id}>
                    <label className="grid cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 px-3 py-2 hover:bg-surface-muted">
                      <input
                        type="radio"
                        name={name}
                        value={id}
                        checked={value === id}
                        onChange={() => onChange(id, label)}
                        className="mt-1"
                      />
                      <span className="min-w-0 text-body-s font-medium">{label}</span>
                      <span className="col-start-2 text-caption text-fg-muted">{source.hint(r) || '—'}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </fieldset>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="text-caption text-fg-muted">{children}</p>;
}
