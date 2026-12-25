import { Link } from '@tanstack/react-router';
import { todayValue } from '@/features/ops-shared/fields';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { TextField } from '@/shared/ui/Field';
import { Money } from '@/shared/ui/Money';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  ActionDialog,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import { useNames } from '@/features/ops-shared/LineGrid';
import { Panel, RowsTable, StatusBadge, col, useCan } from './WhCommon';
import { ReconstructOccupancyDialog } from './GapWhViews';
import type { Ctx } from './WarehousePage';
import { BILLING_DIRECTIONS, normalizeHandlingResult } from '@/features/ops-billing/charge-results';
import { CUSTOMER, WH, qty, useWhGet, useWhWrite, withQuery, words } from './wh-api';

const today = () => todayValue('date');
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

/**
 * Capacity, usage and storage/handling billing (StorageBilling endpoints under /operations/warehouse).
 * Amounts are calculated by the server and only shown here. Confirming creates a billable charge for
 * the billing workbench; nothing is posted to the ledger (FIN-001).
 */
export function UsageTab({ ctx }: { ctx: Ctx }) {
  const can = useCan();
  const write = useWhWrite();
  const customers = useNames(CUSTOMER);
  const [action, setAction] = useState<ActionSpec>();
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(today());
  const [run, setRun] = useState<Row>();
  const [charge, setCharge] = useState<Row>();
  const [rebuild, setRebuild] = useState(false);
  const wid = ctx.warehouseId;
  const util = useWhGet<Row[]>(
    withQuery(`${WH}/capacity/utilization`, { warehouseId: wid }),
    !!wid && can('capacity_view'),
  );
  const capacity = useWhGet<Row[]>(
    withQuery(`${WH}/capacity`, { warehouseId: wid }),
    !!wid && can('capacity_view'),
  );
  const rules = useWhGet<Row[]>(`${WH}/measurement-rules`, can('usage_view'));
  const history = useWhGet<Row[]>(
    withQuery(`${WH}/occupancy/history`, {
      warehouseId: wid,
      customerId: ctx.customerId || undefined,
      fromDate: from,
      toDate: to,
    }),
    !!wid && can('usage_view'),
  );
  const handling = useWhGet<Row[]>(
    withQuery(`${WH}/handling-billing/usage`, {
      warehouseId: wid,
      customerId: ctx.customerId || undefined,
      fromDate: from,
      toDate: to,
    }),
    !!wid && can('usage_view'),
  );
  if (!wid)
    return <StatusMessage kind="empty" title="Choose a warehouse above to see capacity, usage and billing" />;
  const calc = (run?.run ?? run) as Row | undefined;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <TextField label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="w-44">
          <TextField label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      {can('capacity_view') ? (
        <Panel
          title="Capacity and utilisation"
          action={
            can('capacity_manage') ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Record capacity',
                    description:
                      'A verified measurement of how much the warehouse (or a part of it) can hold.',
                    schema: 'RecordCapacityMeasurementRequest',
                    include: [
                      'capacityDimension',
                      'capacityQuantity',
                      'uomCode',
                      'effectiveFrom',
                      'effectiveTo',
                      'evidenceReference',
                      'operationalRestrictions',
                    ],
                    required: ['capacityDimension', 'capacityQuantity', 'uomCode', 'effectiveFrom'],
                    lookups: { uomCode: { resource: 'uoms', value: 'code' } },
                    initial: { effectiveFrom: today() },
                    extra: { warehouseId: wid },
                    path: `${WH}/capacity`,
                    submitLabel: 'Save',
                    done: 'Capacity recorded',
                  })
                }
              >
                Record capacity
              </Button>
            ) : null
          }
        >
          {util.error ? <ErrorNote error={util.error} /> : null}
          <RowsTable
            caption="Utilisation"
            empty="No capacity recorded yet"
            rows={util.data ?? []}
            columns={[
              col('dim', 'Measured by', (r) => words(r.capacityDimension)),
              col('t', 'Capacity', (r) => `${qty(r.totalCapacity)} ${d(r.uomCode)}`),
              col('o', 'Occupied', (r) => qty(r.occupiedQuantity)),
              col('c', 'Contracted', (r) => qty(r.contractedReservedSpace), false),
              col('f', 'Free', (r) => qty(r.unallocatedCapacity)),
              col('p', 'Used', (r) =>
                r.utilizationPercent == null ? (
                  '—'
                ) : (
                  <Badge
                    tone={
                      Number(r.utilizationPercent) > 90
                        ? 'danger'
                        : Number(r.utilizationPercent) > 75
                          ? 'warning'
                          : 'success'
                    }
                  >{`${qty(r.utilizationPercent)}%`}</Badge>
                ),
              ),
            ]}
          />
          {capacity.data?.length ? (
            <p className="mt-2 text-caption text-fg-muted">
              {capacity.data.length} capacity measurement(s) on record.
            </p>
          ) : null}
        </Panel>
      ) : null}
      {can('usage_view') ? (
        <Panel
          title="Daily occupancy"
          action={
            <Button size="sm" variant="secondary" onClick={() => setRebuild(true)}>
              Rebuild occupancy
            </Button>
          }
        >
          {history.error ? <ErrorNote error={history.error} /> : null}
          <RowsTable
            caption="Occupancy history"
            empty="No occupancy snapshots in this period"
            rows={history.data ?? []}
            columns={[
              col('d', 'Day', (r) => d(r.businessDate)),
              col('c', 'Customer', (r) => customers[String(r.stockOwnerCustomerId)] ?? '—'),
              col('m', 'Measured by', (r) => `${words(r.measurementDimension)} (${d(r.uomCode)})`, false),
              col('p', 'Physical', (r) => qty(r.physicalOccupancyQuantity)),
              col('b', 'Billable', (r) => qty(r.billableOccupancyQuantity)),
              col(
                'h',
                'Held · damaged',
                (r) => `${qty(r.heldOccupancyQuantity)} · ${qty(r.damagedOccupancyQuantity)}`,
                false,
              ),
            ]}
          />
        </Panel>
      ) : null}
      {can('storage_calculate') ? (
        <Panel
          title="Storage billing — single warehouse"
          action={
            <Button
              size="sm"
              onClick={() =>
                setAction({
                  title: 'Calculate storage charges',
                  description:
                    'The server measures usage, applies the contract or rate card and free days, and shows the result for review.',
                  schema: 'CalculateStorageBillingRequest',
                  include: ['customerId', 'periodStart', 'periodEnd', 'contractId', 'direction'],
                  required: ['customerId', 'periodStart', 'periodEnd', 'direction'],
                  lookups: { customerId: CUSTOMER },
                  // Only these two directions are accepted (LIVE-038; "Receivable" is rejected).
                  choices: { direction: BILLING_DIRECTIONS },
                  initial: {
                    customerId: ctx.customerId,
                    periodStart: from,
                    periodEnd: to,
                    direction: 'CustomerCharge',
                  },
                  extra: {
                    warehouseId: wid,
                    persistRun: true,
                    overrideApproved: false,
                  },
                  path: `${WH}/storage-billing/calculate`,
                  submitLabel: 'Calculate',
                  done: 'Calculation ready for review',
                  onDone: (r) => setRun(r),
                })
              }
            >
              Calculate
            </Button>
          }
        >
          {calc ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <StatusBadge s={calc.status} />
                <StatusBadge s={calc.readinessStatus} />
              </div>
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Customer', value: customers[String(calc.customerId)] ?? '—' },
                  { label: 'Period', value: `${d(calc.periodStart)} → ${d(calc.periodEnd)}` },
                  {
                    label: 'Billable usage',
                    value: `${qty(calc.netBillableUsage)} ${d(calc.uomCode)} (gross ${qty(calc.grossUsage)}, free ${qty(calc.freeUsage)})`,
                  },
                  { label: 'Fixed', value: <Money amount={Number(calc.fixedChargeAmount ?? 0)} /> },
                  { label: 'Variable', value: <Money amount={Number(calc.variableChargeAmount ?? 0)} /> },
                  {
                    label: 'Total',
                    value: (
                      <span className="font-semibold">
                        <Money amount={Number(calc.totalCalculatedAmount ?? 0)} /> {d(calc.currencyCode)}
                      </span>
                    ),
                  },
                ]}
              />
              {[
                ...((run?.warnings as string[] | undefined) ?? []),
                ...((run?.unresolvedPolicies as string[] | undefined) ?? []),
              ].length ? (
                <ul className="list-disc rounded-lg border border-warning/40 bg-warning/10 p-3 pl-8 text-body-s">
                  {[
                    ...((run?.warnings as string[] | undefined) ?? []),
                    ...((run?.unresolvedPolicies as string[] | undefined) ?? []),
                  ].map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
              {calc.status === 'Preview' && can('period_review') ? (
                <div className="flex flex-wrap gap-2">
                  {(['Confirm', 'RequestCorrection', 'Reject'] as const).map((a) => (
                    <Button
                      key={a}
                      size="sm"
                      variant={a === 'Confirm' ? 'primary' : 'secondary'}
                      disabled={a === 'Confirm' && calc.readinessStatus !== 'Ready'}
                      onClick={() =>
                        setAction({
                          title:
                            a === 'Confirm'
                              ? 'Confirm storage charge'
                              : a === 'Reject'
                                ? 'Reject calculation'
                                : 'Ask for a correction',
                          description:
                            a === 'Confirm'
                              ? 'Creates a billable charge for the billing workbench. Nothing is posted to the ledger.'
                              : undefined,
                          schema: 'ReviewAndConfirmStoragePeriodRequest',
                          include: ['reviewNotes'],
                          required: a === 'Confirm' ? [] : ['reviewNotes'],
                          extra: {
                            concurrencyStamp: calc.concurrencyStamp,
                            expectedCalculationFingerprint: calc.calculationFingerprint,
                            action: a,
                          },
                          path: `${WH}/storage-billing/calculations/${encodeURIComponent(String(calc.id))}/review`,
                          submitLabel: a === 'Confirm' ? 'Confirm' : 'Send',
                          done: a === 'Confirm' ? 'Storage charge confirmed' : 'Review saved',
                          onDone: (r) => setRun((r?.calculation as Row | undefined) ?? run),
                        })
                      }
                    >
                      {a === 'Confirm' ? 'Confirm charge' : a === 'Reject' ? 'Reject' : 'Ask for correction'}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-body-s text-fg-muted">
              Calculate a period for this warehouse to review the storage charge before it goes to billing.
              For one customer project stored in several warehouses, use{' '}
              <Link to="/ops/warehouse/storage-multi-site" className="text-brand underline">
                multi-site storage billing
              </Link>
              .
            </p>
          )}
        </Panel>
      ) : null}
      {can('usage_view') ? (
        <Panel title="Handling activity">
          {charge ? <HandlingResultNote result={charge} /> : null}
          {handling.error ? <ErrorNote error={handling.error} /> : null}
          <RowsTable
            caption="Verified handling events"
            empty="No verified receipts, dispatches or deliveries in this period"
            rows={handling.data ?? []}
            columns={[
              col('t', 'When', (r) => dt(r.verifiedAtUtc)),
              col('e', 'Event', (r) => `${d(r.sourceEventType)} ${d(r.sourceDocumentNumber)}`),
              col('c', 'Customer', (r) => customers[String(r.customerId)] ?? '—', false),
              col('q', 'Quantity', (r) => `${qty(r.verifiedBaseQuantity)} ${d(r.baseUomCode)}`),
              col('x', '', (r) =>
                can('handling_calculate') ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setAction({
                        title: `Handling charge for ${d(r.sourceEventType)} ${d(r.sourceDocumentNumber)}`,
                        description:
                          'Preview shows the amount without saving. Confirming creates a billable charge; nothing is posted to the ledger.',
                        schema: 'CalculateHandlingChargeRequest',
                        include: ['previewOnly', 'confirmImmediately', 'verifiedHours'],
                        initial: { previewOnly: true, confirmImmediately: false },
                        extra: {
                          sourceEventType: r.sourceEventType,
                          sourceDocumentId: r.sourceDocumentId,
                          warehouseId: wid,
                          customerId: r.customerId ?? null,
                          jobId: r.jobId ?? null,
                          jobServiceLineId: r.jobServiceLineId ?? null,
                          direction: 'CustomerCharge',
                          manualHoursApproved: false,
                          idempotencyKey: newIdempotencyKey(),
                        },
                        path: `${WH}/handling-billing/charges`,
                        submitLabel: 'Calculate',
                        done: 'Handling charge calculated',
                        onDone: (res) => setCharge(res),
                      })
                    }
                  >
                    Charge
                  </Button>
                ) : null,
              ),
            ]}
          />
        </Panel>
      ) : null}
      {can('usage_view') ? (
        <Panel
          title="Usage measurement rules"
          action={
            can('usage_rule_manage') ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setAction({
                    title: 'New measurement rule',
                    description: 'How daily storage usage is measured (pallet positions, area, volume …).',
                    schema: 'CreateUsageMeasurementRuleRequest',
                    required: ['code', 'name', 'measurementDimension', 'effectiveFrom'],
                    initial: { effectiveFrom: today() },
                    path: `${WH}/measurement-rules`,
                    submitLabel: 'Save rule',
                    done: 'Rule saved',
                  })
                }
              >
                New rule
              </Button>
            ) : null
          }
        >
          {rules.error ? <ErrorNote error={rules.error} /> : null}
          <RowsTable
            caption="Measurement rules"
            empty="No rules"
            rows={(rules.data ?? []).map((x) => ({ ...(x.rule as Row), active: x.activeVersion }))}
            columns={[
              col('c', 'Code', (r) => <span className="font-medium">{d(r.code)}</span>),
              col('n', 'Name', (r) => d(r.name)),
              col('m', 'Measures', (r) => words(r.measurementDimension)),
              col('v', 'Version', (r) => d(r.version), false),
              col('s', 'Status', (r) => <StatusBadge s={r.status} />),
            ]}
          />
        </Panel>
      ) : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      {rebuild && can('usage_view') ? (
        <ReconstructOccupancyDialog
          open
          onClose={() => setRebuild(false)}
          warehouseId={wid}
          customerId={ctx.customerId ?? ''}
          fromDate={from}
          toDate={to}
          dimensions={(rules.data ?? []).map((x) =>
            String((x.rule as Row | undefined)?.measurementDimension ?? ''),
          )}
        />
      ) : null}
    </div>
  );
}

/**
 * Handling charge result: a single BillableCharge or, for mixed units, {charges[], totalAmount, currencyCode}
 * (oneOf in the contract; handoff v1.7 §6.2). Both are shown as the server returned them.
 */
function HandlingResultNote({ result }: { result: Row }) {
  const r = normalizeHandlingResult(result);
  return (
    <div role="status" className="mb-3 space-y-2 rounded-lg border border-border-subtle p-3 text-body-s">
      {r.multiUom ? (
        <p className="font-medium">
          {r.charges.length} charge{r.charges.length === 1 ? '' : 's'}, one per unit of measure · total{' '}
          <Money amount={Number(r.totalAmount ?? 0)} /> {d(r.currencyCode)}
        </p>
      ) : null}
      <ul className="space-y-1">
        {r.charges.map((c, i) => (
          <li key={String(c.id ?? i)}>
            Charge {d(c.chargeNumber)}: {qty(c.eligibleQuantity)} {d(c.uomCode)} × {qty(c.unitRate)} ={' '}
            <Money amount={Number(c.eligibleAmount ?? 0)} /> {d(c.currencyCode)} ·{' '}
            <StatusBadge s={c.reviewState ?? c.eligibilityState} />
          </li>
        ))}
      </ul>
    </div>
  );
}
