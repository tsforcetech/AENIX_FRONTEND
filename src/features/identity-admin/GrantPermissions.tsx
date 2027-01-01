import { useMemo, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { isProblemDetailsError } from '@/shared/api/problem-details';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { AccessErrorNote, RequestApproval, ResourceValueField } from './AccessForms';
import { describeAccessError } from './access-rules';
import {
  COMPANY_SCOPE,
  SCOPE_TYPES,
  useAdminWrite,
  userPath,
  type BoundGrant,
  type Permission,
  type Role,
} from './admin-api';

/**
 * Grant one or many permissions to a user in one go (handoff v1.6 §4.2–4.3).
 * One permission → POST /users/{id}/bound-grants (201); several → POST /users/{id}/bound-grants/batch.
 * The batch is NOT atomic: on an error the grants before the failing one are kept. The dialog then shows
 * what was granted, which permission stopped it and why, and leaves only the rest selected — it never
 * re-sends the whole batch. Every permission can be picked (isHighRisk is only a badge): the server decides.
 * “Ask for approval” is offered only after a 403 HighRiskGrantRequiresApproval, prefilled with the refused
 * permission and scope (backend 1121f58, ADMIN-SIMPLIFICATION-002).
 */
export function GrantPermissionsDialog({
  userId,
  userName,
  open,
  onClose,
  permissions,
  roles,
  grants,
  onSaved,
}: {
  userId: string;
  userName: string;
  open: boolean;
  onClose: () => void;
  permissions: Permission[];
  roles: Role[];
  grants: BoundGrant[];
  /** Called after a fully successful save (the parent shows the sessions-ended notice). */
  onSaved?: () => void;
}) {
  const { principal } = useSession();
  const self = principal?.userId === userId;
  const write = useAdminWrite();
  const toast = useToast();
  const [scopeType, setScopeType] = useState('Company');
  const [scopeValue, setScopeValue] = useState(COMPANY_SCOPE);
  const [roleId, setRoleId] = useState('');
  const [isAllowed, setIsAllowed] = useState(true);
  const [search, setSearch] = useState('');
  const [module, setModule] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<{
    granted: string[];
    failed?: string;
    error: unknown;
    left: number;
  }>();
  const [approval, setApproval] = useState<string>();

  const modules = useMemo(() => [...new Set(permissions.map((p) => p.module))].sort(), [permissions]);
  const held = useMemo(
    () =>
      new Set(
        grants
          .filter(
            (g) =>
              g.isActive &&
              g.isAllowed === isAllowed &&
              g.scopeType === scopeType &&
              g.scopeValue === scopeValue,
          )
          .map((g) => g.permissionCode),
      ),
    [grants, isAllowed, scopeType, scopeValue],
  );
  const term = search.trim().toLowerCase();
  const shown = permissions
    .filter((p) => !module || p.module === module)
    .filter(
      (p) =>
        !term ||
        p.code.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        p.resource.toLowerCase().includes(term),
    )
    .sort((a, b) => a.code.localeCompare(b.code));
  const pickable = (p: Permission) => !held.has(p.code);
  const groups = shown.reduce<Record<string, Permission[]>>((acc, p) => {
    (acc[p.module] ??= []).push(p);
    return acc;
  }, {});
  const toggle = (code: string, on: boolean) =>
    setSelected((s) => (on ? [...new Set([...s, code])] : s.filter((c) => c !== code)));
  const toggleAll = (list: Permission[], on: boolean) => {
    const codes = list.filter(pickable).map((p) => p.code);
    setSelected((s) => (on ? [...new Set([...s, ...codes])] : s.filter((c) => !codes.includes(c))));
  };
  const scopeOk = !!scopeValue.trim();

  const submit = () => {
    if (!selected.length || !scopeOk || self) return;
    setOutcome(undefined);
    setApproval(undefined);
    const order = [...selected].sort();
    const item = (code: string) => ({
      roleId: roleId || null,
      permissionCode: code,
      scopeType,
      scopeValue: scopeValue.trim(),
      isAllowed,
    });
    const single = order.length === 1;
    write.mutate(
      single
        ? { method: 'post', path: userPath(userId, '/bound-grants'), body: item(order[0]!) }
        : {
            method: 'post',
            path: userPath(userId, '/bound-grants/batch'),
            body: { grants: order.map(item) },
          },
      {
        onSuccess: () => {
          const what = isAllowed ? 'granted' : 'denied';
          toast({ title: single ? `Permission ${what}` : `${order.length} permissions ${what}` });
          setSelected([]);
          onSaved?.();
          onClose();
        },
        onError: (e) => {
          // Batch errors carry createdCount: everything before the failing grant is already saved.
          const n = isProblemDetailsError(e) ? Number(e.problem.extra?.createdCount ?? 0) : 0;
          const granted = single ? [] : order.slice(0, Number.isFinite(n) ? n : 0);
          const failed = order[granted.length];
          setSelected(order.slice(granted.length));
          setOutcome({
            granted,
            failed,
            error: e,
            left: order.length - granted.length - 1,
          });
          write.reset();
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title={`Grant permissions to ${userName}`}
      description="Tick the permissions, choose Allow or Deny and press the button. They apply to the scope below. The server checks what you may give; if a permission needs independent approval you can ask for it then."
    >
      <div className="space-y-4">
        {self ? (
          <p role="alert" className="text-body-s text-danger">
            You can’t change your own access. Another administrator must do it.
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField
            label="Scope"
            required
            options={SCOPE_TYPES.map((t) => ({ value: t, label: t === 'Company' ? 'Whole company' : t }))}
            value={scopeType}
            onChange={(e) => {
              setScopeType(e.target.value);
              setScopeValue(e.target.value === 'Company' ? COMPANY_SCOPE : '');
            }}
          />
          {scopeType === 'Company' ? (
            <TextField label="Company" value="This company (DEFAULT)" readOnly />
          ) : (
            <ResourceValueField type={scopeType} value={scopeValue} onChange={setScopeValue} />
          )}
          <SelectField
            label="Through role (optional)"
            options={[
              { value: '', label: 'Directly to the user' },
              ...roles.map((r) => ({ value: r.id, label: r.name })),
            ]}
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            hint="Applies only while the user has that role."
          />
          <SelectField
            label="Effect"
            options={[
              { value: 'allow', label: 'Allow (give access)' },
              { value: 'deny', label: 'Deny (restrict: block even if a role allows it)' },
            ]}
            value={isAllowed ? 'allow' : 'deny'}
            onChange={(e) => {
              setIsAllowed(e.target.value === 'allow');
              setSelected([]);
            }}
          />
        </div>
        {isAllowed ? null : (
          <p role="note" className="rounded-md border border-warning/40 p-2 text-body-s text-warning">
            You are adding a restriction. A deny blocks these permissions for this person even if a role
            allows them. It is not a removal: to take away access that was granted here, revoke the grant
            instead.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            label="Search permissions"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            hint="Code, area or description — for example “customer” or “invoice.approve”."
          />
          <SelectField
            label="Module"
            options={[{ value: '', label: 'All modules' }, ...modules.map((m) => ({ value: m, label: m }))]}
            value={module}
            onChange={(e) => setModule(e.target.value)}
          />
          <div className="flex items-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => toggleAll(shown, true)}>
              Select all shown
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelected([])}
              disabled={!selected.length}
            >
              Clear
            </Button>
          </div>
        </div>
        <div className="max-h-[45vh] space-y-4 overflow-y-auto rounded-lg border border-border-subtle p-3">
          {Object.keys(groups).length === 0 ? (
            <p className="text-body-s text-fg-muted">No permissions match.</p>
          ) : (
            Object.entries(groups).map(([m, list]) => {
              const free = list.filter(pickable);
              const all = free.length > 0 && free.every((p) => selected.includes(p.code));
              return (
                <fieldset key={m} className="space-y-1">
                  <legend className="flex w-full items-center gap-2 text-body-s font-semibold">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={all}
                        disabled={!free.length}
                        onChange={(e) => toggleAll(list, e.target.checked)}
                        aria-label={`Select every ${m} permission shown`}
                      />
                      {m}
                    </label>
                    <span className="text-caption font-normal text-fg-muted">
                      {list.length} shown · {list.filter((p) => selected.includes(p.code)).length} selected
                    </span>
                  </legend>
                  <ul className="grid gap-1 md:grid-cols-2">
                    {list.map((p) => {
                      const has = held.has(p.code);
                      return (
                        <li
                          key={p.code}
                          className="flex items-start gap-2 rounded-md px-2 py-1 hover:bg-surface-muted"
                        >
                          <input
                            id={`perm-${p.code}`}
                            type="checkbox"
                            className="mt-1 size-4"
                            checked={selected.includes(p.code)}
                            disabled={has}
                            onChange={(e) => toggle(p.code, e.target.checked)}
                          />
                          <label htmlFor={`perm-${p.code}`} className="min-w-0 flex-1 text-body-s">
                            <code className="text-caption">{p.code}</code>
                            <span className="block text-caption text-fg-muted">{p.description}</span>
                          </label>
                          {p.isHighRisk ? <Badge tone="warning">High risk</Badge> : null}
                          {has ? <Badge tone="success">Already granted</Badge> : null}
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              );
            })
          )}
        </div>
        {approval ? (
          <RequestApproval
            targetUserId={userId}
            permissionCode={approval}
            scopeType={scopeType}
            scopeValue={scopeValue}
            what={`${approval} on ${scopeType === 'Company' ? 'the whole company' : `${scopeType} ${scopeValue}`}`}
            onDone={() => setApproval(undefined)}
          />
        ) : null}
        {outcome ? (
          <div role="alert" className="space-y-2 text-body-s">
            <p className="font-semibold">
              {outcome.granted.length
                ? `${outcome.granted.length} granted, then it stopped.`
                : 'Nothing was granted.'}
            </p>
            {outcome.failed ? (
              <p>
                Stopped at <code className="text-caption">{outcome.failed}</code>:
              </p>
            ) : null}
            <AccessErrorNote
              nested
              error={outcome.error}
              approvals={
                outcome.failed && isAllowed
                  ? [
                      {
                        label: `Ask for approval: ${outcome.failed}`,
                        onClick: () => setApproval(outcome.failed),
                      },
                    ]
                  : []
              }
            />
            {outcome.left > 0 ? (
              <p className="text-fg-muted">
                {outcome.left} more were not sent and are still selected. Untick the one that failed
                {describeAccessError(outcome.error).offerApproval ? ' (or ask for approval)' : ''} and press
                the button again.
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-4">
          <span className="mr-auto text-body-s text-fg-muted" aria-live="polite">
            {selected.length} selected
          </span>
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            busy={write.isPending}
            disabled={!selected.length || !scopeOk || self}
            onClick={submit}
          >
            {isAllowed ? 'Grant' : 'Deny'}{' '}
            {selected.length > 1 ? `${selected.length} permissions` : 'permission'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
