import clsx from 'clsx';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { fullRow } from '@/shared/ui/DocumentForm';
import { DateField, ReadOnlyField } from '@/shared/ui/FormExtras';
import { SelectField, TextField, inputClasses } from '@/shared/ui/Field';
import {
  bankLabel,
  useCustomerDocuments,
  useRemittanceBanks,
  useTermsLibrary,
  useWarehouseList,
} from './proposal-api';
import {
  BILLING_PERIODS,
  CONDITIONS,
  HANDLING,
  INVOICE_CYCLES,
  RELEASE_SENTENCE,
  STORAGE_TYPES,
  VOLUME_UNITS,
  minBillingText,
  startText,
  textDate,
  volumeText,
  type CheckItem,
  type Clause,
  type DocItem,
  type Proposal,
  type StartNote,
} from './proposal-format';
import { clauseParts } from './proposal-structured';

/**
 * The storage proposal sections of a quotation (QUOTE-FAST, structured since COMMERCIAL-006): "Start
 * from" server templates (BE-142), then collapsible subsections, each with a one-line summary so the page
 * stays short. Saved as `proposalDetails`, `commercialTermClauses`, `requiredDocuments` and the remittance
 * bank (proposal-structured.ts); there is no length limit on the text any more.
 */
export type SubKey = 'req' | 'facility' | 'scope' | 'cond' | 'bank' | 'docs' | 'terms';

const join = (xs: (string | false | undefined | null)[]) => xs.filter(Boolean).join(' · ');
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Options for a select, keeping a value that came from saved text even if it is not standard. */
const opts = (xs: readonly string[], v: string, empty?: string) => [
  ...(empty !== undefined ? [{ value: '', label: empty }] : []),
  ...xs.map((x) => ({ value: x, label: x })),
  ...(v && !xs.includes(v) ? [{ value: v, label: v }] : []),
];

export function summaries(
  p: Proposal,
  o: { currency: string; validUntil: string; paymentDays: string; bank?: string; warehouse?: string },
) {
  const on = (xs: CheckItem[]) => xs.filter((x) => x.on).length;
  const start = startText(p);
  const vol = volumeText(p);
  return {
    req:
      join([
        p.condition,
        p.cargo,
        vol && (p.volumeUnit === 'TBD' ? 'TBD volume' : vol),
        start &&
          (start === 'Immediate'
            ? 'starts immediately'
            : start === 'To be confirmed'
              ? 'start date to be confirmed'
              : `starts ${start}`),
        p.durationMonths && `${p.durationMonths} months`,
      ]) || 'Not filled in',
    facility:
      join([
        p.storageType,
        o.warehouse || p.warehouseName,
        p.location,
        p.handling && `handled by ${p.handling.toLowerCase()}`,
        p.palletSpec,
      ]) || 'Not filled in',
    scope: `${on(p.inclusions)} included · ${on(p.exclusions)} excluded`,
    cond:
      join([
        p.minBilling && `minimum ${minBillingText(p, o.currency)}`,
        p.invoiceCycle && `invoiced ${p.invoiceCycle.toLowerCase()}`,
        o.paymentDays && `payment within ${o.paymentDays} days`,
        p.releaseCondition && 'release after payment',
      ]) || 'Not filled in',
    bank: o.bank || 'Not chosen',
    docs:
      p.docs.length || on(p.documents)
        ? count(p.docs.length + on(p.documents), 'document')
        : 'None asked for',
    terms: p.clauses.length
      ? join([count(p.clauses.length, 'clause'), o.validUntil && `valid until ${textDate(o.validUntil)}`])
      : 'No clauses',
  } satisfies Record<SubKey, string>;
}

/** One collapsible subsection: title + one-line summary; the body opens inline. */
function Sub({
  k,
  title,
  summary,
  open,
  onToggle,
  children,
  name,
  error,
}: {
  k: SubKey;
  title: string;
  summary: string;
  open: boolean;
  onToggle: (k: SubKey) => void;
  children: ReactNode;
  name?: string;
  error?: string;
}) {
  const id = useId();
  return (
    <div data-proposal-sub={k} data-field-name={name} className="py-1">
      <button
        type="button"
        data-disclosure
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onToggle(k)}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30"
      >
        <span className="w-44 shrink-0 text-body-s font-semibold text-fg max-sm:w-auto">{title}</span>
        <span className="min-w-0 flex-1 truncate text-body-s text-fg-muted max-sm:hidden">{summary}</span>
        <ChevronDown
          aria-hidden="true"
          className={clsx('ml-auto size-4 shrink-0 text-fg-muted transition-transform', open && 'rotate-180')}
        />
      </button>
      <p className="px-3 pb-1 text-caption text-fg-muted sm:hidden">{summary}</p>
      {error ? (
        <p role="alert" className="px-3 pb-1 text-caption font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div id={id} hidden={!open} className="px-3 pt-2 pb-4">
        {children}
      </div>
    </div>
  );
}

const iconBtn =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30 disabled:opacity-40 disabled:hover:bg-transparent';
const linkBtn =
  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-body-s font-medium text-fg-secondary transition-colors hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30';

/** A checklist of standard items with "+ Add item" for custom text. */
function Checklist({
  label,
  items,
  onChange,
}: {
  label: string;
  items: CheckItem[];
  onChange: (xs: CheckItem[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    onChange([...items, { text: t, on: true }]);
    setDraft('');
  };
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 text-body-s font-medium text-fg">{label}</legend>
      <ul className="space-y-1.5">
        {items.map((x, i) => (
          <li key={`${x.text}-${i}`} className="flex items-start gap-2.5">
            <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-body-s text-fg">
              <input
                type="checkbox"
                checked={x.on}
                onChange={(e) =>
                  onChange(items.map((y, j) => (j === i ? { ...y, on: e.target.checked } : y)))
                }
                className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand)]"
              />
              <span className={clsx(!x.on && 'text-fg-muted')}>{x.text}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 pt-1">
        <input
          aria-label={`Add item to ${label.toLowerCase()}`}
          placeholder="+ Add item"
          className={clsx(inputClasses, 'h-9')}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className={linkBtn} onClick={add} disabled={!draft.trim()}>
          <Plus aria-hidden="true" className="size-4" /> Add
          <span className="sr-only"> to {label.toLowerCase()}</span>
        </button>
      </div>
    </fieldset>
  );
}

function ClauseList({
  clauses,
  validUntil,
  onChange,
}: {
  clauses: Clause[];
  validUntil: string;
  onChange: (cs: Clause[]) => void;
}) {
  const library = useTermsLibrary();
  const set = (i: number, patch: Partial<Clause>) =>
    onChange(clauses.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...clauses];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    onChange(next);
  };
  const used = new Set(clauses.map((c) => c.commercialTermsId).filter(Boolean));
  const fromLibrary = library.data.filter((t) => !used.has(t.id));
  return (
    <div className="space-y-2">
      <ol className="space-y-2.5">
        {clauses.map((c, i) => {
          const n = i + 1;
          return (
            <li key={i} className="flex flex-wrap items-start gap-x-2 gap-y-1 sm:flex-nowrap">
              <span className="w-6 shrink-0 pt-2 text-right text-body-s text-fg-muted tabular-nums">
                {n}.
              </span>
              {/* On a phone the clause takes the full row; its move/remove buttons go underneath. */}
              <div className="min-w-0 flex-1 basis-[calc(100%-2rem)] text-body-s text-fg sm:basis-0">
                {c.kind === 'validity' ? (
                  <p className="pt-2">
                    <span className="font-medium">Validity:</span> {clauseParts(c, validUntil).text}
                    {!validUntil ? (
                      <span className="text-fg-muted"> (choose “Valid until” above)</span>
                    ) : null}
                  </p>
                ) : c.kind === 'notice' ? (
                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-0.5">
                    Either party can terminate this contract by giving
                    <input
                      aria-label="Termination notice (days)"
                      inputMode="numeric"
                      className={clsx(inputClasses, 'h-8 !w-16 text-right')}
                      value={c.text}
                      onChange={(e) => set(i, { text: e.target.value.replace(/[^\d]/g, '') })}
                    />
                    days’ written notice.
                  </p>
                ) : c.kind === 'hours' ? (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
                    <span className="shrink-0">Operating hours:</span>
                    <input
                      aria-label="Operating hours"
                      className={clsx(inputClasses, 'h-9')}
                      value={c.text}
                      onChange={(e) => set(i, { text: e.target.value })}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        aria-label={`Clause ${n} heading`}
                        placeholder="Heading (optional)"
                        className={clsx(inputClasses, 'h-9 sm:max-w-xs')}
                        value={c.title ?? ''}
                        onChange={(e) => set(i, { title: e.target.value })}
                      />
                      {c.commercialTermsId ? (
                        <span className="shrink-0 text-caption text-fg-muted">From the terms library</span>
                      ) : null}
                    </div>
                    <textarea
                      aria-label={`Clause ${n}`}
                      rows={Math.min(8, Math.max(2, Math.ceil(c.text.length / 90)))}
                      className={clsx(inputClasses, 'min-h-[4.5rem] py-2')}
                      value={c.text}
                      onChange={(e) => set(i, { text: e.target.value })}
                    />
                  </div>
                )}
              </div>
              <div className="ml-8 flex shrink-0 sm:ml-0">
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Move clause ${n} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Move clause ${n} down`}
                  disabled={i === clauses.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Remove clause ${n}`}
                  onClick={() => onChange(clauses.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={linkBtn}
          onClick={() => onChange([...clauses, { kind: 'text', text: '', title: '' }])}
        >
          <Plus aria-hidden="true" className="size-4" /> Add clause
        </button>
        {!clauses.some((c) => c.kind === 'validity') ? (
          <button
            type="button"
            className={linkBtn}
            onClick={() => onChange([{ kind: 'validity', text: '', title: 'Validity' }, ...clauses])}
          >
            <Plus aria-hidden="true" className="size-4" /> Add validity clause
          </button>
        ) : null}
        {fromLibrary.length ? (
          <select
            aria-label="Add a clause from the terms library"
            className={clsx(inputClasses, 'h-9 w-auto max-w-xs')}
            value=""
            onChange={(e) => {
              const t = library.data.find((x) => x.id === e.target.value);
              if (t)
                onChange([
                  ...clauses,
                  { kind: 'text', title: t.title, text: t.formattedText ?? '', commercialTermsId: t.id },
                ]);
            }}
          >
            <option value="">+ From the terms library…</option>
            {fromLibrary.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        ) : null}
      </div>
    </div>
  );
}

/** Required documents picked from the master (BE-139): the customer document list, or any document type. */
function DocumentPicker({
  docs,
  legacy,
  onChange,
  onLegacy,
}: {
  docs: DocItem[];
  legacy: CheckItem[];
  onChange: (d: DocItem[]) => void;
  onLegacy: (d: CheckItem[]) => void;
}) {
  const m = useCustomerDocuments();
  const byReq = new Set(docs.map((d) => d.partyDocumentRequirementId).filter(Boolean));
  const byType = new Set(docs.map((d) => d.documentTypeId).filter(Boolean));
  const reqTypes = new Set(m.requirements.map((r) => r.documentTypeId));
  const extra = docs.filter(
    (d) =>
      !d.partyDocumentRequirementId || !m.requirements.some((r) => r.id === d.partyDocumentRequirementId),
  );
  const otherTypes = m.types.filter((t) => !byType.has(t.id) && !reqTypes.has(t.id));
  const oldItems = legacy.filter((x) => x.on && x.text.trim());
  return (
    <div className="max-w-xl space-y-3">
      {!m.allowed ? (
        <p className="text-caption text-fg-muted">
          The document list needs access to document settings; ask an administrator. Documents already on this
          quotation stay as they are.
        </p>
      ) : m.isPending ? (
        <p className="text-caption text-fg-muted">Loading the document list…</p>
      ) : m.requirements.length ? (
        <fieldset className="space-y-1.5">
          <legend className="mb-2 text-body-s font-medium text-fg">Documents from the client</legend>
          {m.requirements.map((r) => (
            <label key={r.id} className="flex cursor-pointer items-start gap-2.5 text-body-s text-fg">
              <input
                type="checkbox"
                checked={byReq.has(r.id)}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [
                          ...docs,
                          {
                            partyDocumentRequirementId: r.id,
                            documentTypeId: r.documentTypeId,
                            name: r.name,
                            isRequired: r.isRequired,
                          },
                        ]
                      : docs.filter((d) => d.partyDocumentRequirementId !== r.id),
                  )
                }
                className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand)]"
              />
              <span>
                {r.name}
                {r.partyCategoryCode ? (
                  <span className="text-fg-muted"> · {r.partyCategoryCode} customers only</span>
                ) : null}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-caption text-fg-muted">
          No customer documents are set up yet (Settings → Party document requirements). You can still add a
          document type below.
        </p>
      )}
      {extra.length ? (
        <ul className="space-y-1">
          {extra.map((d) => (
            <li
              key={`${d.partyDocumentRequirementId ?? ''}${d.documentTypeId ?? ''}`}
              className="flex items-center gap-2 text-body-s"
            >
              <span className="flex-1">{d.name || 'Document'}</span>
              <button
                type="button"
                className={iconBtn}
                aria-label={`Remove ${d.name || 'document'}`}
                onClick={() => onChange(docs.filter((x) => x !== d))}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {otherTypes.length ? (
        <select
          aria-label="Add another document type"
          className={clsx(inputClasses, 'h-9 w-auto max-w-xs')}
          value=""
          onChange={(e) => {
            const t = m.types.find((x) => x.id === e.target.value);
            if (t)
              onChange([
                ...docs,
                { partyDocumentRequirementId: null, documentTypeId: t.id, name: t.name, isRequired: true },
              ]);
          }}
        >
          <option value="">+ Another document type…</option>
          {otherTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      ) : null}
      {oldItems.length ? (
        <div role="note" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
          <p className="font-medium">Typed on the earlier version of this quotation</p>
          <ul className="mt-1 list-disc pl-5">
            {oldItems.map((x) => (
              <li key={x.text}>{x.text}</li>
            ))}
          </ul>
          <p className="mt-1 text-caption text-fg-muted">
            Tick the matching documents above; these typed items are not saved again.
          </p>
          <button type="button" className={clsx(linkBtn, 'mt-1')} onClick={() => onLegacy([])}>
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}

const grid = 'form-grid max-w-3xl';

export interface TemplateChoice {
  id: string;
  label: string;
}

export function ProposalSection({
  value: p,
  onChange,
  templates,
  template,
  onTemplate,
  templatesNote,
  open,
  onToggle,
  missing,
  currency,
  validUntil,
  paymentDays,
  savedBank,
  enabled = true,
}: {
  value: Proposal;
  onChange: (p: Proposal) => void;
  /** Active server templates (BE-142); the picker is left out without `onTemplate`. */
  templates?: TemplateChoice[];
  template?: string;
  onTemplate?: (id: string) => void;
  templatesNote?: ReactNode;
  open: ReadonlySet<SubKey>;
  onToggle: (k: SubKey) => void;
  missing?: string[];
  currency: string;
  validUntil: string;
  paymentDays: string;
  /** The saved, masked remittance account (when the account list cannot be read). */
  savedBank?: string;
  enabled?: boolean;
}) {
  const set = <K extends keyof Proposal>(k: K, v: Proposal[K]) => onChange({ ...p, [k]: v });
  const warehouses = useWarehouseList(enabled);
  const banks = useRemittanceBanks(enabled);
  const bank = banks.data.find((b) => b.id === p.bankId);
  const warehouse = warehouses.data.find((w) => w.id === p.warehouseId);
  const sum = summaries(p, {
    currency,
    validUntil,
    paymentDays,
    bank: bank ? bankLabel(bank) : p.bankId ? savedBank || 'Chosen' : '',
    warehouse: warehouse?.name,
  });
  const listId = useId();
  const sub = (k: SubKey, title: string, body: ReactNode) => (
    <Sub k={k} title={title} summary={sum[k]} open={open.has(k)} onToggle={onToggle}>
      {body}
    </Sub>
  );
  const warehouseOpts = [
    { value: '', label: 'Not chosen' },
    ...warehouses.data.map((w) => ({ value: w.id, label: w.name })),
    ...(p.warehouseId && !warehouse
      ? [{ value: p.warehouseId, label: p.warehouseName || 'Saved warehouse' }]
      : []),
  ];
  return (
    <div className="space-y-4">
      {onTemplate ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span id={`${listId}-from`} className="text-body-s font-medium text-fg">
            Start from
          </span>
          {templates?.length ? (
            <div role="group" aria-labelledby={`${listId}-from`} className="flex flex-wrap gap-1.5">
              {templates.map((t) => {
                const on = template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onTemplate(t.id)}
                    className={clsx(
                      'inline-flex h-8 items-center rounded-full border px-3.5 text-body-s font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30',
                      on
                        ? 'border-fg bg-fg text-surface'
                        : 'border-border bg-surface text-fg-secondary hover:border-border-strong hover:text-fg',
                    )}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-caption text-fg-muted">
              {templatesNote ?? 'No quotation templates yet.'}
            </span>
          )}
        </div>
      ) : null}
      {missing?.length ? (
        <p className="text-caption text-fg-muted" role="status">
          Not added: {missing.join(', ')}.
        </p>
      ) : null}

      <div className="divide-y divide-border rounded-xl border border-border">
        {sub(
          'req',
          'Requirements',
          <div className={grid}>
            <SelectField
              label="Start"
              value={p.startNote === '' ? 'date' : p.startNote}
              onChange={(e) =>
                set('startNote', (e.target.value === 'date' ? '' : e.target.value) as StartNote)
              }
              options={[
                { value: 'date', label: 'On a date' },
                { value: 'Tentative', label: 'Tentative date' },
                { value: 'Immediate', label: 'Immediate' },
              ]}
            />
            {p.startNote === 'Immediate' ? (
              <ReadOnlyField label="Start date" value="Immediately" />
            ) : (
              <DateField label="Start date" value={p.startDate} onChange={(v) => set('startDate', v)} />
            )}
            <TextField
              label="Cargo type"
              className={fullRow}
              placeholder="e.g. Canned food, fresh produce, machinery"
              value={p.cargo}
              onChange={(e) => set('cargo', e.target.value)}
            />
            <TextField
              label="Volume"
              inputMode="decimal"
              disabled={p.volumeUnit === 'TBD'}
              placeholder={p.volumeUnit === 'TBD' ? 'To be decided' : ''}
              value={p.volumeUnit === 'TBD' ? '' : p.volume}
              onChange={(e) => set('volume', e.target.value)}
            />
            <SelectField
              label="Volume unit"
              value={p.volumeUnit}
              onChange={(e) => set('volumeUnit', e.target.value)}
              options={opts(VOLUME_UNITS, p.volumeUnit, 'Choose…')}
            />
            <SelectField
              label="Storage condition"
              value={p.condition}
              onChange={(e) => set('condition', e.target.value)}
              options={opts(CONDITIONS, p.condition, 'Choose…')}
            />
            <TextField
              label="Expected duration (months)"
              inputMode="numeric"
              value={p.durationMonths}
              onChange={(e) => set('durationMonths', e.target.value.replace(/[^\d.]/g, ''))}
            />
          </div>,
        )}
        {sub(
          'facility',
          'Offered facility',
          <div className={grid}>
            {warehouses.allowed || p.warehouseId ? (
              <SelectField
                label="Warehouse"
                value={p.warehouseId}
                onChange={(e) => {
                  const w = warehouses.data.find((x) => x.id === e.target.value);
                  onChange({ ...p, warehouseId: e.target.value, warehouseName: w?.name ?? '' });
                }}
                options={warehouseOpts}
                disabled={!warehouses.allowed}
              />
            ) : null}
            <SelectField
              label="Storage type"
              value={p.storageType}
              onChange={(e) => set('storageType', e.target.value)}
              options={opts(STORAGE_TYPES, p.storageType, 'Choose…')}
            />
            <SelectField
              label="Handling by"
              value={p.handling}
              onChange={(e) => set('handling', e.target.value)}
              options={opts(HANDLING, p.handling, 'Choose…')}
            />
            <TextField
              label="Pallet spec"
              placeholder="e.g. 100 × 120 × 150 cm, below 800 kg"
              value={p.palletSpec}
              onChange={(e) => set('palletSpec', e.target.value)}
            />
            <TextField
              label="Facility notes"
              className={fullRow}
              placeholder="e.g. Dedicated bay, racked area"
              value={p.location}
              onChange={(e) => set('location', e.target.value)}
            />
          </div>,
        )}
        {sub(
          'scope',
          'Scope of services',
          <div className="grid max-w-3xl gap-6 md:grid-cols-2">
            <Checklist label="Included" items={p.inclusions} onChange={(xs) => set('inclusions', xs)} />
            <Checklist label="Excluded" items={p.exclusions} onChange={(xs) => set('exclusions', xs)} />
          </div>,
        )}
        {sub(
          'cond',
          'Commercial conditions',
          <div className={grid}>
            <TextField
              label={`Minimum billing (${currency})`}
              inputMode="decimal"
              value={p.minBilling}
              onChange={(e) => set('minBilling', e.target.value.replace(/[^\d.,]/g, ''))}
            />
            <SelectField
              label="Minimum billing per"
              value={p.minBillingPer || 'month'}
              onChange={(e) => set('minBillingPer', e.target.value)}
              options={opts(BILLING_PERIODS, p.minBillingPer).map((o) => ({
                ...o,
                label: o.label[0]!.toUpperCase() + o.label.slice(1),
              }))}
            />
            <SelectField
              label="Invoice cycle"
              value={p.invoiceCycle}
              onChange={(e) => set('invoiceCycle', e.target.value)}
              options={opts(INVOICE_CYCLES, p.invoiceCycle, 'Choose…')}
            />
            <ReadOnlyField
              label="Payment"
              value={paymentDays ? `Within ${paymentDays} days of the invoice date` : 'Not set'}
              hint="Payment terms (days) under Details."
            />
            <label className={clsx(fullRow, 'flex cursor-pointer items-start gap-2.5 text-body-s text-fg')}>
              <input
                type="checkbox"
                checked={p.releaseCondition}
                onChange={(e) =>
                  onChange({ ...p, releaseCondition: e.target.checked, releaseText: undefined })
                }
                className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand)]"
              />
              <span>
                <span className="font-medium">Goods release condition.</span>{' '}
                {p.releaseText || RELEASE_SENTENCE}
              </span>
            </label>
            <p className={clsx(fullRow, 'text-caption text-fg-muted')}>
              All rates are in {currency} and exclude VAT; VAT is added on the invoice.
            </p>
          </div>,
        )}
        {sub(
          'bank',
          'Payment and banking',
          <div className={grid}>
            {banks.allowed ? (
              <SelectField
                label="Remittance bank account"
                className={fullRow}
                value={p.bankId}
                onChange={(e) => set('bankId', e.target.value)}
                hint="Printed on the quotation so the customer knows where to pay. Account numbers show masked."
                options={[
                  { value: '', label: 'Not shown on the quotation' },
                  ...banks.data.map((b) => ({ value: b.id, label: bankLabel(b) })),
                  ...(p.bankId && !bank ? [{ value: p.bankId, label: savedBank || 'Saved account' }] : []),
                ]}
              />
            ) : (
              <ReadOnlyField
                label="Remittance bank account"
                className={fullRow}
                value={p.bankId ? savedBank || 'Chosen' : 'Not shown on the quotation'}
                hint="Choosing the account needs access to the company bank account list."
              />
            )}
          </div>,
        )}
        {sub(
          'docs',
          'Required documents',
          <DocumentPicker
            docs={p.docs}
            legacy={p.documents}
            onChange={(d) => set('docs', d)}
            onLegacy={(d) => set('documents', d)}
          />,
        )}
        {sub(
          'terms',
          'General terms',
          <ClauseList clauses={p.clauses} validUntil={validUntil} onChange={(cs) => set('clauses', cs)} />,
        )}
      </div>
    </div>
  );
}
