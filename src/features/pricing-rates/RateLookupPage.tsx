import { useState } from 'react';
import { canCall } from '@/shared/auth/operation-permissions';
import { useSession } from '@/shared/auth/session';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ContractForm, ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, d, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  DIMENSIONS,
  period,
  pricingTone,
  rate,
  usePricingWrite,
  words,
  type LookupResult,
} from './pricing-api';
import { PricingNote } from './RateCardPages';
import { LOOKUP, OVERRIDES, rateLookupTypes, sameType } from './rate-lookup-access';

const lookups = {
  serviceId: { resource: 'services', value: 'id' },
  customerId: { resource: 'customers', value: 'id' },
  vendorId: { resource: 'vendors', value: 'id' },
  currency: { resource: 'currencies', value: 'isoCode' },
  unitOfMeasure: { resource: 'uoms', value: 'code' },
};

/**
 * D8 rate lookup — POST /rate-lookup (read only) and D9 override request — POST /overrides.
 * Several matches are shown side by side for a person to choose: no precedence is applied (RATE-001
 * is not approved). An override is only recorded as "Requested"; it does not change any price.
 */
export function RateLookupPage() {
  const { principal } = useSession();
  const write = usePricingWrite();
  const [result, setResult] = useState<LookupResult>();
  const [asked, setAsked] = useState<Record<string, unknown>>();
  const [action, setAction] = useState<ActionSpec>();
  const [recorded, setRecorded] = useState<Row>();
  const types = rateLookupTypes(principal);
  const canOverride = canCall(principal, 'POST', OVERRIDES);
  if (!types.length)
    return (
      <div>
        <PageHeader title="Rate lookup" />
        <StatusMessage kind="denied" title="You do not have permission to view rates" />
      </div>
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Rate lookup"
        description="Find the agreed rate for a service, customer or vendor on a date."
      />
      <PricingNote />
      <Card>
        <CardBody>
          <ContractForm
            schema="RateLookupQuery"
            include={[
              'rateType',
              'serviceId',
              'customerId',
              'vendorId',
              'currency',
              'unitOfMeasure',
              'effectiveDate',
              ...DIMENSIONS,
            ]}
            required={['serviceId']}
            choices={{ rateType: types }}
            initial={{ rateType: types[0] }}
            lookups={lookups}
            submitLabel="Find rates"
            pending={write.isPending}
            error={write.error}
            onCancel={() => {
              setResult(undefined);
              setRecorded(undefined);
            }}
            onSubmit={(body) => {
              setRecorded(undefined);
              const type = types.find((t) => sameType(t, body.rateType));
              if (!type) {
                setResult({
                  matchStatus: 'NoMatch',
                  candidates: [],
                  notes: 'You do not have permission to look up this rate type.',
                });
                return;
              }
              if (type === 'Buying' && !body.vendorId) {
                setResult({
                  matchStatus: 'NoMatch',
                  candidates: [],
                  notes: 'Choose the vendor for a buying rate.',
                });
                return;
              }
              setAsked(body);
              write.mutate(
                { method: 'post', path: LOOKUP, body: { ...body, rateType: type } },
                { onSuccess: (r) => setResult(r as unknown as LookupResult) },
              );
            }}
          />
        </CardBody>
      </Card>
      {result ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2" role="status">
            <Badge tone={pricingTone(result.matchStatus)}>{words(result.matchStatus)}</Badge>
            <span className="text-body-s text-fg-muted">{d(result.notes)}</span>
          </div>
          {result.matchStatus === 'MultipleMatches' ? (
            <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
              More than one rate applies. Choose the right one yourself — the system does not pick between
              them until the rate precedence policy (RATE-001) is approved.
            </p>
          ) : null}
          <DataTable
            caption="Matching rates"
            rows={result.candidates}
            rowKey={(r) => String(r.rateLineId)}
            emptyTitle="No rate found"
            columns={[
              {
                key: 'c',
                header: 'Rate card',
                cell: (r) => (
                  <div>
                    <span className="font-medium">{d(r.rateCardCode)}</span>
                    <span className="block text-caption text-fg-muted">
                      {d(r.rateCardName)} · {words(r.rateSourceType)}
                    </span>
                  </div>
                ),
              },
              { key: 's', header: 'Service', cell: (r) => `${d(r.serviceCode)} · ${d(r.serviceName)}` },
              {
                key: 'r',
                header: 'Rate',
                align: 'right',
                cell: (r) => `${rate(r.unitRate, r.currency)} / ${d(r.unitOfMeasure)}`,
              },
              {
                key: 'e',
                header: 'Effective',
                hideOnMobile: true,
                cell: (r) => period(r.effectiveFrom, r.effectiveTo),
              },
              {
                key: 'o',
                header: 'Override',
                cell: (r) =>
                  canOverride ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Request override of ${d(r.rateCardCode)}`}
                      onClick={() =>
                        setAction({
                          title: 'Request a price override',
                          description:
                            'Records a request against a quotation, contract, job or enquiry. It is not applied to any price until the override workflow exists.',
                          schema: 'PricingOverrideRequest',
                          include: [
                            'sourceDocumentType',
                            'sourceDocumentId',
                            'proposedRate',
                            'reason',
                            'sourceDocumentRevision',
                          ],
                          required: ['sourceDocumentType', 'sourceDocumentId', 'proposedRate', 'reason'],
                          extra: {
                            rateType: asked?.rateType,
                            rateCardId: r.rateCardId,
                            rateLineId: r.rateLineId,
                            originalRate: r.unitRate,
                            currency: r.currency,
                            uom: r.unitOfMeasure,
                            customerId: asked?.customerId ?? null,
                            serviceId: r.serviceId,
                            rateVersion: r.rateVersion,
                          },
                          path: OVERRIDES,
                          submitLabel: 'Record request',
                          done: 'Override request recorded',
                          onDone: (res) => setRecorded(res),
                        })
                      }
                    >
                      Request override
                    </Button>
                  ) : null,
              },
            ]}
          />
        </div>
      ) : null}
      {recorded ? (
        <p role="status" className="rounded-lg border border-border-subtle p-3 text-body-s">
          <Badge tone={pricingTone(recorded.status)}>{words(recorded.status)}</Badge> {d(recorded.message)}
        </p>
      ) : null}
      {write.error && action ? null : write.error && !result ? <ErrorNote error={write.error} /> : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}
