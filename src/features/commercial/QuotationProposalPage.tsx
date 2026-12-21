import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { DocumentForm, FormFooter, fullRow } from '@/shared/ui/DocumentForm';
import { NumberedSection, numberedForm } from '@/shared/ui/FormExtras';
import { TextareaField } from '@/shared/ui/Field';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LinesNote } from '@/shared/ui/LineItems';
import { comPath, useComCan, useComGet, useComWrite, type Quotation } from './commercial-api';
import { ProposalSection, type SubKey } from './ProposalSection';
import type { Proposal } from './proposal-format';
import { fromQuotation, fromTemplate, updateBody } from './proposal-structured';
import { bankLabel, useQuotationTemplates } from './proposal-api';
import { templatesNote, withStd } from './proposal-apply';
import { quoteLinesEditable } from './quote-lines';

/**
 * Edit the proposal of a draft quotation (COMMERCIAL-006): requirements, facility, scope, conditions,
 * remittance bank, required documents and ordered terms — PUT /commercial/quotations/{id} with the
 * structured fields. Fields left empty are cleared explicitly (the server keeps omitted ones). A legacy
 * quotation (proposal saved as text) opens with its text read into the sections and is saved structured.
 */
export function QuotationProposalPage() {
  const { id } = useParams({ strict: false });
  const qid = String(id ?? '');
  const can = useComCan();
  const allowed = can('quotation.manage');
  const self = comPath('quotations', qid);
  const q = useComGet<Quotation>(self, !!qid && allowed);
  const crumbs = [
    { label: 'Quotations', to: '/crm/quotations' },
    ...(q.data ? [{ label: q.data.quotationNumber, to: `/crm/quotations/${qid}` }] : []),
  ];
  if (!allowed)
    return (
      <div>
        <PageHeader title="Edit proposal" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change quotations" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Edit proposal" crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  if (!q.data) return <StatusMessage kind="loading" title="Loading quotation…" />;
  if (!quoteLinesEditable(q.data.status))
    return (
      <div>
        <PageHeader title="Edit proposal" crumbs={crumbs} />
        <StatusMessage
          kind="empty"
          title="Only a draft quotation can be changed"
          description="Create a new revision to change the proposal."
        />
      </div>
    );
  return (
    <Editor
      key={q.data.concurrencyStamp}
      x={q.data}
      crumbs={crumbs}
      canManageTemplates={can('config.manage')}
    />
  );
}

function Editor({
  x,
  crumbs,
  canManageTemplates,
}: {
  x: Quotation;
  crumbs: { label: string; to?: string }[];
  canManageTemplates: boolean;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const [proposal, setProposal] = useState<Proposal>(() => withStd(fromQuotation(x)));
  const [open, setOpen] = useState<ReadonlySet<SubKey>>(() => new Set<SubKey>(['req']));
  const [template, setTemplate] = useState('');
  const templates = useQuotationTemplates();
  const active = (templates.data ?? []).filter((t) => t.template.isActive);
  const v = useFormValidation({}, { serverError: write.error });
  const dirty = useDirty({ proposal });
  const back = () => void navigate({ to: '/crm/quotations/$id', params: { id: x.id } });
  const save = () => {
    if (write.isPending) return;
    write.mutate(
      {
        method: 'put',
        path: comPath('quotations', x.id),
        body: {
          contactPerson: x.contactPerson,
          contactEmail: x.contactEmail,
          contactPhone: x.contactPhone,
          currency: x.currency,
          validFrom: x.validFrom,
          validUntil: x.validUntil,
          paymentTermsDays: x.paymentTermsDays,
          concurrencyStamp: x.concurrencyStamp,
          ...updateBody(proposal, x.validUntil, x),
        },
      },
      {
        onSuccess: () => {
          toast({ title: 'Proposal saved' });
          back();
        },
      },
    );
  };
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={`Proposal for quotation ${x.quotationNumber}`} crumbs={crumbs} />
      <DocumentForm
        aria-label="Edit proposal"
        className={numberedForm}
        {...v.formProps}
        errorSummary={v.summary}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              saveDraft={{ label: 'Save proposal', submit: true, busy: write.isPending }}
              cancel={{ to: `/crm/quotations/${x.id}` }}
            />
          </div>
        }
      >
        <NumberedSection
          wide
          title="Proposal"
          description="Requirements, scope, conditions, bank, documents and terms. A template here replaces the proposal; the lines stay as they are."
        >
          <ProposalSection
            value={proposal}
            onChange={setProposal}
            templates={active.map((t) => ({ id: t.template.id, label: t.template.name }))}
            template={template}
            onTemplate={(tid) => {
              const dto = active.find((t) => t.template.id === tid);
              if (!dto) return;
              setTemplate(tid);
              setProposal(withStd({ ...fromTemplate(dto).proposal, notes: proposal.notes }));
            }}
            templatesNote={templatesNote(templates.allowed, canManageTemplates)}
            open={open}
            onToggle={(k) =>
              setOpen((s) => {
                const n = new Set(s);
                if (n.has(k)) n.delete(k);
                else n.add(k);
                return n;
              })
            }
            currency={x.currency || 'AED'}
            validUntil={x.validUntil}
            paymentDays={String(x.paymentTermsDays ?? '')}
            savedBank={x.remittanceBankAccount ? bankLabel(x.remittanceBankAccount) : undefined}
          />
          {!x.proposalDetails && (x.remarks?.trim() || x.commercialTerms?.trim()) ? (
            <LinesNote>
              This quotation was written before the structured proposal. Its text has been read into the
              sections above — check them, then save.
            </LinesNote>
          ) : null}
        </NumberedSection>
        <NumberedSection title="Notes">
          <TextareaField
            label="Notes"
            className={fullRow}
            rows={3}
            value={proposal.notes}
            hint="Printed after the proposal sections."
            onChange={(e) => setProposal((p) => ({ ...p, notes: e.target.value }))}
          />
        </NumberedSection>
      </DocumentForm>
    </div>
  );
}
