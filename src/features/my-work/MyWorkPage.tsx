import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';

/** V2 placeholder — replaced by the work package. */
export function MyWorkPage() {
  return (
    <div>
      <PageHeader title="My work" />
      <StatusMessage kind="empty" title="Coming in FLOW-003" description="This screen is being built." />
    </div>
  );
}
