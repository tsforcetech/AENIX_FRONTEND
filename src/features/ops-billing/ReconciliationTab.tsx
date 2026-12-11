import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextareaField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { d, type Row } from '@/features/ops-shared/ops-ui';
import { BILL, money, num, useBillCan, useBillGet, useBillWrite, withQuery, words } from './billing-api';
import { dryRunRequest } from './charge-results';

/**
 * Completed-job charge check (FE-INT-08, handoff v1.7 §6.2, LIVE-037). Read-only preview of completed job
 * service lines that should have produced charges:
 *   GET /operations/billing/reconciliation/job-charges/preview?jobId= (operations.billing.view)
 * plus an optional "Dry run" — POST …/execute with dryRun: true ONLY (operations.billing.prepare). A real
 * execution is never offered and nothing runs on page load besides the read-only preview.
 */
export interface ReconciliationResult {
  isDryRun: boolean;
  totalScannedCompletions: number;
  eligibleToMaterializeCount: number;
  materializedCount: number;
  alreadyBilledCount: number;
  consumedOrInvoicedCount: number;
  unresolvedCount: number;
  items: Row[];
  materializedCharges: Row[];
}

const TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = {
  EligibleToMaterialize: 'warning',
  AlreadyBilled: 'success',
  ConsumedOrInvoiced: 'neutral',
  Unresolved: 'danger',
  Materialized: 'success',
};

export function ReconciliationTab({ jobOptions }: { jobOptions: { value: string; label: string }[] }) {
  const can = useBillCan();
  const [jobId, setJobId] = useState('');
  const [dry, setDry] = useState<ReconciliationResult>();
  const [asking, setAsking] = useState(false);
  const q = useBillGet<ReconciliationResult>(
    withQuery(`${BILL}/reconciliation/job-charges/preview`, { jobId }),
  );
  const result = dry ?? q.data;
  return (
    <Card>
      <CardBody className="space-y-4">
        <p className="text-body-s text-fg-muted">
          Checks completed job services against the charges they produced. This is a read-only check: it shows
          what is already billed and what is missing. Nothing is created from this screen.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-64">
            <SelectField
              label="Job"
              value={jobId}
              onChange={(e) => {
                setJobId(e.target.value);
                setDry(undefined);
              }}
              options={[{ value: '', label: 'All completed jobs' }, ...jobOptions]}
            />
          </div>
          {can('prepare') ? (
            <Button variant="secondary" onClick={() => setAsking(true)}>
              Dry run
            </Button>
          ) : null}
        </div>
        {q.error ? <ErrorNote error={q.error} /> : null}
        {!result && q.isPending ? <StatusMessage kind="loading" title="Checking completed jobs…" /> : null}
        {result ? (
          <>
            {dry ? (
              <p role="status" className="rounded-lg border border-border-subtle p-3 text-body-s">
                <Badge tone="info">Dry run</Badge> Result of a dry run — nothing was saved.{' '}
                <button type="button" className="text-brand underline" onClick={() => setDry(undefined)}>
                  Back to the preview
                </button>
              </p>
            ) : null}
            <dl className="grid grid-cols-2 gap-3 text-body-s sm:grid-cols-3 lg:grid-cols-6">
              {(
                [
                  ['Completions checked', result.totalScannedCompletions],
                  ['Missing a charge', result.eligibleToMaterializeCount],
                  ['Already billed', result.alreadyBilledCount],
                  ['Consumed or invoiced', result.consumedOrInvoicedCount],
                  ['Need attention', result.unresolvedCount],
                  ['Created', result.materializedCount],
                ] as const
              ).map(([label, v]) => (
                <div key={label} className="rounded-lg border border-border-subtle p-3">
                  <dt className="text-caption text-fg-muted">{label}</dt>
                  <dd className="text-title-s font-semibold tabular-nums">{num(v)}</dd>
                </div>
              ))}
            </dl>
            <DataTable
              caption="Completed job services"
              exportName="Completed job charge check"
              rows={result.items}
              rowKey={(r) => `${String(r.jobServiceLineId)}-${String(r.completionRecordId)}`}
              emptyTitle="Nothing to check"
              emptyDescription="No completed job services were found for this choice."
              columns={[
                {
                  key: 'j',
                  header: 'Job',
                  cell: (r) => <span className="font-medium">{d(r.jobNumber)}</span>,
                },
                {
                  key: 'q',
                  header: 'Completed',
                  cell: (r) => `${num(r.netCompletedQuantity)} ${d(r.uomCode)}`,
                },
                {
                  key: 'r',
                  header: 'Rate',
                  align: 'right',
                  hideOnMobile: true,
                  cell: (r) => money(r.expectedUnitRate, r.currencyCode),
                },
                {
                  key: 'a',
                  header: 'Expected amount',
                  align: 'right',
                  cell: (r) => money(r.expectedAmount, r.currencyCode),
                },
                {
                  key: 's',
                  header: 'Status',
                  cell: (r) => <Badge tone={TONE[String(r.status)] ?? 'neutral'}>{words(r.status)}</Badge>,
                },
                { key: 'w', header: 'Why', hideOnMobile: true, cell: (r) => d(r.reason) },
              ]}
            />
          </>
        ) : null}
      </CardBody>
      {asking ? (
        <DryRunDialog
          jobId={jobId}
          onClose={() => setAsking(false)}
          onResult={(r) => {
            setDry(r);
            setAsking(false);
          }}
        />
      ) : null}
    </Card>
  );
}

function DryRunDialog({
  jobId,
  onClose,
  onResult,
}: {
  jobId: string;
  onClose: () => void;
  onResult: (r: ReconciliationResult) => void;
}) {
  const write = useBillWrite();
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  return (
    <Dialog
      open
      onClose={onClose}
      title="Dry run of the charge check"
      description="Works out what would be created, without saving anything."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            busy={write.isPending}
            onClick={() => {
              if (!reason.trim()) return setProblem('Give the reason for the dry run.');
              setProblem(undefined);
              write.mutate(
                {
                  method: 'post',
                  path: `${BILL}/reconciliation/job-charges/execute`,
                  body: dryRunRequest(reason, jobId),
                },
                { onSuccess: (r) => onResult(r as unknown as ReconciliationResult) },
              );
            }}
          >
            Run dry run
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <TextareaField
          label="Reason"
          required
          value={reason}
          error={problem}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Month-end check before invoicing"
        />
        {write.error ? <ErrorNote error={write.error} /> : null}
      </div>
    </Dialog>
  );
}
