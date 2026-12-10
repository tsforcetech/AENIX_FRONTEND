import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { api } from '@/shared/api/http';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/Field';
import { Logo } from '@/shared/ui/Logo';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { PORTAL } from './portal-api';

/** AcceptInvitationResponse (PortalDtosAndInterfaces.cs). */
interface AcceptResult {
  userId: string;
  membershipId: string;
  partyType: string;
  partyId: string;
  message: string;
}

/**
 * Public invitation acceptance — POST /api/v1/portal/invitations/accept (AllowAnonymous).
 * The token arrives in the invitation link (`?token=`) or is pasted. It is read once and removed
 * from the address bar, never stored, and never sent anywhere except the accept call.
 */
function takeTokenFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  const t = url.searchParams.get('token') ?? '';
  if (t) {
    url.searchParams.delete('token');
    window.history.replaceState(window.history.state, '', url.pathname + (url.search || '') + url.hash);
  }
  return t.slice(0, 512);
}

export function AcceptInvitationPage() {
  const [token, setToken] = useState(takeTokenFromUrl);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [existing, setExisting] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [done, setDone] = useState<AcceptResult>();

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!token.trim()) e.token = 'Paste the invitation code from your email';
    if (mode === 'new') {
      if (!first.trim()) e.first = 'Enter your first name';
      if (!last.trim()) e.last = 'Enter your last name';
      if (pwd.length < 8) e.pwd = 'Use at least 8 characters';
      else if (pwd !== pwd2) e.pwd2 = 'The passwords do not match';
    } else if (!existing) e.existing = 'Enter your current password';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.post<AcceptResult>(
        `${PORTAL}/invitations/accept`,
        mode === 'new'
          ? {
              token: token.trim(),
              newPassword: pwd,
              firstName: first.trim(),
              lastName: last.trim(),
              existingPassword: null,
            }
          : {
              token: token.trim(),
              newPassword: null,
              firstName: null,
              lastName: null,
              existingPassword: existing,
            },
        { suppressSessionExpiry: true },
      );
      setDone(r);
      setPwd('');
      setPwd2('');
      setExisting('');
      setToken('');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const problem =
    error &&
    isProblemDetailsError(error) &&
    (error.status === 403 || error.status === 409 || error.status === 404)
      ? 'This invitation cannot be accepted. It may have expired, been cancelled or already used. Ask the person who invited you to send a new one.'
      : error
        ? userMessageFor(error)
        : undefined;

  return (
    <main id="main-content" className="flex min-h-dvh flex-col items-center bg-canvas px-4 py-10">
      <Logo height={40} />
      <div className="mt-8 w-full max-w-md rounded-xl border border-border-subtle bg-surface p-6 shadow-card">
        <h1 className="text-title-m font-semibold">Accept your portal invitation</h1>
        {PROTOTYPE_MODE ? (
          <div className="mt-4">
            <StatusMessage
              kind="empty"
              title="Not available in the prototype"
              description="Invitations are accepted on the real server only."
            />
          </div>
        ) : done ? (
          <div className="mt-4 space-y-4">
            <StatusMessage
              kind="empty"
              title="You are all set"
              description="Your portal access is ready. Sign in with your email and password."
            />
            <Link to="/login" className="inline-flex font-medium text-brand underline">
              Go to sign in
            </Link>
          </div>
        ) : (
          <form
            noValidate
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void submit();
            }}
          >
            <p className="text-body-s text-fg-muted">
              Set up your access to the customer or vendor portal. Your invitation code is in the email we
              sent you.
            </p>
            <TextField
              label="Invitation code"
              required
              autoComplete="off"
              value={token}
              error={errs.token}
              onChange={(e) => setToken(e.target.value)}
            />
            <fieldset className="space-y-2">
              <legend className="text-body-s font-medium">Do you already have an account with us?</legend>
              <label className="flex items-center gap-2 text-body-s">
                <input type="radio" name="mode" checked={mode === 'new'} onChange={() => setMode('new')} />
                No, create my account
              </label>
              <label className="flex items-center gap-2 text-body-s">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'existing'}
                  onChange={() => setMode('existing')}
                />
                Yes, I already sign in to the portal
              </label>
            </fieldset>
            {mode === 'new' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="First name"
                  required
                  autoComplete="given-name"
                  value={first}
                  error={errs.first}
                  onChange={(e) => setFirst(e.target.value)}
                />
                <TextField
                  label="Last name"
                  required
                  autoComplete="family-name"
                  value={last}
                  error={errs.last}
                  onChange={(e) => setLast(e.target.value)}
                />
                <TextField
                  label="Password"
                  required
                  type="password"
                  autoComplete="new-password"
                  value={pwd}
                  error={errs.pwd}
                  hint="At least 8 characters. The server may ask for more."
                  onChange={(e) => setPwd(e.target.value)}
                />
                <TextField
                  label="Repeat password"
                  required
                  type="password"
                  autoComplete="new-password"
                  value={pwd2}
                  error={errs.pwd2}
                  onChange={(e) => setPwd2(e.target.value)}
                />
              </div>
            ) : (
              <TextField
                label="Your current password"
                required
                type="password"
                autoComplete="current-password"
                value={existing}
                error={errs.existing}
                onChange={(e) => setExisting(e.target.value)}
              />
            )}
            {problem ? <StatusMessage kind="error" title={problem} /> : null}
            <Button type="submit" busy={busy} className="w-full">
              Accept invitation
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
