import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { formatDateTime, formatMoney } from '@/shared/utils/format';
import { ReportError } from './insights-ui';
import { reportingApi, rptKey, type ManagementException } from './reporting-api';
import { frontendRoute, SEVERITY_ORDER, toNumber } from './report-logic';

const SEVERITY_TONE: Record<string, Tone> = {
  Critical: 'danger',
  High: 'danger',
  Medium: 'warning',
  Warning: 'warning',
  Low: 'info',
  Informational: 'neutral',
};
export const SeverityBadge = ({ severity }: { severity: string }) => (
  <Badge tone={SEVERITY_TONE[severity] ?? 'neutral'}>{severity}</Badge>
);

/** Management exceptions (GET /reports/exceptions): what needs attention, most severe first. */
export function ExceptionsPage() {
  const [asOf, setAsOf] = useState('');
  const [sev, setSev] = useState('All');
  const q = useQuery({
    queryKey: [...rptKey, 'exceptions', asOf],
    retry: false,
    queryFn: ({ signal }) => reportingApi.exceptions(asOf || undefined, signal),
  });
  const counts = q.data?.severityCounts ?? {};
  const rank = (s: string) => {
    const i = (SEVERITY_ORDER as readonly string[]).indexOf(s);
    return i < 0 ? 99 : i;
  };
  const severities = Object.keys(counts).sort((a, b) => rank(a) - rank(b));
  const rows = useMemo(
    () =>
      (q.data?.items ?? [])
        .filter((x) => sev === 'All' || x.severity === sev)
        .sort(
          (a, b) => rank(a.severity) - rank(b.severity) || b.detectedAtUtc.localeCompare(a.detectedAtUtc),
        ),
    [q.data, sev],
  );
  return (
    <div className="space-y-4">
      <PageHeader
        title="Management exceptions"
        crumbs={[{ label: 'Reports', to: '/reports' }, { label: 'Management exceptions' }]}
        description="Items that need someone's attention across jobs, warehouse, portals and finance."
        actions={
          <TextField
            label="As of"
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
            className="w-44"
          />
        }
      />
      {q.error ? (
        <ReportError error={q.error} />
      ) : !q.data ? (
        <StatusMessage kind="loading" title="Loading exceptions…" />
      ) : (
        <>
          {q.data.restrictedCategories.length ? (
            <p className="text-caption text-fg-muted">
              Not shown for your access: {q.data.restrictedCategories.join(', ')}.
            </p>
          ) : null}
          <Card>
            <div className="px-5 pt-3">
              <Tabs
                label="Severity"
                value={sev}
                onChange={setSev}
                items={[
                  { value: 'All', label: 'All', count: q.data.items.length },
                  ...severities.map((s) => ({ value: s, label: s, count: Number(counts[s]) || 0 })),
                ]}
              />
            </div>
            <DataTable<ManagementException>
              caption="Management exceptions"
              rows={rows}
              rowKey={(x) =>
                `${x.exceptionCode}-${x.sourceEntityId ?? x.sourceDocumentNumber ?? x.title}-${x.detectedAtUtc}`
              }
              emptyTitle="Nothing needs attention"
              emptyDescription="No exceptions were found for this date. Check again later."
              columns={[
                { key: 'sev', header: 'Severity', cell: (x) => <SeverityBadge severity={x.severity} /> },
                {
                  key: 'title',
                  header: 'Exception',
                  cell: (x) => (
                    <div>
                      <p className="font-medium">{x.title}</p>
                      <p className="text-caption text-fg-muted">{x.description}</p>
                    </div>
                  ),
                },
                { key: 'area', header: 'Area', cell: (x) => x.category, hideOnMobile: true },
                {
                  key: 'doc',
                  header: 'Record',
                  cell: (x) => {
                    const to = frontendRoute(x.actionRoute);
                    const label = x.sourceDocumentNumber ?? x.sourceEntityType;
                    return to ? (
                      <Link to={to} className="font-medium text-brand hover:underline">
                        {label}
                      </Link>
                    ) : (
                      label
                    );
                  },
                },
                {
                  key: 'exp',
                  header: 'Exposure',
                  align: 'right',
                  cell: (x) =>
                    toNumber(x.financialExposureAed) == null
                      ? '—'
                      : formatMoney(toNumber(x.financialExposureAed), 'AED'),
                },
                {
                  key: 'at',
                  header: 'Found',
                  cell: (x) => formatDateTime(x.detectedAtUtc),
                  hideOnMobile: true,
                },
              ]}
            />
          </Card>
          <p className="text-caption text-fg-muted">Checked {formatDateTime(q.data.generatedAtUtc)}.</p>
        </>
      )}
    </div>
  );
}
