import clsx from 'clsx';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { money } from './commercial-api';
import { estimateCost, margin, marginTotals, type CostBasis, type MarginLine } from './line-cost';

/**
 * Internal cost & margin view for the quotation and sales-order editors (see line-cost.ts). Display only,
 * never saved or printed. The show/hide choice is a per-browser preference (no data, no token).
 */
const KEY = 'aenix.showMargin';

function storage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function useMarginToggle(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return storage()?.getItem(KEY) !== '0';
    } catch {
      return true;
    }
  });
  return [
    on,
    (v) => {
      setOn(v);
      try {
        storage()?.setItem(KEY, v ? '1' : '0');
      } catch {
        /* preference only */
      }
    },
  ];
}

const pctText = (p: number | undefined) => (p === undefined ? '—' : `${p.toFixed(1)}%`);

/** Cost and margin under a line's amount. */
export function LineMargin({
  basis,
  serviceId,
  uom,
  quantity,
  amount,
  currency,
  date,
  n,
}: {
  basis?: CostBasis;
  serviceId: string;
  uom: string;
  quantity: number;
  amount: number | undefined;
  currency: string;
  date: string;
  n: number;
}) {
  if (!serviceId) return null;
  const e = estimateCost(basis, serviceId, uom, currency, date);
  if (!e)
    return (
      <span data-line-margin={n} className="block text-caption text-fg-muted">
        No cost on file
      </span>
    );
  const cost = e.unitCost * quantity;
  const m = amount === undefined ? undefined : margin(amount, cost);
  return (
    <span data-line-margin={n} className="block text-caption leading-snug" title={e.label}>
      <span className="block text-body-s font-medium text-fg">Cost {money(cost)}</span>
      <span className="block text-fg-muted">
        {e.source === 'vendor' ? `via ${e.vendorName}` : 'standard cost'}
      </span>
      {m ? (
        <span className={clsx('block font-medium', m.margin < 0 ? 'text-danger' : 'text-success')}>
          {m.margin < 0 ? 'Loss' : 'Margin'} {money(Math.abs(m.margin))} · {pctText(m.pct)}
        </span>
      ) : null}
    </span>
  );
}

/** Internal panel under the lines: estimated cost, margin and margin % of the whole document. */
export function CostMarginPanel({
  basis,
  loading,
  lines,
  currency,
  date,
  show,
  onShow,
}: {
  basis?: CostBasis;
  loading: boolean;
  lines: MarginLine[];
  currency: string;
  date: string;
  show: boolean;
  onShow: (v: boolean) => void;
}) {
  const t = marginTotals(lines, basis, currency, date);
  return (
    <section
      aria-label="Cost and margin (internal)"
      data-cost-margin=""
      className="ml-auto w-full max-w-sm rounded-xl border border-dashed border-border px-5 py-4 text-body-s"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 font-semibold">
          <Lock aria-hidden="true" className="size-3.5 text-fg-muted" />
          Cost &amp; margin
          <span className="font-normal text-fg-muted">· internal, not printed</span>
        </p>
        <button
          type="button"
          onClick={() => onShow(!show)}
          aria-pressed={show}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-caption font-medium text-brand hover:bg-surface-muted"
        >
          {show ? (
            <EyeOff aria-hidden="true" className="size-3.5" />
          ) : (
            <Eye aria-hidden="true" className="size-3.5" />
          )}
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {show ? (
        loading ? (
          <p className="mt-3 text-fg-muted">Reading vendor rates…</p>
        ) : (
          <>
            <dl className="mt-3 space-y-1.5">
              <div className="flex justify-between">
                <dt className="text-fg-muted">Estimated cost</dt>
                <dd>{money(t.cost, currency)}</dd>
              </div>
              <div
                className={clsx(
                  'flex justify-between border-t border-border pt-1.5 font-semibold',
                  t.margin < 0 ? 'text-danger' : 'text-success',
                )}
              >
                <dt>{t.margin < 0 ? 'Estimated loss' : 'Estimated margin'}</dt>
                <dd>
                  {money(Math.abs(t.margin), currency)} · {pctText(t.pct)}
                </dd>
              </div>
            </dl>
            {t.missing ? (
              <p className="pt-1 text-caption text-warning">
                {t.missing} {t.missing === 1 ? 'line has' : 'lines have'} no cost or no price yet and{' '}
                {t.missing === 1 ? 'is' : 'are'} left out.
              </p>
            ) : null}
            <p className="pt-1 text-caption text-fg-muted">
              Cost = lowest active vendor rate for the same service, unit and currency, else the
              service&apos;s standard cost.
            </p>
          </>
        )
      ) : null}
    </section>
  );
}
