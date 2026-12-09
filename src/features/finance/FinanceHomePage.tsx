import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { BookOpen, CalendarCheck, ChevronRight, Database } from 'lucide-react';
import { api } from '@/shared/api/http';
import { Card } from '@/shared/ui/Card';
import { KpiCard } from '@/shared/ui/KpiCard';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { MASTER_RESOURCES } from '@/features/master-data/registry';
import { Loadable, Section } from '@/features/ops-shared/ops-ui';
import { FIN, aed, useFinCan, useFinGet, type FinanceDashboard } from './finance-api';

interface Readiness {
  financialReadiness?: { isPostingRestricted?: boolean; fin001ControlState?: string; notes?: string } | null;
}

const ACCOUNTS_SETUP = MASTER_RESOURCES.filter((r) => r.group === 'Accounts');

/** Finance workbench: GET /accounts/dashboard (FE:23-31), the FIN-001 state and the accounts set-up. */
export function FinanceHomePage() {
  const can = useFinCan();
  const dash = useFinGet<FinanceDashboard>(`${FIN}/dashboard`, can('finance.invoice.view'));
  const readiness = useQuery({
    queryKey: ['master', 'setup-readiness'],
    enabled: can('master.company.view'),
    retry: false,
    queryFn: ({ signal }) => api.get<Readiness>('/api/v1/master/setup-readiness', { signal }),
  });
  const fin = readiness.data?.financialReadiness;
  const setup = ACCOUNTS_SETUP.filter((r) => can(r.view));
  const work = [
    {
      to: '/finance/periods' as const,
      label: 'Financial years & periods',
      text: 'Open years and months, run the closing check, close or reopen a period.',
      icon: CalendarCheck,
      show: can('finance.invoice.view'),
    },
    {
      to: '/finance/journals' as const,
      label: 'Journal register',
      text: 'Every posted journal with its lines. Filter by year, dates, account, cost centre or currency.',
      icon: BookOpen,
      show: can('finance.journal.view'),
    },
  ].filter((w) => w.show);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance workbench"
        description="Accounts set-up, periods and the general ledger. Figures come from the AENIX server."
      />
      {fin?.isPostingRestricted ? (
        <StatusMessage
          kind="denied"
          title="Posting is restricted (FIN-001)"
          description={`Set-up and review work here, but nothing is posted to the ledger until an accountant signs off the posting rules.${fin.notes ? ` ${fin.notes}` : ''}`}
        />
      ) : null}
      {can('finance.invoice.view') ? (
        <Section title="Payables at a glance">
          <Loadable q={dash}>
            {(s) => (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard label="Draft documents" value={s.draftInvoicesCount} />
                <KpiCard label="Awaiting approval" value={s.submittedAwaitingApprovalCount} />
                <KpiCard label="Approved, not posted" value={s.approvedAwaitingPostingCount} />
                <KpiCard label="Invoice variances to review" value={s.pendingVarianceCount} />
                <KpiCard label="Open payable items" value={s.openPayableItemsCount} />
                <KpiCard label="Open payables (AED)" value={aed(s.totalOpenPayableAed)} />
                <KpiCard
                  label="Accrued vendor cost left (AED)"
                  value={aed(s.totalRemainingAccruedVendorCostAed)}
                />
              </div>
            )}
          </Loadable>
        </Section>
      ) : null}
      {work.length ? (
        <Section title="Ledger">
          <div className="grid gap-3 md:grid-cols-2">
            {work.map((w) => (
              <Link key={w.to} to={w.to} className="block">
                <Card className="flex items-start gap-3 p-4 transition-shadow hover:shadow-card-hover">
                  <w.icon aria-hidden="true" className="mt-0.5 size-5 text-brand" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{w.label}</p>
                    <p className="text-body-s text-fg-muted">{w.text}</p>
                  </div>
                  <ChevronRight aria-hidden="true" className="size-4 text-fg-muted" />
                </Card>
              </Link>
            ))}
          </div>
        </Section>
      ) : null}
      {setup.length ? (
        <Section title="Accounts set-up">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {setup.map((r) => (
              <Link key={r.key} to="/data/$resource" params={{ resource: r.key }} className="block">
                <Card className="flex items-center gap-3 p-4 transition-shadow hover:shadow-card-hover">
                  <Database aria-hidden="true" className="size-4 text-fg-muted" />
                  <span className="flex-1 font-medium">{r.title}</span>
                  <ChevronRight aria-hidden="true" className="size-4 text-fg-muted" />
                </Card>
              </Link>
            ))}
          </div>
        </Section>
      ) : null}
      {!work.length && !setup.length && !can('finance.invoice.view') ? (
        <StatusMessage
          kind="denied"
          title="You do not have permission to use Accounts"
          description="Ask an administrator for a finance role (for example finance.invoice.view)."
        />
      ) : null}
    </div>
  );
}
