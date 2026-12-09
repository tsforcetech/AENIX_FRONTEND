import { useState, type ReactNode } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { Money } from '@/shared/ui/Money';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate } from '@/shared/utils/format';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  Loadable,
  Section,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import {
  ALLOCATION_MODES,
  COST_PROFILE,
  DOCUMENT_TYPE,
  DRIVER,
  EQUIPMENT,
  FLEET,
  RESOURCE_TYPES,
  UOM,
  VEHICLE,
  fleetTone,
  nowLocal,
  statusLabel,
  useFleetGet,
  useFleetWrite,
} from './fleet-api';

/**
 * Fleet registers (OP009.06–.09, .11, .12, .14): expenses, odometer, maintenance and resource
 * documents — FleetEndpoints.cs L329–L610. Rows are the domain records the server returns
 * (FleetModels.cs); vehicle and driver names come from the availability calendar.
 */
export type Can = (perm: string) => boolean;
export type Open = (a: ActionSpec) => void;
export type Names = Record<string, string>;

const col = <T extends Row>(key: string, header: string, cell: (r: T) => ReactNode, mobile = true) =>
  ({ key, header, cell, hideOnMobile: !mobile }) as Column<T>;
const name = (names: Names, v: unknown) => (v ? (names[String(v)] ?? 'Unknown') : '—');
const day = (v: unknown) => (typeof v === 'string' && v ? formatDate(v) : '—');
const expensePath = (id: unknown, sub: string) => `${FLEET}/expenses/${encodeURIComponent(String(id))}${sub}`;

/** Expense rows with their approval actions (Draft → Submitted → Approved → allocated). */
export function expenseColumns(can: Can, open: Open, names: Names, costVisible = true): Column<Row>[] {
  const simple = (title: string, sub: string, r: Row, done: string, reason = false): ActionSpec => ({
    title,
    schema: 'FleetActionConcurrencyRequest',
    include: reason ? ['reason'] : [],
    required: reason ? ['reason'] : [],
    extra: {
      concurrencyStamp: r.concurrencyStamp,
      idempotencyKey: newIdempotencyKey(),
      ...(reason ? {} : { reason: null }),
    },
    path: expensePath(r.id, sub),
    submitLabel: title.split(' ')[0] ?? title,
    done,
  });
  return [
    col('date', 'Date', (r) => dt(r.expenseDateUtc)),
    col('cat', 'Category', (r) => statusLabel(String(r.sourceCategory ?? ''))),
    col('res', 'Vehicle / driver', (r) => `${name(names, r.vehicleId)} · ${name(names, r.driverId)}`, false),
    col(
      'ref',
      'Reference',
      (r) => d(r.receiptReference ?? r.externalTransactionRef ?? r.payrollReference),
      false,
    ),
    col('amt', 'Amount', (r) =>
      costVisible && r.totalAmount != null ? (
        <span className="whitespace-nowrap">
          <Money amount={r.totalAmount as number} /> {d(r.currency)}
        </span>
      ) : (
        '—'
      ),
    ),
    col('st', 'Approval', (r) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={fleetTone(String(r.approvalStatus))}>{d(r.approvalStatus)}</Badge>
        {r.isUnmatchedImport ? <Badge tone="warning">Unmatched import</Badge> : null}
        {Number(r.allocatedAmount) > 0 ? (
          <span className="text-caption text-fg-muted">Allocated {d(r.allocatedAmount)}</span>
        ) : null}
      </div>
    )),
    col('act', '', (r) => {
      const st = String(r.approvalStatus);
      return (
        <div className="flex flex-wrap justify-end gap-2">
          {st === 'Draft' && can('expense_manage') ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => open(simple('Submit expense', '/submit', r, 'Expense submitted'))}
            >
              Submit
            </Button>
          ) : null}
          {st === 'Submitted' && can('expense_approve') ? (
            <>
              <Button
                size="sm"
                onClick={() => open(simple('Approve expense', '/approve', r, 'Expense approved'))}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => open(simple('Reject expense', '/reject', r, 'Expense rejected', true))}
              >
                Reject
              </Button>
            </>
          ) : null}
          {st === 'Approved' && can('cost_verify') ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                open({
                  title: 'Allocate expense to job cost',
                  description:
                    'Approved manual allocation needs a reason or approval reference. Formula-driven allocation needs a measured basis no greater than the total basis.',
                  schema: 'AllocateExpenseRequest',
                  exclude: ['concurrencyStamp', 'idempotencyKey', 'jobId', 'jobServiceLineId', 'tripId'],
                  required: ['allocationMode', 'allocatedAmount'],
                  extra: {
                    concurrencyStamp: r.concurrencyStamp,
                    jobId: r.jobId ?? null,
                    jobServiceLineId: r.jobServiceLineId ?? null,
                    tripId: r.tripId ?? null,
                    idempotencyKey: newIdempotencyKey(),
                  },
                  initial: {
                    allocationMode: 'ApprovedManual',
                    allocatedAmount: r.totalAmount,
                    allocatedQuantity: r.quantity,
                  },
                  choices: { allocationMode: ALLOCATION_MODES },
                  lookups: { costAllocationProfileId: COST_PROFILE },
                  path: expensePath(r.id, '/allocate'),
                  submitLabel: 'Allocate',
                  done: 'Expense allocated',
                  check: (b) => {
                    if (!r.jobId)
                      return 'This expense is not linked to a job; it cannot be allocated to job cost';
                    if (b.allocationMode === 'ApprovedManual' && !b.reason && !b.approvalReference)
                      return 'Enter a reason or an approval reference';
                    if (
                      b.allocationMode === 'FormulaDriven' &&
                      (b.measuredBasisQuantity == null ||
                        b.totalBasisQuantity == null ||
                        Number(b.measuredBasisQuantity) > Number(b.totalBasisQuantity))
                    )
                      return 'Measured basis must be entered and no greater than the total basis';
                    return undefined;
                  },
                })
              }
            >
              Allocate
            </Button>
          ) : null}
        </div>
      );
    }),
  ];
}

const CATEGORIES = ['All', 'TripExpense', 'Fuel', 'TollParking', 'DriverAllowance'];

export function ExpensesRegister({ can, open, names }: { can: Can; open: Open; names: Names }) {
  const [category, setCategory] = useState('All');
  const q = useFleetGet<Row[]>(`${FLEET}/expenses${category === 'All' ? '' : `?sourceCategory=${category}`}`);
  return (
    <Section
      title="Expenses, fuel, tolls and allowances"
      action={
        <div className="w-56">
          <SelectField
            label="Category"
            options={CATEGORIES.map((c) => ({
              value: c,
              label: c === 'All' ? 'All categories' : statusLabel(c),
            }))}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </div>
      }
    >
      <p className="text-body-s text-fg-muted">
        Trip expenses, fuel, tolls and allowances are entered from the trip. Approval does not post to the
        ledger; posting waits for the accounts module (FIN-001).
      </p>
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Fleet expenses"
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No expenses"
            columns={expenseColumns(can, open, names)}
          />
        )}
      </Loadable>
      {can('expense_manage') ? <TollImport /> : null}
    </Section>
  );
}

interface TollImportResult {
  totalRows: number;
  validRows: number;
  duplicateRows: number;
  unmatchedRows: number;
  invalidRows: number;
  committed: boolean;
  messages: string[];
}

/** OP009.08 toll / Salik import — POST /tolls/import (ImportTollParkingRequest), preview then commit. */
function TollImport() {
  const write = useFleetWrite();
  const toast = useToast();
  const [source, setSource] = useState('');
  const [text, setText] = useState('');
  const [result, setResult] = useState<TollImportResult>();
  const [parseError, setParseError] = useState('');
  const parse = () => {
    const rows = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l, i) => !(i === 0 && /vehicle/i.test(l)))
      .map((l) => l.split(',').map((c) => c.trim()));
    const bad = rows.findIndex((c) => c.length < 6 || !c[0] || !c[1] || Number.isNaN(Number(c[3])) || !c[5]);
    if (bad >= 0)
      return {
        error: `Row ${bad + 1} needs vehicle, date, location, amount, currency, transaction reference`,
      };
    return {
      rows: rows.map((c) => ({
        vehicleCodeOrReg: c[0],
        transactionDateUtc: c[1],
        tollGateOrLocation: c[2] || null,
        amount: Number(c[3]),
        currency: c[4],
        externalTransactionRef: c[5],
        tripId: null,
      })),
    };
  };
  const run = (commit: boolean) => {
    const p = parse();
    if ('error' in p) {
      setParseError(p.error ?? '');
      return;
    }
    setParseError('');
    if (!source.trim()) {
      setParseError('Enter the source system');
      return;
    }
    write.mutate(
      {
        method: 'post',
        path: `${FLEET}/tolls/import`,
        body: { sourceSystem: source.trim(), rows: p.rows, commit },
      },
      {
        onSuccess: (r) => {
          setResult(r as unknown as TollImportResult);
          if (commit) toast({ title: 'Toll records imported' });
        },
      },
    );
  };
  return (
    <div className="space-y-3 rounded-lg border border-border-subtle p-4">
      <h3 className="text-body font-semibold">Import tolls and parking</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label="Source system"
          required
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
      </div>
      <TextareaField
        label="Rows (CSV)"
        hint="One row per line: vehicle code or registration, date (UTC), toll gate or location, amount, currency, transaction reference."
        rows={5}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setResult(undefined);
        }}
      />
      {parseError ? <p className="text-body-s text-danger">{parseError}</p> : null}
      {write.error ? <ErrorNote error={write.error} /> : null}
      {result ? (
        <div className="text-body-s">
          <p>
            {result.committed ? 'Imported' : 'Preview'}: {result.totalRows} rows · {result.validRows} valid ·{' '}
            {result.duplicateRows} duplicate · {result.unmatchedRows} unmatched · {result.invalidRows} invalid
          </p>
          {result.messages.length ? (
            <ul className="mt-1 list-disc pl-5 text-fg-muted">
              {result.messages.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button variant="secondary" disabled={write.isPending || !text.trim()} onClick={() => run(false)}>
          Preview
        </Button>
        <Button disabled={write.isPending || !result || result.committed} onClick={() => run(true)}>
          Import
        </Button>
      </div>
    </div>
  );
}

export function OdometerRegister({ can, open, names }: { can: Can; open: Open; names: Names }) {
  const q = useFleetGet<Row[]>(`${FLEET}/odometer`);
  return (
    <Section
      title="Odometer readings"
      action={
        can('fuel_mileage') ? (
          <Button
            variant="secondary"
            onClick={() =>
              open({
                title: 'Record odometer reading',
                description:
                  'End must not be below start. Mark a rollover or correction and give the reason.',
                schema: 'RecordOdometerRequest',
                exclude: ['idempotencyKey', 'tripId'],
                required: ['vehicleId', 'readingDateUtc', 'odometerStart', 'odometerEnd', 'odometerUom'],
                extra: { tripId: null, idempotencyKey: newIdempotencyKey() },
                initial: {
                  readingDateUtc: nowLocal(),
                  odometerUom: 'KM',
                  readingSource: 'Manual',
                },
                lookups: { vehicleId: VEHICLE, odometerUom: UOM },
                path: `${FLEET}/odometer`,
                submitLabel: 'Record',
                done: 'Odometer reading recorded',
                check: (b) =>
                  Number(b.odometerEnd) < Number(b.odometerStart)
                    ? 'End reading cannot be below the start reading'
                    : b.isRolloverOrCorrection && !b.correctionReason
                      ? 'Enter the correction reason'
                      : undefined,
              })
            }
          >
            Record reading
          </Button>
        ) : null
      }
    >
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Odometer readings"
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No odometer readings"
            columns={[
              col('date', 'Date', (r) => dt(r.readingDateUtc)),
              col('veh', 'Vehicle', (r) => name(names, r.vehicleId)),
              col(
                'read',
                'Reading',
                (r) => `${d(r.odometerStart)} → ${d(r.odometerEnd)} ${d(r.odometerUom)}`,
              ),
              col('dist', 'Distance', (r) => d(r.distanceCalculated), false),
              col('src', 'Source', (r) => d(r.readingSource), false),
              col('st', 'Status', (r) => (
                <div className="flex flex-col items-start gap-1">
                  <Badge tone={fleetTone(String(r.verificationStatus))}>{d(r.verificationStatus)}</Badge>
                  {r.isRolloverOrCorrection ? (
                    <span className="text-caption text-fg-muted">Correction: {d(r.correctionReason)}</span>
                  ) : null}
                </div>
              )),
            ]}
          />
        )}
      </Loadable>
    </Section>
  );
}

const maintPath = (id: unknown, sub: string) =>
  `${FLEET}/maintenance/records/${encodeURIComponent(String(id))}${sub}`;

export function MaintenanceRegister({ can, open, names }: { can: Can; open: Open; names: Names }) {
  const [dueOnly, setDueOnly] = useState(false);
  const schedules = useFleetGet<Row[]>(`${FLEET}/maintenance/schedules${dueOnly ? '?dueOnly=true' : ''}`);
  const records = useFleetGet<Row[]>(`${FLEET}/maintenance/records`);
  const write = useFleetWrite();
  const toast = useToast();
  const step = (r: Row, label: string, sub: string, done: string): ActionSpec => ({
    title: `${label} ${d(r.maintenanceNumber)}`,
    schema: 'FleetActionConcurrencyRequest',
    include: [],
    extra: { concurrencyStamp: r.concurrencyStamp, reason: null, idempotencyKey: newIdempotencyKey() },
    path: maintPath(r.id, sub),
    submitLabel: label,
    done,
  });
  return (
    <div className="space-y-8">
      <StatusMessage
        kind="empty"
        title="New maintenance schedules and records cannot be created here yet"
        description="Both need a maintenance type, and the server publishes no maintenance-type list (API-ISS-011). Existing records can be worked from this screen."
      />
      <Section
        title="Maintenance schedules"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDueOnly((v) => !v)}>
              {dueOnly ? 'Show all' : 'Due only'}
            </Button>
            {can('maintenance_manage') ? (
              <Button
                size="sm"
                disabled={write.isPending}
                onClick={() =>
                  write.mutate(
                    { method: 'post', path: `${FLEET}/maintenance/schedules/evaluate-due` },
                    {
                      onSuccess: (r) =>
                        toast({
                          title: `Due check done: ${Array.isArray(r) ? r.length : 0} schedule(s) due`,
                        }),
                    },
                  )
                }
              >
                Check what is due
              </Button>
            ) : null}
          </div>
        }
      >
        {write.error ? <ErrorNote error={write.error} /> : null}
        <Loadable q={schedules}>
          {(rows) => (
            <DataTable
              caption="Maintenance schedules"
              rows={rows}
              rowKey={(r) => String(r.id)}
              emptyTitle={dueOnly ? 'Nothing is due' : 'No maintenance schedules'}
              columns={[
                col('veh', 'Vehicle', (r) => name(names, r.vehicleId)),
                col(
                  'int',
                  'Interval',
                  (r) =>
                    [
                      r.intervalDays ? `${String(r.intervalDays)} days` : '',
                      r.intervalKm ? `${String(r.intervalKm)} km` : '',
                    ]
                      .filter(Boolean)
                      .join(' / ') || '—',
                ),
                col(
                  'last',
                  'Last service',
                  (r) => `${day(r.lastServiceDate)} · ${d(r.lastServiceOdometer)}`,
                  false,
                ),
                col('next', 'Next due', (r) => `${day(r.nextDueDate)} · ${d(r.nextDueOdometer)}`),
                col('st', 'Status', (r) => (
                  <Badge tone={fleetTone(String(r.scheduleStatus))}>{d(r.scheduleStatus)}</Badge>
                )),
              ]}
            />
          )}
        </Loadable>
      </Section>
      <Section title="Maintenance records">
        <Loadable q={records}>
          {(rows) => (
            <DataTable
              caption="Maintenance records"
              rows={rows}
              rowKey={(r) => String(r.id)}
              emptyTitle="No maintenance records"
              columns={[
                col('no', 'Record', (r) => (
                  <div>
                    <p className="font-medium">{d(r.maintenanceNumber)}</p>
                    <p className="text-caption text-fg-muted">
                      {d(r.classification)} · {d(r.executionType)}
                    </p>
                  </div>
                )),
                col('veh', 'Vehicle', (r) => name(names, r.vehicleId)),
                col('plan', 'Planned', (r) => `${dt(r.plannedStartUtc)} – ${dt(r.plannedEndUtc)}`, false),
                col('issue', 'Issue / work', (r) => d(r.workDescription ?? r.reportedIssue), false),
                col('st', 'Status', (r) => (
                  <Badge tone={fleetTone(String(r.operationalStatus))}>
                    {statusLabel(String(r.operationalStatus ?? ''))}
                  </Badge>
                )),
                col('act', '', (r) => {
                  const st = String(r.operationalStatus);
                  return (
                    <div className="flex flex-wrap justify-end gap-2">
                      {['Draft', 'Scheduled'].includes(st) && can('maintenance_manage') ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => open(step(r, 'Start', '/start', 'Maintenance started'))}
                        >
                          Start
                        </Button>
                      ) : null}
                      {st === 'InProgress' && can('maintenance_manage') ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => open(step(r, 'Complete', '/complete', 'Maintenance completed'))}
                        >
                          Complete
                        </Button>
                      ) : null}
                      {['InProgress', 'Completed'].includes(st) && can('maintenance_close') ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            open({
                              title: `Close ${d(r.maintenanceNumber)}`,
                              description:
                                'Closing returns the vehicle to service. Roadworthiness must be confirmed.',
                              schema: 'CloseMaintenanceRequest',
                              exclude: ['concurrencyStamp'],
                              required: ['roadworthinessVerified'],
                              extra: { concurrencyStamp: r.concurrencyStamp },
                              initial: { workDescription: r.workDescription },
                              path: maintPath(r.id, '/close'),
                              submitLabel: 'Close',
                              done: 'Maintenance closed',
                              check: (b) =>
                                b.roadworthinessVerified !== true
                                  ? 'Confirm the vehicle is roadworthy before closing'
                                  : undefined,
                            })
                          }
                        >
                          Close
                        </Button>
                      ) : null}
                    </div>
                  );
                }),
              ]}
            />
          )}
        </Loadable>
      </Section>
    </div>
  );
}

const DOC_FILTERS = [
  { value: 'all', label: 'All current documents' },
  { value: 'expiring', label: 'Expiring in 30 days' },
  { value: 'expired', label: 'Expired' },
];
const DOC_FIELDS = {
  schema: 'CreateResourceDocumentRequest',
  exclude: ['attachmentVerified', 'attachmentId'],
  required: ['resourceType', 'documentTypeId', 'documentNumber', 'expiryDate'],
  choices: { resourceType: RESOURCE_TYPES },
  lookups: { vehicleId: VEHICLE, driverId: DRIVER, equipmentId: EQUIPMENT, documentTypeId: DOCUMENT_TYPE },
  check: (b: Record<string, unknown>) => {
    const target = { Vehicle: b.vehicleId, Driver: b.driverId, Equipment: b.equipmentId }[
      String(b.resourceType)
    ];
    if (!target)
      return `Choose the ${String(b.resourceType ?? 'resource').toLowerCase()} this document belongs to`;
    if (b.effectiveDate && String(b.expiryDate) < String(b.effectiveDate))
      return 'Expiry must be after the effective date';
    return undefined;
  },
};

export function DocumentsRegister({ can, open, names }: { can: Can; open: Open; names: Names }) {
  const [filter, setFilter] = useState('all');
  const qs =
    filter === 'expiring'
      ? '?expiringOnly=true&withinDays=30'
      : filter === 'expired'
        ? '?expiredOnly=true'
        : '';
  const q = useFleetGet<Row[]>(`${FLEET}/documents${qs}`);
  const docPath = (id: unknown, sub: string) => `${FLEET}/documents/${encodeURIComponent(String(id))}${sub}`;
  return (
    <Section
      title="Vehicle and driver documents"
      action={
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-56">
            <SelectField
              label="Show"
              options={DOC_FILTERS}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          {can('document_manage') ? (
            <Button
              onClick={() =>
                open({
                  ...DOC_FIELDS,
                  title: 'Add document',
                  description:
                    'Mandatory documents block dispatch once expired. Attachments are verified on the server only.',
                  extra: { attachmentVerified: false, attachmentId: null },
                  initial: {
                    resourceType: 'Vehicle',
                    requiredVerification: true,
                    isMandatoryForDispatch: true,
                  },
                  path: `${FLEET}/documents`,
                  submitLabel: 'Add document',
                  done: 'Document added',
                })
              }
            >
              Add document
            </Button>
          ) : null}
        </div>
      }
    >
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Resource documents"
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle={filter === 'all' ? 'No documents' : 'Nothing in this view'}
            columns={[
              col('doc', 'Document', (r) => (
                <div>
                  <p className="font-medium">{d(r.documentNumber)}</p>
                  <p className="text-caption text-fg-muted">{d(r.issuingAuthority)}</p>
                </div>
              )),
              col(
                'res',
                'Belongs to',
                (r) => `${d(r.resourceType)}: ${name(names, r.vehicleId ?? r.driverId ?? r.equipmentId)}`,
              ),
              col('exp', 'Expires', (r) => day(r.expiryDate)),
              col('flags', 'Dispatch', (r) => (r.isMandatoryForDispatch ? 'Mandatory' : 'Optional'), false),
              col('st', 'Verification', (r) => (
                <div className="flex flex-col items-start gap-1">
                  <Badge tone={fleetTone(String(r.verificationStatus))}>{d(r.verificationStatus)}</Badge>
                  {r.rejectionReason ? (
                    <span className="text-caption text-fg-muted">{String(r.rejectionReason)}</span>
                  ) : null}
                </div>
              )),
              col('act', '', (r) => (
                <div className="flex flex-wrap justify-end gap-2">
                  {r.verificationStatus === 'Pending' && can('document_verify') ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          open({
                            title: `Verify ${d(r.documentNumber)}`,
                            schema: 'VerifyResourceDocumentRequest',
                            include: [],
                            extra: {
                              concurrencyStamp: r.concurrencyStamp,
                              approve: true,
                              rejectionReason: null,
                            },
                            path: docPath(r.id, '/verify'),
                            submitLabel: 'Verify',
                            done: 'Document verified',
                          })
                        }
                      >
                        Verify
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          open({
                            title: `Reject ${d(r.documentNumber)}`,
                            schema: 'VerifyResourceDocumentRequest',
                            include: ['rejectionReason'],
                            required: ['rejectionReason'],
                            extra: { concurrencyStamp: r.concurrencyStamp, approve: false },
                            path: docPath(r.id, '/verify'),
                            submitLabel: 'Reject',
                            tone: 'danger',
                            cancelLabel: 'Back',
                            done: 'Document rejected',
                          })
                        }
                      >
                        Reject
                      </Button>
                    </>
                  ) : null}
                  {can('document_manage') ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        open({
                          ...DOC_FIELDS,
                          title: `Renew ${d(r.documentNumber)}`,
                          description: 'Creates the new document and retires this one.',
                          extra: { attachmentVerified: false, attachmentId: null },
                          initial: {
                            ...r,
                            documentNumber: '',
                            issueDate: '',
                            effectiveDate: '',
                            expiryDate: '',
                          },
                          path: docPath(r.id, '/renew'),
                          submitLabel: 'Renew',
                          done: 'Document renewed',
                        })
                      }
                    >
                      Renew
                    </Button>
                  ) : null}
                </div>
              )),
            ]}
          />
        )}
      </Loadable>
    </Section>
  );
}
