import { useMemo, useRef, useState } from 'react';
import type { FocusEvent, MouseEvent } from 'react';
import type { DailyPoint } from '../types';
import { addDays, formatCost, formatDay, formatTokens, isoDay, parseDay } from '../lib/format';

interface HeatDay {
  date: string;
  tokens: number;
  cost: number;
  messages: number;
}

interface HeatWeek {
  days: (HeatDay | null)[];
  monthLabel?: string;
}

interface HoverState {
  x: number;
  y: number;
  day: HeatDay;
}

export function buildHeatmapWeeks(daily: DailyPoint[]): { weeks: HeatWeek[]; max: number } {
  if (daily.length === 0) return { weeks: [], max: 0 };
  const sorted = [...daily].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((day) => [day.date, day]));
  const first = parseDay(sorted[0].date);
  const last = parseDay(sorted[sorted.length - 1].date);
  const firstIso = isoDay(first);
  const lastIso = isoDay(last);
  const start = addDays(first, -((first.getUTCDay() + 6) % 7));
  const max = Math.max(0, ...sorted.map((day) => day.tokens));

  const weeks: HeatWeek[] = [];
  let cursor = start;
  while (cursor.getTime() <= last.getTime()) {
    const days: (HeatDay | null)[] = [];
    let firstOfMonth: { date: Date; iso: string } | null = null;
    for (let offset = 0; offset < 7; offset += 1) {
      const date = addDays(cursor, offset);
      const iso = isoDay(date);
      if (iso < firstIso || iso > lastIso) {
        days.push(null);
        continue;
      }
      const point = byDate.get(iso);
      days.push({
        date: iso,
        tokens: point?.tokens ?? 0,
        cost: point?.cost ?? 0,
        messages: point?.messages ?? 0,
      });
      if (date.getUTCDate() === 1) firstOfMonth = { date, iso };
    }

    let monthLabel: string | undefined;
    if (weeks.length === 0) {
      monthLabel = (firstOfMonth?.date ?? first).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' });
    } else if (firstOfMonth) {
      monthLabel = firstOfMonth.date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' });
    }
    weeks.push({ days, monthLabel });
    cursor = addDays(cursor, 7);
  }
  return { weeks, max };
}

function levelFor(day: HeatDay | null, max: number): number {
  if (!day || day.tokens <= 0) return 0;
  if (max <= 0) return 1;
  const ratio = day.tokens / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

const WEEKDAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

export function ActivityHeatmap({ daily }: { daily: DailyPoint[] }) {
  const { weeks, max } = useMemo(() => buildHeatmapWeeks(daily), [daily]);
  const shellRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<HoverState | null>(null);

  if (weeks.length === 0) return null;

  const showTooltip = (element: HTMLElement, day: HeatDay) => {
    const shell = shellRef.current;
    if (!shell) return;
    const shellRect = shell.getBoundingClientRect();
    const cellRect = element.getBoundingClientRect();
    const width = shellRect.width;
    const x = Math.min(Math.max(cellRect.left - shellRect.left + cellRect.width / 2, 96), Math.max(width - 96, 96));
    const y = cellRect.top - shellRect.top - 8;
    setHover({ x, y, day });
  };

  const onEnter = (event: MouseEvent<HTMLSpanElement>, day: HeatDay | null) => {
    if (day) showTooltip(event.currentTarget, day);
  };
  const onFocus = (event: FocusEvent<HTMLSpanElement>, day: HeatDay | null) => {
    if (day) showTooltip(event.currentTarget, day);
  };

  return (
    <div className="heatmap-shell" ref={shellRef}>
      <div className="heatmap-scroll">
        <div className="heatmap-inner">
          <div className="heatmap-weekdays" aria-hidden="true">
            {WEEKDAY_LABELS.map((label, index) => (
              <span key={index}>{label}</span>
            ))}
          </div>
          <div className="heatmap-weeks">
            {weeks.map((week, weekIndex) => (
              <div className="heatmap-week" key={weekIndex}>
                {week.monthLabel ? <span className="heatmap-month">{week.monthLabel}</span> : null}
                {week.days.map((day, dayIndex) => {
                  const level = levelFor(day, max);
                  if (!day) return <span className="heat-cell is-empty" key={dayIndex} aria-hidden="true" />;
                  return (
                    <span
                      key={day.date}
                      className={`heat-cell heat-${level}`}
                      role="img"
                      tabIndex={0}
                      aria-label={`${formatDay(day.date, 'long')}: ${formatTokens(day.tokens)} tokens, ${formatCost(day.cost)}`}
                      onMouseEnter={(event) => onEnter(event, day)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={(event) => onFocus(event, day)}
                      onBlur={() => setHover(null)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="heatmap-legend" aria-hidden="true">
        <span>Less</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <i key={level} className={`heat-cell heat-${level}`} />
        ))}
        <span>More</span>
      </div>
      {hover ? (
        <div className="heat-tooltip" style={{ left: hover.x, top: hover.y }} aria-hidden="true">
          <span>{formatDay(hover.day.date, 'long')}</span>
          <strong>{formatTokens(hover.day.tokens)} tokens</strong>
          <small>
            {formatCost(hover.day.cost)} estimated · {hover.day.messages.toLocaleString('en-US')} messages
          </small>
        </div>
      ) : null}
    </div>
  );
}
