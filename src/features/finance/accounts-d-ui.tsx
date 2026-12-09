import { Link } from '@tanstack/react-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import type { ComboOption } from '@/shared/ui/Combobox';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { aed, FIN, useFinCan, useFinGet, words, type useFinWrite } from './finance-api';
import { PERM, bankLabel, type CompanyBank } from './accounts-d-api';

export const crumbs = [{ label: 'Finance workbench', to: '/finance' }];

const TONE: Record<string, Tone> = {
  Draft: 'neutral',
  Submitted: 'info',
  Approved: 'success',
  Posted: 'brand',
  Reversed: 'warning',
  Cancelled: 'neutral',
  Rejected: 'danger',
  Open: 'info',
  InProgress: 'info',
  Review: 'info',
  Reopened: 'warning',
  Closed: 'neutral',
  Unmatched: 'warning',
  PartiallyMatched: 'info',
  Matched: 'success',
  Adjusted: 'brand',
  Received: 'info',
  Held: 'info',
  Issued: 'info',
  HandedOver: 'info',
  Presented: 'info',
  Cleared: 'success',
  Bounced: 'danger',
  Returned: 'danger',
  Replaced: 'neutral',
  Applied: 'success',
  FullyApplied: 'neutral',
  Refunded: 'neutral',
};

const LABEL: Record<string, string> = {
  InProgress: 'In progress',
  PartiallyMatched: 'Part matched',
  HandedOver: 'Handed over',
};

export function StatusBadge({ s }: { s: unknown }) {
  const k = String(s ?? '');
  return <Badge tone={TONE[k] ?? 'neutral'}>{LABEL[k] ?? (words(k) || '—')}</Badge>;
}

/** Amount with its currency, for right-aligned table cells and summaries. */
export function Money({ v, cur }: { v: unknown; cur?: string | null }) {
  const n = Number(v ?? 0);
  return (
    <span className={`tabular-nums ${n < 0 ? 'text-danger' : ''}`}>
      {aed(v)}
      {cur ? <span className="ml-1 text-caption text-fg-muted">{cur}</span> : null}
    </span>
  );
}

export function Denied({ title, what = 'these records' }: { title: string; what?: string }) {
  return (
    <div>
      <PageHeader title={title} crumbs={crumbs} />
      <StatusMessage
        kind="denied"
        title="Access denied"
        description={`You do not have permission to view ${what}.`}
      />
    </div>
  );
}

/** A link in the first cell, so keyboard users can open rows (the whole row is also clickable). */
export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="font-medium text-brand hover:underline" onClick={(e) => e.stopPropagation()}>
      {children}
    </Link>
  );
}

/** True when the signed-in user is one of the given user ids (creator / last editor). */
export function useIsMe() {
  const { principal } = useSession();
  return (...ids: unknown[]) =>
    !!principal && ids.some((x) => x != null && String(x).toLowerCase() === principal.userId.toLowerCase());
}

/** Shown when the server forbids the preparer from approving (maker-checker). */
export function SodNote({ text }: { text?: string }) {
  return (
    <StatusMessage
      kind="empty"
      title="Another person must approve this"
      description={text ?? 'You prepared this, so you cannot approve it (segregation of duties).'}
    />
  );
}

/** Active company bank and cash accounts (CSE:17-24, finance.funding_account.select). */
export function useCompanyBanks(enabled = true) {
  const can = useFinCan();
  const allowed = enabled && can(PERM.fundingAccounts);
  const q = useFinGet<CompanyBank[]>(`${FIN}/company-bank-accounts?activeOnly=false`, allowed);
  return useMemo(() => {
    const rows = q.data ?? [];
    const byId = new Map(rows.map((b) => [b.id, b]));
    const options: ComboOption[] = rows
      .filter((b) => b.isActive !== false)
      .map((b) => ({
        value: b.id,
        label: bankLabel(b),
        hint: words(b.accountType),
        keywords: b.currencyCode,
      }));
    return {
      rows,
      options,
      allowed,
      get: (id: unknown) => (id == null ? undefined : byId.get(String(id))),
      name: (id: unknown) => {
        if (id == null || id === '') return '—';
        const b = byId.get(String(id));
        return b ? bankLabel(b) : String(id);
      },
    };
  }, [q.data, allowed]);
}

/** GlAccount rows for pickers (FE:125-132, finance.invoice.view). */
export interface GlRow {
  id: string;
  accountCode: string;
  name: string;
  isActive?: boolean;
  isPostingAccount?: boolean;
  isOpeningBalanceEligible?: boolean;
  controlAccountRole?: string | null;
}

export function useGlAccounts(enabled = true) {
  const can = useFinCan();
  const q = useFinGet<GlRow[]>(`${FIN}/chart-of-accounts`, enabled && can(PERM.ledgerSetup));
  return useMemo(() => {
    const rows = q.data ?? [];
    const byId = new Map(rows.map((a) => [a.id, a]));
    return {
      rows,
      name: (id: unknown) => {
        if (id == null || id === '') return '—';
        const a = byId.get(String(id));
        return a ? `${a.accountCode} · ${a.name}` : String(id);
      },
      options: (filter: (a: GlRow) => boolean = () => true): ComboOption[] =>
        rows
          .filter((a) => a.isActive !== false && a.isPostingAccount !== false && filter(a))
          .map((a) => ({ value: a.id, label: `${a.accountCode} · ${a.name}`, keywords: a.accountCode })),
    };
  }, [q.data]);
}

export interface ConfirmSpec {
  title: string;
  description: ReactNode;
  confirm: string;
  path: string;
  body: (reason: string) => unknown;
  done: string;
  danger?: boolean;
  /** Reason field: omitted = none, 'optional' or 'required'. */
  reason?: 'optional' | 'required';
  reasonLabel?: string;
  warning?: ReactNode;
  onDone?: (result: unknown) => void;
}

/** Confirmation for a one-step workflow action (submit, approve, cancel, close…). */
export function ConfirmDialog({
  spec,
  onClose,
  write,
}: {
  spec?: ConfirmSpec;
  onClose: () => void;
  write: ReturnType<typeof useFinWrite>;
}) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const close = () => {
    write.reset();
    setReason('');
    onClose();
  };
  const blocked = spec?.reason === 'required' && !reason.trim();
  return (
    <Dialog open={!!spec} onClose={close} title={spec?.title ?? ''} description={spec?.description}>
      {spec ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (blocked || write.isPending) return;
            write.mutate(
              { method: 'post', path: spec.path, body: spec.body(reason.trim()) },
              {
                onSuccess: (r) => {
                  toast({ title: spec.done });
                  setReason('');
                  onClose();
                  spec.onDone?.(r);
                },
              },
            );
          }}
        >
          {spec.warning ? (
            <div role="note" className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-body-s">
              {spec.warning}
            </div>
          ) : null}
          {spec.reason ? (
            <TextareaField
              label={spec.reasonLabel ?? (spec.reason === 'required' ? 'Reason' : 'Reason (optional)')}
              required={spec.reason === 'required'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          ) : null}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Back
            </Button>
            <Button
              type="submit"
              variant={spec.danger ? 'danger' : 'primary'}
              busy={write.isPending}
              disabled={blocked}
            >
              {spec.confirm}
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

/** Field-level problem under a hand-built form. */
export function Problem({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-body-s text-danger">
      {text}
    </p>
  ) : null;
}

/** Posting is not offered from these screens (FIN-001). */
export function NotPostedNote({ what }: { what: string }) {
  return (
    <p className="text-body-s text-fg-muted">
      {what} Posting to the ledger needs accountant sign-off (FIN-001) and is not available in this
      application yet.
    </p>
  );
}

/** Dialog with a form, the server error and Cancel / submit buttons (as the 05-C document forms). */
export function FormDialog({
  open,
  title,
  description,
  onClose,
  error,
  busy,
  submit,
  onSubmit,
  size = 'xl',
  children,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  onClose: () => void;
  error: unknown;
  busy: boolean;
  submit: string;
  onSubmit: () => void;
  size?: 'md' | 'lg' | 'xl';
  children: ReactNode;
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
        {error ? <ErrorNote error={error} /> : null}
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

export const formGrid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3';
export const nul = (v: string) => (v.trim() ? v.trim() : null);
export const num = (v: unknown) => (v == null ? '' : String(v));
