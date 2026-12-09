import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { ActionDialog, d, dt, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CURRENCY,
  PACKAGE,
  SERVICE,
  UOM,
  comPath,
  money,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Quotation,
  type RatePick,
} from './commercial-api';
import { QuoteStatus } from './QuotationsPage';

const OPEN = ['Draft', 'Submitted', 'Approved', 'Issued', 'Rejected'];

/** OP003.02–.05 — quotation detail: lines, pricing, submit/approve/accept/cancel, revisions, preview. */
export function QuotationPage() {
  const { id } = useParams({ strict: false });
  const qid = String(id ?? '');
  const can = useComCan();
  const write = useComWrite();
  const self = comPath('quotations', qid);
  const q = useComGet<Quotation>(self, !!qid && can('quotation.view'));
  const [tab, setTab] = useState('lines');
  const revisions = useComGet<Row[]>(`${self}/revisions`, tab === 'revisions');
  const approvals = useComGet<Row[]>(`${self}/approvals`, tab === 'approvals');
  const history = useComGet<Row[]>(`${self}/status-history`, tab === 'history' && can('history.view'));
  const preview = useComGet<Row>(`${self}/preview`, tab === 'preview');
  const [action, setAction] = useState<ActionSpec>();
  const [adding, setAdding] = useState(false);
  const crumbs = [{ label: 'Quotations', to: '/crm/quotations' }];
  if (!can('quotation.view'))
    return (
      <div>
        <PageHeader title="Quotation" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view quotations" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Quotation" crumbs={[...crumbs, { label: 'Quotation' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const x = q.data;
  if (!x) return <StatusMessage kind="loading" title="Loading quotation…" />;
  const stamp = x.concurrencyStamp;
  const draft = x.status === 'Draft';
  const unpriced = x.lines.filter((l) => l.isUnpriced || l.rateSourceType === 'UnpricedDraft').length;
  const viaQuery = (sub: string) => withQuery(`${self}${sub}`, { concurrencyStamp: stamp });
  return (
    <div className="space-y-5">
      <PageHeader
        title={`Quotation ${x.quotationNumber}`}
        description={x.customerName ?? x.customerCode ?? undefined}
        crumbs={[...crumbs, { label: x.quotationNumber }]}
        meta={
          <div className="flex flex-wrap gap-2">
            <QuoteStatus s={x.status} />
            <Badge tone="neutral">Revision {x.currentRevisionNumber}</Badge>
            {unpriced ? <Badge tone="warning">{unpriced} unpriced</Badge> : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {draft && can('quotation.manage') ? (
              <Button onClick={() => setAdding(true)}>Add line</Button>
            ) : null}
            {draft && can('quotation.submit') ? (
              <Button
                variant="secondary"
                disabled={x.lines.length === 0 || unpriced > 0}
                title={
                  x.lines.length === 0
                    ? 'Add at least one line first.'
                    : unpriced
                      ? 'Price every line first.'
                      : undefined
                }
                onClick={() =>
                  setAction({
                    title: 'Submit for approval',
                    description:
                      'The quotation is locked for approval. Someone other than you must approve it.',
                    schema: 'SubmitQuotationRequest',
                    include: [],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/submit'),
                    submitLabel: 'Submit',
                    done: 'Submitted for approval',
                  })
                }
              >
                Submit
              </Button>
            ) : null}
            {x.status === 'Submitted' && can('quotation.approve') ? (
              <Button
                onClick={() =>
                  setAction({
                    title: 'Approve or reject',
                    description: 'You cannot approve a quotation you created or submitted.',
                    schema: 'ApproveQuotationRequest',
                    include: ['decision', 'comments'],
                    required: ['decision'],
                    choices: { decision: ['Approved', 'Rejected'] },
                    initial: { decision: 'Approved' },
                    extra: { contentFingerprint: x.contentFingerprint, concurrencyStamp: stamp },
                    path: viaQuery('/approve'),
                    submitLabel: 'Record decision',
                    done: 'Decision recorded',
                  })
                }
              >
                Approve / reject
              </Button>
            ) : null}
            {(x.status === 'Approved' || x.status === 'Issued') && can('quotation.accept') ? (
              <Button
                onClick={() =>
                  setAction({
                    title: 'Record customer acceptance',
                    description: `Valid until ${x.validUntil}. Give the evidence (signed copy reference, email, PO number).`,
                    schema: 'AcceptQuotationRequest',
                    include: ['acceptanceEvidence'],
                    required: ['acceptanceEvidence'],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/accept'),
                    submitLabel: 'Record acceptance',
                    done: 'Acceptance recorded',
                  })
                }
              >
                Record acceptance
              </Button>
            ) : null}
            {draft && can('quotation.manage') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Edit quotation',
                    schema: 'UpdateQuotationRequest',
                    method: 'put',
                    initial: { ...x },
                    lookups: { currency: CURRENCY },
                    extra: { concurrencyStamp: stamp },
                    path: self,
                    submitLabel: 'Save',
                    done: 'Quotation saved',
                  })
                }
              >
                Edit
              </Button>
            ) : null}
            {draft && can('quotation.package_manage') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Add a service package',
                    description: 'Adds the package’s services as lines, priced by the package rules.',
                    schema: 'AddQuotationPackageRequest',
                    include: ['servicePackageId', 'quantityMultiplier', 'discountPercent', 'remarks'],
                    required: ['servicePackageId', 'quantityMultiplier'],
                    initial: { quantityMultiplier: 1 },
                    lookups: { servicePackageId: PACKAGE },
                    extra: {
                      defaultRateSourceType: null,
                      componentOverrides: null,
                      discountAmount: null,
                      concurrencyStamp: stamp,
                    },
                    path: `${self}/packages`,
                    submitLabel: 'Add package',
                    done: 'Package added',
                  })
                }
              >
                Add package
              </Button>
            ) : null}
            {OPEN.includes(x.status) && can('quotation.revise') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'New revision',
                    description:
                      'Copies the lines into a new draft revision; the current one stays in the history.',
                    schema: 'CreateQuotationRevisionRequest',
                    include: ['reason'],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/revisions'),
                    submitLabel: 'Create revision',
                    done: 'New revision created',
                  })
                }
              >
                New revision
              </Button>
            ) : null}
            {OPEN.includes(x.status) && can('quotation.manage') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Cancel quotation',
                    schema: 'CancelQuotationRequest',
                    include: ['reason'],
                    required: ['reason'],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/cancel'),
                    submitLabel: 'Cancel quotation',
                    done: 'Quotation cancelled',
                  })
                }
              >
                Cancel quotation
              </Button>
            ) : null}
          </div>
        }
      />
      <Card>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Date', value: x.quotationDate },
              { label: 'Valid', value: `${x.validFrom} → ${x.validUntil}` },
              { label: 'Total (before VAT)', value: money(x.subtotalAmount, x.currency) },
              {
                label: 'Contact',
                value: [x.contactPerson, x.contactEmail, x.contactPhone].filter(Boolean).join(' · ') || '—',
              },
              { label: 'Payment terms', value: `${x.paymentTermsDays} days` },
              {
                label: 'Enquiry',
                value: x.enquiryId ? (
                  <Link to="/crm/enquiries/$id" params={{ id: x.enquiryId }} className="text-link">
                    {x.enquiryNumber ?? 'Open enquiry'}
                  </Link>
                ) : (
                  '—'
                ),
              },
              { label: 'Commercial terms', value: d(x.commercialTerms) },
              { label: 'Remarks', value: d(x.remarks) },
            ]}
          />
        </CardBody>
      </Card>
      {unpriced && draft ? (
        <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
          {unpriced} line{unpriced > 1 ? 's are' : ' is'} not priced yet. Add the priced line again with a
          rate, then submit. Lines cannot be edited or removed once added (API-ISS-016).
        </p>
      ) : null}
      <Tabs
        label="Quotation sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'lines', label: 'Lines', count: x.lines.length },
          { value: 'preview', label: 'Preview' },
          { value: 'revisions', label: 'Revisions' },
          { value: 'approvals', label: 'Approvals' },
          ...(can('history.view') ? [{ value: 'history', label: 'Status history' }] : []),
        ]}
      />
      {write.error && !action ? <ErrorNote error={write.error} /> : null}
      {tab === 'lines' ? (
        <DataTable
          caption="Lines"
          rows={x.lines}
          rowKey={(l) => l.id}
          emptyTitle="No lines yet"
          columns={[
            {
              key: 's',
              header: 'Service',
              cell: (l) => (
                <div>
                  <span className="font-medium">{l.description}</span>
                  <span className="block text-caption text-fg-muted">
                    {d(l.serviceCode)} · {d(l.serviceName)}
                  </span>
                </div>
              ),
            },
            { key: 'q', header: 'Quantity', cell: (l) => `${l.quantity} ${l.unitOfMeasure}` },
            { key: 'r', header: 'Rate', align: 'right', cell: (l) => money(l.unitSellingPrice, l.currency) },
            { key: 'a', header: 'Amount', align: 'right', cell: (l) => money(l.lineAmount, l.currency) },
            {
              key: 'src',
              header: 'Priced from',
              hideOnMobile: true,
              cell: (l) => (
                <Badge tone={l.rateSourceType === 'UnpricedDraft' ? 'warning' : 'neutral'}>
                  {words(l.rateSourceType)}
                </Badge>
              ),
            },
          ]}
        />
      ) : null}
      {tab === 'preview' ? <Preview q={preview} /> : null}
      {tab === 'revisions' ? (
        <DataTable
          caption="Revisions"
          rows={revisions.data ?? []}
          loading={revisions.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No revisions"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.subtotalAmount, r.currency) },
            { key: 's', header: 'Status', cell: (r) => <QuoteStatus s={r.status} /> },
            { key: 'w', header: 'Created', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {tab === 'approvals' ? (
        <DataTable
          caption="Approvals"
          rows={approvals.data ?? []}
          loading={approvals.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No decisions yet"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 'd', header: 'Decision', cell: (r) => <QuoteStatus s={r.decision} /> },
            { key: 'c', header: 'Comments', cell: (r) => d(r.approverComments) },
            { key: 'w', header: 'When', cell: (r) => dt(r.decidedAtUtc) },
          ]}
        />
      ) : null}
      {tab === 'history' ? (
        <DataTable
          caption="Status history"
          rows={history.data ?? []}
          loading={history.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No history"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 's', header: 'Change', cell: (r) => `${words(r.fromStatus)} → ${words(r.toStatus)}` },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {adding ? <AddLineDialog quotation={x} onClose={() => setAdding(false)} /> : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

function Preview({ q }: { q: ReturnType<typeof useComGet<Row>> }) {
  if (q.error) return <ErrorNote error={q.error} />;
  const p = q.data;
  if (!p) return <StatusMessage kind="loading" title="Loading preview…" />;
  const lines = (p.lines as Row[] | undefined) ?? [];
  return (
    <Card>
      <CardBody>
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-title-s font-semibold">{d(p.companyName)}</p>
              <p className="text-caption text-fg-muted">
                {p.companyTrn ? `TRN ${String(p.companyTrn)}` : null}
              </p>
            </div>
            <div className="text-right text-body-s">
              <p className="font-semibold">
                Quotation {d(p.quotationNumber)} · rev {d(p.revisionNumber)}
              </p>
              <p>
                {d(p.quotationDate)} · valid {d(p.validFrom)} → {d(p.validUntil)}
              </p>
              {p.isExpired ? <Badge tone="danger">Expired</Badge> : null}
            </div>
          </div>
          <p className="text-body-s">
            To: <span className="font-medium">{d(p.customerName)}</span>
            {p.contactPerson ? ` · ${String(p.contactPerson)}` : ''}
          </p>
          <DataTable
            caption="Quoted services"
            rows={lines}
            rowKey={(r) => String(r.lineId)}
            emptyTitle="No lines"
            columns={[
              { key: 'd', header: 'Description', cell: (r) => d(r.description) },
              { key: 'q', header: 'Quantity', cell: (r) => `${d(r.quantity)} ${d(r.unitOfMeasure)}` },
              {
                key: 'r',
                header: 'Rate',
                align: 'right',
                cell: (r) => money(r.unitSellingPrice, r.currency),
              },
              { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.lineAmount, r.currency) },
            ]}
          />
          <p className="text-right font-semibold">Subtotal {money(p.subtotalAmount, p.currency)}</p>
          <p role="note" className="text-caption text-fg-muted">
            {d(p.taxStatusNote)}
          </p>
          <p className="text-body-s">
            Payment terms: {d(p.paymentTermsDays)} days. {d(p.commercialTerms)}
          </p>
          <Button variant="secondary" onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

/**
 * POST /quotations/{id}/lines (CE:576-605) with the rate found by POST /quotations/select-rate (CE:633-653).
 * Agreed rates (customer rate card or price list) need no reason; a manual price needs
 * `commercial.quotation.manual_price` and a reason; "Price later" adds it unpriced.
 */
function AddLineDialog({ quotation: x, onClose }: { quotation: Quotation; onClose: () => void }) {
  const can = useComCan();
  const write = useComWrite();
  const find = useComWrite();
  const toast = useToast();
  const [serviceId, setServiceId] = useState('');
  const [uom, setUom] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [description, setDescription] = useState('');
  const [found, setFound] = useState<RatePick>();
  const [pick, setPick] = useState<Row>();
  const [mode, setMode] = useState<'rate' | 'manual' | 'later'>('rate');
  const [manualPrice, setManualPrice] = useState('');
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  const close = () => {
    write.reset();
    find.reset();
    onClose();
  };
  const candidates = found?.candidates ?? [];
  const chosen: Row | undefined =
    pick ??
    (found?.isMatch
      ? {
          rateSourceType: found.rateSourceType,
          rateCardId: found.rateCardId,
          rateLineId: found.rateLineId,
          rateVersion: found.rateVersion,
          unitRate: found.unitRate,
        }
      : undefined);
  return (
    <Dialog
      open
      onClose={close}
      title="Add a line"
      description="Pick the service; the agreed rate is looked up for you."
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem(undefined);
          if (!serviceId || !uom) return setProblem('Choose the service and the unit.');
          if (!(Number(quantity) > 0)) return setProblem('Quantity must be more than zero.');
          if (!description.trim()) return setProblem('Enter a description for the customer.');
          let pricing: Record<string, unknown>;
          if (mode === 'rate') {
            if (!chosen) return setProblem('Find the rate and choose one, or price it another way.');
            pricing = {
              unitSellingPrice: Number(chosen.unitRate),
              rateSourceType: chosen.rateSourceType,
              rateCardId: chosen.rateCardId,
              rateLineId: chosen.rateLineId,
              rateVersion: chosen.rateVersion,
              isUnpriced: false,
              manualPriceReason: null,
            };
          } else if (mode === 'manual') {
            if (!(Number(manualPrice) >= 0) || manualPrice.trim() === '')
              return setProblem('Enter the price.');
            if (!reason.trim()) return setProblem('Give the reason for a manual price.');
            pricing = {
              unitSellingPrice: Number(manualPrice),
              rateSourceType: 'Manual',
              rateCardId: null,
              rateLineId: null,
              rateVersion: null,
              isUnpriced: false,
              manualPriceReason: reason.trim(),
            };
          } else {
            pricing = {
              unitSellingPrice: 0,
              rateSourceType: 'UnpricedDraft',
              rateCardId: null,
              rateLineId: null,
              rateVersion: null,
              isUnpriced: true,
              manualPriceReason: null,
            };
          }
          write.mutate(
            {
              method: 'post',
              path: withQuery(`${COM}/quotations/${encodeURIComponent(x.id)}/lines`, {
                concurrencyStamp: x.concurrencyStamp,
              }),
              body: {
                serviceId,
                description: description.trim(),
                quantity: Number(quantity),
                unitOfMeasure: uom,
                currency: x.currency,
                pricingOverrideAuditId: null,
                remarks: null,
                concurrencyStamp: x.concurrencyStamp,
                ...pricing,
              },
            },
            {
              onSuccess: () => {
                toast({ title: 'Line added' });
                close();
              },
            },
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <LookupPick
            label="Service"
            spec={SERVICE}
            required
            value={serviceId}
            onChange={(v) => {
              setServiceId(v);
              setFound(undefined);
              setPick(undefined);
            }}
          />
          <TextField
            label="Quantity"
            required
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
          <LookupPick
            label="Unit"
            spec={UOM}
            required
            value={uom}
            onChange={(v) => {
              setUom(v);
              setFound(undefined);
              setPick(undefined);
            }}
          />
          <div className="sm:col-span-3">
            <TextField
              label="Description"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              hint="Shown to the customer."
            />
          </div>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-body-s font-semibold">Price</legend>
          <div className="flex flex-wrap gap-4 text-body-s">
            <label className="flex items-center gap-2">
              <input type="radio" name="mode" checked={mode === 'rate'} onChange={() => setMode('rate')} />{' '}
              Agreed rate
            </label>
            {can('quotation.manual_price') ? (
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'manual'}
                  onChange={() => setMode('manual')}
                />{' '}
                Manual price
              </label>
            ) : null}
            <label className="flex items-center gap-2">
              <input type="radio" name="mode" checked={mode === 'later'} onChange={() => setMode('later')} />{' '}
              Price later
            </label>
          </div>
        </fieldset>
        {mode === 'rate' ? (
          <div className="space-y-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!serviceId || !uom || find.isPending}
              onClick={() => {
                setPick(undefined);
                find.mutate(
                  {
                    method: 'post',
                    path: `${COM}/quotations/select-rate`,
                    body: {
                      customerId: x.customerId,
                      serviceId,
                      currency: x.currency,
                      unitOfMeasure: uom,
                      effectiveDate: x.validFrom || today(),
                      selectedRateCardId: null,
                      selectedRateLineId: null,
                      selectedRateVersion: null,
                      quantity: Number(quantity) || null,
                    },
                  },
                  { onSuccess: (r) => setFound(r as unknown as RatePick) },
                );
              }}
            >
              {find.isPending ? 'Finding…' : 'Find rate'}
            </Button>
            {find.error ? <ErrorNote error={find.error} /> : null}
            {found?.isMatch ? (
              <p role="status" className="text-body-s">
                <Badge tone="success">Rate found</Badge> {money(found.unitRate, found.currency ?? x.currency)}{' '}
                per {d(found.unitOfMeasure ?? uom)} from {words(found.rateSourceType)}
              </p>
            ) : found ? (
              <div role="status" className="space-y-2 text-body-s">
                <p>
                  <Badge tone={candidates.length ? 'warning' : 'danger'}>
                    {candidates.length ? 'Choose a rate' : 'No agreed rate'}
                  </Badge>{' '}
                  {d(found.errorMessage)}
                </p>
                {candidates.length ? (
                  <ul className="space-y-1">
                    {candidates.map((c) => (
                      <li key={String(c.rateLineId)}>
                        <label className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="candidate"
                            checked={pick?.rateLineId === c.rateLineId}
                            onChange={() => setPick(c)}
                          />
                          {d(c.rateCardCode)} · {money(c.unitRate, c.currency)} / {d(c.unitOfMeasure)} ·{' '}
                          {words(c.rateSourceType)}
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {mode === 'manual' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Price (${x.currency})`}
              required
              inputMode="decimal"
              value={manualPrice}
              onChange={(e) => setManualPrice(e.target.value)}
            />
            <TextField
              label="Reason for manual price"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              hint="Refused while an agreed rate exists."
            />
          </div>
        ) : null}
        {mode === 'later' ? (
          <p className="text-body-s text-fg-muted">
            The line is added unpriced. The quotation cannot be submitted until it is priced.
          </p>
        ) : null}
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Adding…' : 'Add line'}
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
