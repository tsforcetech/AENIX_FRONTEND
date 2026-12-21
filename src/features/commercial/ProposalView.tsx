import clsx from 'clsx';
import type { ReactNode } from 'react';
import {
  RELEASE_SENTENCE,
  hasSections,
  minBillingText,
  startText,
  volumeText,
  type CheckItem,
} from './proposal-format';
import { bankLabel, type StructuredQuotation } from './proposal-api';
import { clauseLine, fromQuotation, isStructured } from './proposal-structured';

/**
 * The proposal sections of a saved quotation, read-only. Structured since COMMERCIAL-006
 * (`proposalDetails`, ordered clauses, required documents, masked remittance bank); older quotations are
 * read from their `remarks` / `commercialTerms` text (fromText), and plain old text shows as typed.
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
  q,
}: {
  q: StructuredQuotation & {
    remarks?: string | null;
    commercialTerms?: string | null;
    currency: string;
    paymentTermsDays?: number | null;
    validUntil: string;
  };
}) {
  const structured = isStructured(q);
  const p = fromQuotation(q);
  const bank = q.remittanceBankAccount ? bankLabel(q.remittanceBankAccount) : '';
  if (!structured && !hasSections(p))
    return (
      <dl className="grid gap-4 text-body-s md:grid-cols-2">
        <div>
          <dt className={head}>Terms and conditions</dt>
          <dd className="mt-1 whitespace-pre-line">{q.commercialTerms?.trim() || '—'}</dd>
        </div>
        <div>
          <dt className={head}>Remarks</dt>
          <dd className="mt-1 whitespace-pre-line">{q.remarks?.trim() || '—'}</dd>
        </div>
        {bank ? (
          <div>
            <dt className={head}>Remittance bank account</dt>
            <dd className="mt-1">{bank}</dd>
          </div>
        ) : null}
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
    ['Warehouse', p.warehouseName],
    ['Storage type', p.storageType],
    [structured ? 'Facility notes' : 'Location', p.location],
    ['Handling by', p.handling],
    ['Pallet spec', p.palletSpec],
  ];
  const cond: [string, string][] = [
    ['Minimum billing', minBillingText(p, q.currency)],
    ['Invoice cycle', p.invoiceCycle],
    ['Payment', q.paymentTermsDays != null ? `Within ${q.paymentTermsDays} days of the invoice date` : ''],
  ];
  // Structured clauses print from their saved text; legacy terms as saved (the validity date printed then).
  const clauses = structured
    ? p.clauses.map((c) => clauseLine(c, q.validUntil)).filter(Boolean)
    : (q.commercialTerms ?? '')
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean);
  const docs = [...p.docs.map((d) => ({ text: d.name, on: true })), ...p.documents.filter((x) => x.on)];
  const inc = p.inclusions.filter((x) => x.on);
  const exc = p.exclusions.filter((x) => x.on);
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
      {inc.length ? (
        <Block title="Scope — included">
          <List items={inc} />
        </Block>
      ) : null}
      {exc.length ? (
        <Block title="Scope — excluded">
          <List items={exc} />
        </Block>
      ) : null}
      {cond.some(([, v]) => v) || p.releaseCondition ? (
        <Block title="Commercial conditions">
          <Facts rows={cond} />
          {p.releaseCondition ? <p className="mt-1.5">{p.releaseText || RELEASE_SENTENCE}</p> : null}
          <p className="mt-1.5 text-caption text-fg-muted">
            All rates exclude VAT; VAT is added on the invoice.
          </p>
        </Block>
      ) : null}
      {bank ? (
        <Block title="Payment and banking">
          <p>{bank}</p>
        </Block>
      ) : null}
      {docs.length ? (
        <Block title="Required documents">
          <List items={docs} />
        </Block>
      ) : null}
      {clauses.length ? (
        <Block title="General terms" wide>
          <ol className={structured ? 'list-decimal space-y-1 pl-5' : 'space-y-1'}>
            {clauses.map((c, i) => (
              <li key={i} className="whitespace-pre-line">
                {c}
              </li>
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
