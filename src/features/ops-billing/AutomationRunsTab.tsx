import { useState } from 'react';
import { isProblemDetailsError } from '@/shared/api/problem-details';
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
import { formatMoney } from '@/shared/utils/format';
import { usePreviewSupport } from './preview-support';
import { billTone, useBillGet, useBillWrite, words } from './billing-api';
import {
  RUN_PERM,
  RUN_TYPES,
  RUNS,
  groupPreview,
  filterDenial,
  hasMorePages,
  isPersistedRun,
  isPreviewRun,
  runBody,
  runInputsKey,
  runItemsPath,
  runProblems,
  runTypeLabel,
  runUsesFilter,
  runsPath,
  type BillingRun,
  type BillingRunItem,
  type RunForm,
} from './automation-runs';

const PAGE = 25;
const StateBadge = ({ s }: { s: unknown }) => (s ? <Badge tone={billTone(s)}>{words(s)}</Badge> : null);
const CUSTOMER = { resource: 'customers', value: 'id' };
const WAREHOUSE = { resource: 'warehouses', value: 'id' };
const CONTRACT = { resource: 'contracts-lookup', value: 'id' };
const CONTRACT_VIEW = 'commercial.contract.view';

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
            // A preview (zero id) is never a stored run: no items to open.
            cell: (r) =>
              isPersistedRun(r) ? (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Items of ${runTypeLabel(r.runType)} run ${d(r.billingPeriodStart)}`}
                  onClick={() => setOpen(r)}
                >
                  Items
                </Button>
              ) : null,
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
      {open && isPersistedRun(open) ? <RunItemsDialog run={open} onClose={() => setOpen(undefined)} /> : null}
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
 * POST /billing/automation-runs/run (billing.automation.run). Preview first: the dialog sends
 * `dryRun: true`, which creates nothing, and shows what the server would charge. Only then, for the
 * same inputs and with an explicit acknowledgement, does "Run billing" send the real run. Never runs
 * on its own.
 */
function RunNowDialog({ onClose }: { onClose: () => void }) {
  const previewWrite = useBillWrite();
  const runWrite = useBillWrite();
  const toast = useToast();
  const { principal } = useSession();
  const canPickContract = hasPermission(principal, CONTRACT_VIEW);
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
  const [preview, setPreview] = useState<{ key: string; run: BillingRun }>();
  const [done, setDone] = useState<BillingRun>();
  const support = usePreviewSupport();
  const problems = runProblems(f);
  const key = runInputsKey(f);
  const current = preview?.key === key ? preview.run : undefined;
  const set = (k: keyof RunForm) => (v: string) => {
    setF({ ...f, [k]: v });
    setAck(false);
    runWrite.reset();
  };
  const close = () => {
    previewWrite.reset();
    runWrite.reset();
    onClose();
  };
  return (
    <Dialog
      open
      onClose={close}
      title="Run billing now"
      description="Preview first: the preview shows what would be charged for the period and creates nothing. Run billing only after checking it; charges already created for the period are skipped."
      size="xl"
      dirty={!done && ack}
    >
      {support.loading ? (
        <StatusMessage kind="loading" title="Checking the server version…" />
      ) : !support.supported ? (
        <div className="space-y-3">
          <StatusMessage
            kind="denied"
            title="Billing preview isn't on this server yet"
            description="The server running now would create real charges even for a preview, so Run now is closed here. Ask the backend team to publish the latest API (with the billing preview), then try again. Scheduled billing runs are not affected."
          />
          <Button variant="secondary" onClick={close}>
            Close
          </Button>
        </div>
      ) : done ? (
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
        <div className="space-y-5">
          <form
            noValidate
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setShown(problems);
              if (problems.length) return;
              setAck(false);
              runWrite.reset();
              previewWrite.mutate(
                { method: 'post', path: `${RUNS}/run`, body: runBody(f, true) },
                { onSuccess: (r) => setPreview({ key, run: r as unknown as BillingRun }) },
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
            {runUsesFilter(f.runType, 'contractId') && canPickContract ? (
              <LookupPick
                label="Contract"
                spec={CONTRACT}
                value={f.contractId}
                allLabel="All contracts"
                onChange={set('contractId')}
              />
            ) : null}
            {runUsesFilter(f.runType, 'warehouseId') ? (
              <LookupPick
                label="Warehouse"
                spec={WAREHOUSE}
                value={f.warehouseId}
                allLabel="All active warehouses"
                onChange={set('warehouseId')}
              />
            ) : null}
            {shown.length ? (
              <ul role="alert" className="list-disc pl-6 text-body-s text-danger">
                {shown.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : null}
            {previewWrite.error ? <RunError error={previewWrite.error} /> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant={current ? 'secondary' : 'primary'} busy={previewWrite.isPending}>
                {current ? 'Preview again' : 'Preview'}
              </Button>
              <Button type="button" variant="secondary" onClick={close}>
                Cancel
              </Button>
            </div>
          </form>
          {preview && !current ? (
            <p role="status" className="text-body-s text-fg-muted">
              The choices changed since the last preview. Preview again before running billing.
            </p>
          ) : null}
          {current && !isPreviewRun(current) ? (
            <div role="alert" className="text-body-s text-danger">
              <p className="font-semibold">The server ran billing instead of previewing it.</p>
              <p>
                It may not support preview yet. {d(current.chargesCreated)} charge(s) may have been created —
                check the runs list before running again.
              </p>
            </div>
          ) : null}
          {current && isPreviewRun(current) ? (
            <>
              <PreviewResult run={current} />
              <form
                noValidate
                className="space-y-3 border-t border-border-subtle pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!ack || runWrite.isPending) return;
                  runWrite.mutate(
                    { method: 'post', path: `${RUNS}/run`, body: runBody(f, false) },
                    {
                      onSuccess: (r) => {
                        setDone(r as unknown as BillingRun);
                        toast({ title: 'Billing run finished' });
                      },
                    },
                  );
                }}
              >
                <label className="flex items-start gap-2 text-body-s">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4"
                    checked={ack}
                    onChange={(e) => setAck(e.target.checked)}
                  />
                  <span>
                    I have checked the preview and understand Run billing creates billable charges now.
                    Nothing is posted to the ledger.
                  </span>
                </label>
                {runWrite.error ? <RunError error={runWrite.error} /> : null}
                <Button type="submit" variant="danger" disabled={!ack} busy={runWrite.isPending}>
                  Run billing
                </Button>
              </form>
            </>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

/** A refused preview or run. A refused customer/contract/warehouse filter is named; nothing is widened. */
function RunError({ error }: { error: unknown }) {
  const denied = filterDenial(error);
  if (!denied) return <ErrorNote error={error} />;
  const id = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <StatusMessage
      kind="denied"
      title={`You are not allowed to bill the chosen ${denied}`}
      description={`The server refused the ${denied} filter, so nothing was previewed or created. It is not widened to everything you may bill: choose a ${denied} you can bill, or clear the filter.${id ? ` Reference for support: ${id}` : ''}`}
    />
  );
}

/** The dry-run answer: counts, totals per currency, warnings and the candidates grouped by outcome. */
function PreviewResult({ run }: { run: BillingRun }) {
  const customers = useNames(CUSTOMER);
  const groups = groupPreview(run.previewItems);
  const totals = run.currencyTotals ?? [];
  return (
    <section aria-labelledby="billing-preview-title" className="space-y-4">
      <div className="rounded-lg border border-border-subtle bg-info-subtle p-4 text-body-s" role="status">
        <h3 id="billing-preview-title" className="font-semibold">
          Preview only — nothing has been created
        </h3>
        <p className="mt-1 text-fg-muted">
          These figures are for information; source data can change before you run billing.
        </p>
        <p className="mt-2">
          {d(run.totalEvaluated)} checked: {d(run.chargesCreated)} would be charged, {d(run.alreadyProcessed)}{' '}
          already billed, {d(run.skippedIneligible)} not eligible, {d(run.exceptionCount)} exception(s).
        </p>
      </div>
      {run.warnings?.length ? (
        <ul className="list-disc pl-6 text-body-s text-warning" aria-label="Preview warnings">
          {run.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      {totals.length ? (
        <DataTable
          caption="Preview totals by currency"
          rows={totals}
          rowKey={(t) => t.currencyCode}
          columns={[
            { key: 'c', header: 'Currency', cell: (t) => t.currencyCode },
            { key: 'n', header: 'Charges', align: 'right', cell: (t) => d(t.eligibleCount) },
            {
              key: 'net',
              header: 'Net',
              align: 'right',
              cell: (t) => formatMoney(t.totalNetAmount, t.currencyCode),
            },
            {
              key: 'vat',
              header: 'VAT',
              align: 'right',
              cell: (t) => formatMoney(t.totalVatAmount, t.currencyCode),
            },
            {
              key: 'g',
              header: 'Gross',
              align: 'right',
              cell: (t) => formatMoney(t.totalGrossAmount, t.currencyCode),
            },
          ]}
        />
      ) : null}
      {groups.length ? (
        groups.map((g) => (
          <DataTable
            key={g.outcome}
            caption={`Preview: ${g.label} (${g.rows.length})`}
            rows={g.rows}
            rowKey={(r) => `${r.sourceEntityType}-${r.sourceEntityId}-${r.serviceId ?? ''}`}
            columns={[
              {
                key: 's',
                header: 'Source',
                cell: (r) => (
                  <span className="font-medium">{r.sourceReference || words(r.sourceEntityType)}</span>
                ),
              },
              {
                key: 'c',
                header: 'Customer',
                hideOnMobile: true,
                cell: (r) => (r.customerId ? (customers[r.customerId] ?? '—') : '—'),
              },
              {
                key: 'q',
                header: 'Quantity',
                align: 'right',
                hideOnMobile: true,
                cell: (r) => (r.quantity == null ? '—' : `${r.quantity} ${r.unitOfMeasure ?? ''}`.trim()),
              },
              {
                key: 'a',
                header: 'Amount',
                align: 'right',
                cell: (r) =>
                  r.calculatedAmount == null ? '—' : formatMoney(r.calculatedAmount, r.currencyCode),
              },
              {
                key: 'm',
                header: 'Note',
                cell: (r) => (r.errorCode ? `${words(r.errorCode)}: ${d(r.message)}` : d(r.message)),
              },
            ]}
          />
        ))
      ) : (
        <p className="text-body-s text-fg-muted">The preview found nothing to bill for these choices.</p>
      )}
    </section>
  );
}
