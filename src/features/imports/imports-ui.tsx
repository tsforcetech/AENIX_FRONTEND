import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, Check, CircleDot } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/Field';
import {
  checkLabel,
  choiceProblems,
  fieldLabel,
  importsApi,
  importsKey,
  statusLabel,
  transformLabel,
  type ColumnChoice,
} from './imports-api';

export function useCan() {
  const { principal } = useSession();
  return (code: string) => hasPermission(principal, code);
}

export function useCapabilities() {
  return useQuery({
    queryKey: [...importsKey, 'capabilities'],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => importsApi.capabilities(signal),
  });
}

const CHECK_TONE: Record<string, Tone> = {
  Staged: 'neutral',
  Validated: 'success',
  ValidationFailed: 'danger',
  ResolutionRequired: 'warning',
  RevalidationRequired: 'warning',
};
const STATUS_TONE: Record<string, Tone> = {
  Pending: 'info',
  Confirmed: 'success',
  PartiallyConfirmed: 'warning',
  Cancelled: 'neutral',
};
export const CheckBadge = ({ s }: { s: string }) => (
  <Badge tone={CHECK_TONE[s] ?? 'neutral'}>{checkLabel(s)}</Badge>
);
export const ImportStatusBadge = ({ s }: { s: string }) => (
  <Badge tone={STATUS_TONE[s] ?? 'neutral'}>{statusLabel(s)}</Badge>
);

/** Wizard progress: 1 what & file → 2 columns → 3 check & confirm. */
export function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const steps = ['Choose and upload', 'Match columns', 'Check and confirm'];
  return (
    <ol aria-label="Import steps" className="mb-6 flex flex-wrap gap-2">
      {steps.map((s, i) => {
        const n = i + 1;
        const state = n < step ? 'done' : n === step ? 'current' : 'todo';
        return (
          <li
            key={s}
            aria-current={state === 'current' ? 'step' : undefined}
            className={clsx(
              'flex items-center gap-2 rounded-full px-3 py-1.5 text-body-s font-medium ring-1 ring-inset',
              state === 'current' && 'bg-brand-subtle text-fg ring-brand/40',
              state === 'done' && 'bg-success-subtle text-fg ring-success/30',
              state === 'todo' && 'text-fg-muted ring-border-subtle',
            )}
          >
            {state === 'done' ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <CircleDot aria-hidden="true" className="size-4" />
            )}
            <span>
              <span className="sr-only">Step {n}: </span>
              {s}
              {state === 'done' ? <span className="sr-only"> (done)</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Visual column matcher: one row per spreadsheet column with its sample values and an
 * "Import as" choice. Required fields are listed with a tick or a warning. Nobody types JSON.
 */
export function ColumnMapper({
  headers,
  samples,
  targets,
  required,
  choice,
  onChoice,
  transforms,
  onTransforms,
  transformOptions,
  onAddHeader,
  readOnly,
}: {
  headers: string[];
  samples: Record<string, string>[];
  targets: string[];
  required: string[];
  choice: ColumnChoice;
  onChoice: (c: ColumnChoice) => void;
  /** Clean-up per column (mapping profiles only). */
  transforms?: Record<string, string>;
  onTransforms?: (t: Record<string, string>) => void;
  transformOptions?: string[];
  /** Lets a profile be built without a sample file. */
  onAddHeader?: (h: string) => void;
  readOnly?: boolean;
}) {
  const { missing, duplicates } = choiceProblems(choice, required);
  const [newHeader, setNewHeader] = useState('');
  const used = (t: string, except: string) =>
    Object.entries(choice).some(([h, x]) => x === t && h !== except);
  return (
    <div className="space-y-4">
      <section
        aria-label="Fields that must be matched"
        className="rounded-lg border border-border-subtle p-4"
      >
        <h3 className="text-body-s font-semibold">Fields every row needs</h3>
        <ul className="mt-2 flex flex-wrap gap-2">
          {required.map((r) => {
            const from = Object.entries(choice).find(([, t]) => t === r)?.[0];
            return (
              <li key={r}>
                <Badge tone={from ? 'success' : 'warning'}>
                  {fieldLabel(r)}
                  {from ? ` ← ${from}` : ' — not matched'}
                </Badge>
              </li>
            );
          })}
        </ul>
        {missing.length ? (
          <p className="mt-2 flex items-center gap-1.5 text-caption text-fg-secondary" role="status">
            <AlertTriangle aria-hidden="true" className="size-4" />
            Match a column to {missing.map(fieldLabel).join(', ')} before you continue.
          </p>
        ) : null}
        {duplicates.length ? (
          <p className="mt-2 text-caption text-danger" role="alert">
            {duplicates.map(fieldLabel).join(', ')} is chosen for more than one column. Pick it once.
          </p>
        ) : null}
      </section>
      <div className="overflow-x-auto rounded-lg border border-border-subtle">
        <table className="w-full text-body-s">
          <caption className="sr-only">Match spreadsheet columns to import fields</caption>
          <thead className="bg-surface-muted text-left text-caption text-fg-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Column in your file
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Sample values
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Import as
              </th>
              {transforms && onTransforms ? (
                <th scope="col" className="px-3 py-2 font-medium">
                  Clean-up
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {headers.map((h) => {
              const t = choice[h] ?? '';
              const vals = samples
                .map((r) => r[h])
                .filter((v) => v != null && v !== '')
                .slice(0, 3);
              return (
                <tr key={h} className="border-t border-border-subtle align-top">
                  <th scope="row" className="px-3 py-2 text-left font-medium">
                    {h}
                  </th>
                  <td className="px-3 py-2 text-fg-muted">{vals.length ? vals.join(' · ') : '—'}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Import ${h} as`}
                      disabled={readOnly}
                      value={t}
                      onChange={(e) => onChoice({ ...choice, [h]: e.target.value })}
                      className="h-9 w-full min-w-44 rounded-md border border-border bg-surface px-2 text-body-s"
                    >
                      <option value="">Don’t import</option>
                      {targets.map((x) => (
                        <option key={x} value={x} disabled={used(x, h)}>
                          {fieldLabel(x)}
                          {required.includes(x) ? ' (required)' : ''}
                          {used(x, h) ? ' — already used' : ''}
                        </option>
                      ))}
                    </select>
                  </td>
                  {transforms && onTransforms ? (
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Clean-up for ${h}`}
                        disabled={readOnly || !t}
                        value={transforms[h] ?? ''}
                        onChange={(e) => onTransforms({ ...transforms, [h]: e.target.value })}
                        className="h-9 w-full min-w-40 rounded-md border border-border bg-surface px-2 text-body-s"
                      >
                        <option value="">None</option>
                        {(transformOptions ?? []).map((x) => (
                          <option key={x} value={x}>
                            {transformLabel(x)}
                          </option>
                        ))}
                      </select>
                    </td>
                  ) : null}
                </tr>
              );
            })}
            {headers.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-fg-muted">
                  No columns yet. Read them from a sample file or add a column name below.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {onAddHeader && !readOnly ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = newHeader.trim();
            if (v && !headers.includes(v)) onAddHeader(v);
            setNewHeader('');
          }}
        >
          <TextField
            label="Add a column by its heading"
            value={newHeader}
            onChange={(e) => setNewHeader(e.target.value)}
            hint="Exactly as it appears in the header row of the file."
          />
          <Button type="submit" variant="secondary" disabled={!newHeader.trim()}>
            Add column
          </Button>
        </form>
      ) : null}
    </div>
  );
}

export function Section({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5 shadow-card" aria-label={title}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
