import { useId } from 'react';
import { formatNumber } from '@/shared/utils/format';
import type { ChartSeries } from './reporting-api';
import { toNumber } from './report-logic';

const fmt = (v: number | null, unit: string) =>
  v == null
    ? '—'
    : `${unit === 'AED' ? 'AED ' : ''}${formatNumber(v, Number.isInteger(v) ? 0 : 2)}${unit === '%' ? '%' : ''}`;

/** Nice upper bound for an axis (1, 2, 2.5, 5 × 10^n). */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

/**
 * One server series as an SVG chart: a line for a time series (period keys like 2026-12), bars
 * otherwise; the comparison period is drawn muted. Named for screen readers and always followed by
 * a data table, so nothing depends on colour or hover.
 */
export function SeriesChart({ series }: { series: ChartSeries }) {
  const titleId = useId();
  const pts = series.points.map((p) => ({
    label: p.label || p.periodKey,
    v: toNumber(p.value),
    c: toNumber(p.comparisonValue),
  }));
  const hasComp = pts.some((p) => p.c != null);
  const timeSeries = pts.length > 2 && series.points.every((p) => /^\d{4}-\d{2}/.test(p.periodKey));
  const min = Math.min(0, ...pts.flatMap((p) => [p.v ?? 0, p.c ?? 0]));
  const max = niceMax(Math.max(...pts.flatMap((p) => [p.v ?? 0, p.c ?? 0]), 0));
  const W = 560;
  const H = 220;
  const L = 56;
  const B = 36;
  const T = 12;
  const plotW = W - L - 8;
  const plotH = H - B - T;
  const y = (v: number) => T + plotH - ((v - min) / (max - min || 1)) * plotH;
  const band = plotW / Math.max(pts.length, 1);
  const x = (i: number) => L + band * i + band / 2;
  const ticks = [0, 0.5, 1].map((t) => min + (max - min) * t);
  const summary = pts.map((p) => `${p.label} ${fmt(p.v, series.unit)}`).join(', ');
  return (
    <figure className="space-y-2">
      <figcaption className="text-body-s font-semibold">
        <span id={titleId}>{series.title}</span>
        {hasComp ? (
          <span className="ml-2 text-caption font-normal text-fg-muted">
            dark: this period · light: comparison
          </span>
        ) : null}
      </figcaption>
      {pts.length === 0 ? (
        <p className="text-body-s text-fg-muted">No data for this period.</p>
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="img"
          aria-labelledby={titleId}
          aria-describedby={`${titleId}-d`}
        >
          <desc id={`${titleId}-d`}>{summary}</desc>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - 8} y1={y(t)} y2={y(t)} stroke="var(--color-border-subtle)" />
              <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-fg-muted)">
                {formatNumber(Math.round(t))}
              </text>
            </g>
          ))}
          {timeSeries ? (
            <>
              {hasComp ? (
                <path
                  d={pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.c ?? 0)}`).join(' ')}
                  fill="none"
                  stroke="var(--color-fg-muted)"
                  strokeDasharray="4 3"
                  strokeWidth="1.5"
                />
              ) : null}
              <path
                d={pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.v ?? 0)}`).join(' ')}
                fill="none"
                stroke="var(--color-brand)"
                strokeWidth="2"
              />
              {pts.map((p, i) => (
                <circle key={i} cx={x(i)} cy={y(p.v ?? 0)} r="3" fill="var(--color-brand)" />
              ))}
            </>
          ) : (
            pts.map((p, i) => {
              const w = Math.min(36, band * (hasComp ? 0.35 : 0.6));
              const bar = (v: number | null, dx: number, fill: string, op = 1) =>
                v == null ? null : (
                  <rect
                    x={x(i) + dx - w / 2}
                    width={w}
                    y={Math.min(y(v), y(0))}
                    height={Math.max(1, Math.abs(y(v) - y(0)))}
                    rx="3"
                    fill={fill}
                    opacity={op}
                  />
                );
              return (
                <g key={i}>
                  {hasComp ? bar(p.c, w / 2 + 1, 'var(--color-brand)', 0.3) : null}
                  {bar(p.v, hasComp ? -w / 2 - 1 : 0, 'var(--color-brand)')}
                </g>
              );
            })
          )}
          {pts.map((p, i) =>
            pts.length <= 12 || i % Math.ceil(pts.length / 12) === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={H - 14}
                textAnchor="middle"
                fontSize="11"
                fill="var(--color-fg-muted)"
              >
                {p.label.length > 12 ? `${p.label.slice(0, 11)}…` : p.label}
              </text>
            ) : null,
          )}
        </svg>
      )}
      <details className="text-caption text-fg-muted">
        <summary className="cursor-pointer select-none hover:text-fg">View as table</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">{series.title}</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 font-medium">
                Period
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Value
              </th>
              {hasComp ? (
                <th scope="col" className="py-1 text-right font-medium">
                  Comparison
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {pts.map((p, i) => (
              <tr key={i} className="border-t border-border-subtle">
                <td className="py-1">{p.label}</td>
                <td className="py-1 text-right tabular-nums">{fmt(p.v, series.unit)}</td>
                {hasComp ? <td className="py-1 text-right tabular-nums">{fmt(p.c, series.unit)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
