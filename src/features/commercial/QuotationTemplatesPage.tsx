import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import clsx from 'clsx';
import { Badge } from '@/shared/ui/Badge';
import { ButtonLink } from '@/shared/ui/Button';
import { DataTable } from '@/shared/ui/DataTable';
import { DocumentForm, FormFooter } from '@/shared/ui/DocumentForm';
import { NumberedSection, numberedForm } from '@/shared/ui/FormExtras';
import { TextField, inputClasses } from '@/shared/ui/Field';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { actionsColumn } from '@/shared/ui/RowActions';
import { ErrorNote } from '@/features/master-data/master-ui';
import { COM, comPath, useComCan, useComGet, useComWrite, type Quotation } from './commercial-api';
import { ProposalSection, type SubKey } from './ProposalSection';
import { emptyProposal, type Proposal } from './proposal-format';
import { fromQuotation, fromTemplate, templateBody } from './proposal-structured';
import {
  CHARGE_KINDS,
  chargeKindLabel,
  useQuotationTemplates,
  type QuotationTemplateDto,
  type TemplateLine,
} from './proposal-api';
import { withStd } from './proposal-apply';
import { useServiceList } from './PricedLines';
import { useCompanyCurrency } from './entry-defaults';

/**
 * Quotation templates (BE-142): GET/POST /commercial/quotation-templates, PUT /{id}, POST /{id}/activate
 * and /deactivate (commercial.config.view / commercial.config.manage). A template carries the proposal
 * defaults, ordered clauses, required documents, remittance bank, warehouse, validity and the lines
 * (with charge kind). The quotation editors offer the active ones under "Start from".
 * The list response nests {template, lines}, so this is its own page rather than the generic master page.
 */
export function QuotationTemplatesPage() {
  const can = useComCan();
  const templates = useQuotationTemplates();
  const write = useComWrite();
  const toast = useToast();
  const manage = can('config.manage');
  if (!templates.allowed)
    return (
      <div>
        <PageHeader title="Quotation templates" />
        <StatusMessage kind="denied" title="You do not have permission to view quotation templates" />
      </div>
    );
  const life = (t: QuotationTemplateDto, to: 'activate' | 'deactivate') =>
    write.mutate(
      {
        method: 'post',
        path: `${COM}/quotation-templates/${encodeURIComponent(t.template.id)}/${to}`,
        body: { concurrencyStamp: t.template.concurrencyStamp, reason: null },
      },
      {
        onSuccess: () => {
          toast({ title: `${t.template.name} ${to === 'activate' ? 'activated' : 'deactivated'}` });
          void templates.refetch();
        },
      },
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Quotation templates"
        description="Ready-made proposals — requirements, scope, conditions, documents, terms and lines — that fill a quotation in one click."
        actions={
          manage ? (
            <ButtonLink to="/crm/quotation-templates/new" icon={<Plus aria-hidden="true" />}>
              New template
            </ButtonLink>
          ) : undefined
        }
      />
      {templates.error ? <ErrorNote error={templates.error} /> : null}
      {write.error ? <ErrorNote error={write.error} /> : null}
      <DataTable
        caption="Quotation templates"
        rows={templates.data ?? []}
        loading={templates.isPending}
        rowKey={(t) => t.template.id}
        emptyTitle="No quotation templates yet"
        columns={[
          {
            key: 'n',
            header: 'Name',
            cell: (t) => (
              <div>
                <span className="font-medium">{t.template.name}</span>
                <span className="block text-caption text-fg-muted">{t.template.code}</span>
              </div>
            ),
          },
          { key: 'v', header: 'Valid for', cell: (t) => `${t.template.defaultValidityDays} days` },
          { key: 'l', header: 'Lines', align: 'right', cell: (t) => String(t.lines.length) },
          {
            key: 's',
            header: 'Status',
            cell: (t) => (
              <Badge tone={t.template.isActive ? 'success' : 'neutral'}>
                {t.template.isActive ? 'Active' : 'Inactive'}
              </Badge>
            ),
          },
          actionsColumn<QuotationTemplateDto>(
            (t) => t.template.name,
            (t) =>
              manage
                ? [
                    {
                      kind: 'edit',
                      to: '/crm/quotation-templates/$id',
                      params: { id: t.template.id },
                    },
                    t.template.isActive
                      ? { kind: 'deactivate', onClick: () => life(t, 'deactivate'), busy: write.isPending }
                      : { kind: 'activate', onClick: () => life(t, 'activate'), busy: write.isPending },
                  ]
                : [],
          ),
        ]}
      />
    </div>
  );
}

interface LineRow {
  key: number;
  serviceId: string;
  servicePackageId: string;
  quantity: string;
  uom: string;
  chargeKind: string;
  rateDisplayText: string;
  remarks: string;
}
let seq = 1;
const blankRow = (): LineRow => ({
  key: seq++,
  serviceId: '',
  servicePackageId: '',
  quantity: '1',
  uom: '',
  chargeKind: '',
  rateDisplayText: '',
  remarks: '',
});
const rowFrom = (l: TemplateLine): LineRow => ({
  ...blankRow(),
  serviceId: l.serviceId ?? '',
  servicePackageId: l.servicePackageId ?? '',
  quantity: String(l.defaultQuantity ?? 1),
  uom: l.uomCode ?? '',
  chargeKind: l.chargeKind ?? '',
  rateDisplayText: l.rateDisplayText ?? '',
  remarks: l.remarks ?? '',
});

/** New template (optionally from a quotation: `?from=<quotation id>`) or edit one. */
export function QuotationTemplateEditorPage() {
  const { id } = useParams({ strict: false });
  const search = useSearch({ strict: false }) as { from?: unknown };
  const from = typeof search.from === 'string' ? search.from : '';
  const can = useComCan();
  const manage = can('config.manage');
  const templates = useQuotationTemplates(!!id);
  const source = useComGet<Quotation>(comPath('quotations', from), manage && !!from && !id);
  const crumbs = [{ label: 'Quotation templates', to: '/crm/quotation-templates' }];
  const title = id ? 'Edit quotation template' : 'New quotation template';
  if (!manage)
    return (
      <div>
        <PageHeader title={title} crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change quotation templates" />
      </div>
    );
  if (id) {
    if (templates.error) return <ErrorNote error={templates.error} />;
    if (!templates.data) return <StatusMessage kind="loading" title="Loading template…" />;
    const t = templates.data.find((x) => x.template.id === id);
    if (!t) return <StatusMessage kind="error" title="This template was not found" />;
    return <TemplateForm key={t.template.concurrencyStamp} existing={t} crumbs={crumbs} title={title} />;
  }
  if (from) {
    if (source.error) return <ErrorNote error={source.error} />;
    if (!source.data) return <StatusMessage kind="loading" title="Reading the quotation…" />;
    return <TemplateForm source={source.data} crumbs={crumbs} title={title} />;
  }
  return <TemplateForm crumbs={crumbs} title={title} />;
}

function TemplateForm({
  existing,
  source,
  crumbs,
  title,
}: {
  existing?: QuotationTemplateDto;
  source?: Quotation;
  crumbs: { label: string; to?: string }[];
  title: string;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const services = useServiceList(true);
  const currency = useCompanyCurrency() || 'AED';
  const [h, setH] = useState(() => ({
    code: existing?.template.code ?? '',
    name: existing?.template.name ?? (source ? `From quotation ${source.quotationNumber}` : ''),
    days: String(existing?.template.defaultValidityDays ?? 30),
  }));
  const [proposal, setProposal] = useState<Proposal>(() =>
    withStd(
      existing
        ? fromTemplate(existing).proposal
        : source
          ? { ...fromQuotation(source), notes: '' }
          : { ...emptyProposal(), clauses: [{ kind: 'validity', text: '', title: 'Validity' }] },
    ),
  );
  const [rows, setRows] = useState<LineRow[]>(() =>
    existing
      ? [...existing.lines].sort((a, b) => Number(a.lineOrder ?? 0) - Number(b.lineOrder ?? 0)).map(rowFrom)
      : source
        ? source.lines.map((l) =>
            rowFrom({
              serviceId: l.serviceId,
              defaultQuantity: l.quantity,
              uomCode: l.unitOfMeasure,
              chargeKind: l.chargeKind,
              rateDisplayText: l.rateDisplayText,
              remarks: l.remarks ?? null,
            }),
          )
        : [],
  );
  const [open, setOpen] = useState<ReadonlySet<SubKey>>(() => new Set<SubKey>(['req']));
  const setRow = (key: number, patch: Partial<LineRow>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const svc = services.data ?? [];
  const rules = () => ({
    code: !existing && !h.code.trim() && 'Give the template a short code.',
    name: !h.name.trim() && 'Give the template a name.',
    days: !(Number(h.days) > 0) && 'Enter how many days a quotation from it is valid.',
    lines:
      rows.some((r) => !r.servicePackageId && !r.serviceId) &&
      'Choose the service on every line, or remove the empty line.',
  });
  const v = useFormValidation(rules(), { serverError: write.error });
  const dirty = useDirty({ h, proposal, rows });
  const save = () => {
    if (write.isPending || !v.validate(rules())) return;
    const lines = rows.map((r) => ({
      serviceId: r.servicePackageId ? null : r.serviceId,
      servicePackageId: r.servicePackageId || null,
      defaultQuantity: Number(r.quantity) > 0 ? Number(r.quantity) : 1,
      uomCode: r.uom || svc.find((s) => s.id === r.serviceId)?.uomCode || 'UNIT',
      remarks: r.remarks.trim() || null,
      chargeKind: r.chargeKind || null,
      rateDisplayText: r.rateDisplayText.trim() || null,
      minimumCharge: null,
      chargingPeriod: null,
    }));
    const common = {
      name: h.name.trim(),
      defaultValidityDays: Number(h.days),
      lines,
      ...templateBody(proposal),
    };
    const t = existing?.template;
    write.mutate(
      t
        ? {
            method: 'put',
            path: `${COM}/quotation-templates/${encodeURIComponent(t.id)}`,
            body: {
              ...common,
              divisionId: t.divisionId ?? null,
              commercialTermsId: t.commercialTermsId ?? null,
              printFormatId: t.printFormatId ?? null,
              concurrencyStamp: t.concurrencyStamp,
            },
          }
        : {
            method: 'post',
            path: `${COM}/quotation-templates`,
            body: {
              ...common,
              code: h.code.trim(),
              divisionId: null,
              commercialTermsId: null,
              printFormatId: null,
            },
          },
      {
        onSuccess: () => {
          toast({ title: `Template ${h.name.trim()} saved` });
          void navigate({ to: '/crm/quotation-templates' });
        },
      },
    );
  };
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={title} crumbs={crumbs} />
      <DocumentForm
        aria-label={title}
        className={numberedForm}
        {...v.formProps}
        errorSummary={v.summary}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error && !v.items.length ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              saveDraft={{ label: 'Save template', submit: true, busy: write.isPending }}
              cancel={{ to: '/crm/quotation-templates' }}
            />
          </div>
        }
      >
        <NumberedSection title="Template">
          {existing ? (
            <TextField label="Code" value={existing.template.code} readOnly />
          ) : (
            <TextField
              label="Code"
              name="code"
              required
              value={h.code}
              error={v.error('code')}
              onChange={(e) => setH((o) => ({ ...o, code: e.target.value }))}
              hint="Short and unique, e.g. AMBIENT."
            />
          )}
          <TextField
            label="Name"
            name="name"
            required
            value={h.name}
            error={v.error('name')}
            onChange={(e) => setH((o) => ({ ...o, name: e.target.value }))}
            hint="Shown on the “Start from” buttons."
          />
          <TextField
            label="Valid for (days)"
            name="days"
            required
            inputMode="numeric"
            value={h.days}
            error={v.error('days')}
            onChange={(e) => setH((o) => ({ ...o, days: e.target.value.replace(/[^\d]/g, '') }))}
          />
        </NumberedSection>
        <NumberedSection
          wide
          title="Lines"
          description="Prices are looked up for each customer when the template is used."
        >
          <div data-field-name="lines" className="space-y-2">
            {v.error('lines') ? (
              <p role="alert" className="text-caption font-medium text-danger">
                {v.error('lines')}
              </p>
            ) : null}
            {rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-body-s">
                  <caption className="sr-only">Template lines</caption>
                  <thead>
                    <tr className="text-left text-caption text-fg-muted">
                      <th className="p-1.5 font-medium">Service</th>
                      <th className="w-20 p-1.5 font-medium">Quantity</th>
                      <th className="w-40 p-1.5 font-medium">Charge</th>
                      <th className="p-1.5 font-medium">Rate text</th>
                      <th className="p-1.5 font-medium">Note</th>
                      <th className="w-10 p-1.5">
                        <span className="sr-only">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.key} className="align-top">
                        <td className="p-1.5">
                          {r.servicePackageId ? (
                            <span className="inline-block pt-2">Service package</span>
                          ) : (
                            <select
                              aria-label={`Service line ${i + 1}`}
                              className={clsx(inputClasses, 'h-9')}
                              value={r.serviceId}
                              onChange={(e) => {
                                const s = svc.find((x) => x.id === e.target.value);
                                setRow(r.key, { serviceId: e.target.value, uom: s?.uomCode ?? r.uom });
                              }}
                            >
                              <option value="">Choose…</option>
                              {svc
                                .filter((s) => s.status === 'Active' || s.id === r.serviceId)
                                .map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.code} · {s.name}
                                  </option>
                                ))}
                            </select>
                          )}
                        </td>
                        <td className="p-1.5">
                          <input
                            aria-label={`Quantity line ${i + 1}`}
                            inputMode="decimal"
                            className={clsx(inputClasses, 'h-9 text-right')}
                            value={r.quantity}
                            onChange={(e) =>
                              setRow(r.key, { quantity: e.target.value.replace(/[^\d.]/g, '') })
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            aria-label={`Charge line ${i + 1}`}
                            className={clsx(inputClasses, 'h-9')}
                            value={r.chargeKind}
                            onChange={(e) => setRow(r.key, { chargeKind: e.target.value })}
                          >
                            <option value="">Not set</option>
                            {CHARGE_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {chargeKindLabel(k)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            aria-label={`Rate text line ${i + 1}`}
                            placeholder="e.g. On request"
                            className={clsx(inputClasses, 'h-9')}
                            value={r.rateDisplayText}
                            onChange={(e) => setRow(r.key, { rateDisplayText: e.target.value })}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            aria-label={`Note line ${i + 1}`}
                            className={clsx(inputClasses, 'h-9')}
                            value={r.remarks}
                            onChange={(e) => setRow(r.key, { remarks: e.target.value })}
                          />
                        </td>
                        <td className="p-1.5">
                          <button
                            type="button"
                            aria-label={`Remove line ${i + 1}`}
                            className="inline-flex size-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-muted hover:text-fg"
                            onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                          >
                            <Trash2 aria-hidden="true" className="size-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-body-s text-fg-muted">No lines — the template fills only the proposal.</p>
            )}
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-body-s font-medium text-fg-secondary hover:bg-surface-muted hover:text-fg"
              onClick={() => setRows((rs) => [...rs, blankRow()])}
            >
              <Plus aria-hidden="true" className="size-4" /> Add line
            </button>
          </div>
        </NumberedSection>
        <NumberedSection wide title="Proposal" description="What a quotation from this template starts with.">
          <ProposalSection
            value={proposal}
            onChange={setProposal}
            open={open}
            onToggle={(k) =>
              setOpen((s) => {
                const n = new Set(s);
                if (n.has(k)) n.delete(k);
                else n.add(k);
                return n;
              })
            }
            currency={currency}
            validUntil=""
            paymentDays=""
          />
        </NumberedSection>
      </DocumentForm>
    </div>
  );
}
