import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Deterministic sample data shaped like Tokscale v4.27.2 JSON exports.
const OUT_DIR = path.resolve('src/data/demo');
const DAY_MS = 86_400_000;
const START = Date.UTC(2026, 8, 28); // Mon 28 Sep 2026
const DAYS = 84; // 12 full weeks, ending Sun 20 Dec 2026
const END = START + (DAYS - 1) * DAY_MS;

function mulberry32(seed) {
  return function next() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261221);
const round = (value, digits = 0) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};
const round100 = (value) => Math.round(value / 100) * 100;
const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10);
const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);
const uniq = (items) => [...new Set(items)].sort();

const MODELS = [
  {
    model: 'claude-sonnet-4-5',
    provider: 'anthropic',
    share: 0.35,
    mix: { input: 0.13, output: 0.055, cacheRead: 0.765, cacheWrite: 0.03, reasoning: 0.02 },
    rates: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75, reasoning: 3 },
    split: { claude: 0.8, opencode: 0.2 },
  },
  {
    model: 'claude-opus-4-1',
    provider: 'anthropic',
    share: 0.13,
    mix: { input: 0.17, output: 0.075, cacheRead: 0.69, cacheWrite: 0.04, reasoning: 0.025 },
    rates: { input: 15, output: 75, cacheRead: 1.5, cacheWrite: 18.75, reasoning: 15 },
    split: { claude: 1 },
  },
  {
    model: 'gpt-5.2-codex',
    provider: 'openai',
    share: 0.25,
    mix: { input: 0.2, output: 0.08, cacheRead: 0.65, cacheWrite: 0.02, reasoning: 0.05 },
    rates: { input: 1.75, output: 14, cacheRead: 0.175, cacheWrite: 1.75, reasoning: 7 },
    split: { codex: 0.88, opencode: 0.12 },
  },
  {
    model: 'gpt-5.1-codex-mini',
    provider: 'openai',
    share: 0.15,
    mix: { input: 0.28, output: 0.15, cacheRead: 0.49, cacheWrite: 0.015, reasoning: 0.065 },
    rates: { input: 0.25, output: 2, cacheRead: 0.025, cacheWrite: 0.25, reasoning: 1 },
    split: { codex: 1 },
  },
  {
    model: 'gemini-2.5-pro',
    provider: 'google',
    share: 0.12,
    mix: { input: 0.24, output: 0.095, cacheRead: 0.56, cacheWrite: 0.025, reasoning: 0.08 },
    rates: { input: 1.25, output: 10, cacheRead: 0.31, cacheWrite: 1.25, reasoning: 4 },
    split: { gemini: 1 },
  },
];

const BREAKDOWN_KEYS = ['input', 'output', 'cacheRead', 'cacheWrite', 'reasoning'];
const AGENTS = ['claude', 'codex', 'opencode', 'gemini'];

function splitTokens(tokens, mix, split) {
  const clients = Object.entries(split);
  const result = [];
  let messages = Math.max(1, Math.round(tokens.total / 15_500));
  let tokensLeft = tokens.total;

  clients.forEach(([client, share], index) => {
    const isLast = index === clients.length - 1;
    const part = {};
    BREAKDOWN_KEYS.forEach((key) => {
      part[key] = isLast ? tokens[key] - result.reduce((acc, row) => acc + row.tokens[key], 0) : Math.floor(tokens[key] * share);
    });
    const clientTokens = isLast
      ? tokensLeft
      : Math.round(part.input + part.output + part.cacheRead + part.cacheWrite + part.reasoning);
    part.input += clientTokens - (part.input + part.output + part.cacheRead + part.cacheWrite + part.reasoning);
    tokensLeft -= clientTokens;

    const clientMessages = isLast ? messages : Math.max(1, Math.round(messages * share));
    messages -= clientMessages;
    result.push({ client, tokens: part, messages: Math.max(0, clientMessages), tokensTotal: clientTokens });
  });
  return result;
}

function modelTokens(total, mix) {
  const tokens = {};
  let assigned = 0;
  BREAKDOWN_KEYS.slice(0, -1).forEach((key) => {
    tokens[key] = round100(total * mix[key]);
    assigned += tokens[key];
  });
  tokens.reasoning = Math.max(0, total - assigned);
  tokens.total = tokens.input + tokens.output + tokens.cacheRead + tokens.cacheWrite + tokens.reasoning;
  return tokens;
}

function costFor(tokens, rates) {
  return round(
    BREAKDOWN_KEYS.reduce((total, key) => total + (tokens[key] / 1_000_000) * rates[key], 0),
    6,
  );
}

// ---------- Graph export ----------
const maxModel = MODELS.reduce((best, item) => (item.share > best.share ? item : best), MODELS[0]);
const contributions = [];
const daySnapshots = [];

for (let dayIndex = 0; dayIndex < DAYS; dayIndex += 1) {
  const dayStart = START + dayIndex * DAY_MS;
  const weekday = new Date(dayStart).getUTCDay();
  const weekend = weekday === 0 || weekday === 6;
  const progress = dayIndex / (DAYS - 1);

  if (rand() < 0.035 && dayIndex !== DAYS - 1 && dayIndex !== DAYS - 2) {
    continue;
  }

  let base = weekend ? 1_200_000 : 4_050_000;
  base *= 0.8 + progress * 0.46;
  if (rand() < 0.09) base *= 1.45;
  const pulse = 0.86 + rand() * 0.3;

  const modelWeights = MODELS.map((item) => item.share * (0.72 + rand() * 0.62));
  const weightSum = sum(modelWeights, (value) => value);

  const clientMap = new Map();
  let modelTotal = 0;

  MODELS.forEach((model, modelIndex) => {
    const target = round100(base * pulse * (modelWeights[modelIndex] / weightSum));
    if (target < 1000) return;
    const tokens = modelTokens(target, model.mix);
    const splits = splitTokens(tokens, model.mix, model.split);
    modelTotal += tokens.total;

    splits.forEach(({ client, tokens: clientTokens, messages }) => {
      const cost = costFor(clientTokens, model.rates);
      const row = clientMap.get(`${client}::${model.model}`) ?? {
        client,
        modelId: model.model,
        providerId: model.provider,
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
        cost: 0,
        messages: 0,
      };
      BREAKDOWN_KEYS.forEach((key) => {
        row.tokens[key] += clientTokens[key];
      });
      row.cost = round(row.cost + cost, 6);
      row.messages += messages;
      clientMap.set(`${client}::${model.model}`, row);
    });
  });

  const clients = [...clientMap.values()].filter((row) => row.messages > 0 || row.cost > 0);
  if (clients.length === 0) continue;

  const totalTokens = sum(clients, (row) => row.tokens.input + row.tokens.output + row.tokens.cacheRead + row.tokens.cacheWrite + row.tokens.reasoning);
  const totalCost = round(sum(clients, (row) => row.cost), 6);
  const messages = sum(clients, (row) => row.messages);
  const breakdown = {
    input: sum(clients, (row) => row.tokens.input),
    output: sum(clients, (row) => row.tokens.output),
    cacheRead: sum(clients, (row) => row.tokens.cacheRead),
    cacheWrite: sum(clients, (row) => row.tokens.cacheWrite),
    reasoning: sum(clients, (row) => row.tokens.reasoning),
  };
  const activeMinutes = weekend ? 38 + rand() * 65 : 95 + rand() * 170;

  contributions.push({
    date: isoDate(dayStart),
    totals: { tokens: totalTokens, cost: totalCost, messages },
    intensity: 0,
    tokenBreakdown: breakdown,
    clients,
    activeTimeMs: Math.round(activeMinutes * 60_000),
  });
  daySnapshots.push({ dayIndex, dayStart, totalTokens, totalCost, messages, breakdown, clients, activeMinutes });
}

const maxTokens = Math.max(...contributions.map((day) => day.totals.tokens));
contributions.forEach((day) => {
  day.intensity = Math.max(1, Math.min(4, Math.ceil((day.totals.tokens / maxTokens) * 4)));
});

const rangeStart = contributions[0].date;
const rangeEnd = contributions[contributions.length - 1].date;
const totalTokens = sum(contributions, (day) => day.totals.tokens);
const totalCost = round(sum(contributions, (day) => day.totals.cost), 6);
const totalMessages = sum(contributions, (day) => day.totals.messages);
const graphClients = uniq(contributions.flatMap((day) => day.clients.map((row) => row.client)));
const graphModels = uniq(contributions.flatMap((day) => day.clients.map((row) => row.modelId)));

const graph = {
  meta: {
    generatedAt: '2026-12-21T08:42:00Z',
    version: '4.27.2',
    dateRange: { start: rangeStart, end: rangeEnd },
  },
  summary: {
    totalTokens,
    totalCost,
    totalDays: DAYS,
    activeDays: contributions.length,
    averagePerDay: round(totalCost / DAYS, 6),
    maxCostInSingleDay: Math.max(...contributions.map((day) => day.totals.cost)),
    clients: graphClients,
    models: graphModels,
  },
  years: [
    {
      year: rangeStart.slice(0, 4),
      totalTokens,
      totalCost,
      range: { start: rangeStart, end: rangeEnd },
    },
  ],
  contributions,
  timeMetrics: {
    totalActiveTimeMs: sum(contributions, (day) => day.activeTimeMs ?? 0),
    longestContinuousMs: 7_920_000,
    maxConcurrentSessions: 3,
    sessionCount: 14,
  },
};

// ---------- Models export (client,model grouping) ----------
const modelMap = new Map();
contributions.forEach((day) => {
  day.clients.forEach((row) => {
    const key = `${row.client}::${row.modelId}`;
    const entry = modelMap.get(key) ?? {
      client: row.client,
      model: row.modelId,
      provider: row.providerId,
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      reasoning: 0,
      messageCount: 0,
      cost: 0,
    };
    BREAKDOWN_KEYS.forEach((bucket) => {
      entry[bucket] += row.tokens[bucket];
    });
    entry.messageCount += row.messages;
    entry.cost = round(entry.cost + row.cost, 6);
    modelMap.set(key, entry);
  });
});

const modelEntries = [...modelMap.values()]
  .sort((a, b) => b.cost - a.cost)
  .map((entry) => ({
    ...entry,
    performance: {
      totalDurationMs: 0,
      avgDurationMs: 0,
      medianDurationMs: 0,
      p95DurationMs: 0,
      turnCount: 0,
      avgTurnsPerSession: 0,
      avgTokensPerTurn: 0,
      outputTokensPerSecond: 0,
    },
  }));

const models = {
  groupBy: 'client,model',
  entries: modelEntries,
  totalInput: sum(modelEntries, (entry) => entry.input),
  totalOutput: sum(modelEntries, (entry) => entry.output),
  totalCacheRead: sum(modelEntries, (entry) => entry.cacheRead),
  totalCacheWrite: sum(modelEntries, (entry) => entry.cacheWrite),
  totalMessages: sum(modelEntries, (entry) => entry.messageCount),
  totalCost: round(sum(modelEntries, (entry) => entry.cost), 6),
  processingTimeMs: 214,
  undatedTokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cacheWrite1h: 0, reasoning: 0 },
};

// ---------- Monthly export ----------
const monthMap = new Map();
contributions.forEach((day) => {
  const month = day.date.slice(0, 7);
  const entry = monthMap.get(month) ?? {
    month,
    models: new Set(),
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    reasoning: 0,
    messageCount: 0,
    cost: 0,
  };
  day.clients.forEach((row) => entry.models.add(row.modelId));
  BREAKDOWN_KEYS.forEach((bucket) => {
    entry[bucket] += day.tokenBreakdown[bucket];
  });
  entry.messageCount += day.totals.messages;
  entry.cost = round(entry.cost + day.totals.cost, 6);
  monthMap.set(month, entry);
});

const monthEntries = [...monthMap.values()]
  .sort((a, b) => a.month.localeCompare(b.month))
  .map((entry) => ({ ...entry, models: [...entry.models].sort() }));

const monthly = {
  entries: monthEntries,
  totalCost: round(sum(monthEntries, (entry) => entry.cost), 6),
  processingTimeMs: 198,
};

// ---------- Hourly export ----------
const HOUR_WEIGHTS = {
  8: 0.025, 9: 0.06, 10: 0.1, 11: 0.11, 12: 0.065, 13: 0.09, 14: 0.13,
  15: 0.135, 16: 0.12, 17: 0.08, 18: 0.035, 19: 0.02, 20: 0.015, 21: 0.01, 22: 0.005,
};
const hourWeightSum = sum(Object.values(HOUR_WEIGHTS), (value) => value);
const hourlyEntries = [];

daySnapshots.forEach((day) => {
  const activeModels = uniq(day.clients.map((row) => row.modelId));
  const activeClients = uniq(day.clients.map((row) => row.client));
  Object.entries(HOUR_WEIGHTS).forEach(([hour, rawWeight]) => {
    if (rand() < 0.06) return;
    const weight = rawWeight / hourWeightSum;
    const jitter = 0.78 + rand() * 0.44;
    const w = weight * jitter;
    const messages = Math.round(day.messages * w);
    if (messages === 0) return;
    hourlyEntries.push({
      hour: `${isoDate(day.dayStart)} ${String(hour).padStart(2, '0')}:00`,
      clients: activeClients,
      models: activeModels,
      input: Math.round(day.breakdown.input * w),
      output: Math.round(day.breakdown.output * w),
      cacheRead: Math.round(day.breakdown.cacheRead * w),
      cacheWrite: Math.round(day.breakdown.cacheWrite * w),
      messageCount: messages,
      turnCount: Math.max(1, Math.round(messages / 4)),
      cost: round(day.totalCost * w, 6),
    });
  });
});

const hourly = {
  entries: hourlyEntries,
  totalCost: round(sum(hourlyEntries, (entry) => entry.cost), 6),
  processingTimeMs: 176,
};

// ---------- Sessions export ----------
const sessionSeeds = [
  { day: 83, start: '10:15', minutes: 86, client: 'claude', model: 'claude-sonnet-4-5', workspace: 'acme/analytics-web', title: 'Polish usage import and validation states', cost: 11.26, mtokens: 8.6, messages: 52, turns: 14, subagents: 2 },
  { day: 83, start: '14:40', minutes: 34, client: 'codex', model: 'gpt-5.2-codex', workspace: 'acme/edge-proxy', title: 'Trace slow cache misses in staging', cost: 4.18, mtokens: 3.9, messages: 27, turns: 8, subagents: 1 },
  { day: 82, start: '09:05', minutes: 64, client: 'opencode', model: 'claude-sonnet-4-5', workspace: 'northstar/docs-kit', title: 'Rewrite API reference examples', cost: 6.42, mtokens: 6.1, messages: 38, turns: 11, subagents: 0 },
  { day: 81, start: '11:20', minutes: 112, client: 'claude', model: 'claude-opus-4-1', workspace: 'acme/analytics-web', title: 'Design weekly digest data model', cost: 29.85, mtokens: 10.7, messages: 61, turns: 17, subagents: 3 },
  { day: 80, start: '15:10', minutes: 48, client: 'gemini', model: 'gemini-2.5-pro', workspace: 'northstar/research', title: 'Compare vector index options', cost: 5.73, mtokens: 7.9, messages: 22, turns: 6, subagents: 0 },
  { day: 78, start: '08:50', minutes: 51, client: 'codex', model: 'gpt-5.1-codex-mini', workspace: 'acme/edge-proxy', title: 'Add retry tests for webhook queue', cost: 1.16, mtokens: 5.2, messages: 33, turns: 10, subagents: 1 },
  { day: 76, start: '13:30', minutes: 97, client: 'claude', model: 'claude-sonnet-4-5', workspace: 'northstar/docs-kit', title: 'Build searchable component gallery', cost: 13.84, mtokens: 12.1, messages: 58, turns: 15, subagents: 2 },
  { day: 72, start: '10:00', minutes: 128, client: 'claude', model: 'claude-opus-4-1', workspace: 'acme/analytics-web', title: 'Investigate token total mismatch', cost: 34.82, mtokens: 12.4, messages: 73, turns: 21, subagents: 4 },
  { day: 69, start: '16:05', minutes: 29, client: 'opencode', model: 'gpt-5.2-codex', workspace: 'northstar/internal-tools', title: 'Generate release note draft', cost: 2.38, mtokens: 2.4, messages: 18, turns: 5, subagents: 0 },
  { day: 66, start: '09:40', minutes: 71, client: 'codex', model: 'gpt-5.2-codex', workspace: 'acme/edge-proxy', title: 'Refactor request signing middleware', cost: 9.32, mtokens: 8.1, messages: 47, turns: 13, subagents: 2 },
  { day: 63, start: '12:15', minutes: 54, client: 'gemini', model: 'gemini-2.5-pro', workspace: 'northstar/research', title: 'Summarize pricing model changes', cost: 4.61, mtokens: 6.6, messages: 24, turns: 7, subagents: 0 },
  { day: 58, start: '14:00', minutes: 109, client: 'claude', model: 'claude-sonnet-4-5', workspace: 'northstar/docs-kit', title: 'Port documentation theme to new tokens', cost: 16.55, mtokens: 14.7, messages: 69, turns: 18, subagents: 3 },
  { day: 52, start: '10:30', minutes: 42, client: 'codex', model: 'gpt-5.1-codex-mini', workspace: 'acme/edge-proxy', title: 'Fix flaky queue consumer test', cost: 0.94, mtokens: 4.1, messages: 28, turns: 9, subagents: 0 },
  { day: 44, start: '11:10', minutes: 82, client: 'claude', model: 'claude-opus-4-1', workspace: 'acme/analytics-web', title: 'Plan CSV and image exports', cost: 21.24, mtokens: 8.8, messages: 54, turns: 16, subagents: 2 },
  { day: 31, start: '09:15', minutes: 67, client: 'opencode', model: 'claude-sonnet-4-5', workspace: 'northstar/internal-tools', title: 'Document local setup for new hires', cost: 7.52, mtokens: 7.2, messages: 41, turns: 12, subagents: 0 },
  { day: 17, start: '15:25', minutes: 36, client: 'gemini', model: 'gemini-2.5-pro', workspace: 'northstar/research', title: 'Draft benchmark methodology notes', cost: 3.27, mtokens: 4.7, messages: 19, turns: 6, subagents: 0 },
];

const sessionPalette = {
  'claude-sonnet-4-5': { input: 0.13, output: 0.055, cacheRead: 0.765, cacheWrite: 0.03, reasoning: 0.02 },
  'claude-opus-4-1': { input: 0.17, output: 0.075, cacheRead: 0.69, cacheWrite: 0.04, reasoning: 0.025 },
  'gpt-5.2-codex': { input: 0.2, output: 0.08, cacheRead: 0.65, cacheWrite: 0.02, reasoning: 0.05 },
  'gpt-5.1-codex-mini': { input: 0.28, output: 0.15, cacheRead: 0.49, cacheWrite: 0.015, reasoning: 0.065 },
  'gemini-2.5-pro': { input: 0.24, output: 0.095, cacheRead: 0.56, cacheWrite: 0.025, reasoning: 0.08 },
};

const sessions = sessionSeeds.map((seed, index) => {
  const [hour, minute] = seed.start.split(':').map(Number);
  const firstActiveMs = START + seed.day * DAY_MS + hour * 3_600_000 + minute * 60_000;
  const lastActiveMs = firstActiveMs + seed.minutes * 60_000;
  const tokensTotal = Math.round(seed.mtokens * 1_000_000);
  const mix = sessionPalette[seed.model];
  const input = round(tokensTotal * mix.input, 0);
  const output = round(tokensTotal * mix.output, 0);
  const cacheRead = round(tokensTotal * mix.cacheRead, 0);
  const cacheWrite = round(tokensTotal * mix.cacheWrite, 0);
  const reasoning = tokensTotal - input - output - cacheRead - cacheWrite;
  return {
    client: seed.client,
    sessionId: `ses_${(0x5a17c0 + index * 7919).toString(16)}-${(index + 41).toString(36)}8f-4c2${index % 10}`,
    title: seed.title,
    workspace: seed.workspace,
    workspacePath: `/Users/sam/Code/${seed.workspace}`,
    models: [seed.model],
    input,
    output,
    cacheRead,
    cacheWrite,
    reasoning,
    cost: seed.cost,
    messageCount: seed.messages,
    turnCount: seed.turns,
    subagentCount: seed.subagents,
    firstActiveMs,
    lastActiveMs,
  };
}).sort((a, b) => b.lastActiveMs - a.lastActiveMs);

const sessionsExport = {
  sessions,
  totalCost: round(sum(sessions, (session) => session.cost), 6),
  processingTimeMs: 143,
};

await mkdir(OUT_DIR, { recursive: true });
const outputs = { graph, models, monthly, hourly, sessions: sessionsExport };
for (const [name, value] of Object.entries(outputs)) {
  await writeFile(path.join(OUT_DIR, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
}

console.log(`Generated demo exports in ${path.relative(process.cwd(), OUT_DIR)}`);
console.log(`Graph: ${contributions.length} active days, ${(totalTokens / 1e6).toFixed(1)}M tokens, $${totalCost.toFixed(2)}`);
console.log(`Models: ${modelEntries.length} client/model rows; hourly: ${hourlyEntries.length} rows; sessions: ${sessions.length}`);
