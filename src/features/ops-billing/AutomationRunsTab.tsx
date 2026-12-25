import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { d, dt } from '@/features/ops-shared/ops-ui';
import { Badge } from '@/shared/ui/Badge';
import { billTone, useBillGet, useBillWrite, words } from './billing-api';
import {
  RUN_PERM,
  RUN_TYPES,
  RUNS,
  hasMorePages,
  runBody,
  runItemsPath,
  runProblems,
  runTypeLabel,
  runsPath,
  type BillingRun,
  type BillingRunItem,
  type RunForm,
} from './automation-runs';

const PAGE = 25;
const StateBadge = ({ s }: { s: unknown }) => (s ? <Badge tone={billTone(s)}>{words(s)}</Badge> : null);
const CUSTOMER = { resource: 'customers', value: 'id' };
const WAREHOUSE = { resource: 'warehouses', value: 'id' };

export const useRunCan = () => {
  const { principal } = useSession();
  return (p: keyof typeof RUN_PERM) => hasPermission(principal, RUN_PERM[p]);
};

const firstOfLastMonth = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
};
const endOfLastMonth = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 0)).toISOString().slice(0, 10);
};

/** Recurring billing automation runs: list, drill into items, and (with billing.automation.run) run now. */
export function AutomationRunsTab() {
  const can = useRunCan();
  const [page, setPage] = useState(1);
  const q = useBillGet<BillingRun[]>(runsPath(page, PAGE), can('view'));
  const [open, setOpen] = useState<BillingRun>();
  const [running, setRunning] = useState(false);
  if (!can('view'))
    return <StatusMessage kind="denied" title="You do not have permission to view billing automation runs" />;
  const rows = q.data ?? [];
  return (
    <Card>
      <CardBody>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-body-s text-fg-muted">
            Each run checks contracts, storage or completed handling for a period and creates billable charges
            for the workbench. Runs never post to the ledger.
          </p>
          {can('run') ? <Button onClick={() => setRunning(true)}>Run now</Button> : null}
        </div>
      </CardBody>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Billing automation runs"
        exportName="Billing automation runs"
        rows={rows}
        loading={q.isPending}
        rowKey={(r) => String(r.id)}
        emptyTitle="No automation runs yet"
        columns={[
          {
            key: 't',
            header: 'Run',
            cell: (r) => <span className="font-medium">{runTypeLabel(r.runType)}</span>,
          },
          {
            key: 'p',
            header: 'Period',
            cell: (r) => `${d(r.billingPeriodStart)} → ${d(r.billingPeriodEnd)}`,
          },
          { key: 's', header: 'Status', cell: (r) => <StateBadge s={r.status} /> },
          { key: 'e', header: 'Checked', hideOnMobile: true, cell: (r) => d(r.totalEvaluated) },
          { key: 'c', header: 'Charges created', cell: (r) => d(r.chargesCreated) },
          {
            key: 'x',
            header: 'Exceptions',
            hideOnMobile: true,
            cell: (r) => d(r.exceptionCount),
          },
          { key: 'st', header: 'Started', hideOnMobile: true, cell: (r) => dt(r.startedAtUtc) },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (r) => (
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Items of ${runTypeLabel(r.runType)} run ${d(r.billingPeriodStart)}`}
                onClick={() => setOpen(r)}
              >
                Items
              </Button>
            ),
          },
        ]}
      />
      <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Newer runs
        </Button>
        <span className="text-caption text-fg-muted">Page {page}</span>
        <Button
          size="sm"
          variant="secondary"
          disabled={!hasMorePages(q.data, PAGE)}
          onClick={() => setPage(page + 1)}
        >
          Older runs
        </Button>
      </div>
      {open ? <RunItemsDialog run={open} onClose={() => setOpen(undefined)} /> : null}
      {running ? <RunNowDialog onClose={() => setRunning(false)} /> : null}
    </Card>
  );
}

function RunItemsDialog({ run, onClose }: { run: BillingRun; onClose: () => void }) {
  const q = useBillGet<BillingRunItem[]>(runItemsPath(run.id));
  const customers = useNames(CUSTOMER);
  return (
    <Dialog
      open
      onClose={onClose}
      title={`${runTypeLabel(run.runType)} · ${d(run.billingPeriodStart)} → ${d(run.billingPeriodEnd)}`}
      description={`Started ${dt(run.startedAtUtc)}${run.completedAtUtc ? `, finished ${dt(run.completedAtUtc)}` : ''}. Reference ${d(run.correlationId)}.`}
      size="xl"
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Run items"
        rows={q.data ?? []}
        loading={q.isPending}
        rowKey={(r) => String(r.id)}
        emptyTitle="This run checked nothing"
        columns={[
          {
            key: 's',
            header: 'Source',
            cell: (r) => <span className="font-medium">{words(r.sourceEntityType)}</span>,
          },
          {
            key: 'c',
            header: 'Customer',
            hideOnMobile: true,
            cell: (r) => (r.customerId ? (customers[r.customerId] ?? '—') : '—'),
          },
          { key: 'o', header: 'Outcome', cell: (r) => <StateBadge s={r.outcome} /> },
          {
            key: 'm',
            header: 'Message',
            cell: (r) => (r.errorCode ? `${words(r.errorCode)}: ${d(r.message)}` : d(r.message)),
          },
          {
            key: 'ch',
            header: 'Charge',
            hideOnMobile: true,
            cell: (r) => (r.billableChargeId ? 'Charge created' : '—'),
          },
          { key: 't', header: 'When', hideOnMobile: true, cell: (r) => dt(r.createdAtUtc) },
        ]}
      />
    </Dialog>
  );
}

/**
 * POST /billing/automation-runs/run. The contract has no dry-run or preview for this request, so the
 * run asks for an explicit acknowledgement before it is sent.
 */
function RunNowDialog({ onClose }: { onClose: () => void }) {
  const write = useBillWrite();
  const toast = useToast();
  const [f, setF] = useState<RunForm>({
    runType: 'ContractRecurring',
    billingPeriodStart: firstOfLastMonth(),
    billingPeriodEnd: endOfLastMonth(),
    contractId: '',
    warehouseId: '',
    customerId: '',
  });
  const [ack, setAck] = useState(false);
  const [shown, setShown] = useState<string[]>([]);
  const [done, setDone] = useState<BillingRun>();
  const problems = runProblems(f);
  const set = (k: keyof RunForm) => (v: string) => setF({ ...f, [k]: v });
  return (
    <Dialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="Run billing now"
      description="Creates billable charges for the period straight away. There is no preview for this run; charges already created for the period are skipped."
      dirty={!done && ack}
    >
      {done ? (
        <div className="space-y-3 text-body-s" role="status">
          <p>
            {runTypeLabel(done.runType)} run {words(done.status).toLowerCase()}: {d(done.chargesCreated)}{' '}
            charge(s) created, {d(done.alreadyProcessed)} already billed, {d(done.exceptionCount)}{' '}
            exception(s).
          </p>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      ) : (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setShown(problems);
            if (problems.length || !ack) return;
            write.mutate(
              { method: 'post', path: `${RUNS}/run`, body: runBody(f) },
              {
                onSuccess: (r) => {
                  setDone(r as unknown as BillingRun);
                  toast({ title: 'Billing run finished' });
                },
              },
            );
          }}
        >
          <SelectField
            label="What to bill"
            value={f.runType}
            onChange={(e) => set('runType')(e.target.value)}
            options={RUN_TYPES.map((t) => ({ value: t.value, label: t.label }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Period start"
              type="date"
              required
              value={f.billingPeriodStart}
              onChange={(e) => set('billingPeriodStart')(e.target.value)}
            />
            <TextField
              label="Period end"
              type="date"
              required
              value={f.billingPeriodEnd}
              onChange={(e) => set('billingPeriodEnd')(e.target.value)}
            />
          </div>
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            value={f.customerId}
            allLabel="All customers"
            onChange={set('customerId')}
          />
          {f.runType === 'WarehouseStorage' ? (
            <LookupPick
              label="Warehouse"
              spec={WAREHOUSE}
              value={f.warehouseId}
              allLabel="All active warehouses"
              onChange={set('warehouseId')}
            />
          ) : null}
          <label className="flex items-start gap-2 text-body-s">
            <input
              type="checkbox"
              className="mt-0.5 size-4"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
            />
            <span>
              I understand this creates billable charges now (not a preview). Nothing is posted to the ledger.
            </span>
          </label>
          {shown.length ? (
            <ul role="alert" className="list-disc pl-6 text-body-s text-danger">
              {shown.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : null}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" disabled={!ack} busy={write.isPending}>
              Run billing
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
