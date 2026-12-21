import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { comPath, money, useComWrite, type Quotation } from './commercial-api';
import { discountProblem, documentDiscountText, type ServerTotalsDoc } from './discounts';

/** Warning badge when the server could not work out VAT on some lines (BE-151 hasUnresolvedVat). */
export const UnresolvedVatBadge = ({ d }: { d: ServerTotalsDoc }) =>
  d.hasUnresolvedVat ? <Badge tone="warning">VAT not set on some services</Badge> : null;

export const DISCOUNT_TYPE_OPTIONS = [
  { value: 'Percent', label: 'Percentage (%)' },
  { value: 'Amount', label: 'Amount' },
];

/**
 * BE-146: a discount on the whole quotation (PUT /commercial/quotations/{id}, UpdateQuotationRequest
 * documentDiscountType/Value; clearDocumentDiscount removes it). The server works out the amount, its
 * spread over the lines and the totals.
 */
export function DocumentDiscountDialog({ q, onClose }: { q: Quotation; onClose: () => void }) {
  const write = useComWrite();
  const toast = useToast();
  const current = documentDiscountText(q);
  const [type, setType] = useState(q.documentDiscountType ?? 'Percent');
  const [value, setValue] = useState(q.documentDiscountValue != null ? String(q.documentDiscountValue) : '');
  const [problem, setProblem] = useState<string>();
  const send = (clear: boolean) =>
    write.mutate(
      {
        method: 'put',
        path: comPath('quotations', q.id),
        body: {
          contactPerson: q.contactPerson,
          contactEmail: q.contactEmail,
          contactPhone: q.contactPhone,
          currency: q.currency,
          validFrom: q.validFrom,
          validUntil: q.validUntil,
          paymentTermsDays: q.paymentTermsDays,
          commercialTerms: q.commercialTerms,
          remarks: q.remarks,
          concurrencyStamp: q.concurrencyStamp,
          documentDiscountType: clear ? null : type,
          documentDiscountValue: clear ? null : Number(value),
          documentDiscountPercent: null,
          documentDiscountAmount: null,
          clearDocumentDiscount: clear,
        },
      },
      {
        onSuccess: () => {
          toast({ title: clear ? 'Discount removed' : 'Discount saved' });
          onClose();
        },
      },
    );
  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title="Discount on the whole quotation"
      description={
        current
          ? `Now ${current}. The totals are worked out again by the server.`
          : 'Taken off after the line discounts. The totals are worked out again by the server.'
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const p =
            value.trim() === ''
              ? 'Enter the discount.'
              : discountProblem(type, value, q.subTotal ?? undefined);
          setProblem(p);
          if (!p) send(false);
        }}
      >
        <SelectField
          label="Discount as"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={DISCOUNT_TYPE_OPTIONS}
        />
        <TextField
          label={type === 'Percent' ? 'Discount (%)' : `Discount (${q.currency})`}
          required
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={write.isPending}>
            Save discount
          </Button>
          {current ? (
            <Button type="button" variant="secondary" disabled={write.isPending} onClick={() => send(true)}>
              Remove discount
            </Button>
          ) : null}
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Net amount of a line with its gross underneath when a discount applies (BE-144/147, read-only). */
export function NetAmount({
  l,
  currency,
}: {
  l: {
    lineAmount?: number | null;
    lineNetAmount?: number | null;
    lineGrossAmount?: number | null;
    discountAmount?: number | null;
  };
  currency: string;
}) {
  const net = l.lineNetAmount ?? l.lineAmount;
  const disc = Number(l.discountAmount ?? 0);
  return (
    <span>
      {money(net, currency)}
      {disc > 0 && l.lineGrossAmount != null ? (
        <span className="block text-caption text-fg-muted">
          before discount {money(l.lineGrossAmount, currency)}
        </span>
      ) : null}
    </span>
  );
}
