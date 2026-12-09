import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, Pencil, Plus, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { userMessageFor } from '@/shared/api/problem-details';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import { SetupKey } from '@/features/auth/MfaSteps';
import {
  MFA_DEVICES_KEY,
  mfaDevicesApi,
  type MfaDevice,
  type MfaDeviceSetup,
  type StepUp,
} from './mfa-devices-api';

/**
 * My sign-in security (FE-INT-01-C, BACKEND-MFA-MULTIDEVICE-001/002): the user's own authenticator
 * apps — add another phone, rename, remove — and new recovery codes. Sensitive actions ask for a fresh
 * code from an existing authenticator (or one recovery code). Secrets are shown once and never cached.
 */
const SENSITIVE = { gcTime: 0, retry: false } as const;
const CODE = /^\d{6}$/;
const TONE: Record<string, Tone> = {
  Active: 'success',
  Pending: 'warning',
  Revoked: 'neutral',
  Cancelled: 'neutral',
  Expired: 'neutral',
};
const STATUS_LABEL: Record<string, string> = { Pending: 'Setup not finished' };
const when = (v: string | null | undefined) => (v ? formatDateTime(v) : '—');

export function SignInSecurityPage() {
  const q = useQuery({
    queryKey: MFA_DEVICES_KEY,
    queryFn: ({ signal }) => mfaDevicesApi.list(signal),
    retry: false,
    gcTime: 0,
  });
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<MfaDevice>();
  const [removing, setRemoving] = useState<MfaDevice>();
  const [codes, setCodes] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();
  const cancel = useMutation({
    mutationFn: (id: string) => mfaDevicesApi.cancel(id),
    onSuccess: () => {
      toast({ title: 'Setup cancelled' });
      void qc.invalidateQueries({ queryKey: MFA_DEVICES_KEY });
    },
    onError: (e) => toast({ title: userMessageFor(e) }),
  });

  const d = q.data;
  const shown = (d?.devices ?? []).filter((x) => x.status === 'Active' || x.status === 'Pending');
  const older = (d?.devices ?? []).filter((x) => x.status !== 'Active' && x.status !== 'Pending');
  const canAdd = !!d && d.activeCount < d.maxActiveDevices && d.pendingCount < d.maxPendingDevices;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Sign-in security"
        description="The authenticator apps that can approve your sign-in, and your recovery codes."
      />
      <Card>
        <CardHeader
          title="Authenticator apps"
          description={
            d
              ? `${d.activeCount} of ${d.maxActiveDevices} in use. Add a second phone so you can still sign in if one is lost.`
              : 'Phones or apps that show your 6-digit sign-in codes.'
          }
          actions={
            <Button
              icon={<Plus aria-hidden="true" />}
              disabled={!canAdd}
              onClick={() => setAdding(true)}
              title={canAdd ? undefined : 'You have reached the maximum number of authenticator apps.'}
            >
              Add authenticator
            </Button>
          }
        />
        <CardBody>
          {q.isPending ? (
            <StatusMessage kind="loading" title="Loading your authenticator apps…" />
          ) : q.isError ? (
            <StatusMessage kind="error" title={userMessageFor(q.error)} />
          ) : shown.length === 0 ? (
            <StatusMessage kind="empty" title="No authenticator apps are listed" />
          ) : (
            <ul className="divide-y divide-border-subtle" aria-label="Authenticator apps">
              {shown.map((x) => {
                const lastActive = x.status === 'Active' && d!.activeCount <= 1;
                return (
                  <li key={x.id} className="flex flex-wrap items-center gap-3 py-3">
                    <Smartphone aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {x.deviceName}{' '}
                        <Badge tone={TONE[x.status] ?? 'neutral'}>{STATUS_LABEL[x.status] ?? x.status}</Badge>
                      </p>
                      <p className="text-caption text-fg-muted">
                        {x.status === 'Pending'
                          ? `Started ${when(x.createdAtUtc)} · expires ${when(x.enrollmentExpiresAtUtc)}`
                          : `Added ${when(x.verifiedAtUtc ?? x.createdAtUtc)} · last used ${when(x.lastUsedAtUtc)}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {x.status === 'Pending' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          busy={cancel.isPending && cancel.variables === x.id}
                          onClick={() => cancel.mutate(x.id)}
                        >
                          Cancel setup
                        </Button>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Pencil aria-hidden="true" />}
                            aria-label={`Rename ${x.deviceName}`}
                            onClick={() => setRenaming(x)}
                          >
                            Rename
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Trash2 aria-hidden="true" />}
                            aria-label={`Remove ${x.deviceName}`}
                            disabled={!x.canRevoke || lastActive}
                            title={
                              lastActive
                                ? 'Add another authenticator first — your last one cannot be removed.'
                                : undefined
                            }
                            onClick={() => setRemoving(x)}
                          >
                            Remove
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {d && d.activeCount <= 1 ? (
            <p className="mt-3 text-caption text-fg-muted">
              Your only authenticator cannot be removed. Add another one first.
            </p>
          ) : null}
          {older.length ? (
            <details className="mt-4 text-body-s">
              <summary className="cursor-pointer text-fg-muted">Removed or expired ({older.length})</summary>
              <ul className="mt-2 space-y-1 text-fg-muted">
                {older.map((x) => (
                  <li key={x.id}>
                    {x.deviceName} · {x.status} {x.revokedAtUtc ? `· ${when(x.revokedAtUtc)}` : ''}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Recovery codes"
          description="One-time codes for signing in when no authenticator is at hand. Getting new codes cancels all your old ones."
          actions={
            <Button variant="secondary" icon={<KeyRound aria-hidden="true" />} onClick={() => setCodes(true)}>
              Get new recovery codes
            </Button>
          }
        />
        <CardBody>
          <p className="text-body-s text-fg-muted">
            Keep them somewhere safe and private. AENIX never shows existing codes again.
          </p>
        </CardBody>
      </Card>

      {adding ? <AddDeviceDialog onClose={() => setAdding(false)} /> : null}
      {renaming ? <RenameDialog device={renaming} onClose={() => setRenaming(undefined)} /> : null}
      {removing ? <RemoveDialog device={removing} onClose={() => setRemoving(undefined)} /> : null}
      {codes ? <RecoveryCodesDialog onClose={() => setCodes(false)} /> : null}
    </div>
  );
}

/** "Code from an existing authenticator" with a switch to "use a recovery code instead". */
function StepUpFields({
  value,
  onChange,
  error,
}: {
  value: { mode: 'code' | 'recovery'; text: string };
  onChange: (v: { mode: 'code' | 'recovery'; text: string }) => void;
  error?: string;
}) {
  const recovery = value.mode === 'recovery';
  return (
    <div className="space-y-2">
      <TextField
        label={recovery ? 'Recovery code' : 'Code from your current authenticator'}
        required
        autoComplete="one-time-code"
        inputMode={recovery ? 'text' : 'numeric'}
        value={value.text}
        error={error}
        hint={recovery ? 'One unused recovery code. It will be used up.' : 'The 6-digit code it shows now.'}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
      />
      <button
        type="button"
        className="text-body-s font-medium text-brand hover:underline"
        onClick={() => onChange({ mode: recovery ? 'code' : 'recovery', text: '' })}
      >
        {recovery ? 'Use an authenticator code instead' : 'No authenticator at hand? Use a recovery code'}
      </button>
    </div>
  );
}

type Proof = { mode: 'code' | 'recovery'; text: string };
const proofError = (p: Proof) =>
  p.mode === 'code'
    ? CODE.test(p.text.trim())
      ? undefined
      : 'Enter the 6-digit code'
    : p.text.trim()
      ? undefined
      : 'Enter a recovery code';
const toStepUp = (p: Proof): StepUp =>
  p.mode === 'code'
    ? { currentMfaCode: p.text.trim(), currentRecoveryCode: null }
    : { currentMfaCode: null, currentRecoveryCode: p.text.trim() };

function DialogForm({
  title,
  description,
  onClose,
  onSubmit,
  children,
  submit,
  busy,
  error,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
  submit?: string;
  busy?: boolean;
  error?: unknown;
}) {
  return (
    <Dialog open onClose={onClose} title={title} description={description}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        {children}
        {error ? <StatusMessage kind="error" title={userMessageFor(error)} /> : null}
        {submit ? (
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" busy={busy}>
              {submit}
            </Button>
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}

function AddDeviceDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [proof, setProof] = useState<Proof>({ mode: 'code', text: '' });
  const [code, setCode] = useState('');
  const [errs, setErrs] = useState<Record<string, string | undefined>>({});
  const [setup, setSetup] = useState<MfaDeviceSetup>();
  const refresh = () => void qc.invalidateQueries({ queryKey: MFA_DEVICES_KEY });
  const start = useMutation({
    ...SENSITIVE,
    mutationFn: () => mfaDevicesApi.setup(name.trim(), toStepUp(proof)),
    onSuccess: (r) => {
      setSetup(r);
      refresh();
    },
  });
  const verify = useMutation({
    ...SENSITIVE,
    mutationFn: () => mfaDevicesApi.verify(setup!.deviceId, code.trim()),
    onSuccess: () => {
      toast({ title: `${setup!.deviceName} added` });
      refresh();
      onClose();
    },
  });
  const close = () => {
    // Leaving half-way cancels the pending enrollment so it does not count against the limit.
    if (setup && !verify.isSuccess) void mfaDevicesApi.cancel(setup.deviceId).finally(refresh);
    onClose();
  };

  if (!setup)
    return (
      <DialogForm
        title="Add an authenticator app"
        description="First confirm it is you, then scan a new QR code with the other phone or app."
        onClose={close}
        submit="Continue"
        busy={start.isPending}
        error={start.error}
        onSubmit={() => {
          const e = {
            name: name.trim() ? undefined : 'Give it a name, e.g. “Work phone”',
            proof: proofError(proof),
          };
          setErrs(e);
          if (e.name || e.proof) return;
          start.mutate();
        }}
      >
        <TextField
          label="Name for this authenticator"
          required
          placeholder="e.g. Work phone"
          maxLength={100}
          value={name}
          error={errs.name}
          onChange={(e) => setName(e.target.value)}
        />
        <StepUpFields value={proof} onChange={setProof} error={errs.proof} />
      </DialogForm>
    );

  return (
    <DialogForm
      title={`Set up ${setup.deviceName}`}
      description={`Scan the code with the new app, then enter the 6-digit code it shows. Finish before ${formatDateTime(setup.expiresAtUtc)}.`}
      onClose={close}
      submit="Finish setup"
      busy={verify.isPending}
      error={verify.error}
      onSubmit={() => {
        const e = CODE.test(code.trim()) ? undefined : 'Enter the 6-digit code from the new app';
        setErrs({ code: e });
        if (!e) verify.mutate();
      }}
    >
      <SetupKey setup={setup} />
      <TextField
        label="Code from the new app"
        required
        autoComplete="one-time-code"
        inputMode="numeric"
        value={code}
        error={errs.code}
        onChange={(e) => setCode(e.target.value)}
      />
    </DialogForm>
  );
}

function RenameDialog({ device, onClose }: { device: MfaDevice; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(device.deviceName);
  const [err, setErr] = useState<string>();
  const m = useMutation({
    mutationFn: () => mfaDevicesApi.rename(device.id, name.trim()),
    onSuccess: () => {
      toast({ title: 'Authenticator renamed' });
      void qc.invalidateQueries({ queryKey: MFA_DEVICES_KEY });
      onClose();
    },
  });
  return (
    <DialogForm
      title="Rename authenticator"
      onClose={onClose}
      submit="Save"
      busy={m.isPending}
      error={m.error}
      onSubmit={() => {
        const e = name.trim() ? undefined : 'Enter a name';
        setErr(e);
        if (!e) m.mutate();
      }}
    >
      <TextField
        label="Name"
        required
        maxLength={100}
        value={name}
        error={err}
        onChange={(e) => setName(e.target.value)}
      />
    </DialogForm>
  );
}

function RemoveDialog({ device, onClose }: { device: MfaDevice; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [proof, setProof] = useState<Proof>({ mode: 'code', text: '' });
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string>();
  const m = useMutation({
    ...SENSITIVE,
    mutationFn: () => mfaDevicesApi.revoke(device.id, toStepUp(proof), reason.trim() || null),
    onSuccess: () => {
      toast({ title: `${device.deviceName} removed. Your other signed-in sessions were signed out.` });
      void qc.invalidateQueries({ queryKey: MFA_DEVICES_KEY });
      onClose();
    },
  });
  return (
    <DialogForm
      title={`Remove ${device.deviceName}?`}
      description="It will no longer be able to approve your sign-in. For safety, you will be signed out everywhere else."
      onClose={onClose}
      submit="Remove authenticator"
      busy={m.isPending}
      error={m.error}
      onSubmit={() => {
        const e = proofError(proof);
        setErr(e);
        if (!e) m.mutate();
      }}
    >
      <StepUpFields value={proof} onChange={setProof} error={err} />
      <TextField
        label="Reason (optional)"
        placeholder="e.g. Phone lost"
        maxLength={200}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </DialogForm>
  );
}

function RecoveryCodesDialog({ onClose }: { onClose: () => void }) {
  const [proof, setProof] = useState<Proof>({ mode: 'code', text: '' });
  const [err, setErr] = useState<string>();
  const [codes, setCodes] = useState<string[]>();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const savedId = useId();
  const m = useMutation({
    ...SENSITIVE,
    mutationFn: () => mfaDevicesApi.regenerateRecoveryCodes(toStepUp(proof)),
    onSuccess: (r) => setCodes(r.recoveryCodes ?? []),
  });
  if (codes)
    return (
      <Dialog open onClose={() => saved && onClose()} title="Your new recovery codes">
        <div className="space-y-4">
          <StatusMessage
            kind="empty"
            title="Save these codes now"
            description="Each code works once. Your old codes no longer work. These will not be shown again."
          />
          <ol
            className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-4 font-mono text-[14px]"
            aria-label="Recovery codes"
          >
            {codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
          <Button
            variant="secondary"
            icon={<Copy aria-hidden="true" />}
            onClick={() => {
              navigator.clipboard
                .writeText(codes.join('\n'))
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
          <div className="flex justify-end">
            <Button icon={<ShieldCheck aria-hidden="true" />} disabled={!saved} onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Dialog>
    );
  return (
    <DialogForm
      title="Get new recovery codes"
      description="Your current recovery codes will stop working."
      onClose={onClose}
      submit="Get new codes"
      busy={m.isPending}
      error={m.error}
      onSubmit={() => {
        const e = proofError(proof);
        setErr(e);
        if (!e) m.mutate();
      }}
    >
      <StepUpFields value={proof} onChange={setProof} error={err} />
    </DialogForm>
  );
}
