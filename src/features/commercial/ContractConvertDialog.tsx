import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { AUTO_NUMBER_HINT } from '@/shared/utils/docNumber';
import { ConflictNote, ErrorNote, isConflict } from '@/features/master-data/master-ui';
import { mutateNumbered, useOpsWrite } from '@/features/ops-shared/ops-ui';
import { isIdempotencyMismatch } from '@/shared/api/problem-details';
import { jobsKey } from '@/features/ops-jobs/jobs-api';
import { comKey, today } from './commercial-api';
import type { Contract } from './contract-api';
import {
  JOBS_FROM_CONTRACT,
  SALES_ORDERS_FROM_CONTRACT,
  START_SEPARATE_CONVERSION,
  contractSelections,
  conversionKey,
  conversionScope,
  defaultServiceDate,
  jobFromContractBody,
  jobReplayMessage,
  restartConversion,
  salesOrderFromContractBody,
  settleConversion,
} from './conversions';

export type ContractConvertKind = 'job' | 'salesOrder';

/**
 * GAP-A: create a job (POST /operations/jobs/from-contract) or a sales order
 * (POST /commercial/sales-orders/from-contract) from an active contract. Only the inputs the server needs:
 * the document date, the effective service date and a quantity per contract service.
 */
export function ContractConvertDialog({
  contract: c,
  kind,
  onClose,
}: {
  contract: Contract;
  kind: ContractConvertKind;
  onClose: () => void;
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const write = useOpsWrite(kind === 'job' ? jobsKey : comKey);
  // DEC30-CHK (FE-07): the key stays with this contract until the server confirms (see conversionKey).
  const scope = conversionScope(kind === 'job' ? 'contract-job' : 'contract-so', c.id);
  const [idem, setIdem] = useState(() => conversionKey(scope));
  const [date, setDate] = useState(today);
  const [eff, setEff] = useState(() => defaultServiceDate(today(), c.effectiveFrom, c.effectiveTo));
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(c.lines.map((l) => [l.id, l.estimatedQuantity ? String(l.estimatedQuantity) : ''])),
  );
  const [problem, setProblem] = useState<string>();
  const job = kind === 'job';
  const noun = job ? 'job' : 'sales order';
  const close = () => {
    write.reset();
    onClose();
  };
  return (
    <Dialog
      open
      onClose={close}
      variant="center"
      title={job ? 'Create job' : 'Create sales order'}
      description={`Creates a draft ${noun} at the contract's agreed prices. The number is ${AUTO_NUMBER_HINT.toLowerCase()}`}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (write.isPending) return;
          setProblem(undefined);
          if (!eff) return setProblem('Enter the service date.');
          if (eff < c.effectiveFrom || eff > c.effectiveTo)
            return setProblem('The service date must be inside the contract period.');
          const sel = contractSelections(
            c.lines.map((l) => ({ contractLineId: l.id, quantity: qty[l.id] ?? '' })),
          );
          if (!sel.ok) return setProblem(sel.error);
          const input = (n: string) => ({
            contractId: c.id,
            number: n,
            date,
            effectiveServiceDate: eff,
            idempotencyKey: idem,
            lines: sel.lines,
          });
          mutateNumbered(
            write,
            job ? 'JOB' : 'SO',
            (n) => ({
              method: 'post',
              path: job ? JOBS_FROM_CONTRACT : SALES_ORDERS_FROM_CONTRACT,
              body: job ? jobFromContractBody(input(n)) : salesOrderFromContractBody(input(n)),
            }),
            {
              onSuccess: (r, n) => {
                settleConversion(scope);
                toast({
                  title: job
                    ? (jobReplayMessage(r) ?? `Job ${n} created as draft`)
                    : `Sales order ${n} created as draft`,
                });
                onClose();
                const id = typeof r?.id === 'string' ? r.id : undefined;
                if (!id) return;
                if (job) void navigate({ to: '/ops/jobs/$jobId', params: { jobId: id } });
                else void navigate({ to: '/crm/sales-orders/$id', params: { id } });
              },
            },
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={job ? 'Job date' : 'Order date'}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <TextField
            label="Service date"
            type="date"
            required
            min={c.effectiveFrom}
            max={c.effectiveTo}
            value={eff}
            onChange={(e) => setEff(e.target.value)}
            hint="Must be inside the contract period."
          />
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-1 font-semibold">Quantities</legend>
          <p className="text-body-s text-fg-muted">Leave a service blank to leave it out.</p>
          {c.lines.map((l) => (
            <TextField
              key={l.id}
              label={`${l.description} (${l.unitOfMeasure})`}
              inputMode="decimal"
              value={qty[l.id] ?? ''}
              onChange={(e) => setQty((x) => ({ ...x, [l.id]: e.target.value }))}
            />
          ))}
        </fieldset>
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {isConflict(write.error) ? <ConflictNote /> : write.error ? <ErrorNote error={write.error} /> : null}
        {isIdempotencyMismatch(write.error) && !write.isPending ? (
          <div className="space-y-2 text-body-s">
            <p className="text-fg-muted">
              The {noun} may already exist: check this contract&apos;s {job ? 'jobs' : 'sales orders'} first.
              Start a separate conversion only if you want another {noun}.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                write.reset();
                setIdem(restartConversion(scope));
              }}
            >
              {START_SEPARATE_CONVERSION}
            </Button>
          </div>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Creating…' : job ? 'Create job' : 'Create sales order'}
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
