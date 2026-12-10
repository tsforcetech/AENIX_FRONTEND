import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { Card, CardBody } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ReportError } from './insights-ui';
import { useCatalogue, useKpis } from './reporting-api';

const DIRECTION: Record<string, string> = { Up: 'Higher is better', Down: 'Lower is better' };

/** KPI definitions (GET /reports/kpis): what each dashboard figure means and how it is calculated. */
export function KpiLibraryPage() {
  const kpis = useKpis();
  const cat = useCatalogue();
  const [q, setQ] = useState('');
  const name = (code: string | null) => cat.data?.find((r) => r.reportCode === code)?.displayName;
  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = (kpis.data ?? []).filter((k) =>
      words.every((w) => `${k.name} ${k.description} ${k.category}`.toLowerCase().includes(w)),
    );
    return [...new Set(list.map((k) => k.category))].map((c) => ({
      category: c,
      items: list.filter((k) => k.category === c),
    }));
  }, [kpis.data, q]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="KPI definitions"
        crumbs={[{ label: 'Reports', to: '/reports' }, { label: 'KPI definitions' }]}
        description="What each dashboard figure means, how it is worked out and which report shows the detail."
      />
      {kpis.error ? (
        <ReportError error={kpis.error} />
      ) : !kpis.data ? (
        <StatusMessage kind="loading" title="Loading KPI definitions…" />
      ) : (
        <>
          <SearchInput value={q} onChange={setQ} label="Search KPIs" placeholder="Search KPIs…" />
          {groups.length === 0 ? (
            <StatusMessage kind="empty" title="No KPIs match your search" description="Try another word." />
          ) : (
            groups.map((g) => (
              <section key={g.category} aria-labelledby={`kpi-${g.category}`} className="space-y-3">
                <h2 id={`kpi-${g.category}`} className="text-title-s font-semibold">
                  {g.category}
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {g.items.map((k) => (
                    <Card key={k.kpiCode}>
                      <CardBody className="space-y-2 text-body-s">
                        <h3 className="text-body font-semibold">{k.name}</h3>
                        <p className="text-fg-muted">{k.description}</p>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                          <dt className="text-fg-muted">Why</dt>
                          <dd>{k.businessPurpose}</dd>
                          <dt className="text-fg-muted">How</dt>
                          <dd className="break-words">{k.formula}</dd>
                          <dt className="text-fg-muted">Dates</dt>
                          <dd>{k.dateBasis}</dd>
                          <dt className="text-fg-muted">Currency</dt>
                          <dd>{k.currencyBasis}</dd>
                          <dt className="text-fg-muted">If no data</dt>
                          <dd>{k.nullBehavior}</dd>
                          {DIRECTION[k.favorableDirection] ? (
                            <>
                              <dt className="text-fg-muted">Trend</dt>
                              <dd>{DIRECTION[k.favorableDirection]}</dd>
                            </>
                          ) : null}
                        </dl>
                        {k.drillDownReportCode && name(k.drillDownReportCode) ? (
                          <Link
                            to="/reports/$reportCode"
                            params={{ reportCode: k.drillDownReportCode }}
                            className="inline-block font-medium text-brand hover:underline"
                          >
                            Detail: {name(k.drillDownReportCode)}
                          </Link>
                        ) : null}
                      </CardBody>
                    </Card>
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
