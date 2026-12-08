import { useParams } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import { humanize, type FormValues } from '@/shared/contract/schema';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { DocRef, Money } from '@/shared/ui/Money';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { formatDate, formatDateTime } from '@/shared/utils/format';
import {
  ConflictNote,
  ContractForm,
  ErrorNote,
  isConflict,
  type Option,
} from '@/features/master-data/master-ui';
import type { LookupSpec } from '@/features/master-data/registry';
import { JOB_LOOKUPS } from './JobCreateForm';
import { emptyLine, JobLineFields, lineBody, validateLine } from './JobLineFields';
import {
  jobPath,
  newIdempotencyKey,
  statusLabel,
  statusTone,
  useJobGet,
  useJobWrite,
  type Job,
  type JobOverview,
  type JobServiceLine,
  type Paged,
  type Row,
} from './jobs-api';

/**
 * OP007.02–OP007.12 Job detail (live). Every action sends the stamp the server checks:
 *   job stamp      — edit draft, confirm, assign, cancel, add service line
 *   line stamp     — start, complete, correct, edit line (JobService.ExecutionAndCost.cs)
 *   record stamp   — vendor replace, document verify/reject, additional-service decisions
 */

interface ActionSpec {
  title: string;
  description?: string;
  schema: string;
  include?: string[];
  exclude?: string[];
  extra?: Record<string, unknown>;
  required?: string[];
  initial?: Row;
  options?: Record<string, Option[]>;
  lookups?: Record<string, LookupSpec>;
  choices?: Record<string, readonly string[]>;
  method?: 'post' | 'put';
  path: string;
  submitLabel: string;
  done: string;
}

const VENDOR: LookupSpec = { resource: 'vendors', value: 'id' };
const UOM: LookupSpec = { resource: 'uoms', value: 'code' };
const CURRENCY: LookupSpec = { resource: 'currencies', value: 'isoCode' };
const COST_STAGES = [
  'Estimated',
  'Committed',
  'CompletedUninvoiced',
  'VerifiedActual',
  'FinalInvoiced',
] as const;
const OPEN = (s: string) => !['Completed', 'Cancelled'].includes(s);

const d = (v: unknown) => (v == null || v === '' ? '—' : String(v));
const dt = (v: unknown) => (typeof v === 'string' && v ? formatDateTime(v) : '—');

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title-s font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Loadable<T>({
  q,
  children,
}: {
  q: { data?: T; error: unknown; isPending: boolean };
  children: (data: T) => ReactNode;
}) {
  if (q.error) return <ErrorNote error={q.error} />;
  if (q.data === undefined) return <StatusMessage kind="loading" title="Loading…" />;
  return <>{children(q.data)}</>;
}

export function JobDetailPage() {
  const { jobId } = useParams({ strict: false });
  const id = String(jobId ?? '');
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, `operations.job.${p}`);
  const job = useJobGet<Job>(id, '');
  const overview = useJobGet<JobOverview>(id, '/overview');
  const [tab, setTab] = useState('services');
  const [action, setAction] = useState<ActionSpec>();
  const [addingLine, setAddingLine] = useState(false);
  const write = useJobWrite();
  const toast = useToast();

  if (job.error)
    return (
      <div>
        <PageHeader title="Job" crumbs={[{ label: 'Jobs', to: '/ops/jobs' }, { label: 'Job' }]} />
        <ErrorNote error={job.error} />
      </div>
    );
  if (!job.data) return <StatusMessage kind="loading" title="Loading job…" />;
  const j = job.data;
  const draft = j.operationalStatus === 'Draft';
  const open = OPEN(j.operationalStatus);
  const lineOptions: Option[] = (j.services ?? []).map((l) => ({
    value: l.id,
    label: `${l.serviceCode ?? ''} ${l.description}`.trim(),
  }));

  const headerActions = (
    <div className="flex flex-wrap gap-2">
      {draft && can('manage') ? (
        <Button
          variant="secondary"
          onClick={() =>
            setAction({
              title: 'Edit draft job',
              schema: 'UpdateDraftJobRequest',
              include: [
                'customerReference',
                'divisionId',
                'priority',
                'executionMethodCode',
                'plannedStartUtc',
                'plannedCompletionUtc',
                'remarks',
              ],
              extra: {
                concurrencyStamp: j.concurrencyStamp,
                customerContactId: j.customerContactId ?? null,
                customerAddressId: j.customerAddressId ?? null,
                projectId: j.projectId ?? null,
                ownerUserId: j.ownerUserId ?? null,
              },
              initial: j,
              lookups: JOB_LOOKUPS,
              method: 'put',
              path: jobPath(id),
              submitLabel: 'Save draft',
              done: 'Draft saved',
            })
          }
        >
          Edit
        </Button>
      ) : null}
      {open && can('assign') ? (
        <Button
          variant="secondary"
          onClick={() =>
            setAction({
              title: 'Assign job owner',
              description: 'Choose the employee who owns this job. Existing assignees stay assigned.',
              schema: 'AssignJobEmployeesRequest',
              include: ['ownerUserId', 'assignmentRole'],
              required: ['ownerUserId'],
              extra: {
                concurrencyStamp: j.concurrencyStamp,
                assignedEmployeeIds: j.assignedEmployeeIds ?? [],
              },
              initial: { ownerUserId: j.ownerUserId, assignmentRole: 'Coordinator' },
              lookups: { ownerUserId: { resource: 'employees', value: 'linkedUserId' } },
              path: jobPath(id, '/assign'),
              submitLabel: 'Assign',
              done: 'Job assigned',
            })
          }
        >
          Assign
        </Button>
      ) : null}
      {open && can('cancel') ? (
        <Button
          variant="secondary"
          onClick={() =>
            setAction({
              title: `Cancel job ${j.jobNumber}`,
              description:
                'A cancelled job cannot be executed or billed. The reason is kept in the job history.',
              schema: 'JobActionConcurrencyRequest',
              include: ['reason'],
              required: ['reason'],
              extra: { concurrencyStamp: j.concurrencyStamp },
              path: jobPath(id, '/cancel'),
              submitLabel: 'Cancel job',
              done: 'Job cancelled',
            })
          }
        >
          Cancel job
        </Button>
      ) : null}
      {draft && can('execute') ? (
        <Button
          onClick={() =>
            setAction({
              title: `Confirm job ${j.jobNumber}`,
              description: 'Confirming locks the commercial lines and makes the job ready to execute.',
              schema: 'JobActionConcurrencyRequest',
              include: [],
              extra: { concurrencyStamp: j.concurrencyStamp, reason: null },
              path: jobPath(id, '/confirm'),
              submitLabel: 'Confirm job',
              done: 'Job confirmed',
            })
          }
        >
          Confirm
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={j.jobNumber}
        crumbs={[{ label: 'Jobs', to: '/ops/jobs' }, { label: j.jobNumber }]}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone(j.operationalStatus)}>{statusLabel(j.operationalStatus)}</Badge>
            <Badge tone={statusTone(j.billingStatus)}>Billing: {statusLabel(j.billingStatus)}</Badge>
          </div>
        }
        actions={headerActions}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardBody>
            <DescriptionList
              columns={2}
              items={[
                { label: 'Customer', value: d(j.customerName ?? j.customerCode) },
                { label: 'Job date', value: formatDate(j.jobDate) },
                {
                  label: 'Source',
                  value:
                    j.sourceType === 'Direct'
                      ? 'Direct job'
                      : `${statusLabel(j.sourceType)} ${d(j.salesOrderNumber ?? j.contractNumber)}`,
                },
                { label: 'Customer reference', value: d(j.customerReference) },
                { label: 'Currency', value: j.currency },
                { label: 'Priority', value: d(j.priority) },
                { label: 'Planned start', value: dt(j.plannedStartUtc) },
                { label: 'Planned completion', value: dt(j.plannedCompletionUtc) },
                { label: 'Execution method', value: d(j.executionMethodCode) },
                { label: 'Project', value: d(j.projectCode) },
                { label: 'Remarks', value: d(j.remarks) },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <h2 className="mb-3 text-[15px] font-semibold">Progress</h2>
            <Loadable q={overview}>
              {(o) => (
                <div className="space-y-3 text-body-s">
                  <p className="text-title-m font-semibold tabular-nums">
                    {Number(o.completionProgressPercent).toFixed(0)}%
                  </p>
                  <p className="text-fg-muted">
                    {d(o.totalCompletedQuantity)} of {d(o.totalOrderedQuantity)} completed ·{' '}
                    {d(o.totalRemainingQuantity)} remaining
                  </p>
                  <p>
                    Missing required documents: <strong>{o.missingRequiredDocumentCount}</strong> · Active
                    vendors: <strong>{o.activeVendorAssignmentCount}</strong>
                  </p>
                  {o.costVisible ? (
                    <p>
                      Estimated cost:{' '}
                      {o.totalEstimatedCost == null ? '—' : <Money amount={o.totalEstimatedCost} />} ·
                      Verified actual:{' '}
                      {o.totalVerifiedActualCost == null ? '—' : <Money amount={o.totalVerifiedActualCost} />}
                    </p>
                  ) : null}
                  {o.nextRequiredActions.length ? (
                    <div>
                      <p className="font-semibold">Next actions</p>
                      <ul className="ml-4 list-disc">
                        {o.nextRequiredActions.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {o.openExceptions.length ? (
                    <StatusMessage
                      kind="error"
                      title="Open exceptions"
                      description={o.openExceptions.join(' · ')}
                    />
                  ) : null}
                </div>
              )}
            </Loadable>
          </CardBody>
        </Card>
      </div>

      <Card>
        <div className="px-5 pt-3">
          <Tabs
            label="Job sections"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'services', label: 'Services', count: j.services?.length ?? 0 },
              { value: 'vendors', label: 'Vendors' },
              { value: 'costs', label: 'Costs & profit' },
              { value: 'documents', label: 'Documents' },
              { value: 'additional', label: 'Additional services' },
              { value: 'links', label: 'Fleet, warehouse & billing' },
              { value: 'history', label: 'History' },
            ]}
          />
        </div>
        <div className="p-5">
          {tab === 'services' ? (
            <ServicesTab job={j} can={can} onAction={setAction} onAddLine={() => setAddingLine(true)} />
          ) : tab === 'vendors' ? (
            <VendorsTab job={j} can={can} lineOptions={lineOptions} onAction={setAction} />
          ) : tab === 'costs' ? (
            <CostsTab job={j} can={can} lineOptions={lineOptions} onAction={setAction} />
          ) : tab === 'documents' ? (
            <DocumentsTab job={j} can={can} lineOptions={lineOptions} onAction={setAction} />
          ) : tab === 'additional' ? (
            <AdditionalTab job={j} can={can} lineOptions={lineOptions} onAction={setAction} />
          ) : tab === 'links' ? (
            <LinksTab id={id} />
          ) : (
            <HistoryTab id={id} />
          )}
        </div>
      </Card>

      <Dialog
        open={!!action}
        onClose={() => setAction(undefined)}
        title={action?.title ?? ''}
        description={action?.description}
        size="lg"
      >
        {action ? (
          <ContractForm
            key={action.title + action.path}
            schema={action.schema}
            include={action.include}
            exclude={action.exclude}
            extra={action.extra}
            required={action.required}
            initial={action.initial}
            options={action.options}
            lookups={action.lookups}
            choices={action.choices}
            submitLabel={action.submitLabel}
            pending={write.isPending}
            error={write.error}
            onCancel={() => {
              write.reset();
              setAction(undefined);
            }}
            onSubmit={(body) =>
              write.mutate(
                { method: action.method ?? 'post', path: action.path, body },
                {
                  onSuccess: () => {
                    toast({ title: action.done });
                    setAction(undefined);
                  },
                },
              )
            }
          />
        ) : null}
      </Dialog>
      <Dialog open={addingLine} onClose={() => setAddingLine(false)} title="Add service line" size="lg">
        {addingLine ? <AddLineForm job={j} onDone={() => setAddingLine(false)} /> : null}
      </Dialog>
    </div>
  );
}

function AddLineForm({ job, onDone }: { job: Job; onDone: () => void }) {
  const write = useJobWrite();
  const toast = useToast();
  const [v, setV] = useState<FormValues>(emptyLine);
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs = validateLine(v);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: jobPath(job.id, '/services'),
            body: { concurrencyStamp: job.concurrencyStamp, service: lineBody(v) },
          },
          {
            onSuccess: () => {
              toast({ title: 'Service line added' });
              onDone();
            },
          },
        );
      }}
    >
      <JobLineFields value={v} errors={errors} onChange={setV} />
      {isConflict(write.error) ? <ConflictNote /> : write.error ? <ErrorNote error={write.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={write.isPending}>
          Add line
        </Button>
      </div>
    </form>
  );
}

type TabProps = {
  job: Job;
  can: (p: string) => boolean;
  lineOptions: Option[];
  onAction: (a: ActionSpec) => void;
};

function ServicesTab({
  job,
  can,
  onAction,
  onAddLine,
}: Omit<TabProps, 'lineOptions'> & { onAddLine: () => void }) {
  const [historyFor, setHistoryFor] = useState<JobServiceLine>();
  const open = OPEN(job.operationalStatus);
  const cols: Column<JobServiceLine>[] = [
    {
      key: 'svc',
      header: 'Service',
      cell: (l) => (
        <div className="min-w-44">
          <p className="font-medium">{l.description}</p>
          <p className="text-caption text-fg-muted">
            {[l.serviceCode, l.serviceCategory, l.isAdditionalService ? 'Additional' : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Ordered / done / left',
      align: 'right',
      cell: (l) => (
        <span className="whitespace-nowrap tabular-nums">
          {d(l.orderedQuantity)} / {d(l.completedQuantity)} / {d(l.remainingQuantity)} {l.unitOfMeasure}
        </span>
      ),
    },
    {
      key: 'amt',
      header: 'Amount',
      align: 'right',
      hideOnMobile: true,
      cell: (l) => (
        <div className="text-right">
          <Money amount={l.commercialAmount} />
          <p className="text-caption text-fg-muted">{statusLabel(l.rateSourceType)}</p>
        </div>
      ),
    },
    {
      key: 'st',
      header: 'Status',
      cell: (l) => <Badge tone={statusTone(l.operationalStatus)}>{statusLabel(l.operationalStatus)}</Badge>,
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (l) => {
        const label = l.serviceCode ?? l.description;
        const startable = ['Confirmed', 'Assigned'].includes(l.operationalStatus);
        const completable = ['InProgress', 'PartiallyCompleted'].includes(l.operationalStatus);
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {startable && can('execute') ? (
              <Button
                size="sm"
                aria-label={`Start ${label}`}
                onClick={() =>
                  onAction({
                    title: `Start ${label}`,
                    schema: 'JobActionConcurrencyRequest',
                    include: [],
                    extra: { concurrencyStamp: l.concurrencyStamp, reason: null },
                    path: jobPath(job.id, `/services/${l.id}/start`),
                    submitLabel: 'Start execution',
                    done: `${label} started`,
                  })
                }
              >
                Start
              </Button>
            ) : null}
            {completable && can('complete') ? (
              <Button
                size="sm"
                aria-label={`Complete ${label}`}
                onClick={() =>
                  onAction({
                    title: `Record completion · ${label}`,
                    description:
                      'Partial completion is allowed. Billing eligibility follows the completed quantity.',
                    schema: 'CompleteJobServiceRequest',
                    include: ['completedQuantity', 'completionDateUtc', 'reason'],
                    initial: { completedQuantity: l.remainingQuantity },
                    extra: {
                      concurrencyStamp: l.concurrencyStamp,
                      idempotencyKey: newIdempotencyKey(),
                      operationalEvidenceJson: null,
                      verifiedDocumentIds: null,
                      vendorAssignmentId: null,
                      verifiedActualCostAmount: null,
                      costCurrency: null,
                    },
                    path: jobPath(job.id, `/services/${l.id}/complete`),
                    submitLabel: 'Record completion',
                    done: `Completion recorded for ${label}`,
                  })
                }
              >
                Complete
              </Button>
            ) : null}
            {open && can('manage') ? (
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Edit line ${label}`}
                onClick={() =>
                  onAction({
                    title: `Edit line · ${label}`,
                    schema: 'UpdateJobServiceLineRequest',
                    include: [
                      'description',
                      'scheduledStartUtc',
                      'scheduledEndUtc',
                      'pickupLocation',
                      'deliveryLocation',
                      'vehicleRequirement',
                      'driverRequirement',
                      'remarks',
                    ],
                    initial: l,
                    extra: {
                      concurrencyStamp: l.concurrencyStamp,
                      executionMethodCode: l.executionMethodCode ?? null,
                      serviceOwnerUserId: l.serviceOwnerUserId ?? null,
                      transportMode: l.transportMode ?? null,
                      warehouseId: l.warehouseId ?? null,
                      warehouseOperatorType: l.warehouseOperatorType ?? null,
                      warehouseInboundOutbound: l.warehouseInboundOutbound ?? null,
                    },
                    method: 'put',
                    path: jobPath(job.id, `/services/${l.id}`),
                    submitLabel: 'Save line',
                    done: 'Line saved',
                  })
                }
              >
                Edit
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              aria-label={`Execution history ${label}`}
              onClick={() => setHistoryFor(l)}
            >
              History
            </Button>
          </div>
        );
      },
    },
  ];
  return (
    <Section
      title="Service lines"
      action={
        open && can('manage') ? (
          <Button size="sm" variant="secondary" icon={<Plus aria-hidden="true" />} onClick={onAddLine}>
            Add service line
          </Button>
        ) : null
      }
    >
      <DataTable
        caption="Service lines"
        columns={cols}
        rows={job.services ?? []}
        rowKey={(l) => l.id}
        emptyTitle="No service lines"
      />
      {historyFor ? <ExecutionHistory job={job} line={historyFor} can={can} onAction={onAction} /> : null}
    </Section>
  );
}

function ExecutionHistory({
  job,
  line,
  can,
  onAction,
}: {
  job: Job;
  line: JobServiceLine;
  can: (p: string) => boolean;
  onAction: (a: ActionSpec) => void;
}) {
  const q = useJobGet<Row[]>(job.id, `/services/${line.id}/execution-history`);
  const cols: Column<Row>[] = [
    { key: 'at', header: 'Date', cell: (r) => dt(r.completionDateUtc) },
    { key: 'ev', header: 'Event', cell: (r) => statusLabel(d(r.eventType)) },
    {
      key: 'qty',
      header: 'Quantity',
      align: 'right',
      cell: (r) => `${d(r.completedQuantity)} ${d(r.unitOfMeasure)}`,
    },
    { key: 'bill', header: 'Billing', cell: (r) => statusLabel(d(r.billingEligibilityState)) },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (r) =>
        can('correct') && r.eventType !== 'Correction' ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              onAction({
                title: 'Correct completion',
                description:
                  'Enter the change in quantity (negative to reduce). The original record is kept.',
                schema: 'CorrectJobCompletionRequest',
                include: ['correctedQuantityDelta', 'reason'],
                extra: { concurrencyStamp: line.concurrencyStamp, parentCompletionId: r.id },
                path: jobPath(job.id, `/services/${line.id}/correct`),
                submitLabel: 'Save correction',
                done: 'Correction recorded',
              })
            }
          >
            Correct
          </Button>
        ) : null,
    },
  ];
  return (
    <div className="space-y-2 rounded-md border border-border-subtle p-4">
      <h3 className="font-semibold">Execution history · {line.serviceCode ?? line.description}</h3>
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Execution history"
            columns={cols}
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No completions recorded"
          />
        )}
      </Loadable>
    </div>
  );
}

function VendorsTab({ job, can, lineOptions, onAction }: TabProps) {
  const q = useJobGet<Row[]>(job.id, '/vendor-assignments');
  const rateChoices = { rateSourceType: ['Manual', 'BuyingRateCard'] as const };
  const vendorFields = [
    'rateSourceType',
    'currency',
    'agreedUnitCost',
    'manualCostReason',
    'buyingRateCardId',
    'buyingRateLineId',
    'buyingRateVersion',
  ];
  const cols: Column<Row>[] = [
    { key: 'v', header: 'Vendor', cell: (r) => `${d(r.vendorCode)} · ${d(r.vendorName)}` },
    {
      key: 'line',
      header: 'Service line',
      cell: (r) => lineOptions.find((o) => o.value === r.jobServiceLineId)?.label ?? '—',
    },
    {
      key: 'qty',
      header: 'Assigned / performed',
      align: 'right',
      cell: (r) => `${d(r.assignedQuantity)} / ${d(r.performedQuantity)} ${d(r.unitOfMeasure)}`,
    },
    {
      key: 'cost',
      header: 'Agreed cost',
      align: 'right',
      cell: (r) =>
        r.costVisible && r.agreedUnitCost != null ? <Money amount={String(r.agreedUnitCost)} /> : '—',
    },
    {
      key: 'st',
      header: 'Status',
      cell: (r) => (
        <Badge tone={statusTone(String(r.assignmentStatus))}>{statusLabel(d(r.assignmentStatus))}</Badge>
      ),
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (r) =>
        r.assignmentStatus === 'Active' && can('vendor_assign') ? (
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Replace vendor ${d(r.vendorCode)}`}
            onClick={() =>
              onAction({
                title: `Replace vendor ${d(r.vendorCode)}`,
                schema: 'ReplaceVendorRequest',
                include: ['newVendorId', 'replacementReason', ...vendorFields],
                required: ['replacementReason'],
                initial: { rateSourceType: 'Manual', currency: r.currency ?? job.currency },
                extra: { concurrencyStamp: r.concurrencyStamp, idempotencyKey: newIdempotencyKey() },
                lookups: { newVendorId: VENDOR, currency: CURRENCY },
                choices: rateChoices,
                path: jobPath(job.id, `/vendor-assignments/${String(r.id)}/replace`),
                submitLabel: 'Replace vendor',
                done: 'Vendor replaced',
              })
            }
          >
            Replace
          </Button>
        ) : null,
    },
  ];
  return (
    <Section
      title="Vendor assignments"
      action={
        OPEN(job.operationalStatus) && can('vendor_assign') && lineOptions.length ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus aria-hidden="true" />}
            onClick={() =>
              onAction({
                title: 'Assign vendor',
                description:
                  'Rate-card costs need the buying rate card IDs; otherwise use a manual cost with a reason.',
                schema: 'AssignVendorRequest',
                include: [
                  'jobServiceLineId',
                  'vendorId',
                  'assignedQuantity',
                  'unitOfMeasure',
                  ...vendorFields,
                  'plannedStartUtc',
                  'plannedEndUtc',
                ],
                initial: { rateSourceType: 'Manual', currency: job.currency },
                extra: { idempotencyKey: newIdempotencyKey(), responsibleUserId: null },
                options: { jobServiceLineId: lineOptions },
                lookups: { vendorId: VENDOR, unitOfMeasure: UOM, currency: CURRENCY },
                choices: rateChoices,
                path: jobPath(job.id, '/vendor-assignments'),
                submitLabel: 'Assign vendor',
                done: 'Vendor assigned',
              })
            }
          >
            Assign vendor
          </Button>
        ) : null
      }
    >
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Vendor assignments"
            columns={cols}
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No vendors assigned"
          />
        )}
      </Loadable>
    </Section>
  );
}

function CostsTab({ job, can, lineOptions, onAction }: TabProps) {
  const profit = useJobGet<
    Row & { byCurrency: Row[]; availabilityMessage: string; profitabilityVisible: boolean }
  >(job.id, '/profitability');
  const costs = useJobGet<Row[]>(job.id, '/cost-components');
  const vendors = useJobGet<Row[]>(job.id, '/vendor-assignments');
  const vendorOptions: Option[] = (vendors.data ?? []).map((v) => ({
    value: String(v.id),
    label: `${d(v.vendorCode)} · ${d(v.vendorName)}`,
  }));
  const money = (v: unknown) => (v == null ? '—' : <Money amount={String(v)} />);
  const profitCols: Column<Row>[] = [
    { key: 'c', header: 'Currency', cell: (r) => d(r.currency) },
    { key: 'rev', header: 'Est. revenue', align: 'right', cell: (r) => money(r.estimatedRevenue) },
    { key: 'cost', header: 'Est. cost', align: 'right', cell: (r) => money(r.estimatedCost) },
    { key: 'con', header: 'Est. contribution', align: 'right', cell: (r) => money(r.estimatedContribution) },
    { key: 'act', header: 'Verified actual', align: 'right', cell: (r) => money(r.verifiedActualCost) },
    { key: 'var', header: 'Unresolved variance', align: 'right', cell: (r) => money(r.unresolvedVariance) },
  ];
  const costCols: Column<Row>[] = [
    {
      key: 'date',
      header: 'Date',
      cell: (r) => (typeof r.effectiveDate === 'string' ? formatDate(r.effectiveDate) : '—'),
    },
    { key: 'cat', header: 'Category', cell: (r) => d(r.costCategory) },
    { key: 'stage', header: 'Stage', cell: (r) => statusLabel(d(r.costStage)) },
    { key: 'qty', header: 'Qty × unit', align: 'right', cell: (r) => `${d(r.quantity)} × ${d(r.unitCost)}` },
    { key: 'amt', header: 'Amount', align: 'right', cell: (r) => money(r.amount) },
    {
      key: 'ver',
      header: 'Verification',
      cell: (r) => <Badge tone={statusTone(String(r.verificationStatus))}>{d(r.verificationStatus)}</Badge>,
    },
  ];
  return (
    <div className="space-y-6">
      <Section title="Profitability">
        <Loadable q={profit}>
          {(p) =>
            p.profitabilityVisible ? (
              <>
                <DataTable
                  caption="Profitability by currency"
                  columns={profitCols}
                  rows={p.byCurrency}
                  rowKey={(r) => String(r.currency)}
                  emptyTitle="No figures yet"
                />
                {p.availabilityMessage ? (
                  <p className="text-caption text-fg-muted">{p.availabilityMessage}</p>
                ) : null}
              </>
            ) : (
              <StatusMessage
                kind="denied"
                title="Profitability is not visible for your account"
                description={p.availabilityMessage}
              />
            )
          }
        </Loadable>
      </Section>
      <Section
        title="Cost evidence"
        action={
          can('cost_manage') && lineOptions.length ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus aria-hidden="true" />}
              onClick={() =>
                onAction({
                  title: 'Record cost',
                  schema: 'RecordJobCostEvidenceRequest',
                  include: [
                    'jobServiceLineId',
                    'vendorAssignmentId',
                    'costCategory',
                    'executionMethodCode',
                    'costBasis',
                    'quantity',
                    'unitCost',
                    'currency',
                    'costStage',
                    'evidenceReference',
                    'effectiveDate',
                    'verifyImmediately',
                  ],
                  initial: { currency: job.currency },
                  extra: { sourceTransactionRef: null, parentCostComponentId: null },
                  options: { jobServiceLineId: lineOptions, vendorAssignmentId: vendorOptions },
                  lookups: {
                    currency: CURRENCY,
                    executionMethodCode: { resource: 'execution-methods', value: 'code' },
                  },
                  choices: { costStage: COST_STAGES },
                  path: jobPath(job.id, '/cost-components'),
                  submitLabel: 'Record cost',
                  done: 'Cost recorded',
                })
              }
            >
              Record cost
            </Button>
          ) : null
        }
      >
        <Loadable q={costs}>
          {(rows) => (
            <DataTable
              caption="Cost evidence"
              columns={costCols}
              rows={rows}
              rowKey={(r) => String(r.id)}
              emptyTitle="No cost recorded"
            />
          )}
        </Loadable>
      </Section>
    </div>
  );
}

interface Checklist {
  requirements: Row[];
  documents: Row[];
  binaryStorageAvailable: boolean;
  storageMessage: string;
}

function DocumentsTab({ job, can, lineOptions, onAction }: TabProps) {
  const q = useJobGet<Checklist>(job.id, '/documents');
  return (
    <Loadable q={q}>
      {(c) => {
        const reqOptions: Option[] = c.requirements.map((r) => ({
          value: String(r.id),
          label: `${d(r.documentCode)} · ${statusLabel(d(r.requiredStage))}`,
        }));
        const reqCols: Column<Row>[] = [
          { key: 'doc', header: 'Document', cell: (r) => d(r.documentCode) },
          {
            key: 'line',
            header: 'Service line',
            cell: (r) => lineOptions.find((o) => o.value === r.jobServiceLineId)?.label ?? '—',
          },
          { key: 'stage', header: 'Needed at', cell: (r) => statusLabel(d(r.requiredStage)) },
          { key: 'by', header: 'Provided by', cell: (r) => d(r.responsibleProvider) },
          { key: 'req', header: 'Required', cell: (r) => (r.isRequired ? 'Yes' : 'No') },
          {
            key: 'st',
            header: 'Status',
            cell: (r) => {
              const doc = c.documents.find((x) => x.requirementId === r.id);
              return doc ? (
                <Badge tone={statusTone(String(doc.verificationStatus))}>{d(doc.verificationStatus)}</Badge>
              ) : (
                <Badge tone={r.isRequired ? 'warning' : 'neutral'}>Missing</Badge>
              );
            },
          },
        ];
        const decide = (doc: Row, verb: 'verify' | 'reject') =>
          onAction({
            title: `${verb === 'verify' ? 'Verify' : 'Reject'} document ${d(doc.documentNumber)}`,
            schema: 'VerifyOrRejectJobDocumentRequest',
            include: ['reason'],
            required: verb === 'reject' ? ['reason'] : [],
            extra: { concurrencyStamp: doc.concurrencyStamp },
            path: jobPath(job.id, `/documents/${String(doc.id)}/${verb}`),
            submitLabel: verb === 'verify' ? 'Verify' : 'Reject',
            done: verb === 'verify' ? 'Document verified' : 'Document rejected',
          });
        const docCols: Column<Row>[] = [
          { key: 'no', header: 'Number', cell: (r) => d(r.documentNumber) },
          {
            key: 'iss',
            header: 'Issued',
            cell: (r) => (typeof r.issueDate === 'string' ? formatDate(r.issueDate) : '—'),
          },
          {
            key: 'exp',
            header: 'Expires',
            cell: (r) => (typeof r.expiryDate === 'string' ? formatDate(r.expiryDate) : '—'),
          },
          { key: 'ref', header: 'File reference', cell: (r) => d(r.fileReference), hideOnMobile: true },
          {
            key: 'st',
            header: 'Verification',
            cell: (r) => (
              <Badge tone={statusTone(String(r.verificationStatus))}>{d(r.verificationStatus)}</Badge>
            ),
          },
          {
            key: 'act',
            header: <span className="sr-only">Actions</span>,
            cell: (r) =>
              can('document_verify') && r.verificationStatus === 'Pending' ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" onClick={() => decide(r, 'verify')}>
                    Verify
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => decide(r, 'reject')}>
                    Reject
                  </Button>
                </div>
              ) : null,
          },
        ];
        return (
          <div className="space-y-6">
            {!c.binaryStorageAvailable ? (
              <StatusMessage
                kind="empty"
                title="File upload is not available yet"
                description={c.storageMessage}
              />
            ) : null}
            <Section title="Required documents">
              <DataTable
                caption="Required documents"
                columns={reqCols}
                rows={c.requirements}
                rowKey={(r) => String(r.id)}
                emptyTitle="No documents required"
              />
            </Section>
            <Section
              title="Submitted documents"
              action={
                can('document_manage') ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Plus aria-hidden="true" />}
                    onClick={() =>
                      onAction({
                        title: 'Record document',
                        description: 'Record the document details and its file reference.',
                        schema: 'AssociateJobDocumentRequest',
                        include: [
                          'requirementId',
                          'jobServiceLineId',
                          'documentTypeId',
                          'documentNumber',
                          'issueDate',
                          'expiryDate',
                          'fileReference',
                          'provider',
                        ],
                        options: { requirementId: reqOptions, jobServiceLineId: lineOptions },
                        lookups: { documentTypeId: { resource: 'document-types', value: 'id' } },
                        path: jobPath(job.id, '/documents'),
                        submitLabel: 'Record document',
                        done: 'Document recorded',
                      })
                    }
                  >
                    Record document
                  </Button>
                ) : null
              }
            >
              <DataTable
                caption="Submitted documents"
                columns={docCols}
                rows={c.documents}
                rowKey={(r) => String(r.id)}
                emptyTitle="No documents submitted"
              />
            </Section>
          </div>
        );
      }}
    </Loadable>
  );
}

function AdditionalTab({ job, can, lineOptions, onAction }: TabProps) {
  const q = useJobGet<Row[]>(job.id, '/additional-services');
  const decide = (r: Row, verb: 'approve' | 'reject' | 'activate') =>
    onAction({
      title: `${humanize(verb)} additional service`,
      schema: 'JobActionConcurrencyRequest',
      include: ['reason'],
      required: verb === 'reject' ? ['reason'] : [],
      extra: { concurrencyStamp: r.concurrencyStamp },
      path: jobPath(job.id, `/additional-services/${String(r.id)}/${verb}`),
      submitLabel: humanize(verb),
      done: `Additional service ${verb === 'approve' ? 'approved' : verb === 'reject' ? 'rejected' : 'activated'}`,
    });
  const cols: Column<Row>[] = [
    { key: 'desc', header: 'Description', cell: (r) => d(r.description) },
    { key: 'type', header: 'Charge type', cell: (r) => statusLabel(d(r.chargeType)) },
    { key: 'qty', header: 'Quantity', align: 'right', cell: (r) => `${d(r.quantity)} ${d(r.unitOfMeasure)}` },
    {
      key: 'price',
      header: 'Unit price',
      align: 'right',
      cell: (r) => (r.unitSellingPrice == null ? '—' : <Money amount={String(r.unitSellingPrice)} />),
    },
    { key: 'bill', header: 'Billable', cell: (r) => (r.isBillable ? 'Yes' : 'No') },
    {
      key: 'st',
      header: 'Status',
      cell: (r) => <Badge tone={statusTone(String(r.status))}>{d(r.status)}</Badge>,
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (r) => (
        <div className="flex justify-end gap-2">
          {['Draft', 'Submitted'].includes(String(r.status)) && can('additional_service_approve') ? (
            <>
              <Button size="sm" onClick={() => decide(r, 'approve')}>
                Approve
              </Button>
              <Button size="sm" variant="secondary" onClick={() => decide(r, 'reject')}>
                Reject
              </Button>
            </>
          ) : null}
          {r.status === 'Approved' && can('manage') ? (
            <Button size="sm" onClick={() => decide(r, 'activate')}>
              Activate
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
  return (
    <Section
      title="Additional services"
      action={
        OPEN(job.operationalStatus) && can('manage') ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus aria-hidden="true" />}
            onClick={() =>
              onAction({
                title: 'Request additional service',
                description:
                  'Work outside the original scope. It needs approval before it becomes a job line.',
                schema: 'CreateAdditionalServiceRequest',
                exclude: ['rateCardId', 'rateLineId', 'rateVersion'],
                initial: { currency: job.currency, rateSourceType: 'Manual', source: 'Operations' },
                options: { relatedJobServiceLineId: lineOptions },
                lookups: {
                  serviceId: { resource: 'services', value: 'id' },
                  vendorId: VENDOR,
                  unitOfMeasure: UOM,
                  currency: CURRENCY,
                },
                path: jobPath(job.id, '/additional-services'),
                submitLabel: 'Submit request',
                done: 'Additional service requested',
              })
            }
          >
            Request additional service
          </Button>
        ) : null
      }
    >
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Additional services"
            columns={cols}
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No additional services"
          />
        )}
      </Loadable>
    </Section>
  );
}

function LinksTab({ id }: { id: string }) {
  const fleet = useJobGet<Row>(id, '/fleet-context');
  const wh = useJobGet<Row>(id, '/warehouse-context');
  const billing = useJobGet<Row>(id, '/billing-context');
  const block = (title: string, q: typeof fleet, flag: string, listKey: string) => (
    <Card>
      <CardBody>
        <h3 className="mb-2 font-semibold">{title}</h3>
        <Loadable q={q}>
          {(c) => (
            <div className="space-y-1 text-body-s">
              <Badge tone={c[flag] ? 'success' : 'neutral'}>
                {c[flag] ? 'Connected' : 'Not available yet'}
              </Badge>
              <p className="text-fg-muted">{d(c.availabilityMessage)}</p>
              <p>{Array.isArray(c[listKey]) ? `${(c[listKey] as unknown[]).length} related items` : null}</p>
            </div>
          )}
        </Loadable>
      </CardBody>
    </Card>
  );
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {block('Fleet', fleet, 'fleetIntegrationAvailable', 'transportServiceRequirements')}
      {block('Warehouse', wh, 'warehouseIntegrationAvailable', 'warehouseServiceRequirements')}
      {block('Billing', billing, 'billingIntegrationAvailable', 'billingEligibilityCandidates')}
    </div>
  );
}

function HistoryTab({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const q = useJobGet<Paged<Row>>(id, `/history?page=${page}&pageSize=20`);
  const cols: Column<Row>[] = [
    {
      key: 'at',
      header: 'When',
      cell: (r) => <span className="whitespace-nowrap">{dt(r.createdAtUtc)}</span>,
    },
    { key: 'ev', header: 'Event', cell: (r) => <DocRef>{d(r.eventType)}</DocRef> },
    { key: 'act', header: 'Action', cell: (r) => d(r.action) },
    { key: 'why', header: 'Reason', cell: (r) => d(r.reason), hideOnMobile: true },
  ];
  return (
    <Loadable q={q}>
      {(p) => (
        <DataTable
          caption="Job history"
          columns={cols}
          rows={p.items}
          rowKey={(r) => String(r.id)}
          emptyTitle="No history yet"
          footer={<Pagination page={page} pageSize={20} total={p.totalCount} onPageChange={setPage} />}
        />
      )}
    </Loadable>
  );
}
