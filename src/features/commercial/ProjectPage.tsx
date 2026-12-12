import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DocumentHeader } from '@/shared/ui/DocumentHeader';
import { usePrintExport } from '@/features/documents/PrintButton';
import { Plus } from 'lucide-react';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, d, dt, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  comPath,
  day,
  money,
  span,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
} from './commercial-api';
import { CONTRACTS, EMPLOYEE, PROJECT_MOVES, type Contract, type ProjectOverview } from './contract-api';
import { NextStep } from './commercial-ui';
import { StatusBadge } from './ContractsPage';
import { projectForm } from './ProjectsPage';
import { OpenEditorFromLink } from '@/shared/ui/edit-link';

/** OP005.02–.06 — project overview (CEE:595), edit, lifecycle (CES:2936-2983), milestones (CEE:607-623). */
export function ProjectPage() {
  const { id } = useParams({ strict: false });
  const pid = String(id ?? '');
  const can = useComCan();
  const write = useComWrite();
  const self = comPath('projects', pid);
  const q = useComGet<ProjectOverview>(`${self}/overview`, !!pid && can('project.view'));
  const [tab, setTab] = useState('milestones');
  const [action, setAction] = useState<ActionSpec>();
  const pe = usePrintExport({ sourceLabel: q.data?.project.projectCode ?? 'Project' });
  const editing = action?.method === 'put' && action.path === self;
  const contracts = useComGet<Paged<Contract>>(
    withQuery(CONTRACTS, { page: '1', pageSize: '100' }),
    editing && can('contract.view'),
  );
  const crumbs = [{ label: 'Customer projects', to: '/crm/projects' }];
  if (!can('project.view'))
    return (
      <div>
        <PageHeader title="Project" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view projects" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Project" crumbs={[...crumbs, { label: 'Project' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const o = q.data;
  if (!o) return <StatusMessage kind="loading" title="Loading project…" />;
  const p = o.project;
  const stamp = p.concurrencyStamp;
  const manage = can('project.manage');
  const moves = can('project.lifecycle') ? (PROJECT_MOVES[p.status] ?? []) : [];
  const costs = can('project.cost_view');
  const editSpec = (): ActionSpec => {
    const form = projectForm(can, contracts.data?.items ?? []);
    return {
      title: 'Edit project',
      schema: 'UpdateCustomerProjectRequest',
      method: 'put',
      ...form,
      include: form.include!.filter((k) => k !== 'projectCode' && k !== 'customerId'),
      required: ['projectName', 'startDate', 'currency'],
      initial: { ...p },
      extra: { ...form.extra, concurrencyStamp: stamp },
      check: (b) => form.check!({ ...b, customerId: p.customerId }),
      path: self,
      submitLabel: 'Save',
      done: 'Project saved',
    };
  };
  const addMilestone = () =>
    setAction({
      title: 'Add a milestone',
      schema: 'CreateProjectMilestoneRequest',
      include: ['name', 'plannedDate', 'ownerEmployeeId', 'notes'],
      required: ['name'],
      lookups: { ownerEmployeeId: EMPLOYEE },
      path: `${self}/milestones`,
      submitLabel: 'Add milestone',
      done: 'Milestone added',
    });
  // The header's Edit button and a list row's Edit link (UX-006) open the same editor, on the same rule.
  const openEdit = manage ? () => setAction(editSpec()) : undefined;
  return (
    <div className="space-y-5">
      <OpenEditorFromLink onOpen={openEdit} />
      <DocumentHeader
        back={{ to: '/crm/projects', label: 'Customer projects' }}
        title={`Project ${p.projectCode}`}
        status={<StatusBadge s={p.status} />}
        badges={<Badge tone="neutral">{span(p.startDate, p.endDate)}</Badge>}
        subtitle={`${p.projectName} · ${p.customerName ?? p.customerCode ?? ''}`}
        edit={openEdit ? { label: 'Edit', onClick: openEdit } : undefined}
        print={pe.printButton}
        primary={
          moves.length
            ? {
                label: 'Change status',
                onClick: () =>
                  setAction({
                    title: 'Change project status',
                    description:
                      'Closing a project is not available yet: it needs Jobs and Billing to confirm nothing is outstanding.',
                    schema: 'ChangeProjectStatusRequest',
                    include: ['targetStatus', 'reason'],
                    required: ['targetStatus'],
                    choices: { targetStatus: moves },
                    initial: { targetStatus: moves[0] },
                    extra: { concurrencyStamp: stamp },
                    check: (b) =>
                      ['Cancelled', 'On_Hold'].includes(String(b.targetStatus)) &&
                      !String(b.reason ?? '').trim()
                        ? 'Give the reason.'
                        : undefined,
                    path: `${self}/status`,
                    submitLabel: 'Change status',
                    done: 'Status changed',
                  }),
              }
            : manage
              ? { label: 'Add milestone', onClick: addMilestone }
              : undefined
        }
        moreBusy={pe.busy}
        more={pe.menuItems}
      />
      {pe.node}
      <Card>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              {
                label: 'Contract',
                value: p.contractId ? (
                  <Link to="/crm/contracts/$id" params={{ id: p.contractId }} className="text-link">
                    {d(p.contractNumber)}
                  </Link>
                ) : (
                  '—'
                ),
              },
              { label: 'Customer reference', value: d(p.externalCustomerReference) },
              { label: 'Estimated revenue', value: money(p.estimatedRevenue, p.currency) },
              ...(costs
                ? [
                    { label: 'Estimated cost', value: money(p.estimatedCost, p.currency) },
                    { label: 'Estimated margin', value: money(p.estimatedMargin, p.currency) },
                  ]
                : []),
              { label: 'Jobs', value: `${o.linkedJobCount} (${o.completedJobCount} completed)` },
              { label: 'Description', value: d(p.description) },
            ]}
          />
          {o.availabilityNote ? (
            <p role="note" className="mt-3 text-body-s text-fg-muted">
              {o.availabilityNote}
            </p>
          ) : null}
        </CardBody>
      </Card>
      {p.status === 'Draft' ? (
        <NextStep>
          Next: add the milestones you have agreed with the customer, then use Change status to make the
          project active so orders and jobs can be linked to it.
        </NextStep>
      ) : null}
      <Tabs
        label="Project sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'milestones', label: 'Milestones', count: o.milestones.length },
          { value: 'history', label: 'Status history' },
        ]}
      />
      {tab === 'milestones' && manage && moves.length ? (
        <div className="flex justify-end">
          <Button size="sm" variant="secondary" icon={<Plus aria-hidden="true" />} onClick={addMilestone}>
            Add milestone
          </Button>
        </div>
      ) : null}
      {tab === 'milestones' ? (
        <DataTable
          caption="Milestones"
          rows={o.milestones}
          rowKey={(r) => String(r.id)}
          emptyTitle="No milestones"
          columns={[
            { key: 'n', header: 'Milestone', cell: (r) => <span className="font-medium">{d(r.name)}</span> },
            { key: 'p', header: 'Planned', cell: (r) => day(r.plannedDate) },
            { key: 'a', header: 'Done on', cell: (r) => day(r.actualCompletionDate) },
            { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
            { key: 'o', header: 'Notes', hideOnMobile: true, cell: (r) => d(r.notes) },
            {
              key: 'x',
              header: 'Actions',
              cell: (r) =>
                manage ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Update ${d(r.name)}`}
                    onClick={() =>
                      setAction({
                        title: `Update ${d(r.name)}`,
                        description: 'Set the completion date and status when it is done.',
                        schema: 'UpdateProjectMilestoneRequest',
                        method: 'put',
                        include: [
                          'name',
                          'status',
                          'plannedDate',
                          'actualCompletionDate',
                          'ownerEmployeeId',
                          'notes',
                        ],
                        required: ['name', 'status'],
                        initial: { ...r },
                        lookups: { ownerEmployeeId: EMPLOYEE },
                        extra: { concurrencyStamp: r.concurrencyStamp },
                        path: comPath('projects', p.id, `/milestones/${encodeURIComponent(String(r.id))}`),
                        submitLabel: 'Save',
                        done: 'Milestone saved',
                      })
                    }
                  >
                    Update
                  </Button>
                ) : null,
            },
          ]}
        />
      ) : (
        <DataTable
          caption="Status history"
          rows={o.statusHistory}
          rowKey={(r) => String(r.id)}
          emptyTitle="No history"
          columns={[
            { key: 's', header: 'Change', cell: (r) => `${words(r.fromStatus)} → ${words(r.toStatus)}` },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      )}
      <ActionDialog
        action={editing ? editSpec() : action}
        onClose={() => setAction(undefined)}
        write={write}
      />
    </div>
  );
}
