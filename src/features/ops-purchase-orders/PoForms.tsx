import { useState } from 'react';
import { contractFields, type FormValues } from '@/shared/contract/schema';
import { Button } from '@/shared/ui/Button';
import { SelectField, TextareaField, TextField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ConflictNote, ErrorNote, isConflict } from '@/features/master-data/master-ui';
import { OpsFieldInput, opsValidate, todayValue } from '@/features/ops-shared/fields';
import { newIdempotencyKey } from '@/features/ops-shared/ops-ui';
import { emptyPoLine, PoLineFields, poLineBody, poLineValues, validatePoLine } from './PoLineFields';
import {
  AMENDMENT_TYPES,
  poPath,
  RESPONSE_TYPES,
  statusLabel,
  usePoWrite,
  type PurchaseOrder,
  type PurchaseOrderLine,
} from './po-api';

/** Forms that need more than one contract schema field set (lines, responses, amendments). */

function Footer({ busy, label, onCancel }: { busy: boolean; label: string; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
      <Button type="button" variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" busy={busy}>
        {label}
      </Button>
    </div>
  );
}

function WriteError({ error }: { error: unknown }) {
  return isConflict(error) ? <ConflictNote /> : error ? <ErrorNote error={error} /> : null;
}

/**
 * Add (POST /lines, PO stamp) or edit (PUT /lines/{id}, line stamp) a draft line —
 * AddOrUpdatePurchaseOrderLineRequest (ProcurementService.cs L695, L731).
 */
export function PoLineForm({
  po,
  line,
  onDone,
}: {
  po: PurchaseOrder;
  line?: PurchaseOrderLine;
  onDone: () => void;
}) {
  const write = usePoWrite();
  const toast = useToast();
  const [v, setV] = useState<FormValues>(() => (line ? poLineValues(line) : emptyPoLine()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs = validatePoLine(v);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const body = {
          concurrencyStamp: line ? line.concurrencyStamp : po.concurrencyStamp,
          ...poLineBody(v),
        };
        write.mutate(
          line
            ? { method: 'put', path: poPath(po.id, `/lines/${line.id}`), body }
            : { method: 'post', path: poPath(po.id, '/lines'), body },
          {
            onSuccess: () => {
              toast({ title: line ? 'Line saved' : 'Line added' });
              onDone();
            },
          },
        );
      }}
    >
      <PoLineFields vendorId={po.vendorId} value={v} errors={errors} onChange={setV} />
      <WriteError error={write.error} />
      <Footer busy={write.isPending} label={line ? 'Save line' : 'Add line'} onCancel={onDone} />
    </form>
  );
}

/**
 * RecordVendorResponseRequest (ProcurementService.LifecycleAndMatching.cs L28–L110):
 * named contact required; Rejected needs remarks or evidence; PartiallyAccepted needs per-line
 * accepted + rejected = eligible (ordered − cancelled) quantity.
 */
export function VendorResponseForm({ po, onDone }: { po: PurchaseOrder; onDone: () => void }) {
  const write = usePoWrite();
  const toast = useToast();
  const [idem] = useState(newIdempotencyKey);
  const [v, setV] = useState({
    namedContactName: '',
    responseType: 'Accepted',
    responseDateUtc: '',
    remarks: '',
    evidenceReference: '',
  });
  const eligible = (l: PurchaseOrderLine) => Number(l.orderedQuantity) - Number(l.cancelledQuantity);
  const [accepted, setAccepted] = useState<Record<string, string>>(() =>
    Object.fromEntries(po.lines.map((l) => [l.id, String(eligible(l))])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const partial = v.responseType === 'PartiallyAccepted';
  const set = (k: keyof typeof v, val: string) => setV((p) => ({ ...p, [k]: val }));
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs: Record<string, string> = {};
        if (!v.namedContactName.trim()) errs.namedContactName = 'Enter the vendor contact who responded';
        if (v.responseType === 'Rejected' && !v.remarks.trim() && !v.evidenceReference.trim())
          errs.remarks = 'A rejection needs remarks or an evidence reference';
        if (partial)
          for (const l of po.lines) {
            const a = Number(accepted[l.id]);
            if (!(String(accepted[l.id] ?? '').trim() !== '' && a >= 0 && a <= eligible(l)))
              errs[`line-${l.id}`] = `Enter 0 to ${eligible(l)}`;
          }
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const body = {
          concurrencyStamp: po.concurrencyStamp,
          issuedVersionNumber: po.currentVersionNumber,
          vendorId: po.vendorId,
          vendorContactId: null,
          namedContactName: v.namedContactName.trim(),
          responseType: v.responseType,
          responseDateUtc: v.responseDateUtc ? new Date(v.responseDateUtc).toISOString() : null,
          acceptedQuantityTotal: null,
          rejectedQuantityTotal: null,
          lineResponses: partial
            ? po.lines.map((l) => ({
                purchaseOrderLineId: l.id,
                acceptedQuantity: String(Number(accepted[l.id])),
                rejectedQuantity: String(eligible(l) - Number(accepted[l.id])),
              }))
            : null,
          remarks: v.remarks.trim() || null,
          evidenceReference: v.evidenceReference.trim() || null,
          idempotencyKey: idem,
        };
        write.mutate(
          { method: 'post', path: poPath(po.id, '/vendor-responses'), body },
          {
            onSuccess: () => {
              toast({ title: `Vendor response recorded: ${statusLabel(v.responseType)}` });
              onDone();
            },
          },
        );
      }}
    >
      <p className="text-body-s text-fg-muted">
        Response to version {po.currentVersionNumber} issued to {po.vendorName ?? po.vendorCode}.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Named contact"
          required
          value={v.namedContactName}
          error={errors.namedContactName}
          onChange={(e) => set('namedContactName', e.target.value)}
        />
        <SelectField
          label="Response"
          required
          options={RESPONSE_TYPES.map((r) => ({ value: r, label: statusLabel(r) }))}
          value={v.responseType}
          onChange={(e) => set('responseType', e.target.value)}
        />
        <TextField
          label="Response date"
          type="datetime-local"
          value={v.responseDateUtc}
          onChange={(e) => set('responseDateUtc', e.target.value)}
        />
        <TextField
          label="Evidence reference"
          value={v.evidenceReference}
          onChange={(e) => set('evidenceReference', e.target.value)}
        />
        <TextareaField
          label="Remarks"
          className="sm:col-span-2"
          value={v.remarks}
          error={errors.remarks}
          onChange={(e) => set('remarks', e.target.value)}
        />
      </div>
      {partial ? (
        <fieldset className="space-y-2">
          <legend className="mb-1 font-semibold">Accepted quantity per line</legend>
          {po.lines.map((l) => (
            <TextField
              key={l.id}
              label={`${l.serviceCode ?? ''} ${l.description} (of ${eligible(l)} ${l.unitOfMeasure})`.trim()}
              inputMode="decimal"
              value={accepted[l.id] ?? ''}
              error={errors[`line-${l.id}`]}
              onChange={(e) => setAccepted((p) => ({ ...p, [l.id]: e.target.value }))}
            />
          ))}
          <p className="text-caption text-fg-muted">The rest of each line is recorded as rejected.</p>
        </fieldset>
      ) : null}
      <WriteError error={write.error} />
      <Footer busy={write.isPending} label="Record response" onCancel={onDone} />
    </form>
  );
}

/**
 * CreatePurchaseOrderAmendmentRequest (LifecycleAndMatching.cs L185–L215, activation L405–L436).
 * Activation reads JSON numbers: RateChange → agreedUnitBuyingCost (+ rateSourceType),
 * QuantityChange → orderedQuantity; CancelBalance cancels the line's unfulfilled balance.
 * Other types record the described change and create a new version.
 */
export function AmendmentForm({ po, onDone }: { po: PurchaseOrder; onDone: () => void }) {
  const write = usePoWrite();
  const toast = useToast();
  const fields = contractFields('CreatePurchaseOrderAmendmentRequest').filter((f) =>
    ['effectiveDate', 'reason', 'evidenceReference', 'requiresRenewedAcceptance'].includes(f.name),
  );
  const [type, setType] = useState<string>('RateChange');
  const [lineId, setLineId] = useState(po.lines[0]?.lineLineageId ?? '');
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  const [v, setV] = useState<FormValues>({
    effectiveDate: todayValue('date'),
    reason: '',
    evidenceReference: '',
    requiresRenewedAcceptance: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const numeric = type === 'RateChange' || type === 'QuantityChange';
  const lineScoped = numeric || type === 'CancelBalance';
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs = opsValidate(fields, v);
        if (!String(v.reason ?? '').trim()) errs.reason = 'Enter the reason for the amendment';
        if (lineScoped && !lineId) errs.line = 'Choose the line to amend';
        if (numeric && !(value.trim() !== '' && Number(value) >= 0))
          errs.value = 'Enter a number of 0 or more';
        if (!numeric && type !== 'CancelBalance' && !notes.trim()) errs.notes = 'Describe the change';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const changes =
          type === 'RateChange'
            ? { agreedUnitBuyingCost: Number(value), rateSourceType: 'Manual' }
            : type === 'QuantityChange'
              ? { orderedQuantity: Number(value) }
              : type === 'CancelBalance'
                ? { cancelBalance: true, ...(notes.trim() ? { description: notes.trim() } : {}) }
                : { description: notes.trim() };
        const body = {
          concurrencyStamp: po.concurrencyStamp,
          amendmentType: type,
          affectedLineLineageId: lineScoped || lineId ? lineId || null : null,
          proposedChangesJson: JSON.stringify(changes),
          effectiveDate: v.effectiveDate || null,
          reason: String(v.reason).trim(),
          evidenceReference: String(v.evidenceReference ?? '').trim() || null,
          requiresRenewedAcceptance: v.requiresRenewedAcceptance === true,
        };
        write.mutate(
          { method: 'post', path: poPath(po.id, '/amendments'), body },
          {
            onSuccess: () => {
              toast({ title: 'Amendment drafted' });
              onDone();
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Amendment type"
          required
          options={AMENDMENT_TYPES.map((t) => ({ value: t, label: statusLabel(t) }))}
          value={type}
          onChange={(e) => setType(e.target.value)}
        />
        <SelectField
          label="Line"
          required={lineScoped}
          error={errors.line}
          placeholder={lineScoped ? 'Choose…' : 'Whole purchase order'}
          options={po.lines.map((l) => ({
            value: l.lineLineageId,
            label: `${l.serviceCode ?? ''} ${l.description}`.trim(),
          }))}
          value={lineId}
          onChange={(e) => setLineId(e.target.value)}
        />
        {numeric ? (
          <TextField
            label={type === 'RateChange' ? 'New unit buying cost (manual)' : 'New ordered quantity'}
            required
            inputMode="decimal"
            value={value}
            error={errors.value}
            hint={
              type === 'RateChange'
                ? 'Needs the manual buying price right when activated.'
                : 'Cannot go below the quantity already fulfilled.'
            }
            onChange={(e) => setValue(e.target.value)}
          />
        ) : null}
        {!numeric ? (
          <TextareaField
            label="Change description"
            required={type !== 'CancelBalance'}
            className="sm:col-span-2"
            value={notes}
            error={errors.notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        ) : null}
        {fields.map((f) => (
          <OpsFieldInput
            key={f.name}
            r={{}}
            f={{ ...f, mustFill: f.mustFill || f.name === 'reason' }}
            value={v[f.name] ?? ''}
            error={errors[f.name]}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
      </div>
      <WriteError error={write.error} />
      <Footer busy={write.isPending} label="Draft amendment" onCancel={onDone} />
    </form>
  );
}

/** Confirm and send DELETE /lines/{id}?concurrencyStamp= (PO stamp, ProcurementService.cs L776). */
export function DeleteLineConfirm({
  po,
  line,
  onDone,
}: {
  po: PurchaseOrder;
  line: PurchaseOrderLine;
  onDone: () => void;
}) {
  const write = usePoWrite();
  const toast = useToast();
  return (
    <div className="space-y-4">
      <StatusMessage
        kind="error"
        title={`Remove ${line.serviceCode ?? line.description} from this draft?`}
        description="The line is removed from the draft purchase order. This is kept in the PO history."
      />
      <WriteError error={write.error} />
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Keep line
        </Button>
        <Button
          type="button"
          busy={write.isPending}
          onClick={() =>
            write.mutate(
              {
                method: 'delete',
                path: poPath(
                  po.id,
                  `/lines/${line.id}?concurrencyStamp=${encodeURIComponent(po.concurrencyStamp)}`,
                ),
              },
              {
                onSuccess: () => {
                  toast({ title: 'Line removed' });
                  onDone();
                },
              },
            )
          }
        >
          Remove line
        </Button>
      </div>
    </div>
  );
}
