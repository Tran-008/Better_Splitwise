import type { SpendBucket } from '../engine/analytics.ts';
import { formatPaise } from '../engine/money.ts';

interface SpendChartProps {
  buckets: SpendBucket[];
}

export function SpendChart({ buckets }: SpendChartProps) {
  if (buckets.length === 0) return null;

  const maxVal = Math.max(
    100,
    ...buckets.map((b) => Math.max(b.actualSpendPaise, b.actualSpendPaise + b.frontedPaise)),
  );

  const chartHeight = 132;
  const barAreaHeight = 96;
  const topPad = 12;
  const width = Math.max(280, buckets.length * 46);
  const slotW = width / buckets.length;
  const barW = Math.min(22, Math.max(12, slotW * 0.48));

  return (
    <div className="w-full overflow-x-auto no-scrollbar">
      <svg
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="h-36 w-full min-w-[280px]"
        role="img"
        aria-label="Spending trend bar chart"
      >
        {/* Subtle horizontal baseline & mid gridline */}
        <line
          x1={0}
          y1={topPad + barAreaHeight * 0.5}
          x2={width}
          y2={topPad + barAreaHeight * 0.5}
          stroke="var(--border-hairline)"
          strokeDasharray="3 3"
        />
        <line
          x1={0}
          y1={topPad + barAreaHeight}
          x2={width}
          y2={topPad + barAreaHeight}
          stroke="var(--border-hairline)"
        />

        {buckets.map((b, i) => {
          const x = i * slotW + (slotW - barW) / 2;
          const actualH =
            b.actualSpendPaise > 0
              ? Math.max(4, Math.round((b.actualSpendPaise / maxVal) * barAreaHeight))
              : 0;
          const frontedH =
            b.frontedPaise > 0
              ? Math.max(3, Math.round((b.frontedPaise / maxVal) * barAreaHeight))
              : 0;

          const actualY = topPad + barAreaHeight - actualH;
          const frontedY = actualY - frontedH;

          return (
            <g key={b.key}>
              <title>
                {`${b.label}: Your share ${formatPaise(b.actualSpendPaise)}${
                  b.frontedPaise > 0 ? ` · Fronted ${formatPaise(b.frontedPaise)}` : ''
                }`}
              </title>

              {/* Empty slot track */}
              <rect
                x={x}
                y={topPad}
                width={barW}
                height={barAreaHeight}
                rx={4}
                fill="var(--bg-elevated)"
                opacity={0.45}
              />

              {/* Fronted portion stacked softly above your share */}
              {frontedH > 0 && (
                <rect
                  x={x}
                  y={Math.max(topPad, frontedY)}
                  width={barW}
                  height={Math.min(frontedH, actualY - topPad)}
                  rx={3}
                  fill="var(--text-muted)"
                  opacity={0.35}
                />
              )}

              {/* Your actual spend */}
              {actualH > 0 && (
                <rect
                  x={x}
                  y={actualY}
                  width={barW}
                  height={actualH}
                  rx={4}
                  fill="var(--accent)"
                />
              )}

              <text
                x={x + barW / 2}
                y={chartHeight - 6}
                textAnchor="middle"
                fontSize="10"
                fill="var(--text-secondary)"
              >
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
