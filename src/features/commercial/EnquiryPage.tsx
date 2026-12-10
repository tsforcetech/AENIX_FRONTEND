import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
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
  day,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Enquiry,
  type Pipeline,
} from './commercial-api';
import { NextStep } from './commercial-ui';
import { EnquiryStatus } from './EnquiriesPage';
import { PrintExportActions } from '@/features/documents/PrintButton';
import { lineActionsColumn } from '@/shared/ui/LineItems';
import { lineGate } from '@/shared/ui/line-items';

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
  const [activity, setActivity] = useState<'log' | 'schedule'>();
  const lostNames = useNames(LOST_REASON);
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
  const reqs = e.requirements ?? [];
  const reqGate = lineGate({
    permitted: manage,
    statusAllows: true,
    supported: false,
    unsupportedReason:
      "Changing or removing a requested service isn't available yet. Add the correct service and note the change in an activity.",
  });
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
            <PrintExportActions sourceLabel={e.enquiryNumber} />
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
              { label: 'Enquiry date', value: day(e.enquiryDate) },
              { label: 'Needed by', value: day(e.requiredByDate) },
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
                  ? `${day(e.nextFollowUpDate)}${e.nextAction ? ` · ${e.nextAction}` : ''}`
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
              ...(e.lostReasonCode
                ? [{ label: 'Lost reason', value: lostNames[e.lostReasonCode] ?? e.lostReasonCode }]
                : []),
              { label: 'Description', value: d(e.description) },
            ]}
          />
        </CardBody>
      </Card>
      {e.convertedQuotationId ? null : ['Closed', 'Cancelled'].includes(e.status) ? null : !e.customerId ? (
        <NextStep>
          This enquiry is from a prospect. Add them as a customer in Customers, then link the customer here
          before converting it to a quotation.
        </NextStep>
      ) : (e.requirements ?? []).length === 0 ? (
        <NextStep>Next: add the services the customer asked for, then convert it to a quotation.</NextStep>
      ) : (
        <NextStep>Next: when you are ready to price it, use Convert to quotation.</NextStep>
      )}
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
            { key: 'e', header: 'Needed on', hideOnMobile: true, cell: (r) => day(r.expectedDate) },
            // No requirement update/delete endpoint (API-ISS-027): offered disabled with the reason.
            lineActionsColumn<(typeof reqs)[number]>({
              n: (r) => reqs.indexOf(r) + 1,
              name: (r) => String(r.serviceName ?? r.serviceCode ?? 'service'),
              edit: () => reqGate,
              remove: () => reqGate,
            }),
          ]}
        />
      </Section>
      <Section
        title="Activities"
        action={
          manage ? (
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setActivity('log')}>
                Log activity
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setActivity('schedule')}>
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
            { key: 'f', header: 'Follow up', hideOnMobile: true, cell: (r) => day(r.followUpDate) },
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
                          'Record what happened. Giving a next action or date sets the next follow-up.',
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
        <Section title="Stage history">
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
        </Section>
      ) : null}
      {activity ? (
        <ActivityDialog
          kind={activity}
          enquiryPath={self}
          onClose={() => setActivity(undefined)}
          onScheduled={(aid) => {
            const next = [...readScheduled(), aid];
            writeScheduled(next);
            setScheduled(next);
          }}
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

/** Common activity types, offered as suggestions; any other word can be typed. */
const ACTIVITY_SUGGESTIONS = ['Call', 'Meeting', 'Email', 'Site visit', 'Note'];

/**
 * Log an activity that happened (POST /enquiries/{id}/activities) or schedule a follow-up
 * (POST /enquiries/{id}/activities/schedule). Hand-built so the labels read plainly (no "Scheduled at UTC",
 * no duplicate "Activity type" fields from the generated form).
 */
function ActivityDialog({
  kind,
  enquiryPath,
  onClose,
  onScheduled,
}: {
  kind: 'log' | 'schedule';
  enquiryPath: string;
  onClose: () => void;
  onScheduled: (activityId: string) => void;
}) {
  const write = useComWrite();
  const toast = useToast();
  const schedule = kind === 'schedule';
  const [type, setType] = useState('Call');
  const [typeId, setTypeId] = useState('');
  const [notes, setNotes] = useState('');
  const [when, setWhen] = useState('');
  const [due, setDue] = useState('');
  const [problem, setProblem] = useState<string>();
  const close = () => {
    write.reset();
    onClose();
  };
  return (
    <Dialog
      open
      onClose={close}
      title={schedule ? 'Schedule a follow-up' : 'Log an activity'}
      description={
        schedule
          ? 'Plan the next contact. A due date also sets the enquiry’s next follow-up.'
          : 'A call, meeting or note that already happened.'
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          setProblem(undefined);
          if (!schedule && !type.trim()) return setProblem('Enter the type of activity.');
          if (!notes.trim()) return setProblem('Write a short note.');
          write.mutate(
            schedule
              ? {
                  method: 'post',
                  path: `${enquiryPath}/activities/schedule`,
                  body: {
                    activityTypeId: typeId || null,
                    activityType: 'FollowUp',
                    notes: notes.trim(),
                    scheduledAtUtc: when ? new Date(when).toISOString() : null,
                    assignedUserId: null,
                    nextDueDate: due || null,
                  },
                }
              : {
                  method: 'post',
                  path: `${enquiryPath}/activities`,
                  body: {
                    activityType: type.trim(),
                    notes: notes.trim(),
                    resultingQuotationId: null,
                    assignedUserId: null,
                    followUpDate: due || null,
                  },
                },
            {
              onSuccess: (r) => {
                toast({ title: schedule ? 'Follow-up scheduled' : 'Activity logged' });
                if (schedule && r?.id) onScheduled(String(r.id));
                close();
              },
            },
          );
        }}
      >
        {schedule ? (
          <LookupPick
            label="Kind of follow-up"
            spec={ACTIVITY_TYPE}
            value={typeId}
            onChange={setTypeId}
            hint="Optional. Set up the kinds in Setup → Activity types."
          />
        ) : (
          <>
            <TextField
              label="Type"
              required
              list="enquiry-activity-types"
              value={type}
              onChange={(ev) => setType(ev.target.value)}
              hint="Pick a suggestion or type your own."
            />
            <datalist id="enquiry-activity-types">
              {ACTIVITY_SUGGESTIONS.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </>
        )}
        <TextareaField
          label="Notes"
          required
          rows={3}
          value={notes}
          onChange={(ev) => setNotes(ev.target.value)}
        />
        {schedule ? (
          <TextField
            label="Planned for"
            type="datetime-local"
            value={when}
            onChange={(ev) => setWhen(ev.target.value)}
            hint="Optional: the date and time of the call or visit."
          />
        ) : null}
        <TextField
          label={schedule ? 'Next due date' : 'Follow up on'}
          type="date"
          value={due}
          onChange={(ev) => setDue(ev.target.value)}
        />
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" busy={write.isPending}>
            {schedule ? 'Schedule' : 'Log activity'}
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
