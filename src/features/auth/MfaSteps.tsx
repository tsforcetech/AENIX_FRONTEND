import { useMutation } from '@tanstack/react-query';
import { Copy, KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { userMessageFor, isProblemDetailsError } from '@/shared/api/problem-details';
import { identityApi, type MfaSetupResponse } from '@/shared/auth/identity-api';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';

/**
 * MFA steps of sign-in (IdentityEndpoints: POST /mfa/challenge, /mfa/setup, /mfa/verify).
 * Secrets and recovery codes are held in component memory only and never stored or logged.
 */
const CODE = /^\d{6}$/;

function mfaError(e: unknown): string {
  // /mfa/verify may return a diagnostic body; never show server detail for MFA failures.
  if (isProblemDetailsError(e) && (e.status === 400 || e.status === 401))
    return 'That code is not valid. Check that your device clock is correct and try again.';
  return userMessageFor(e);
}

export function MfaChallengeStep({
  onDone,
  onCancel,
}: {
  onDone: () => Promise<void>;
  onCancel: () => void;
}) {
  const [useRecovery, setUseRecovery] = useState(false);
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const challenge = useMutation({
    mutationFn: () =>
      identityApi.challenge(useRecovery ? { recoveryCode: value.trim() } : { code: value.trim() }),
    onSuccess: onDone,
  });
  return (
    <form
      noValidate
      className="mt-8 space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (challenge.isPending) return;
        if (useRecovery ? !value.trim() : !CODE.test(value.trim())) {
          setFieldError(
            useRecovery ? 'Enter a recovery code' : 'Enter the 6-digit code from your authenticator app',
          );
          return;
        }
        setFieldError(undefined);
        challenge.mutate();
      }}
    >
      <p className="flex items-start gap-2 text-body-s text-fg-secondary">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
        {useRecovery
          ? 'Enter one of the recovery codes you saved when you set up two-factor authentication.'
          : 'Enter the 6-digit code from your authenticator app.'}
      </p>
      <TextField
        label={useRecovery ? 'Recovery code' : 'Authentication code'}
        autoComplete="one-time-code"
        inputMode={useRecovery ? 'text' : 'numeric'}
        value={value}
        error={fieldError}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button type="submit" busy={challenge.isPending} className="h-11 w-full">
        Verify
      </Button>
      {challenge.error ? <StatusMessage kind="error" title={mfaError(challenge.error)} /> : null}
      <div className="flex justify-between text-body-s">
        <button
          type="button"
          className="font-medium text-brand hover:underline"
          onClick={() => {
            setUseRecovery((r) => !r);
            setValue('');
            setFieldError(undefined);
          }}
        >
          {useRecovery ? 'Use authenticator code' : 'Use a recovery code'}
        </button>
        <button type="button" className="text-fg-muted hover:text-fg" onClick={onCancel}>
          Back to sign in
        </button>
      </div>
    </form>
  );
}

export function MfaEnrollStep({ onDone, onCancel }: { onDone: () => Promise<void>; onCancel: () => void }) {
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const savedId = useId();
  const setup = useMutation({ mutationFn: identityApi.setup });
  const verify = useMutation({
    mutationFn: () => identityApi.verify(code.trim()),
    onSuccess: (r) => setRecoveryCodes(r.recoveryCodes ?? []),
  });
  // Request the authenticator key once when the step opens.
  const started = useRef(false);
  const start = setup.mutate;
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start();
  }, [start]);

  if (recoveryCodes) {
    return (
      <div className="mt-8 space-y-5">
        <StatusMessage
          kind="empty"
          title="Two-factor authentication is on"
          description="Save these recovery codes somewhere safe. Each code works once if you lose your device. They will not be shown again."
        />
        <ol
          className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-4 font-mono text-[14px]"
          aria-label="Recovery codes"
        >
          {recoveryCodes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <Button
          variant="secondary"
          icon={<Copy aria-hidden="true" />}
          onClick={() => {
            navigator.clipboard
              .writeText(recoveryCodes.join('\n'))
              .then(() => setCopied(true))
              .catch(() => setCopied(false));
          }}
        >
          {copied ? 'Copied' : 'Copy codes'}
        </Button>
        <label htmlFor={savedId} className="flex items-center gap-2 text-body-s">
          <input
            id={savedId}
            type="checkbox"
            checked={saved}
            onChange={(e) => setSaved(e.target.checked)}
            className="size-4"
          />
          I have saved my recovery codes
        </label>
        <Button className="h-11 w-full" disabled={!saved} onClick={() => void onDone()}>
          Continue to AENIX
        </Button>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="mt-8 space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (verify.isPending) return;
        if (!CODE.test(code.trim())) {
          setFieldError('Enter the 6-digit code from your authenticator app');
          return;
        }
        setFieldError(undefined);
        verify.mutate();
      }}
    >
      <p className="flex items-start gap-2 text-body-s text-fg-secondary">
        <KeyRound aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
        Your account needs two-factor authentication. Add AENIX ERP to an authenticator app (Microsoft
        Authenticator, Google Authenticator or similar), then enter the 6-digit code it shows.
      </p>
      {setup.isPending ? <StatusMessage kind="loading" title="Preparing your authenticator key…" /> : null}
      {setup.error ? <StatusMessage kind="error" title={userMessageFor(setup.error)} /> : null}
      {setup.data ? <SetupKey setup={setup.data} /> : null}
      <TextField
        label="Authentication code"
        autoComplete="one-time-code"
        inputMode="numeric"
        value={code}
        error={fieldError}
        onChange={(e) => setCode(e.target.value)}
      />
      <Button type="submit" busy={verify.isPending} disabled={!setup.data} className="h-11 w-full">
        Turn on and continue
      </Button>
      {verify.error ? <StatusMessage kind="error" title={mfaError(verify.error)} /> : null}
      <button type="button" className="text-body-s text-fg-muted hover:text-fg" onClick={onCancel}>
        Back to sign in
      </button>
    </form>
  );
}

function SetupKey({ setup }: { setup: MfaSetupResponse }) {
  return (
    <div className="space-y-2 rounded-xl bg-canvas p-4 text-body-s">
      <p className="text-fg-muted">Setup key (enter it in your app, or open the link on this device):</p>
      <p className="break-all font-mono text-[15px] tracking-wider">{setup.formattedKey}</p>
      <a href={setup.qrCodeUri} className="inline-block font-medium text-brand hover:underline">
        Open in authenticator app
      </a>
    </div>
  );
}
