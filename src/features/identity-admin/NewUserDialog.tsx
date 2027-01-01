import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { AccessErrorNote } from './AccessForms';
import { buildRoleNames, describeAccessError } from './access-rules';
import { ID, USER_CATEGORIES, categoryLabel, useAdminWrite, useIdGet, type Role } from './admin-api';

type Row = Record<string, unknown>;

/** DEC-019: invitation email delivery is not accepted yet, so the screens never say an email was sent. */
export const INVITE_NOTICE =
  'An invitation is created. Email delivery isn’t confirmed yet — give the person their sign-in details another way if they don’t receive it.';
export const INVITE_DONE =
  'Invitation created. Email delivery isn’t confirmed yet — give the person their sign-in details another way if they don’t receive it.';
const FIELDS = [
  ['userName', 'User name'],
  ['email', 'Email'],
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
] as const;

/**
 * POST /identity/users (CreateUserRequest) or POST /identity/users/invite (InviteUserRequest), with the
 * initial `roles` list (backend 1121f58, ADMIN-SIMPLIFICATION-002 §A.2). Roles are offered for staff only;
 * none ticked sends `roles: null`. The server decides whether the actor may give them (delegation authority,
 * system-wide roles); a refusal is explained and nothing is created.
 */
export function NewUserDialog({
  mode,
  open,
  onClose,
  onCreated,
}: {
  mode: 'create' | 'invite';
  open: boolean;
  onClose: () => void;
  onCreated: (id: string | undefined) => void;
}) {
  const { principal } = useSession();
  const write = useAdminWrite();
  const toast = useToast();
  const canPickRoles =
    hasPermission(principal, 'identity.roles.view') && hasPermission(principal, 'identity.roles.manage');
  const roles = useIdGet<Role[]>(`${ID}/roles`, open && canPickRoles);
  const [v, setV] = useState<Record<string, string>>({ userCategory: 'Internal' });
  const [picked, setPicked] = useState<string[]>([]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const staff = v.userCategory === 'Internal';
  const set = (k: string, val: string) => setV((s) => ({ ...s, [k]: val }));

  const submit = () => {
    const e: Record<string, string> = {};
    for (const [k, label] of FIELDS) if (!v[k]?.trim()) e[k] = `Enter ${label.toLowerCase()}`;
    if (mode === 'create' && !v.password) e.password = 'Enter password';
    if (!e.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email!.trim())) e.email = 'Enter a valid email';
    setErrs(e);
    if (Object.keys(e).length) return;
    const initial = staff ? buildRoleNames(picked) : [];
    const body: Row = {
      userName: v.userName!.trim(),
      email: v.email!.trim(),
      ...(mode === 'create' ? { password: v.password } : {}),
      firstName: v.firstName!.trim(),
      lastName: v.lastName!.trim(),
      userCategory: v.userCategory,
      roles: initial.length ? initial : null,
    };
    write.mutate(
      { method: 'post', path: mode === 'create' ? `${ID}/users` : `${ID}/users/invite`, body },
      {
        onSuccess: (r) => {
          const res = (r ?? {}) as { id?: unknown; userId?: unknown };
          // DEC-019: email delivery is not accepted yet — never claim an email was sent; no token is shown.
          toast({ title: mode === 'create' ? 'User created' : INVITE_DONE });
          onClose();
          const id = mode === 'create' ? res.id : res.userId;
          onCreated(typeof id === 'string' ? id : undefined);
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        write.reset();
        onClose();
      }}
      size="lg"
      title={mode === 'create' ? 'Create user with a password' : 'Invite user'}
      description={
        mode === 'create'
          ? 'You set the first password and give it to the person yourself. You can give staff their roles now or later on the user page.'
          : `${INVITE_NOTICE} You can give staff their roles now or later on the user page.`
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map(([k, label]) => (
            <TextField
              key={k}
              label={label}
              required
              type={k === 'email' ? 'email' : 'text'}
              value={v[k] ?? ''}
              error={errs[k]}
              onChange={(e) => set(k, e.target.value)}
            />
          ))}
          {mode === 'create' ? (
            <TextField
              label="Password"
              required
              type="password"
              autoComplete="new-password"
              value={v.password ?? ''}
              error={errs.password}
              onChange={(e) => set('password', e.target.value)}
            />
          ) : null}
          <SelectField
            label="User category"
            required
            options={USER_CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))}
            value={v.userCategory ?? 'Internal'}
            onChange={(e) => set('userCategory', e.target.value)}
          />
        </div>
        {canPickRoles && staff ? (
          <fieldset className="space-y-2">
            <legend className="text-body-s font-semibold">Roles (optional)</legend>
            {roles.data ? (
              <ul className="grid gap-1 sm:grid-cols-2">
                {roles.data.map((r) => (
                  <li key={r.id}>
                    <label className="flex items-start gap-2 text-body-s">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4"
                        checked={picked.includes(r.name)}
                        onChange={(e) =>
                          setPicked((p) =>
                            e.target.checked ? [...p, r.name] : p.filter((x) => x !== r.name),
                          )
                        }
                      />
                      <span>
                        {r.name}
                        {r.description ? (
                          <span className="block text-caption text-fg-muted">{r.description}</span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-s text-fg-muted">
                {roles.error ? 'The role list could not be loaded.' : 'Loading roles…'}
              </p>
            )}
          </fieldset>
        ) : null}
        {write.error ? <AccessErrorNote error={write.error} /> : null}
        {write.error && describeAccessError(write.error).offerApproval ? (
          <p className="text-body-s text-fg-muted">
            Nothing was created. Untick the refused role, create the user, then use “Ask for approval” on
            their Roles tab.
          </p>
        ) : null}
        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              write.reset();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button type="submit" busy={write.isPending}>
            {mode === 'create' ? 'Create user' : 'Send invitation'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
