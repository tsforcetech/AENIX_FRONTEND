import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowLeft, MoreHorizontal, PencilLine } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button, ButtonLink } from './Button';
import { decisionIcon } from './DecisionButton';
import { MenuButton, type MenuItem } from './MenuButton';

/**
 * UX-002-C standard detail-page header: a back link, the document number with its status, and at most
 * three visible buttons — Edit (when editable), Print, and the single primary workflow action for the
 * current status (Submit, Approve, Confirm, Record acceptance …). Everything else (exports, copy,
 * revise, cancel …) sits in the "More actions" menu. Screens keep their own permission and status rules
 * and pass only the actions the user may take now.
 */
export interface HeaderAction {
  label: string;
  onClick?: () => void;
  /** Navigates instead of running an action. */
  to?: string;
  params?: Record<string, string>;
  search?: Record<string, unknown>;
  disabled?: boolean;
  /** Tooltip (e.g. why it is disabled). */
  title?: string;
  busy?: boolean;
  icon?: ReactNode;
}

export function DocumentHeader({
  back,
  title,
  status,
  badges,
  subtitle,
  edit,
  print,
  primary,
  more = [],
  moreBusy,
}: {
  back: { to: string; label: string; params?: Record<string, string> };
  title: string;
  status?: ReactNode;
  badges?: ReactNode;
  subtitle?: ReactNode;
  edit?: HeaderAction;
  /** The Print button (usePrintExport().printButton). */
  print?: ReactNode;
  primary?: HeaderAction;
  more?: (MenuItem | false | null | undefined)[];
  moreBusy?: boolean;
}) {
  const items = more.filter(Boolean) as MenuItem[];
  return (
    <header className="mb-5 space-y-2" data-document-header="">
      <Link
        to={back.to}
        params={back.params}
        className="inline-flex items-center gap-1.5 rounded text-body-s text-fg-muted hover:text-fg"
        data-print-hide=""
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {back.label}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="text-[26px] font-semibold leading-8 tracking-tight text-fg">{title}</h1>
            {status}
            {badges}
          </div>
          {subtitle ? <p className="text-body-s text-fg-muted">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-print-hide="">
          {edit ? (
            <HeaderButton a={edit} variant="secondary" icon={<PencilLine aria-hidden="true" />} />
          ) : null}
          {print}
          {primary ? <HeaderButton a={primary} variant="primary" /> : null}
          {items.length ? (
            <MenuButton
              label="More"
              ariaLabel="More actions"
              iconOnly
              chevron={false}
              busy={moreBusy}
              icon={<MoreHorizontal aria-hidden="true" />}
              items={items}
            />
          ) : null}
        </div>
      </div>
    </header>
  );
}

function HeaderButton({
  a,
  variant,
  icon,
}: {
  a: HeaderAction;
  variant: 'primary' | 'secondary';
  icon?: ReactNode;
}) {
  const shown = a.icon ?? icon ?? headerDecisionIcon(a.label);
  if (a.to && !a.disabled)
    return (
      <ButtonLink
        to={a.to as never}
        params={a.params as never}
        search={a.search as never}
        variant={variant}
        icon={shown}
      >
        {a.label}
      </ButtonLink>
    );
  return (
    <Button
      variant={variant}
      icon={shown}
      busy={a.busy}
      disabled={a.disabled}
      title={a.title}
      onClick={a.onClick}
    >
      {a.label}
    </Button>
  );
}

/**
 * The document-like summary under the header: the party block on the left (who it is for), key dates
 * and references on the right, like the top of a printed document.
 */
export function DocumentSummary({
  partyLabel,
  party,
  partyDetail,
  facts,
  className,
  children,
}: {
  partyLabel?: string;
  party?: ReactNode;
  partyDetail?: ReactNode;
  facts: { label: string; value: ReactNode; wide?: boolean }[];
  className?: string;
  /** Extra content under the facts (terms, notes). */
  children?: ReactNode;
}) {
  return (
    <section
      aria-label="Summary"
      className={clsx('rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6', className)}
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {party !== undefined ? (
          <dl className="min-w-0">
            <dt className="text-caption font-medium uppercase tracking-wide text-fg-muted">
              {partyLabel ?? 'Party'}
            </dt>
            <dd className="mt-1">
              <span className="block text-title-s font-semibold text-fg">{party}</span>
              {partyDetail ? (
                <span className="mt-1 block text-body-s text-fg-secondary">{partyDetail}</span>
              ) : null}
            </dd>
          </dl>
        ) : null}
        <dl
          className={clsx(
            'grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-body-s',
            party === undefined && 'md:col-span-2 lg:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]',
          )}
        >
          {facts.map((f) => (
            <div key={f.label} className="contents">
              <dt className="text-fg-muted">{f.label}</dt>
              <dd className="min-w-0 break-words text-fg">{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {children ? <div className="mt-5 border-t border-border-subtle pt-4">{children}</div> : null}
    </section>
  );
}

/** A titled card on a detail page (the item table with its totals, funding lines …). */
export function DocumentSection({
  title,
  count,
  actions,
  children,
  className,
}: {
  title: string;
  count?: number;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={clsx(
        'space-y-4 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs sm:p-5',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-body font-semibold text-fg">
          {title}
          {count !== undefined ? <span className="font-normal text-fg-muted"> ({count})</span> : null}
        </h2>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** UX-004: header Approve / Reject use the same icons as the row decision buttons. */
function headerDecisionIcon(label: string) {
  if (/^Approve\b/.test(label)) return decisionIcon('approve');
  if (/^Reject\b/.test(label)) return decisionIcon('reject');
  return undefined;
}
