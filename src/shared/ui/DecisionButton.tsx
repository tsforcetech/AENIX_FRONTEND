import clsx from 'clsx';
import {
  Ban,
  Check,
  CircleCheck,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Unlock,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';

/**
 * Decision / workflow actions in list rows and queue cards (UX-004). Unlike everyday row actions
 * (RowActions: icon only), a decision always shows its word next to a fixed icon and a soft tinted
 * colour, so Approve and Reject can never be confused. 32px high, visible focus ring, named
 * "<Action> <record>" when a record is given. Below the `sm` breakpoint the word is visually hidden
 * (icon only) but the accessible name and tooltip stay. Clicks never reach the row.
 */
export type DecisionKind =
  | 'approve'
  | 'reject'
  | 'start'
  | 'complete'
  | 'submit'
  | 'retry'
  | 'cancel'
  | 'verify'
  | 'release'
  | 'post'
  | 'close';

export type DecisionTone = 'success' | 'danger' | 'brand' | 'neutral';

const META: Record<DecisionKind, { verb: string; Icon: LucideIcon; tone: DecisionTone }> = {
  approve: { verb: 'Approve', Icon: Check, tone: 'success' },
  reject: { verb: 'Reject', Icon: X, tone: 'danger' },
  start: { verb: 'Start', Icon: Play, tone: 'success' },
  complete: { verb: 'Complete', Icon: CircleCheck, tone: 'success' },
  submit: { verb: 'Submit', Icon: Send, tone: 'brand' },
  retry: { verb: 'Retry', Icon: RotateCcw, tone: 'neutral' },
  cancel: { verb: 'Cancel', Icon: Ban, tone: 'danger' },
  verify: { verb: 'Verify', Icon: ShieldCheck, tone: 'success' },
  release: { verb: 'Release', Icon: Unlock, tone: 'neutral' },
  post: { verb: 'Post', Icon: Upload, tone: 'neutral' },
  close: { verb: 'Close', Icon: Lock, tone: 'neutral' },
};

/** The standard icon for a decision (used by detail-page headers so Approve/Reject look the same). */
export function decisionIcon(kind: DecisionKind) {
  const { Icon } = META[kind];
  return <Icon aria-hidden="true" focusable={false} />;
}

export function decisionMeta(kind: DecisionKind) {
  return META[kind];
}

// Token pairs already used by Badge/StatusMessage (all ≥ 4.5:1 text on their subtle background).
const tones: Record<DecisionTone, string> = {
  success: 'bg-success-subtle text-success ring-success/30 hover:ring-success/60',
  danger: 'bg-danger-subtle text-danger ring-danger/30 hover:ring-danger/60',
  brand: 'bg-info-subtle text-info ring-info/30 hover:ring-info/60',
  neutral: 'bg-surface text-fg ring-border hover:bg-surface-muted',
};

export function decisionClasses(tone: DecisionTone, className?: string) {
  return clsx(
    'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5',
    'text-caption font-semibold ring-1 ring-inset transition-shadow [&_svg]:size-4',
    'max-sm:w-8 max-sm:px-0',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    'disabled:cursor-not-allowed disabled:opacity-50',
    tones[tone],
    className,
  );
}

export interface DecisionButtonProps {
  kind: DecisionKind;
  /** Record number or name: the button is then named "<Action> <record>". */
  record?: string;
  /** Visible word override (e.g. "Cancel request", "Approve / reject"). */
  verb?: string;
  /** Full accessible name override. Must start with the visible word. */
  label?: string;
  onClick?: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** Tooltip (defaults to the accessible name). */
  title?: string;
  className?: string;
  /** Overrides the standard tone (only where a screen needs a quieter variant). */
  tone?: DecisionTone;
  type?: 'button' | 'submit';
}

export function DecisionButton({
  kind,
  record,
  verb,
  label,
  onClick,
  busy = false,
  disabled,
  title,
  className,
  tone,
  type = 'button',
}: DecisionButtonProps) {
  const meta = META[kind];
  const word = verb ?? meta.verb;
  const name = label ?? (record ? `${word} ${record}` : word);
  const Icon = meta.Icon;
  return (
    <button
      type={type}
      aria-label={name}
      title={title ?? name}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      data-decision={kind}
      className={decisionClasses(tone ?? meta.tone, className)}
      onClick={(e: MouseEvent) => {
        e.stopPropagation();
        if (!busy) onClick?.();
      }}
    >
      {busy ? (
        <Loader2 aria-hidden="true" className="animate-spin" />
      ) : (
        <Icon aria-hidden="true" focusable={false} />
      )}
      <span className="max-sm:sr-only">{word}</span>
    </button>
  );
}

/** Lays out decision buttons in a row cell: no wrapping, right-aligned, clicks kept off the row. */
export function DecisionGroup({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="presentation"
      className={clsx('flex flex-nowrap items-center justify-end gap-1.5', className)}
      onClick={(e) => e.stopPropagation()}
      data-print-hide=""
      data-export-ignore=""
    >
      {children}
    </div>
  );
}
