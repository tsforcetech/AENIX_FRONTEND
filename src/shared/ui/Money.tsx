import clsx from 'clsx';
import { formatMoney } from '@/shared/utils/format';

/** Display-only amount. `currency` defaults to AED; pass the document currency when it can differ. */
export function Money({
  amount,
  currency,
  className,
  muted,
}: {
  amount: number | string | null | undefined;
  currency?: string | null;
  className?: string;
  muted?: boolean;
}) {
  return (
    <span className={clsx('whitespace-nowrap tabular-nums', muted && 'text-fg-muted', className)}>
      {formatMoney(amount, currency)}
    </span>
  );
}

export function DocRef({ children, className }: { children: string; className?: string }) {
  return <span className={clsx('font-mono text-[13px] font-medium text-brand', className)}>{children}</span>;
}
