import type { TokenBreakdown } from '../types';

export function sumBreakdown(parts: TokenBreakdown[]): TokenBreakdown {
  return parts.reduce<TokenBreakdown>(
    (total, part) => ({
      input: total.input + part.input,
      output: total.output + part.output,
      cacheRead: total.cacheRead + part.cacheRead,
      cacheWrite: total.cacheWrite + part.cacheWrite,
      reasoning: total.reasoning + part.reasoning,
    }),
    { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
  );
}

export function totalOf(tokens: TokenBreakdown): number {
  return tokens.input + tokens.output + tokens.cacheRead + tokens.cacheWrite + tokens.reasoning;
}

export function formatCompact(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '0';
  const absolute = Math.abs(value);
  if (absolute >= 1e12) return `${(value / 1e12).toFixed(Math.max(1, digits - 1))}T`;
  if (absolute >= 1e9) return `${(value / 1e9).toFixed(digits)}B`;
  if (absolute >= 1e6) return `${(value / 1e6).toFixed(digits)}M`;
  if (absolute >= 1e3) return `${(value / 1e3).toFixed(digits)}K`;
  return Math.round(value).toLocaleString('en-US');
}

export function formatTokens(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) >= 1e6) return formatCompact(value, 1);
  return Math.round(value).toLocaleString('en-US');
}

export function formatCost(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '$0.00';
  if (!compact && value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  if (value > 0 && value < 0.1 && compact) return `$${value.toFixed(3)}`;
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPercent(part: number, total: number, digits = 0): string {
  if (!total) return '0%';
  const value = (part / total) * 100;
  return `${value.toFixed(digits)}%`;
}

export function formatRate(cost: number, tokens: number): string {
  if (!tokens) return '—';
  return formatCost((cost / tokens) * 1_000_000, false);
}

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

/** Parse an ISO date (`YYYY-MM-DD`) as UTC midnight. */
export function parseDay(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1));
}

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function formatDay(value?: string, style: 'short' | 'long' | 'monthDay' = 'short'): string {
  if (!value) return '—';
  const date = parseDay(value);
  if (Number.isNaN(date.getTime())) return value;
  if (style === 'long') {
    return date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (style === 'monthDay') {
    return date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  }
  return date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
}

export function formatDateRange(start?: string, end?: string): string {
  if (!start && !end) return 'No date range';
  if (!start) return `Through ${formatDay(end, 'long')}`;
  if (!end) return `From ${formatDay(start, 'long')}`;
  const startDate = parseDay(start);
  const endDate = parseDay(end);
  const sameYear = startDate.getUTCFullYear() === endDate.getUTCFullYear();
  const left = startDate.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  });
  const right = endDate.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${left} – ${right}`;
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatMonth(month?: string): string {
  if (!month || !/^\d{4}-\d{2}/.test(month)) return month || '—';
  const date = parseDay(`${month.slice(0, 7)}-01`);
  return date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' });
}

export function formatTimestamp(ms: number, withYear = false): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  return new Date(ms).toLocaleString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    year: withYear ? 'numeric' : undefined,
  });
}

export function formatSessionDay(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  return new Date(ms).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  });
}

export function formatClock(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  return new Date(ms).toLocaleTimeString('en-US', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function hourOf(value: string): number {
  const match = value.match(/(\d{2}):00/);
  if (match) return Number(match[1]);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getUTCHours();
}

export function formatHourLabel(hour: number): string {
  if (hour === 0) return '12a';
  if (hour === 12) return '12p';
  return hour < 12 ? `${hour}a` : `${hour - 12}p`;
}

export function titleCase(value: string): string {
  if (!value) return '';
  const known: Record<string, string> = {
    opencode: 'OpenCode',
    codex: 'Codex',
    claude: 'Claude Code',
    gemini: 'Gemini CLI',
    cursor: 'Cursor',
    copilot: 'Copilot',
    'claude-code': 'Claude Code',
    antigravity: 'Antigravity',
    openai: 'OpenAI',
    xai: 'xAI',
    deepseek: 'DeepSeek',
    moonshot: 'Moonshot',
    mistral: 'Mistral AI',
  };
  if (known[value.toLowerCase()]) return known[value.toLowerCase()];
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function shortModelName(model: string): string {
  return model.replace(/^accounts\/[^/]+\/(?:models|routers)\//, '').replace(/^models\//, '');
}
