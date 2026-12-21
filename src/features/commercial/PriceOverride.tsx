import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { money, useComWrite } from './commercial-api';
import {
  OVERRIDES,
  overrideRequestBody,
  proposalProblem,
  type OverrideLine,
  type OverrideState,
} from './price-override';

/** The line's override status beside its price (BE-153). */
export function OverrideBadge({ st, currency }: { st: OverrideState; currency: string }) {
  if (st.kind === 'none') return null;
  const price = money(st.o.proposedRate, currency);
  const [tone, text, note] =
    st.kind === 'requested'
      ? (['info', `${price} waiting for approval`, st.o.overrideReason] as const)
      : st.kind === 'approved'
        ? (['success', `${price} approved`, 'Apply it to use it on this line.'] as const)
        : st.kind === 'rejected'
          ? (['danger', `${price} rejected`, st.o.decisionReason ?? ''] as const)
          : (['neutral', 'Approved price', st.o.overrideReason] as const);
  return (
    <span className="mt-1 block" data-override-status={st.kind}>
      <Badge tone={tone}>{text}</Badge>
      {note ? <span className="block text-caption text-fg-muted">{note}</span> : null}
    </span>
  );
}

/**
 * "Request a different price" on a saved quotation line priced from the customer's agreed rate: a small
 * popup with the proposed price and the reason → POST /api/v1/pricing/overrides (pricing.override).
 */
export function RequestOverrideDialog({
  quotation,
  line,
  label,
  onClose,
}: {
  quotation: { id: string; customerId: string; currency: string; currentRevisionNumber?: number | null };
  line: OverrideLine;
  label: string;
  onClose: () => void;
}) {
  const write = useComWrite();
  const toast = useToast();
  const [price, setPrice] = useState('');
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  const current = Number(line.unitSellingPrice);
  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      dirty={!!price || !!reason}
      title="Request a different price"
      description={`${label}. The agreed rate is ${money(current, quotation.currency)}. Someone with price approval decides; the line keeps the agreed rate until the approved price is applied.`}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const p = proposalProblem(price, reason, current);
          setProblem(p);
          if (p) return;
          write.mutate(
            {
              method: 'post',
              path: OVERRIDES,
              body: overrideRequestBody(quotation, line, Number(price), reason),
            },
            {
              onSuccess: () => {
                toast({ title: 'Price sent for approval' });
                onClose();
              },
            },
          );
        }}
      >
        <TextField
          label={`Proposed price (${quotation.currency})`}
          required
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <TextareaField
          label="Reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          hint="Shown to the approver and kept with the quotation."
        />
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Sending…' : 'Send for approval'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
