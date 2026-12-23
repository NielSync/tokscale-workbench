import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity } from 'lucide-react';
import type { DailyPoint } from '../../types';
import { formatCompact, formatCost, formatDay, formatTokens } from '../../lib/format';
import { TOKEN_PARTS } from '../../lib/palette';
import { Card, CardHeader, EmptyState, Segmented } from '../ui';

type Metric = 'tokens' | 'cost';

interface FlowDatum {
  date: string;
  label: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
  totalTokens: number;
  cost: number;
  messages: number;
}

function FlowTooltip({ active, payload, metric }: { active?: boolean; payload?: any[]; metric: Metric }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload as FlowDatum;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-head">
        <span>{formatDay(point.date, 'long')}</span>
        <span>{point.messages.toLocaleString('en-US')} msgs</span>
      </div>
      {metric === 'cost' ? (
        <div className="chart-tooltip-row chart-tooltip-total">
          <span>Estimated cost</span>
          <strong>{formatCost(point.cost)}</strong>
        </div>
      ) : (
        <>
          <div className="chart-tooltip-row chart-tooltip-total">
            <span>Total tokens</span>
            <strong>{formatTokens(point.totalTokens)}</strong>
          </div>
          {TOKEN_PARTS.filter((part) => point[part.key] > 0).map((part) => (
            <div className="chart-tooltip-row" key={part.key}>
              <span>
                <i style={{ backgroundColor: part.color }} />
                {part.label}
              </span>
              <strong>{formatTokens(point[part.key])}</strong>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function TokenFlowChart({ daily }: { daily: DailyPoint[] }) {
  const [metric, setMetric] = useState<Metric>('tokens');
  const data = useMemo<FlowDatum[]>(
    () =>
      daily.map((day) => ({
        date: day.date,
        label: formatDay(day.date),
        input: day.breakdown.input,
        output: day.breakdown.output,
        cacheRead: day.breakdown.cacheRead,
        cacheWrite: day.breakdown.cacheWrite,
        reasoning: day.breakdown.reasoning,
        totalTokens: day.tokens,
        cost: day.cost,
        messages: day.messages,
      })),
    [daily],
  );

  const tickFormatter = (value: number) => (metric === 'tokens' ? formatCompact(value, 0) : formatCost(value, true));

  return (
    <Card className="flow-card">
      <CardHeader
        eyebrow="OVER TIME"
        title="Token flow"
        subtitle={metric === 'tokens' ? 'Daily volume, split by how the model used each token.' : 'Estimated daily spend from Tokscale pricing.'}
        action={
          <Segmented<Metric>
            ariaLabel="Choose token flow metric"
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'tokens', label: 'Tokens' },
              { value: 'cost', label: 'Cost' },
            ]}
            size="sm"
          />
        }
      />
      {data.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No daily activity yet"
          text="Import a graph export to see how token use moves over time."
          command="tokscale graph --output graph.json"
        />
      ) : (
        <>
          <div className="chart-legend" aria-hidden="true">
            {metric === 'tokens' ? (
              TOKEN_PARTS.map((part) => (
                <span className="legend-item" key={part.key}>
                  <i style={{ backgroundColor: part.color }} />
                  {part.label}
                </span>
              ))
            ) : (
              <span className="legend-item">
                <i style={{ backgroundColor: '#ff7547' }} />
                Estimated cost
              </span>
            )}
          </div>
          <div className="chart-frame" role="img" aria-label={`Daily ${metric === 'tokens' ? 'token volume' : 'estimated cost'} bar chart`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 6, right: 18, left: -8, bottom: 0 }} barCategoryGap="20%">
                <CartesianGrid vertical={false} stroke="#ddd8ca" strokeDasharray="3 5" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  minTickGap={28}
                  tick={{ fontSize: 11, fill: '#767c72', fontFamily: 'DM Sans Variable, sans-serif' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={54}
                  tickCount={5}
                  tickFormatter={tickFormatter}
                  tick={{ fontSize: 11, fill: '#767c72', fontFamily: 'DM Sans Variable, sans-serif' }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(23, 32, 25, 0.055)' }}
                  content={<FlowTooltip metric={metric} />}
                  wrapperStyle={{ outline: 'none' }}
                />
                {metric === 'tokens' ? (
                  <>
                    {TOKEN_PARTS.map((part, index) => (
                      <Bar
                        key={part.key}
                        dataKey={part.key}
                        name={part.label}
                        stackId="tokens"
                        fill={part.color}
                        maxBarSize={24}
                        radius={index === TOKEN_PARTS.length - 1 ? [4, 4, 0, 0] : undefined}
                        isAnimationActive={false}
                      />
                    ))}
                  </>
                ) : (
                  <Bar dataKey="cost" name="Estimated cost" fill="#ff7547" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  );
}
