import clsx from 'clsx';
import type { ReactNode } from 'react';
import {
  RELEASE_SENTENCE,
  fromText,
  hasSections,
  minBillingText,
  startText,
  volumeText,
  type CheckItem,
} from './proposal-format';

/**
 * The proposal sections of a saved quotation, read-only, parsed from `remarks` / `commercialTerms`
 * (QUOTE-FAST, proposal-format.ts). Quotations saved before the proposal sections show their terms and
 * remarks as they were typed.
 */
const head = 'text-caption font-medium uppercase tracking-wide text-fg-muted';

function Block({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={clsx(wide && 'md:col-span-2')}>
      <h3 className={head}>{title}</h3>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  const shown = rows.filter(([, v]) => v);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-1">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-fg-muted">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const List = ({ items }: { items: CheckItem[] }) => (
  <ul className="list-disc space-y-0.5 pl-5">
    {items.map((x, i) => (
      <li key={i}>{x.text}</li>
    ))}
  </ul>
);

export function ProposalView({
  remarks,
  terms,
  currency,
  paymentDays,
}: {
  remarks?: string | null;
  terms?: string | null;
  currency: string;
  paymentDays?: number | null;
}) {
  const p = fromText(remarks, terms);
  if (!hasSections(p))
    return (
      <dl className="grid gap-4 text-body-s md:grid-cols-2">
        <div>
          <dt className={head}>Terms and conditions</dt>
          <dd className="mt-1 whitespace-pre-line">{terms?.trim() || '—'}</dd>
        </div>
        <div>
          <dt className={head}>Remarks</dt>
          <dd className="mt-1 whitespace-pre-line">{remarks?.trim() || '—'}</dd>
        </div>
      </dl>
    );
  const req: [string, string][] = [
    ['Start date', startText(p)],
    ['Cargo type', p.cargo],
    ['Volume', volumeText(p)],
    ['Storage condition', p.condition],
    ['Expected duration', p.durationMonths ? `${p.durationMonths} months` : ''],
  ];
  const fac: [string, string][] = [
    ['Storage type', p.storageType],
    ['Location', p.location],
    ['Handling by', p.handling],
    ['Pallet spec', p.palletSpec],
  ];
  const cond: [string, string][] = [
    ['Minimum billing', minBillingText(p, currency)],
    ['Invoice cycle', p.invoiceCycle],
    ['Payment', paymentDays != null ? `Within ${paymentDays} days of the invoice date` : ''],
  ];
  // Clause text as saved (the validity date is the one printed at the time).
  const clauses = (terms ?? '')
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean);
  return (
    <div className="grid gap-x-8 gap-y-5 text-body-s md:grid-cols-2" data-proposal-view="">
      {req.some(([, v]) => v) ? (
        <Block title="Requirements">
          <Facts rows={req} />
        </Block>
      ) : null}
      {fac.some(([, v]) => v) ? (
        <Block title="Offered facility">
          <Facts rows={fac} />
        </Block>
      ) : null}
      {p.inclusions.length ? (
        <Block title="Scope — included">
          <List items={p.inclusions} />
        </Block>
      ) : null}
      {p.exclusions.length ? (
        <Block title="Scope — excluded">
          <List items={p.exclusions} />
        </Block>
      ) : null}
      {cond.some(([, v]) => v) || p.releaseCondition ? (
        <Block title="Commercial conditions">
          <Facts rows={cond} />
          {p.releaseCondition ? <p className="mt-1.5">{RELEASE_SENTENCE}</p> : null}
          <p className="mt-1.5 text-caption text-fg-muted">
            All rates exclude VAT; VAT is added on the invoice.
          </p>
        </Block>
      ) : null}
      {p.documents.length ? (
        <Block title="Required documents">
          <List items={p.documents} />
        </Block>
      ) : null}
      {clauses.length ? (
        <Block title="General terms" wide>
          <ol className="space-y-1">
            {clauses.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ol>
        </Block>
      ) : null}
      {p.notes.trim() ? (
        <Block title="Notes" wide>
          <p className="whitespace-pre-line">{p.notes}</p>
        </Block>
      ) : null}
    </div>
  );
}
