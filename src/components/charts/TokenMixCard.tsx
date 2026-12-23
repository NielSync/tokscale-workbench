import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CircleDashed } from 'lucide-react';
import type { TokenBreakdown } from '../../types';
import { formatCost, formatPercent, formatTokens } from '../../lib/format';
import { TOKEN_PARTS } from '../../lib/palette';
import { Card, CardHeader, EmptyState } from '../ui';
import { totalOf } from '../../lib/format';

function MixTooltip({ active, payload, total }: { active?: boolean; payload?: any[]; total: number }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload as { label: string; value: number; color: string };
  return (
    <div className="chart-tooltip chart-tooltip-compact">
      <div className="chart-tooltip-row">
        <span>
          <i style={{ backgroundColor: item.color }} />
          {item.label}
        </span>
        <strong>{formatTokens(item.value)}</strong>
      </div>
      <p className="chart-tooltip-sub">{formatPercent(item.value, total, 1)} of all tokens</p>
    </div>
  );
}

export function TokenMixCard({
  breakdown,
  totalTokens,
  totalCost,
}: {
  breakdown: TokenBreakdown;
  totalTokens: number;
  totalCost: number;
}) {
  const total = totalOf(breakdown);
  const data = TOKEN_PARTS.map((part) => ({
    name: part.key,
    label: part.label,
    value: breakdown[part.key],
    color: part.color,
  })).filter((item) => item.value > 0);

  return (
    <Card className="mix-card">
      <CardHeader
        eyebrow="COMPOSITION"
        title="Token mix"
        subtitle={`${formatCost(totalCost)} estimated across ${formatTokens(totalTokens)} tokens.`}
      />
      {total === 0 ? (
        <EmptyState
          icon={CircleDashed}
          title="No token breakdown yet"
          text="Import a graph or models export to see input, output, cache and reasoning tokens."
        />
      ) : (
        <div className="mix-body">
          <div className="donut-wrap" role="img" aria-label="Donut chart of token composition">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="label"
                  innerRadius="72%"
                  outerRadius="96%"
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={data.length > 1 ? 2 : 0}
                  cornerRadius={5}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {data.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip content={<MixTooltip total={total} />} wrapperStyle={{ outline: 'none' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center">
              <strong>{formatTokens(total)}</strong>
              <span>tokens</span>
            </div>
          </div>
          <ul className="mix-legend">
            {TOKEN_PARTS.map((part) => (
              <li key={part.key}>
                <span className="mix-legend-label">
                  <i style={{ backgroundColor: part.color }} />
                  {part.label}
                </span>
                <span className="mix-legend-value">
                  <strong>{formatPercent(breakdown[part.key], total, 1)}</strong>
                  <small>{formatTokens(breakdown[part.key])}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
