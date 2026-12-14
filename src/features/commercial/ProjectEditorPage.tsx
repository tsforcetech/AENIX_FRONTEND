import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { DocumentForm, FormFooter, fullRow } from '@/shared/ui/DocumentForm';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { DateField, MoreDetails, NumberedSection, ReadOnlyField, numberedForm } from '@/shared/ui/FormExtras';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { DOCUMENT_SHORTCUTS, ShortcutsButton } from '@/shared/ui/shortcuts';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { mutateNumbered, type Row } from '@/features/ops-shared/ops-ui';
import {
  CURRENCY,
  comPath,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
} from './commercial-api';
import {
  BILLING_PROFILE,
  CONTRACTS,
  DIVISION,
  EMPLOYEE,
  PROJECTS,
  PROJECT_TYPE,
  type Contract,
  type Project,
  type ProjectOverview,
} from './contract-api';
import { CustomerCard, useCustomerDetail } from './PricedLines';
import { CustomerPick } from './CustomerPick';
import { useCompanyCurrency } from './entry-defaults';

/** CustomerProjectDto fields the form edits (the overview returns the whole DTO). */
type ProjectRow = Project & {
  projectTypeId?: string | null;
  divisionId?: string | null;
  externalCustomerReference?: string | null;
  description?: string | null;
  projectManagerEmployeeId?: string | null;
  billingProfileId?: string | null;
};

const crumbs = [{ label: 'Customer projects', to: '/crm/projects' }];

/** New project (`/crm/projects/new`). */
export function NewProjectPage() {
  const can = useComCan();
  if (!can('project.manage'))
    return (
      <div>
        <PageHeader title="New project" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to create projects" />
      </div>
    );
  return <ProjectEditor />;
}

/** Edit a project (`/crm/projects/$id/edit`). */
export function EditProjectPage() {
  const { id } = useParams({ strict: false });
  const pid = String(id ?? '');
  const can = useComCan();
  const q = useComGet<ProjectOverview>(
    `${comPath('projects', pid)}/overview`,
    !!pid && can('project.view') && can('project.manage'),
  );
  if (!can('project.manage'))
    return (
      <div>
        <PageHeader title="Edit project" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change projects" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Edit project" crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  const p = q.data?.project;
  if (!p || p.id !== pid) return <StatusMessage kind="loading" title="Loading project…" />;
  return <ProjectEditor key={p.concurrencyStamp} p={p as ProjectRow} />;
}

const num = (v: string) => (v.trim() === '' ? null : Number(v));

/**
 * The project as one document form (UX-008-B): POST /projects (CreateCustomerProjectRequest) or
 * PUT /projects/{id} (UpdateCustomerProjectRequest). Sections: 1 Customer · 2 Details · 3 Estimates ·
 * 4 Notes, with division and billing profile under "More details". The estimated cost is offered only
 * with commercial.project.cost_manage (otherwise sent as null, as before).
 */
function ProjectEditor({ p }: { p?: ProjectRow }) {
  const can = useComCan();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const companyCurrency = useCompanyCurrency();
  const cost = can('project.cost_manage');
  const s = (x: unknown) => (x == null ? '' : String(x));
  const [f, setF] = useState(() => ({
    projectName: s(p?.projectName),
    customerId: s(p?.customerId),
    contractId: s(p?.contractId),
    projectTypeId: s(p?.projectTypeId),
    startDate: p?.startDate?.slice(0, 10) ?? today(),
    endDate: p?.endDate?.slice(0, 10) ?? '',
    currency: s(p?.currency),
    estimatedRevenue: s(p?.estimatedRevenue),
    estimatedCost: s(p?.estimatedCost),
    divisionId: s(p?.divisionId),
    projectManagerEmployeeId: s(p?.projectManagerEmployeeId),
    billingProfileId: s(p?.billingProfileId),
    externalCustomerReference: s(p?.externalCustomerReference),
    description: s(p?.description),
  }));
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const text = (k: keyof typeof f, label: string, extra: Record<string, unknown> = {}) => (
    <TextField
      label={label}
      name={k}
      value={f[k]}
      onChange={(e) => set(k)(e.target.value)}
      error={check.error(k)}
      {...extra}
    />
  );
  const currency = f.currency || companyCurrency;
  const customer = useCustomerDetail(p ? '' : f.customerId, !p);
  const contracts = useComGet<Paged<Contract>>(
    withQuery(CONTRACTS, { customerId: f.customerId, page: '1', pageSize: '100' }),
    !!f.customerId && can('contract.view'),
  );
  const options = (contracts.data?.items ?? [])
    .filter((c) => c.customerId === f.customerId)
    .map((c) => ({ value: c.id, label: `${c.contractNumber} · ${c.contractName} · ${words(c.status)}` }));

  const rev = num(f.estimatedRevenue);
  const cst = cost ? num(f.estimatedCost) : null;
  // The form's checks (unchanged), per field so they show as you go and in the error summary (UX-008-A).
  const check = useFormValidation(
    {
      customerId: !p && !f.customerId && 'Choose the customer.',
      projectName: !f.projectName.trim() && 'Enter the project name.',
      startDate: !f.startDate && 'Enter the start date.',
      endDate:
        !!f.endDate && !!f.startDate && f.endDate < f.startDate && 'The end date is before the start date.',
      currency: !currency && 'Choose the currency.',
      estimatedRevenue: rev != null && !(rev >= 0) && 'Estimates cannot be negative.',
      estimatedCost: cst != null && !(cst >= 0) && 'Estimates cannot be negative.',
    },
    { serverError: write.error },
  );
  const dirty = useDirty(f);

  const save = () => {
    if (write.isPending) return;
    if (!check.validate()) return;
    const body = {
      projectName: f.projectName.trim(),
      contractId: f.contractId || null,
      projectTypeId: f.projectTypeId || null,
      divisionId: f.divisionId || null,
      externalCustomerReference: f.externalCustomerReference.trim() || null,
      description: f.description.trim() || null,
      startDate: f.startDate,
      endDate: f.endDate || null,
      projectManagerEmployeeId: f.projectManagerEmployeeId || null,
      currency,
      estimatedRevenue: rev,
      estimatedCost: cst,
      billingProfileId: f.billingProfileId || null,
    };
    const open = (id: string) => void navigate({ to: '/crm/projects/$id', params: { id } });
    if (p) {
      write.mutate(
        {
          method: 'put',
          path: comPath('projects', p.id),
          body: { ...body, concurrencyStamp: p.concurrencyStamp },
        },
        {
          onSuccess: () => {
            toast({ title: 'Project saved' });
            open(p.id);
          },
        },
      );
      return;
    }
    mutateNumbered(
      write,
      'PRJ',
      (n) => ({
        method: 'post',
        path: PROJECTS,
        body: { projectCode: n, customerId: f.customerId, ...body },
      }),
      {
        onSuccess: (r: Row | undefined) => {
          toast({ title: 'Project saved as draft' });
          if (r?.id) open(String(r.id));
        },
      },
    );
  };

  const title = p ? `Edit ${p.projectCode}` : 'New project';
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title={title}
        crumbs={p ? [...crumbs, { label: p.projectCode, to: `/crm/projects/${p.id}` }] : crumbs}
        description={
          p
            ? undefined
            : 'Groups the orders and jobs of one customer engagement. Link a contract to use its prices.'
        }
      />
      <DocumentForm
        aria-label={title}
        className={numberedForm}
        {...check.formProps}
        errorSummary={check.summary}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error && !check.items.length ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              extra={<ShortcutsButton shortcuts={DOCUMENT_SHORTCUTS} />}
              saveDraft={{ label: p ? 'Save changes' : 'Save as draft', submit: true, busy: write.isPending }}
              cancel={p ? { to: '/crm/projects/$id', params: { id: p.id } } : { to: '/crm/projects' }}
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          {p ? (
            <ReadOnlyField
              label="Customer"
              value={[p.customerCode, p.customerName].filter(Boolean).join(' · ')}
              hint="The customer of a project cannot be changed."
              className={fullRow}
            />
          ) : (
            <>
              <CustomerPick
                required
                value={f.customerId}
                error={check.error('customerId')}
                onChange={(v) => setF((x) => ({ ...x, customerId: v, contractId: '' }))}
              />
              {customer.data ? (
                <div className={fullRow}>
                  <CustomerCard c={customer.data} />
                </div>
              ) : null}
            </>
          )}
          {can('contract.view') ? (
            <PickField
              searchable
              label="Contract"
              name="contractId"
              placeholder={f.customerId ? 'No contract' : 'Choose the customer first'}
              options={[{ value: '', label: 'No contract' }, ...options]}
              value={f.contractId}
              onChange={set('contractId')}
              hint="Orders under this project use the contract’s prices."
            />
          ) : null}
          {text('externalCustomerReference', 'Customer reference')}
        </NumberedSection>

        <NumberedSection title="Details">
          {text('projectName', 'Project name', {
            required: true,
            placeholder: 'e.g. Expo fit-out',
            className: fullRow,
          })}
          <AutoNumberField label="Project code" value={p?.projectCode} />
          <LookupPick
            label="Project type"
            name="projectTypeId"
            spec={PROJECT_TYPE}
            value={f.projectTypeId}
            onChange={set('projectTypeId')}
          />
          <DateField
            label="Starts on"
            name="startDate"
            required
            value={f.startDate}
            onChange={set('startDate')}
            error={check.error('startDate')}
          />
          <DateField
            label="Ends on"
            name="endDate"
            value={f.endDate}
            onChange={set('endDate')}
            error={check.error('endDate')}
            hint="Leave empty for an open-ended project."
          />
          <LookupPick
            label="Project manager"
            name="projectManagerEmployeeId"
            spec={EMPLOYEE}
            value={f.projectManagerEmployeeId}
            onChange={set('projectManagerEmployeeId')}
          />
        </NumberedSection>

        <NumberedSection title="Estimates">
          <LookupPick
            label="Currency"
            name="currency"
            spec={CURRENCY}
            required
            value={currency}
            error={check.error('currency')}
            onChange={set('currency')}
          />
          {text('estimatedRevenue', `Estimated revenue (${currency})`, { inputMode: 'decimal' })}
          {cost ? text('estimatedCost', `Estimated cost (${currency})`, { inputMode: 'decimal' }) : null}
        </NumberedSection>

        <NumberedSection title="Notes">
          <TextareaField
            label="Description"
            name="description"
            rows={3}
            value={f.description}
            onChange={(e) => set('description')(e.target.value)}
          />
        </NumberedSection>

        <MoreDetails summary="Division and billing profile">
          <LookupPick
            label="Division"
            name="divisionId"
            spec={DIVISION}
            value={f.divisionId}
            onChange={set('divisionId')}
          />
          <LookupPick
            label="Billing profile"
            name="billingProfileId"
            spec={BILLING_PROFILE}
            value={f.billingProfileId}
            onChange={set('billingProfileId')}
          />
        </MoreDetails>
      </DocumentForm>
    </div>
  );
}
