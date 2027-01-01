import { useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { useLookup } from '@/features/master-data/master-api';
import { masterResource } from '@/features/master-data/registry';
import { RESOURCE_LOOKUP, useAdminWrite } from './admin-api';
import { isProblemDetailsError } from '@/shared/api/problem-details';
import { describeAccessError } from './access-rules';

/**
 * A scoped record shown by its code and name when the user may read that master; otherwise the
 * stored id (the server stays the source of truth, nothing is guessed).
 */
export function ResourceName({ type, id, prefix = false }: { type: string; id: string; prefix?: boolean }) {
  const { principal } = useSession();
  const spec = RESOURCE_LOOKUP[type];
  const def = spec ? masterResource(spec.resource) : undefined;
  const lookup = useLookup(
    spec?.resource,
    spec?.value ?? 'id',
    !!spec && id !== '*' && (!def || hasPermission(principal, def.view)),
  );
  const name = id === '*' ? 'All' : (lookup.data?.options.find((o) => o.value === id)?.label ?? id);
  return <>{prefix ? `${type} ${name}` : name}</>;
}

/**
 * Small hand-built forms for identity access records whose value field depends on the chosen
 * type (a branch, warehouse, customer, vendor or job id). ContractForm lookups are static, so
 * these pick the right list per type and fall back to typing the id.
 */
export function ResourceValueField({
  type,
  value,
  onChange,
  label = 'Record',
  allowAll = false,
}: {
  type: string;
  value: string;
  onChange: (v: string) => void;
  label?: string;
  allowAll?: boolean;
}) {
  const { principal } = useSession();
  const spec = RESOURCE_LOOKUP[type];
  const def = spec ? masterResource(spec.resource) : undefined;
  const lookup = useLookup(
    spec?.resource,
    spec?.value ?? 'id',
    !!spec && (!def || hasPermission(principal, def.view)),
  );
  if (type === 'OwnRecord' || type === 'Global')
    return (
      <TextField
        label={label}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        hint="As agreed in SEC-001."
      />
    );
  if (spec && lookup.data)
    return (
      <PickField
        searchable
        required
        label={label}
        options={[
          ...(allowAll ? [{ value: '*', label: 'All (needs approval authority)' }] : []),
          ...lookup.data.options.filter((o) => !o.inactive).map((o) => ({ value: o.value, label: o.label })),
        ]}
        value={value}
        onChange={onChange}
      />
    );
  return (
    <TextField
      label={label}
      required
      value={value}
      onChange={(e) => onChange(e.target.value)}
      hint={
        type === 'Company'
          ? 'Company id, or * for every company (needs privilege approval authority).'
          : `${type} id${spec ? ' — list unavailable for your account' : ''}.`
      }
    />
  );
}

/** A compact inline form: fields, an error, Save / Cancel. */
export function InlineForm({
  title,
  children,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
  problem,
  accessError = false,
  tone,
}: {
  title: string;
  /** Show identity refusals in plain language (AccessErrorNote). */
  accessError?: boolean;
  tone?: 'danger';
  children: ReactNode;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  problem?: string;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      noValidate
      className="space-y-3 rounded-lg border border-border-subtle p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h3 className="text-body font-semibold">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
      {problem ? (
        <p role="alert" className="text-body-s text-danger">
          {problem}
        </p>
      ) : null}
      {error ? accessError ? <AccessErrorNote error={error} /> : <ErrorNote error={error} /> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} variant={tone === 'danger' ? 'danger' : undefined}>
          {submitLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * POST /privilege-requests (CreatePrivilegeApprovalRequest). Used when the server refuses a
 * high-risk role or permission: someone else with approval authority must decide.
 */
export function RequestApproval({
  targetUserId,
  roleId,
  permissionCode,
  scopeType,
  scopeValue,
  what,
  onDone,
}: {
  targetUserId: string;
  roleId?: string;
  permissionCode?: string;
  scopeType?: string;
  scopeValue?: string;
  what: string;
  onDone: () => void;
}) {
  const write = useAdminWrite();
  const toast = useToast();
  const [notes, setNotes] = useState('');
  return (
    <InlineForm
      title={`Ask for approval: ${what}`}
      submitLabel="Send for approval"
      pending={write.isPending}
      error={write.error}
      onCancel={onDone}
      onSubmit={() =>
        write.mutate(
          {
            method: 'post',
            path: '/api/v1/identity/privilege-requests',
            body: {
              targetUserId,
              roleId: roleId ?? null,
              permissionCode: permissionCode ?? null,
              scopeType: scopeType ?? null,
              scopeValue: scopeValue ?? null,
              requestType: roleId ? 'RoleAssignment' : 'BoundGrant',
              notes: notes.trim() || null,
            },
          },
          {
            onSuccess: (r) => {
              const res = (r ?? {}) as { bootstrapRequired?: boolean };
              toast({
                title: res.bootstrapRequired
                  ? 'Sent for approval, but no independent approver exists yet. The server owner must set one up before it can be decided.'
                  : 'Sent for approval. Nothing changes until another administrator approves it.',
              });
              onDone();
            },
          },
        )
      }
    >
      <div className="sm:col-span-2">
        <TextareaField
          label="Notes for the approver"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          hint="Another administrator with approval authority decides. You cannot approve your own request."
        />
      </div>
    </InlineForm>
  );
}

/**
 * An identity-admin refusal in plain language, with the server's own text underneath. The approval
 * action appears only when the server answered 403 HighRisk*RequiresApproval and the screen can prefill
 * a request (`approvals`); every other refusal is a plain authorization error.
 */
export function AccessErrorNote({
  error,
  approvals = [],
  nested = false,
}: {
  error: unknown;
  approvals?: { label: string; onClick: () => void }[];
  /** Inside a container that is already an alert: no second live region. */
  nested?: boolean;
}) {
  const r = describeAccessError(error);
  const ref = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <div
      role={nested ? undefined : 'alert'}
      className="space-y-2 rounded-lg border border-danger/30 p-3 text-body-s"
    >
      <p className="font-semibold text-danger">{r.message}</p>
      {r.detail ? <p className="text-fg-muted">Server: {r.detail}</p> : null}
      {ref ? <p className="text-caption text-fg-muted">Reference for support: {ref}</p> : null}
      {r.offerApproval && approvals.length ? (
        <div className="flex flex-wrap gap-2">
          {approvals.map((a) => (
            <Button key={a.label} size="sm" variant="secondary" onClick={a.onClick}>
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
