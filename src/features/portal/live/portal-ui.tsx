import { useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useSession } from '@/shared/auth/session';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { FieldShell, inputClasses, SelectField, TextareaField } from '@/shared/ui/Field';
import { PageHeader, type Crumb } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField, type Option } from '@/features/master-data/master-ui';
import {
  PORTAL,
  isForbidden,
  qs,
  usePortalCan,
  usePortalGet,
  usePortalMe,
  usePortalWrite,
  useSwitchParty,
  type Paged,
  type PortalMembership,
} from './portal-api';
import { num, UPLOAD_ACCEPT, uploadProblem } from './portal-logic';
import { PrintExportActions } from '@/features/documents/PrintButton';

export type PortalKind = 'customer' | 'vendor';
export const BASE: Record<PortalKind, string> = { customer: '/portal', vendor: '/vendor-portal' };
const PARTY: Record<PortalKind, string> = { customer: 'Customer', vendor: 'Vendor' };

/** "Access denied" with no data behind it (403 or a missing permission). */
export function PortalDeniedNote({ what }: { what?: string }) {
  return (
    <StatusMessage
      kind="denied"
      title="You do not have access to this"
      description={
        what
          ? `Your portal account cannot see ${what}. Ask your account manager if you need it.`
          : 'Ask your account manager if you need it.'
      }
    />
  );
}

/** Server error or 403 — a 403 never shows anything from an earlier answer. */
export function PortalError({ error, what }: { error: unknown; what?: string }) {
  return isForbidden(error) ? <PortalDeniedNote what={what} /> : <ErrorNote error={error} />;
}

/** Acting-for line, with a switch when the user holds several memberships of this portal's kind. */
function PartyBar({
  kind,
  memberships,
  active,
}: {
  kind: PortalKind;
  memberships: PortalMembership[];
  active: PortalMembership | null;
}) {
  const switchParty = useSwitchParty();
  const mine = memberships.filter((m) => m.partyType === PARTY[kind]);
  if (!active) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface px-4 py-2 text-body-s">
      <span className="text-fg-muted">Acting for</span>
      {mine.length > 1 ? (
        <label className="flex items-center gap-2">
          <span className="sr-only">Switch company</span>
          <select
            className={`${inputClasses} h-9 w-auto`}
            value={`${active.partyType}:${active.partyId}`}
            onChange={(e) => {
              const m = mine.find((x) => `${x.partyType}:${x.partyId}` === e.target.value);
              if (m) switchParty(m.isPrimary ? null : m);
            }}
          >
            {mine.map((m) => (
              <option key={m.id} value={`${m.partyType}:${m.partyId}`}>
                {m.partyName || m.partyCode}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <span className="font-semibold">{active.partyName || active.partyCode}</span>
      )}
    </div>
  );
}

/**
 * Frame of every live portal page: the signed-in user must be a portal user of this kind with an
 * active membership of this kind; `perm` is checked against the active membership (deny by default).
 */
export function PortalPage({
  kind,
  title,
  description,
  perm,
  what,
  actions,
  crumbs,
  children,
  printable,
}: {
  kind: PortalKind;
  title: string;
  /** Adds same-page Print and Export (portal users cannot call the document renderer). */
  printable?: boolean;
  description?: ReactNode;
  perm?: string;
  what?: string;
  actions?: ReactNode;
  crumbs?: Crumb[];
  children: ReactNode;
}) {
  const { principal } = useSession();
  const me = usePortalMe();
  const can = usePortalCan();
  const header = (
    <PageHeader
      title={title}
      description={description}
      crumbs={crumbs}
      actions={
        printable ? (
          <>
            <PrintExportActions sourceLabel={title} />
            {actions}
          </>
        ) : (
          actions
        )
      }
    />
  );
  if (principal?.actorType !== kind)
    return (
      <div>
        <PageHeader title={title} />
        <PortalDeniedNote what="this portal" />
      </div>
    );
  if (me.error)
    return (
      <div>
        <PageHeader title={title} />
        <PortalError error={me.error} what={what} />
      </div>
    );
  if (!me.data) return <StatusMessage kind="loading" title="Loading your account…" />;
  const active = me.data.activeMembership;
  if (!active || active.partyType !== PARTY[kind])
    return (
      <div>
        <PageHeader title={title} />
        <PortalDeniedNote what="this portal" />
      </div>
    );
  return (
    <div>
      <PartyBar kind={kind} memberships={me.data.memberships} active={active} />
      {perm && !can(perm) ? (
        <div>
          <PageHeader title={title} crumbs={crumbs} />
          <PortalDeniedNote what={what} />
        </div>
      ) : (
        <>
          {header}
          {children}
        </>
      )}
    </div>
  );
}

/**
 * A server-paged portal list: search (when the endpoint has it), table, pagination, empty state.
 * Errors and 403 replace the table entirely.
 */
export function PagedTable<T>({
  path,
  params = {},
  caption,
  columns,
  rowKey,
  searchable,
  searchLabel,
  emptyTitle,
  emptyDescription,
  what,
  pageSize = 25,
  toolbar,
  onRowClick,
}: {
  path: string;
  params?: Record<string, string | number | boolean | undefined>;
  caption: string;
  columns: Column<T>[];
  rowKey: (r: T) => string;
  searchable?: boolean;
  searchLabel?: string;
  emptyTitle: string;
  emptyDescription?: ReactNode;
  what?: string;
  pageSize?: number;
  toolbar?: ReactNode;
  onRowClick?: (r: T) => void;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = usePortalGet<Paged<T>>(
    `${path}${qs({ ...params, search: search || undefined, page, pageSize })}`,
  );
  return (
    <Card>
      {searchable || toolbar ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
          {searchable ? (
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              label={searchLabel ?? `Search ${caption.toLowerCase()}`}
              placeholder={searchLabel ?? 'Search…'}
              className="w-full max-w-sm"
            />
          ) : null}
          {toolbar}
        </div>
      ) : null}
      {q.error ? (
        <div className="p-5">
          <PortalError error={q.error} what={what} />
        </div>
      ) : (
        <DataTable
          caption={caption}
          exportName={caption}
          rows={q.data?.items}
          loading={q.isPending}
          rowKey={rowKey}
          columns={columns}
          onRowClick={onRowClick}
          emptyTitle={search ? 'Nothing matches your search' : emptyTitle}
          emptyDescription={search ? 'Try a different word or clear the search.' : emptyDescription}
          footer={
            q.data && num(q.data.totalCount) > pageSize ? (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={num(q.data.totalCount)}
                onPageChange={setPage}
              />
            ) : null
          }
        />
      )}
    </Card>
  );
}

/** A link in a table cell (rows are also clickable). */
export function CellLink({
  to,
  params,
  children,
}: {
  to: string;
  params?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      params={params}
      className="font-mono text-[13px] font-medium text-brand hover:underline"
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </Link>
  );
}

/** File chooser with the server's upload rules checked before sending. */
export function FileField({
  label,
  file,
  onChange,
  error,
  required,
  hint,
}: {
  label: string;
  file: File | null;
  onChange: (f: File | null) => void;
  error?: string;
  required?: boolean;
  hint?: ReactNode;
}) {
  const problem = file ? uploadProblem(file) : undefined;
  return (
    <FieldShell
      label={label}
      error={error ?? problem}
      required={required}
      hint={hint ?? 'PDF, PNG, JPG, CSV, XLSX or TXT, up to 10 MB.'}
    >
      {({ id, describedBy }) => (
        <input
          id={id}
          type="file"
          accept={UPLOAD_ACCEPT}
          aria-describedby={describedBy}
          aria-invalid={!!(error ?? problem) || undefined}
          className="block w-full text-body-s file:mr-3 file:rounded-md file:border-0 file:bg-surface-muted file:px-3 file:py-2 file:text-body-s file:font-medium"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
      )}
    </FieldShell>
  );
}

/**
 * Pick one of the party's own records (job, invoice, purchase order…) from the portal list
 * endpoints — the id comes from the server, never typed. `types` maps record type → list source.
 */
export interface RecordSource {
  value: string;
  label: string;
  path?: string;
  perm?: string;
  option?: (row: Record<string, unknown>) => Option;
}

export function RecordPicker({
  sources,
  type,
  onType,
  id,
  onId,
  errors,
  typeLabel = 'What is it about?',
  recordLabel = 'Record',
}: {
  sources: RecordSource[];
  type: string;
  onType: (v: string) => void;
  id: string;
  onId: (v: string) => void;
  errors?: { type?: string; id?: string };
  typeLabel?: string;
  recordLabel?: string;
}) {
  const can = usePortalCan();
  const usable = sources.filter((s) => s.path && (!s.perm || can(s.perm)));
  const src = usable.find((s) => s.value === type);
  const q = usePortalGet<Paged<Record<string, unknown>>>(
    `${src?.path ?? ''}${qs({ page: 1, pageSize: 100 })}`,
    !!src,
  );
  const options = src && q.data ? q.data.items.map((r) => src.option!(r)) : [];
  return (
    <>
      <SelectField
        label={typeLabel}
        required
        error={errors?.type}
        placeholder="Choose…"
        options={usable.map((s) => ({ value: s.value, label: s.label }))}
        value={type}
        onChange={(e) => {
          onType(e.target.value);
          onId('');
        }}
      />
      {src ? (
        <PickField
          label={recordLabel}
          required
          searchable
          error={errors?.id ?? (q.error ? 'Your records could not be loaded.' : undefined)}
          placeholder={q.isPending ? 'Loading…' : 'Type to search…'}
          hint={q.data && !q.data.items.length ? 'You have no records of this kind yet.' : undefined}
          options={options}
          value={id}
          onChange={onId}
        />
      ) : null}
    </>
  );
}

/** Confirmation for one action with an optional / required note; posts `body(note)` to `path`. */
export interface ConfirmSpec {
  title: string;
  description: ReactNode;
  confirm: string;
  path: string;
  body: (note: string) => unknown;
  done: string;
  danger?: boolean;
  note?: 'optional' | 'required';
  noteLabel?: string;
  onDone?: () => void;
}

export function ConfirmDialog({
  spec,
  onClose,
  write,
}: {
  spec?: ConfirmSpec;
  onClose: () => void;
  write: ReturnType<typeof usePortalWrite>;
}) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const close = () => {
    write.reset();
    setNote('');
    setTried(false);
    onClose();
  };
  const missing = spec?.note === 'required' && !note.trim();
  return (
    <Dialog open={!!spec} onClose={close} title={spec?.title ?? ''} description={spec?.description}>
      {spec ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (missing || write.isPending) return;
            write.mutate(
              { method: 'post', path: spec.path, body: spec.body(note.trim()) },
              {
                onSuccess: () => {
                  toast({ title: spec.done });
                  close();
                  spec.onDone?.();
                },
              },
            );
          }}
        >
          {spec.note ? (
            <TextareaField
              label={spec.noteLabel ?? (spec.note === 'required' ? 'Reason' : 'Note (optional)')}
              required={spec.note === 'required'}
              error={tried && missing ? 'Enter a reason' : undefined}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          ) : null}
          {write.error ? <PortalError error={write.error} /> : null}
          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <Button type="button" variant="secondary" onClick={close}>
              Go back
            </Button>
            <Button type="submit" variant={spec.danger ? 'danger' : 'primary'} busy={write.isPending}>
              {spec.confirm}
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

/** Dialog form with error + Cancel/submit (hand-built portal forms). */
export function FormDialog({
  open,
  title,
  description,
  onClose,
  error,
  busy,
  submit,
  onSubmit,
  children,
  size = 'lg',
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  onClose: () => void;
  error: unknown;
  busy: boolean;
  submit: string;
  onSubmit: () => void;
  children: ReactNode;
  size?: 'md' | 'lg' | 'xl';
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} size={size}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        {children}
        {error ? <PortalError error={error} /> : null}
        <p className="text-caption text-fg-muted">
          Fields marked <span className="text-brand">*</span> are required.
        </p>
        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            {submit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export const portalPath = (p: string) => `${PORTAL}${p}`;
export const formGrid = 'grid gap-4 sm:grid-cols-2';
export const orNull = (v: string) => (v.trim() ? v.trim() : null);
