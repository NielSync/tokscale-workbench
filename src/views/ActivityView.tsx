import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, CalendarDays, Clock, Info } from 'lucide-react';
import type { DailyPoint, DerivedData, HourlyRow, WorkbenchMode } from '../types';
import {
  addDays,
  formatCompact,
  formatCost,
  formatDay,
  formatHourLabel,
  formatMonth,
  formatNumber,
  formatTokens,
  hourOf,
  isoDay,
  parseDay,
} from '../lib/format';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { Card, CardHeader, EmptyState } from '../components/ui';

interface WeekdayStat {
  label: string;
  average: number;
  total: number;
  days: number;
}

interface HourStat {
  hour: number;
  label: string;
  tokens: number;
  cost: number;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function buildWeekdayStats(daily: DailyPoint[]): WeekdayStat[] {
  const totals = WEEKDAYS.map(() => ({ total: 0, days: 0 }));
  daily.forEach((day) => {
    if (day.tokens <= 0) return;
    const index = (parseDay(day.date).getUTCDay() + 6) % 7;
    totals[index].total += day.tokens;
    totals[index].days += 1;
  });
  return WEEKDAYS.map((label, index) => ({
    label,
    total: totals[index].total,
    days: totals[index].days,
    average: totals[index].days ? totals[index].total / totals[index].days : 0,
  }));
}

function buildHourStats(hourly: HourlyRow[]): HourStat[] {
  const totals = Array.from({ length: 24 }, (_, hour) => ({ hour, tokens: 0, cost: 0 }));
  hourly.forEach((row) => {
    const hour = Math.max(0, Math.min(23, hourOf(row.hour)));
    totals[hour].tokens += row.totalTokens;
    totals[hour].cost += row.cost;
  });
  return totals.map((item) => ({ ...item, label: formatHourLabel(item.hour) }));
}

function hourRange(hour: number): string {
  const start = formatHourLabel(hour);
  const end = formatHourLabel((hour + 1) % 24);
  return `${start} – ${end}`;
}

function HourTooltip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload as HourStat;
  return (
    <div className="chart-tooltip chart-tooltip-compact">
      <div className="chart-tooltip-head">
        <span>{hourRange(point.hour)}</span>
      </div>
      <div className="chart-tooltip-row chart-tooltip-total">
        <span>Tokens</span>
        <strong>{formatTokens(point.tokens)}</strong>
      </div>
      <div className="chart-tooltip-row">
        <span>Estimated cost</span>
        <strong>{formatCost(point.cost)}</strong>
      </div>
    </div>
  );
}

interface HeatSummary {
  latestStreak: number;
  longestStreak: number;
  bestDay: DailyPoint;
  lastDate: string;
}

function buildHeatSummary(daily: DailyPoint[]): HeatSummary | null {
  if (daily.length === 0) return null;
  const sorted = [...daily].sort((a, b) => a.date.localeCompare(b.date));
  const active = new Set(sorted.filter((day) => day.tokens > 0 || day.cost > 0 || day.messages > 0).map((day) => day.date));
  const first = parseDay(sorted[0].date);
  const last = parseDay(sorted[sorted.length - 1].date);
  let longestStreak = 0;
  let run = 0;
  for (let cursor = first; cursor.getTime() <= last.getTime(); cursor = addDays(cursor, 1)) {
    if (active.has(isoDay(cursor))) {
      run += 1;
      longestStreak = Math.max(longestStreak, run);
    } else {
      run = 0;
    }
  }
  let latestStreak = 0;
  for (let cursor = last; cursor.getTime() >= first.getTime(); cursor = addDays(cursor, -1)) {
    if (!active.has(isoDay(cursor))) break;
    latestStreak += 1;
  }
  const bestDay = sorted.reduce((best, day) => (day.tokens > best.tokens ? day : best), sorted[0]);
  return { latestStreak, longestStreak, bestDay, lastDate: sorted[sorted.length - 1].date };
}

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="delta is-flat">—</span>;
  const rounded = Math.round(value * 10) / 10;
  if (Math.abs(rounded) < 0.05) return <span className="delta is-flat">0%</span>;
  return (
    <span className={`delta ${rounded > 0 ? 'is-up' : 'is-down'}`}>
      {rounded > 0 ? '+' : ''}
      {rounded.toFixed(1)}%
    </span>
  );
}

interface ActivityViewProps {
  derived: DerivedData;
  onImport: () => void;
  mode: WorkbenchMode;
  scanning: boolean;
  onRescan: () => void;
}

export function ActivityView({ derived, onImport, mode, scanning, onRescan }: ActivityViewProps) {
  const isLive = mode === 'live';
  const emptyAction = isLive
    ? { actionLabel: scanning ? 'Scanning…' : 'Rescan this PC', onAction: onRescan }
    : { actionLabel: 'Import data', onAction: onImport };
  const weekdayStats = useMemo(() => buildWeekdayStats(derived.daily), [derived.daily]);
  const heatSummary = useMemo(() => buildHeatSummary(derived.daily), [derived.daily]);
  const hourStats = useMemo(() => buildHourStats(derived.hourly), [derived.hourly]);
  const weekdayMax = Math.max(1, ...weekdayStats.map((item) => item.average));
  const hourMax = Math.max(1, ...hourStats.map((item) => item.tokens));
  const peakHour = hourStats.reduce((best, item) => (item.tokens > best.tokens ? item : best), hourStats[0]);
  const hasAnyActivity = derived.daily.length > 0 || derived.monthly.length > 0 || derived.hourly.length > 0;

  const header = (
    <header className="page-heading compact-heading">
      <div className="heading-copy">
        <p className="eyebrow">RHYTHM &amp; CONSISTENCY</p>
        <h1>
          Your usage, <em>day by day.</em>
        </h1>
        <p className="lede">Find your busiest days, the hours you build most, and how each month compares.</p>
      </div>
      {derived.hasGraph ? (
        <div className="heading-meta">
          <div className="heading-stats">
            <span>
              <strong>{derived.activeDays}</strong> active days
            </span>
            <span>
              <strong>{formatTokens(derived.totalTokens)}</strong> tokens
            </span>
          </div>
        </div>
      ) : null}
    </header>
  );

  if (!hasAnyActivity) {
    return (
      <div className="view-stack">
        {header}
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="No activity data yet"
            text={
              isLive
                ? 'Rescan this PC after using an AI coding agent to see your usage rhythm. You can also import an export.'
                : 'Import a graph, monthly or hourly export to see your usage rhythm.'
            }
            command={isLive ? undefined : 'tokscale graph --output graph.json'}
            actionLabel={emptyAction.actionLabel}
            onAction={emptyAction.onAction}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="view-stack">
      {header}

      <Card className="heatmap-card">
        <CardHeader
          eyebrow="CONTRIBUTION CALENDAR"
          title="Daily activity"
          subtitle="Each square is one day. Darker green means more tokens on that day."
        />
        {derived.daily.length > 0 && heatSummary ? (
          <div className="heatmap-layout">
            <div className="heatmap-main">
              <ActivityHeatmap daily={derived.daily} />
            </div>
            <aside className="heatmap-side" aria-label="Activity highlights">
              <div className="heat-stat">
                <span>Latest streak</span>
                <strong>
                  {heatSummary.latestStreak}
                  <small>{heatSummary.latestStreak === 1 ? 'day' : 'days'}</small>
                </strong>
                <p>Ending {formatDay(heatSummary.lastDate, 'monthDay')}</p>
              </div>
              <div className="heat-stat">
                <span>Longest streak</span>
                <strong>
                  {heatSummary.longestStreak}
                  <small>{heatSummary.longestStreak === 1 ? 'day' : 'days'}</small>
                </strong>
                <p>Consecutive active days</p>
              </div>
              <div className="heat-stat">
                <span>Best day</span>
                <strong>{formatTokens(heatSummary.bestDay.tokens)}</strong>
                <p>
                  {formatDay(heatSummary.bestDay.date, 'long')} · {formatCost(heatSummary.bestDay.cost)}
                </p>
              </div>
            </aside>
          </div>
        ) : (
          <EmptyState
            icon={CalendarDays}
            title="Calendar needs a graph export"
            text="Daily squares come from the contribution data in tokscale graph."
            command="tokscale graph --output graph.json"
          />
        )}
      </Card>

      <div className="activity-split-grid">
        <Card>
          <CardHeader
            eyebrow="WEEKLY PATTERN"
            title="Which days are heaviest?"
            subtitle="Average tokens on active days, grouped by weekday."
          />
          {weekdayStats.every((item) => item.total === 0) ? (
            <EmptyState icon={Activity} title="No weekday pattern yet" text="A graph export supplies the daily totals needed here." />
          ) : (
            <div className="weekday-chart">
              {weekdayStats.map((item, index) => (
                <div className="weekday-row" key={item.label}>
                  <span className="weekday-label">
                    {item.label.slice(0, 3)}
                    {index >= 5 ? <em>weekend</em> : null}
                  </span>
                  <span className="weekday-track" aria-hidden="true">
                    <span
                      className={`weekday-fill ${index >= 5 ? 'is-weekend' : ''}`.trim()}
                      style={{ width: `${item.average > 0 ? Math.max(3, (item.average / weekdayMax) * 100) : 0}%` }}
                    />
                  </span>
                  <span className="weekday-value" title={`${formatNumber(item.total)} tokens across ${item.days} active ${item.days === 1 ? 'day' : 'days'}`}>
                    {item.average > 0 ? formatTokens(item.average) : '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            eyebrow="TIME OF DAY"
            title="When you build"
            subtitle={
              derived.hourly.length
                ? `Tokens by hour, from your hourly export. Peak: ${formatHourLabel(peakHour.hour)}.`
                : 'Tokens by hour, from your hourly export.'
            }
          />
          {derived.hourly.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No hourly data yet"
              text="Import an hourly export to see which hours carry the most tokens."
              command="tokscale hourly --json > hourly.json"
            />
          ) : (
            <div className="hour-chart" role="img" aria-label="Tokens used by hour of day">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourStats} margin={{ top: 8, right: 2, left: -12, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#ddd8ca" strokeDasharray="3 5" />
                  <XAxis
                    dataKey="label"
                    interval={2}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={9}
                    tick={{ fontSize: 10.5, fill: '#767c72', fontFamily: 'DM Sans Variable, sans-serif' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tickCount={4}
                    tickFormatter={(value: number) => formatCompact(value, 0)}
                    tick={{ fontSize: 10.5, fill: '#767c72', fontFamily: 'DM Sans Variable, sans-serif' }}
                  />
                  <Tooltip cursor={{ fill: 'rgba(23, 32, 25, 0.055)' }} content={<HourTooltip />} wrapperStyle={{ outline: 'none' }} />
                  <Bar dataKey="tokens" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false}>
                    {hourStats.map((item) => (
                      <Cell key={item.hour} fill={item.hour === peakHour.hour ? '#ff7547' : '#4263eb'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <Card className="table-card">
        <CardHeader
          eyebrow="MONTH BY MONTH"
          title="Monthly totals"
          subtitle={
            derived.monthlyOrigin === 'monthly'
              ? 'From your monthly export.'
              : 'Rolled up from the daily contributions in your graph export.'
          }
        />
        {derived.monthly.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No monthly totals yet"
            text="Import a monthly or graph export to compare months."
            command="tokscale monthly --json > monthly.json"
          />
        ) : (
          <div className="table-scroll">
            <table className="data-table monthly-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="col-monthly-models">Models used</th>
                  <th className="num">Tokens</th>
                  <th className="num col-monthly-messages">Messages</th>
                  <th className="num">Cost</th>
                  <th className="num">Month over month</th>
                </tr>
              </thead>
              <tbody>
                {derived.monthly.map((row, index) => {
                  const previous = index > 0 ? derived.monthly[index - 1] : null;
                  const change = previous && previous.cost > 0 ? ((row.cost - previous.cost) / previous.cost) * 100 : null;
                  return (
                    <tr key={row.month}>
                      <td>
                        <strong>{formatMonth(row.month)}</strong>
                      </td>
                      <td className="col-monthly-models">
                        <div className="badge-wrap model-chip-wrap">
                          {row.models.slice(0, 3).map((model) => (
                            <span className="model-chip" key={model} title={model}>
                              {model}
                            </span>
                          ))}
                          {row.models.length > 3 ? <span className="model-chip is-more">+{row.models.length - 3}</span> : null}
                        </div>
                      </td>
                      <td className="num strong">{formatTokens(row.totalTokens)}</td>
                      <td className="num col-monthly-messages">{formatNumber(row.messages)}</td>
                      <td className="num strong">{formatCost(row.cost)}</td>
                      <td className="num">
                        <Delta value={change} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="table-note">
          <Info size={14} aria-hidden="true" />
          Month-over-month compares estimated cost with the previous row. The first month has no baseline.
        </p>
      </Card>
    </div>
  );
}
