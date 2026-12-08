import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Card, CardBody } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ActionDialog, Loadable, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import { VarianceTable } from './PoDetailPage';
import { PO_PERM, POS, usePoGet, usePoWrite } from './po-api';

/** OP008 procurement variance cases across all purchase orders — GET/POST …/purchase-orders/variances. */
export function PoVariancesPage() {
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, PO_PERM(p));
  const q = usePoGet<Row[]>(`${POS}/variances`, can('po_view'));
  const [action, setAction] = useState<ActionSpec>();
  const write = usePoWrite();
  if (!can('po_view'))
    return (
      <div>
        <PageHeader title="Purchase variances" />
        <StatusMessage kind="denied" title="You do not have permission to view purchase variances" />
      </div>
    );
  return (
    <div>
      <PageHeader
        title="Purchase variances"
        description="Differences between agreed and proposed vendor costs, waiting for review. Open a case from the purchase order’s Cost & variances tab."
      />
      <Card>
        <CardBody>
          <Loadable q={q}>
            {(rows) => <VarianceTable rows={rows} can={can} onAction={setAction} showPo />}
          </Loadable>
        </CardBody>
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}
