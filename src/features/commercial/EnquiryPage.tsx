import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import {
  ActionDialog,
  Section,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import {
  ACTIVITY_TYPE,
  COM,
  CURRENCY,
  ENQUIRY_STATUSES,
  LOST_REASON,
  SERVICE,
  UOM,
  addDays,
  comPath,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Enquiry,
  type Pipeline,
} from './commercial-api';
import { EnquiryStatus } from './EnquiriesPage';

/** Activities this browser scheduled (ids only): the activity list does not say which are open (API-ISS-016). */
const SCHEDULED = 'aenix.commercial.scheduled-activities';
const readScheduled = (): string[] => {
  try {
    return JSON.parse(window.localStorage.getItem(SCHEDULED) ?? '[]') as string[];
  } catch {
    return [];
  }
};
const writeScheduled = (ids: string[]) => {
  try {
    window.localStorage.setItem(SCHEDULED, JSON.stringify(ids.slice(-200)));
  } catch {
    /* storage unavailable */
  }
};

/** OP002.03–.05 — enquiry detail: edit, requirements, stage moves, status, activities, convert. */
export function EnquiryPage() {
  const { id } = useParams({ strict: false });
  const eid = String(id ?? '');
  const can = useComCan();
  const navigate = useNavigate();
  const write = useComWrite();
  const toast = useToast();
  const self = comPath('enquiries', eid);
  const q = useComGet<Enquiry>(`${self}/enhanced`, !!eid && can('enquiry.view'));
  const activities = useComGet<Row[]>(`${self}/activities`, !!eid && can('enquiry.view'));
  const history = useComGet<Row[]>(`${self}/stage-history`, !!eid && can('history.view'));
  const pipelines = useComGet<Pipeline[]>(`${COM}/enquiry-pipelines`, can('config.view'));
  const [action, setAction] = useState<ActionSpec>();
  const [moving, setMoving] = useState(false);
  const [scheduled, setScheduled] = useState(readScheduled);
  const crumbs = [{ label: 'Enquiries', to: '/crm/enquiries' }];
  if (!can('enquiry.view'))
    return (
      <div>
        <PageHeader title="Enquiry" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view enquiries" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Enquiry" crumbs={[...crumbs, { label: 'Enquiry' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const e = q.data;
  if (!e) return <StatusMessage kind="loading" title="Loading enquiry…" />;
  const manage = can('enquiry.manage');
  const stamp = e.concurrencyStamp;
  const pipe = pipelines.data?.find((p) => p.pipeline.id === e.pipelineId);
  const party = e.customerName ?? e.prospectName ?? e.companyName ?? '—';
  return (
    <div className="space-y-5">
      <PageHeader
        title={`${e.enquiryNumber} · ${e.subject}`}
        description={e.isProspect ? `${party} (prospect)` : party}
        crumbs={[...crumbs, { label: e.enquiryNumber }]}
        meta={
          <div className="flex flex-wrap gap-2">
            <EnquiryStatus s={e.status} />
            {e.currentStageName ? <Badge tone="neutral">{e.currentStageName}</Badge> : null}
            {e.probability != null ? <Badge tone="neutral">{e.probability}% likely</Badge> : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {can('quotation.manage') && e.customerId ? (
              <Button
                onClick={() =>
                  setAction({
                    title: 'Convert to quotation',
                    description:
                      'Creates a draft quotation with these requirements as unpriced lines. Price every line before submitting it.',
                    schema: 'ConvertEnquiryToQuotationRequest',
                    autoNumber: { field: 'quotationNumber', prefix: 'QT' },
                    include: ['quotationNumber', 'quotationDate', 'validFrom', 'validUntil', 'currency'],
                    required: ['quotationNumber'],
                    initial: {
                      quotationDate: today(),
                      validFrom: today(),
                      validUntil: addDays(today(), 30),
                      currency: 'AED',
                    },
                    lookups: { currency: CURRENCY },
                    extra: {
                      idempotencyKey: newIdempotencyKey(),
                      createNewAlternative: false,
                      concurrencyStamp: stamp,
                    },
                    path: `${self}/convert-to-quotation`,
                    submitLabel: 'Create quotation',
                    done: 'Quotation created',
                    onDone: (r) => {
                      if (r?.wasExistingConversion)
                        toast({ title: 'This enquiry was already converted; opening that quotation.' });
                      if (r?.quotationId)
                        void navigate({ to: '/crm/quotations/$id', params: { id: String(r.quotationId) } });
                    },
                  })
                }
              >
                Convert to quotation
              </Button>
            ) : null}
            {can('enquiry.pipeline_move') && e.pipelineId ? (
              <Button variant="secondary" onClick={() => setMoving(true)}>
                Move stage
              </Button>
            ) : null}
            {manage ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() =>
                    setAction({
                      title: 'Edit enquiry',
                      schema: 'UpdateEnquiryRequest',
                      method: 'put',
                      exclude: ['assignedUserId', 'branchId'],
                      initial: { ...e },
                      extra: {
                        assignedUserId: e.assignedUserId,
                        branchId: e.branchId,
                        concurrencyStamp: stamp,
                      },
                      path: self,
                      submitLabel: 'Save',
                      done: 'Enquiry saved',
                    })
                  }
                >
                  Edit
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    setAction({
                      title: 'Change status',
                      description:
                        'Use Move stage for pipeline progress; this sets the overall status directly.',
                      schema: 'ChangeEnquiryStatusRequest',
                      include: ['targetStatus', 'reason'],
                      choices: { targetStatus: ENQUIRY_STATUSES.filter((s) => s !== e.status) },
                      extra: { concurrencyStamp: stamp },
                      path: withQuery(`${self}/status`, { concurrencyStamp: stamp }),
                      submitLabel: 'Change status',
                      done: 'Status changed',
                    })
                  }
                >
                  Change status
                </Button>
              </>
            ) : null}
          </div>
        }
      />
      {e.duplicateWarning ? (
        <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
          {e.duplicateWarning}
        </p>
      ) : null}
      <Card>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Enquiry date', value: e.enquiryDate },
              { label: 'Needed by', value: d(e.requiredByDate) },
              {
                label: 'Pipeline',
                value: pipe ? `${pipe.pipeline.code} · ${pipe.pipeline.name}` : d(e.pipelineId),
              },
              {
                label: 'Contact',
                value: [e.contactPerson, e.contactEmail, e.contactPhone].filter(Boolean).join(' · ') || '—',
              },
              {
                label: 'Next follow-up',
                value: e.nextFollowUpDate
                  ? `${e.nextFollowUpDate}${e.nextAction ? ` · ${e.nextAction}` : ''}`
                  : '—',
              },
              {
                label: 'Quotation',
                value: e.convertedQuotationId ? (
                  <Link
                    to="/crm/quotations/$id"
                    params={{ id: e.convertedQuotationId }}
                    className="text-link"
                  >
                    Open quotation
                  </Link>
                ) : (
                  '—'
                ),
              },
              { label: 'Lost reason', value: d(e.lostReasonCode) },
              { label: 'Description', value: d(e.description) },
            ]}
          />
        </CardBody>
      </Card>
      {write.error && !action && !moving ? <ErrorNote error={write.error} /> : null}
      <Section
        title="Services requested"
        action={
          manage ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setAction({
                  title: 'Add a service',
                  schema: 'AddEnquiryRequirementRequest',
                  include: [
                    'serviceId',
                    'requirementDescription',
                    'estimatedQuantity',
                    'unitOfMeasure',
                    'expectedDate',
                    'originLocation',
                    'destinationLocation',
                    'remarks',
                  ],
                  required: ['serviceId', 'estimatedQuantity', 'unitOfMeasure'],
                  lookups: { serviceId: SERVICE, unitOfMeasure: UOM },
                  extra: {
                    transportMode: null,
                    cargoRequirements: null,
                    warehouseRequirements: null,
                    concurrencyStamp: stamp,
                  },
                  path: withQuery(`${self}/requirements`, { concurrencyStamp: stamp }),
                  submitLabel: 'Add',
                  done: 'Service added',
                })
              }
            >
              Add service
            </Button>
          ) : null
        }
      >
        <DataTable
          caption="Services requested"
          rows={e.requirements ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No services yet"
          columns={[
            { key: 's', header: 'Service', cell: (r) => `${d(r.serviceCode)} · ${d(r.serviceName)}` },
            { key: 'w', header: 'What is needed', cell: (r) => d(r.requirementDescription) },
            { key: 'q', header: 'Quantity', cell: (r) => `${r.estimatedQuantity} ${r.unitOfMeasure}` },
            { key: 'e', header: 'Needed on', hideOnMobile: true, cell: (r) => d(r.expectedDate) },
          ]}
        />
      </Section>
      <Section
        title="Activities"
        action={
          manage ? (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Log an activity',
                    description: 'A call, meeting or note that already happened.',
                    schema: 'AddEnquiryActivityRequest',
                    include: ['activityType', 'notes', 'followUpDate'],
                    required: ['activityType', 'notes'],
                    initial: { activityType: 'Call' },
                    extra: { resultingQuotationId: null, assignedUserId: null },
                    path: `${self}/activities`,
                    submitLabel: 'Log',
                    done: 'Activity logged',
                  })
                }
              >
                Log activity
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Schedule a follow-up',
                    description: 'Sets the enquiry’s next follow-up when a due date is given.',
                    schema: 'ScheduleEnquiryActivityRequest',
                    include: ['activityTypeId', 'activityType', 'notes', 'scheduledAtUtc', 'nextDueDate'],
                    required: ['activityType', 'notes'],
                    initial: { activityType: 'FollowUp' },
                    lookups: { activityTypeId: ACTIVITY_TYPE },
                    extra: { assignedUserId: null },
                    path: `${self}/activities/schedule`,
                    submitLabel: 'Schedule',
                    done: 'Follow-up scheduled',
                    onDone: (r) => {
                      if (r?.id) {
                        const next = [...readScheduled(), String(r.id)];
                        writeScheduled(next);
                        setScheduled(next);
                      }
                    },
                  })
                }
              >
                Schedule follow-up
              </Button>
            </div>
          ) : null
        }
      >
        <DataTable
          caption="Activities"
          rows={activities.data ?? []}
          loading={activities.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No activities yet"
          columns={[
            { key: 't', header: 'Type', cell: (r) => words(r.activityType) },
            { key: 'n', header: 'Notes', cell: (r) => d(r.notes) },
            { key: 'f', header: 'Follow up', hideOnMobile: true, cell: (r) => d(r.followUpDate) },
            { key: 'w', header: 'When', hideOnMobile: true, cell: (r) => dt(r.createdAtUtc) },
            {
              key: 'x',
              header: 'Complete',
              cell: (r) =>
                manage && scheduled.includes(String(r.id)) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Complete ${words(r.activityType)}`}
                    onClick={() =>
                      setAction({
                        title: 'Complete the activity',
                        description:
                          'Record the outcome. A next action or date schedules the next follow-up.',
                        schema: 'CompleteEnquiryActivityRequest',
                        include: ['outcome', 'notes', 'nextAction', 'nextFollowUpDate'],
                        required: ['outcome'],
                        extra: { nextActivityTypeId: null, nextActivityType: null },
                        path: `${self}/activities/${encodeURIComponent(String(r.id))}/complete`,
                        submitLabel: 'Complete',
                        done: 'Activity completed',
                        onDone: () => {
                          const next = readScheduled().filter((x) => x !== String(r.id));
                          writeScheduled(next);
                          setScheduled(next);
                        },
                      })
                    }
                  >
                    Complete
                  </Button>
                ) : null,
            },
          ]}
        />
      </Section>
      {can('history.view') ? (
        <DataTable
          caption="Stage history"
          rows={history.data ?? []}
          loading={history.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No stage moves yet"
          columns={[
            {
              key: 's',
              header: 'Move',
              cell: (r) => {
                const name = (sid: unknown) => pipe?.stages.find((s) => s.id === sid)?.stageName ?? '—';
                return `${name(r.fromStageId)} → ${name(r.toStageId)}`;
              },
            },
            { key: 'st', header: 'Status', cell: (r) => `${words(r.fromStatus)} → ${words(r.toStatus)}` },
            { key: 'n', header: 'Notes', cell: (r) => d(r.notes ?? r.lostReasonCode) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {moving && pipe ? (
        <MoveStageDialog enquiry={e} pipeline={pipe} onClose={() => setMoving(false)} />
      ) : null}
      {moving && !pipe ? (
        <Dialog open onClose={() => setMoving(false)} title="Move stage">
          <StatusMessage kind="empty" title="The pipeline’s stages could not be loaded for your account." />
        </Dialog>
      ) : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

/** POST /enquiries/{id}/stage-transition (CES:264-340): Lost needs a reason, Won needs a customer. */
function MoveStageDialog({
  enquiry,
  pipeline,
  onClose,
}: {
  enquiry: Enquiry;
  pipeline: Pipeline;
  onClose: () => void;
}) {
  const write = useComWrite();
  const toast = useToast();
  const stages = pipeline.stages
    .filter((s) => s.isActive && s.id !== enquiry.currentStageId)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [problem, setProblem] = useState<string>();
  const stage = stages.find((s) => s.id === target);
  return (
    <Dialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="Move stage"
      description={`Now: ${enquiry.currentStageName ?? '—'}`}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          setProblem(undefined);
          if (!stage) return setProblem('Choose the stage.');
          if (stage.stageType === 'Lost' && !reason) return setProblem('Choose why it was lost.');
          if (stage.stageType === 'Won' && !enquiry.customerId)
            return setProblem('A prospect must become a customer before it can be marked Won.');
          write.mutate(
            {
              method: 'post',
              path: comPath('enquiries', enquiry.id, '/stage-transition'),
              body: {
                targetStageId: stage.id,
                lostReasonCode: stage.stageType === 'Lost' ? reason : null,
                lostReasonNotes: stage.stageType === 'Lost' && notes.trim() ? notes.trim() : null,
                notes: notes.trim() || null,
                evidenceJson: null,
                concurrencyStamp: enquiry.concurrencyStamp,
              },
            },
            {
              onSuccess: () => {
                toast({ title: `Moved to ${stage.stageName}` });
                onClose();
              },
            },
          );
        }}
      >
        <PickField
          label="New stage"
          required
          options={stages.map((s) => ({
            value: s.id,
            label: `${s.stageName} · ${words(s.stageType)} · ${s.probability}%`,
          }))}
          value={target}
          onChange={setTarget}
        />
        {stage?.stageType === 'Lost' ? (
          <LookupPick label="Lost reason" spec={LOST_REASON} required value={reason} onChange={setReason} />
        ) : null}
        <TextareaField label="Notes" rows={2} value={notes} onChange={(ev) => setNotes(ev.target.value)} />
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Moving…' : 'Move'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
