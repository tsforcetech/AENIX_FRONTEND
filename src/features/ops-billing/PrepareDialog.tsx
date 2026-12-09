import { todayValue } from '@/features/ops-shared/fields';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LineGrid, type GridCol, type GridValue } from '@/features/ops-shared/LineGrid';
import { DataTable } from '@/shared/ui/DataTable';
import { d, newIdempotencyKey, type Row } from '@/features/ops-shared/ops-ui';
import {
  BILL,
  WHOLE_ONLY,
  availableQty,
  billTone,
  money,
  num,
  rememberPrep,
  useBillCan,
  useBillWrite,
  words,
  type Charge,
  type Preparation,
} from './billing-api';

const today = () => todayValue('date');

/**
 * POST /preparations, two steps (BillingWorkbenchService.cs L423–L681):
 *  1. preview (reserveImmediately=false) — nothing is saved; the server prices the lines and returns a fingerprint;
 *  2. reserve with the same content + that fingerprint — the charges are held for invoicing.
 * Amounts are always the server's; the client sends quantities only.
 */
export function PrepareDialog({
  charges,
  onClose,
  onReserved,
}: {
  charges: Charge[];
  onClose: () => void;
  onReserved: () => void;
}) {
  const can = useBillCan();
  const write = useBillWrite();
  const toast = useToast();
  const navigate = useNavigate();
  const first = charges[0]!;
  const [h, setH] = useState({
    requestedBillingDate: today(),
    billingAddressSnapshot: '',
    paymentTermsSnapshot: '',
  });
  const [rows, setRows] = useState<GridValue[]>(() =>
    charges.map((c) => ({
      chargeId: c.id,
      charge: c.chargeNumber,
      available: `${num(availableQty(c))} ${d(c.uomCode)}`,
      selectedQuantity: String(availableQty(c)),
      whole: WHOLE_ONLY.includes(String(c.pricingDimension)) ? 'yes' : '',
    })),
  );
  const [errors, setErrors] = useState<Record<number, string>>();
  const [preview, setPreview] = useState<Preparation>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'charge', label: 'Charge', readOnly: true },
    { key: 'available', label: 'Unbilled', readOnly: true },
    { key: 'selectedQuantity', label: 'Bill now', kind: 'number', required: true },
  ];
  const body = (reserve: boolean) => ({
    direction: first.direction,
    customerId: first.customerId,
    vendorId: first.vendorId,
    currencyCode: first.currencyCode,
    requestedBillingDate: h.requestedBillingDate,
    groupingDimension: 'Contract',
    billingAddressSnapshot: h.billingAddressSnapshot.trim() || null,
    paymentTermsSnapshot: h.paymentTermsSnapshot.trim() || null,
    selections: rows.map((r) => ({ chargeId: r.chargeId, selectedQuantity: Number(r.selectedQuantity) })),
    reserveImmediately: reserve,
    expectedPreparationFingerprint: reserve ? (preview?.session.preparationFingerprint ?? null) : null,
    idempotencyKey: reserve ? key : null,
  });
  const check = () => {
    const errs: Record<number, string> = {};
    rows.forEach((r, i) => {
      const c = charges[i]!;
      const q = Number(r.selectedQuantity);
      if (!Number.isFinite(q) || q <= 0) errs[i] = 'Enter a quantity above zero.';
      else if (q > availableQty(c)) errs[i] = 'More than the unbilled quantity.';
      else if (r.whole && q !== availableQty(c))
        errs[i] = `${words(c.pricingDimension)} charges are billed whole.`;
    });
    setErrors(errs);
    return !Object.keys(errs).length && !!h.requestedBillingDate;
  };
  const doPreview = () => {
    if (!check()) return;
    write.mutate(
      { method: 'post', path: `${BILL}/preparations`, body: body(false) },
      { onSuccess: (r) => setPreview(r as unknown as Preparation) },
    );
  };
  const reserve = () =>
    write.mutate(
      { method: 'post', path: `${BILL}/preparations`, body: body(true) },
      {
        onSuccess: (r) => {
          const p = r as unknown as Preparation;
          toast({ title: 'Charges reserved for invoicing' });
          onReserved();
          onClose();
          if (p?.session?.id) {
            rememberPrep(p.session.id, p.session.preparationNumber);
            void navigate({ to: '/ops/billing/preparations/$id', params: { id: p.session.id } });
          }
        },
      },
    );
  const s = preview?.session;
  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={preview ? 'Check and reserve' : 'Prepare invoice'}
      description={
        preview
          ? 'Amounts are calculated by the server. Reserving holds these quantities so nobody bills them twice; it does not create or post an invoice.'
          : `${charges.length} charge(s) · ${first.currencyCode}. Bill all or part of each unbilled quantity.`
      }
    >
      {!preview ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            doPreview();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Billing date"
              type="date"
              required
              value={h.requestedBillingDate}
              onChange={(e) => setH((x) => ({ ...x, requestedBillingDate: e.target.value }))}
            />
            <TextField
              label="Payment terms"
              value={h.paymentTermsSnapshot}
              onChange={(e) => setH((x) => ({ ...x, paymentTermsSnapshot: e.target.value }))}
            />
            <TextareaField
              label="Billing address"
              rows={1}
              value={h.billingAddressSnapshot}
              onChange={(e) => setH((x) => ({ ...x, billingAddressSnapshot: e.target.value }))}
            />
          </div>
          <LineGrid caption="Charges to bill" cols={cols} rows={rows} errors={errors} onChange={setRows} />
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={write.isPending}>
              {write.isPending ? 'Calculating…' : 'Preview'}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2" role="status">
            <Badge tone={billTone(s?.status)}>{words(s?.status)}</Badge>
            <span className="text-body font-semibold">
              Subtotal {money(s?.operationalSubtotal, s?.currencyCode)}
            </span>
            <Badge tone={billTone(s?.taxReadinessStatus)}>VAT: {words(s?.taxReadinessStatus)}</Badge>
          </div>
          <DataTable
            caption="Preview lines"
            rows={preview.lines}
            rowKey={(r: Row) => String(r.chargeId)}
            emptyTitle="No lines"
            columns={[
              { key: 'n', header: 'Charge', cell: (r: Row) => d(r.chargeNumber) },
              {
                key: 'p',
                header: 'Pricing',
                hideOnMobile: true,
                cell: (r: Row) => words(r.pricingDimension),
              },
              {
                key: 'q',
                header: 'Quantity',
                cell: (r: Row) => `${num(r.selectedQuantity)} of ${num(r.availableQuantity)} ${d(r.uomCode)}`,
              },
              { key: 'a', header: 'Amount', cell: (r: Row) => money(r.selectedAmount, r.currencyCode) },
            ]}
          />
          {preview.warnings.length ? (
            <ul className="list-disc space-y-1 rounded-lg border border-warning/40 bg-warning/10 p-3 pl-8 text-body-s">
              {preview.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex flex-wrap gap-2">
            {can('reserve') && preview.canReserve ? (
              <Button onClick={reserve} disabled={write.isPending}>
                Reserve for invoicing
              </Button>
            ) : (
              <p className="text-body-s text-fg-muted">Reserving needs billing reservation rights.</p>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                write.reset();
                setPreview(undefined);
              }}
            >
              Change quantities
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
