import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { Money } from '@/shared/ui/Money';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, isConflict } from '@/features/master-data/master-ui';
import { d, dt, newIdempotencyKey, type Row } from '@/features/ops-shared/ops-ui';
import { LineGrid, checkLines, type GridCol, type GridValue } from '@/features/ops-shared/LineGrid';
import {
  EXCEPTION_TYPES,
  billingState,
  canGenerateCharge,
  exceptionLabel,
  type ReceivingException,
} from './delta-api';
import { Panel, RowsTable, col, useCan } from './WhCommon';
import { DocDialog } from './WhForms';
import { qty, useWhGet, useWhWrite, whPath, words, type Detail } from './wh-api';

/** BE-047: verification events recorded on a GRN (GrnDetailDto.verificationEvents), newest first. */
export function VerificationEventsPanel({ grn }: { grn: Detail & { verificationEvents?: Row[] | null } }) {
  const events = [...(grn.verificationEvents ?? [])].sort((a, b) =>
    String(b.verifiedAtUtc ?? '').localeCompare(String(a.verifiedAtUtc ?? '')),
  );
  const sku = (lineId: unknown) => grn.lines.find((l) => l.id === lineId)?.customerSku;
  return (
    <Panel title="Verification history">
      <RowsTable
        caption="Verification events"
        empty="Not verified yet"
        rows={events}
        columns={[
          col('t', 'When', (r) => dt(r.verifiedAtUtc)),
          col('sku', 'SKU', (r) => d(sku(r.grnLineId))),
          col('v', 'Counted', (r) => `${qty(r.verifiedPhysicalQuantity)} ${d(r.sourceUomCode)}`),
          col('e', 'Usable', (r) => qty(r.eligibleQuantity)),
          col(
            'x',
            'Damaged · held · quarantine',
            (r) => `${qty(r.damagedQuantity)} · ${qty(r.heldQuantity)} · ${qty(r.quarantinedQuantity)}`,
            false,
          ),
          col(
            'b',
            'Batch / pallet',
            (r) => [r.batchLot, r.palletReference].filter(Boolean).join(' · ') || '—',
            false,
          ),
          col('p', 'Stock', (r) =>
            r.isPosted ? (
              <Badge tone="success">Posted {dt(r.postedAtUtc)}</Badge>
            ) : (
              <Badge tone="warning">Not posted</Badge>
            ),
          ),
          col('why', 'Note', (r) => d(r.reason ?? r.verificationEvidence), false),
        ]}
      />
    </Panel>
  );
}

/**
 * BE-178: receiving exceptions on a GRN (damaged pallets, re-palletisation …). Recording never creates a
 * charge by itself; a charge is created only by "Create charge" after a confirmation step, and the server
 * links exactly one job service line and billable charge per exception. Nothing is invoiced or posted.
 */
export function ReceivingExceptionsPanel({ grn }: { grn: Detail }) {
  const can = useCan();
  const h = grn.header;
  const q = useWhGet<ReceivingException[]>(whPath('grns', h.id, '/exceptions'), can('inbound_view'));
  const [recording, setRecording] = useState(false);
  const [charge, setCharge] = useState<ReceivingException>();
  if (!can('inbound_view')) return null;
  const sku = (lineId: unknown) => grn.lines.find((l) => l.id === lineId)?.customerSku;
  return (
    <Panel
      title="Receiving exceptions"
      action={
        can('inbound_receive') ? (
          <Button size="sm" variant="secondary" onClick={() => setRecording(true)}>
            Record exceptions
          </Button>
        ) : null
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <RowsTable
        caption="Receiving exceptions"
        empty="No exceptions recorded"
        rows={(q.data ?? []) as unknown as Row[]}
        columns={[
          col('t', 'Exception', (r) => (
            <span className="font-medium">{exceptionLabel(r.exceptionType)}</span>
          )),
          col('sku', 'SKU', (r) => d(sku(r.grnLineId))),
          col('q', 'Quantity', (r) => `${qty(r.quantity)} ${d(r.uomCode)}`),
          col('why', 'Reason', (r) => d(r.reason), false),
          col('b', 'Billing', (r) => {
            const s = billingState(r.billingEligibilityStatus);
            return (
              <div>
                <Badge tone={s.tone}>{s.label}</Badge>
                {r.billingStatusDetail ? (
                  <span className="block text-caption text-fg-muted">{String(r.billingStatusDetail)}</span>
                ) : null}
              </div>
            );
          }),
          col('a', 'Estimate', (r) =>
            r.estimatedChargeAmount == null ? (
              <span className="text-fg-muted">Not available</span>
            ) : (
              <span>
                <Money amount={Number(r.estimatedChargeAmount)} /> {d(r.currencyCode)}
              </span>
            ),
          ),
          col('x', '', (r) => {
            const e = r as unknown as ReceivingException;
            if (e.linkedJobId)
              return (
                <Link
                  to="/ops/jobs/$jobId"
                  params={{ jobId: e.linkedJobId }}
                  className="text-brand underline"
                >
                  Open job
                </Link>
              );
            return can('inbound_receive') && canGenerateCharge(e) ? (
              <Button size="sm" variant="secondary" onClick={() => setCharge(e)}>
                Create charge
              </Button>
            ) : null;
          }),
        ]}
      />
      {recording ? <RecordExceptionsDialog grn={grn} onClose={() => setRecording(false)} /> : null}
      <GenerateChargeDialog grn={grn} exception={charge} onClose={() => setCharge(undefined)} />
    </Panel>
  );
}

/** POST /grns/{id}/exceptions with one batch idempotency key and one client event key per line. */
function RecordExceptionsDialog({ grn, onClose }: { grn: Detail; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const h = grn.header;
  const lineOptions = grn.lines.map((l) => ({
    value: String(l.id),
    label: `${d(l.customerSku)} · line ${d(l.lineNumber)}`,
  }));
  const [rows, setRows] = useState<GridValue[]>([
    { exceptionType: '', grnLineId: String(grn.lines[0]?.id ?? ''), quantity: '', uomCode: '', reason: '' },
  ]);
  const [errors, setErrors] = useState<Record<number, string>>();
  // Kept across retries of the same submission so a repeated send never records twice (BE-178 idempotency).
  const batchKey = useRef(newIdempotencyKey());
  const lineKeys = useRef<string[]>([]);
  const cols: GridCol[] = [
    {
      key: 'exceptionType',
      label: 'Exception',
      kind: 'pick',
      required: true,
      options: EXCEPTION_TYPES.map((t) => ({ value: t, label: exceptionLabel(t) })),
      minWidth: '12rem',
    },
    { key: 'grnLineId', label: 'GRN line', kind: 'pick', options: lineOptions, minWidth: '10rem' },
    { key: 'quantity', label: 'Quantity', kind: 'number', required: true },
    { key: 'uomCode', label: 'Unit', hint: 'e.g. PLT, CTN, PCS' },
    { key: 'reason', label: 'Reason', required: true, minWidth: '14rem' },
  ];
  const conflict = isConflict(write.error);
  return (
    <DocDialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="Record receiving exceptions"
      description="What was wrong with the goods on arrival. Billing follows the service mapped to each exception type; nothing is charged until you create the charge."
      submitLabel="Record"
      pending={write.isPending}
      error={conflict ? undefined : write.error}
      onSubmit={() => {
        const errs = checkLines(rows, cols, ['quantity']);
        setErrors(errs);
        if (Object.keys(errs).length || !rows.length) return;
        rows.forEach((_, i) => (lineKeys.current[i] ??= newIdempotencyKey()));
        write.mutate(
          {
            method: 'post',
            path: whPath('grns', h.id, '/exceptions'),
            body: {
              idempotencyKey: batchKey.current,
              exceptions: rows.map((r, i) => ({
                exceptionType: r.exceptionType,
                grnLineId: r.grnLineId || null,
                quantity: Number(r.quantity),
                uomCode: String(r.uomCode ?? '').trim() || null,
                reason: String(r.reason ?? '').trim(),
                attachmentId: null,
                clientEventKey: lineKeys.current[i],
              })),
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Receiving exceptions recorded' });
              onClose();
            },
          },
        );
      }}
    >
      <LineGrid
        caption="Exceptions"
        cols={cols}
        rows={rows}
        errors={errors}
        onChange={setRows}
        blank={{ exceptionType: '', grnLineId: '', quantity: '', uomCode: '', reason: '' }}
        addLabel="Add exception"
      />
      {conflict ? (
        <div className="space-y-2">
          <ErrorNote error={write.error} />
          <p className="text-body-s">
            These exceptions were already sent with different details. Check the list on the receipt first; if
            this really is a new set, send it as a new submission.
          </p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              batchKey.current = newIdempotencyKey();
              lineKeys.current = [];
              write.reset();
            }}
          >
            Send as a new submission
          </Button>
        </div>
      ) : null}
    </DocDialog>
  );
}

/** Confirm step before POST …/exceptions/{id}/generate-billable-service (creates a job service line + charge). */
function GenerateChargeDialog({
  grn,
  exception: e,
  onClose,
}: {
  grn: Detail;
  exception?: ReceivingException;
  onClose: () => void;
}) {
  const write = useWhWrite();
  const toast = useToast();
  const s = e ? billingState(e.billingEligibilityStatus) : undefined;
  const ready = e?.billingEligibilityStatus === 'Pending';
  return (
    <Dialog
      open={!!e}
      onClose={() => {
        write.reset();
        onClose();
      }}
      size="sm"
      title="Create charge for this exception?"
      description="Adds a service line to the job and a billable charge for the billing workbench. No invoice or ledger entry is made. Sending again never creates a second charge."
    >
      {e && s ? (
        <div className="space-y-4">
          <DescriptionList
            items={[
              { label: 'Exception', value: exceptionLabel(e.exceptionType) },
              { label: 'Quantity', value: `${qty(e.quantity)} ${d(e.uomCode)}` },
              { label: 'Billing', value: <Badge tone={s.tone}>{s.label}</Badge> },
              {
                label: 'Rate',
                value: e.unitRate == null ? 'Not available' : `${qty(e.unitRate)} ${d(e.currencyCode)}`,
              },
              {
                label: 'Estimated charge',
                value:
                  e.estimatedChargeAmount == null ? (
                    'Not available'
                  ) : (
                    <span className="font-semibold">
                      <Money amount={Number(e.estimatedChargeAmount)} /> {d(e.currencyCode)}
                    </span>
                  ),
              },
            ]}
          />
          {!ready ? (
            <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
              {s.help || `Billing status: ${words(e.billingEligibilityStatus)}.`} The server will check again
              and say why if it still cannot create the charge.
            </p>
          ) : null}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex gap-2">
            <Button
              disabled={write.isPending}
              onClick={() =>
                write.mutate(
                  {
                    method: 'post',
                    path: whPath(
                      'grns',
                      grn.header.id,
                      `/exceptions/${encodeURIComponent(e.id)}/generate-billable-service`,
                    ),
                  },
                  {
                    onSuccess: (r) => {
                      const st = billingState((r as Row | undefined)?.billingEligibilityStatus);
                      toast({ title: `Charge request sent: ${st.label}` });
                      onClose();
                    },
                  },
                )
              }
            >
              Create charge
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Not now
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
