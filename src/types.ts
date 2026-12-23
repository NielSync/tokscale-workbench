export type SourceKind = 'graph' | 'models' | 'monthly' | 'hourly' | 'sessions';
export type ViewId = 'overview' | 'models' | 'activity' | 'sessions';
export type WorkbenchMode = 'checking' | 'live' | 'browser';
export type DataOrigin = 'demo' | 'import' | 'pc';

export interface TokenBreakdown {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
}

export interface ClientDayRow {
  client: string;
  model: string;
  provider: string;
  tokens: TokenBreakdown;
  cost: number;
  messages: number;
}

export interface DailyPoint {
  date: string;
  tokens: number;
  cost: number;
  messages: number;
  intensity: number;
  breakdown: TokenBreakdown;
  clients: ClientDayRow[];
  activeTimeMs?: number;
}

export interface GraphSummary {
  totalTokens: number;
  totalCost: number;
  totalDays: number;
  activeDays: number;
  averagePerDay: number;
  maxCostInSingleDay: number;
  clients: string[];
  models: string[];
}

export interface GraphData {
  meta: {
    generatedAt?: string;
    version?: string;
    dateRange: { start?: string; end?: string };
  };
  summary: GraphSummary;
  contributions: DailyPoint[];
}

export interface ClientModelUsage {
  client: string;
  tokens: TokenBreakdown;
  totalTokens: number;
  cost: number;
  messages: number;
}

export interface ModelRow {
  key: string;
  model: string;
  provider: string;
  clients: string[];
  clientRows: ClientModelUsage[];
  tokens: TokenBreakdown;
  totalTokens: number;
  cost: number;
  messages: number;
}

export interface ModelTotals {
  totalTokens: number;
  totalCost: number;
  totalMessages: number;
  breakdown: TokenBreakdown;
}

export interface MonthlyRow {
  month: string;
  models: string[];
  tokens: TokenBreakdown;
  totalTokens: number;
  messages: number;
  cost: number;
}

export interface HourlyRow {
  hour: string;
  clients: string[];
  models: string[];
  tokens: TokenBreakdown;
  totalTokens: number;
  messages: number;
  turns: number;
  cost: number;
}

export interface SessionRow {
  client: string;
  sessionId: string;
  title?: string;
  workspace?: string;
  workspacePath?: string;
  models: string[];
  tokens: TokenBreakdown;
  totalTokens: number;
  cost: number;
  messages: number;
  turns: number;
  subagentCount: number;
  firstActiveMs: number;
  lastActiveMs: number;
}

export interface ClientSummary {
  client: string;
  tokens: number;
  cost: number;
  messages: number;
}

export interface SourceInfo {
  kind: SourceKind;
  name: string;
  size?: number;
}

export interface WorkbenchData {
  graph?: GraphData;
  models?: ModelRow[];
  modelTotals?: ModelTotals;
  monthly?: MonthlyRow[];
  monthlyCost?: number;
  hourly?: HourlyRow[];
  hourlyCost?: number;
  sessions?: SessionRow[];
  sessionsCost?: number;
  sources: SourceInfo[];
  isDemo: boolean;
}

export type ModelOrigin = 'models' | 'graph' | null;
export type MonthlyOrigin = 'monthly' | 'graph' | null;

export interface DerivedData {
  isEmpty: boolean;
  isDemo: boolean;
  sources: SourceInfo[];
  dateStart?: string;
  dateEnd?: string;
  generatedAt?: string;
  version?: string;
  totalTokens: number;
  totalCost: number;
  totalMessages: number;
  activeDays: number;
  totalDays: number;
  averageCostPerDay: number;
  activityKnown: boolean;
  breakdown: TokenBreakdown;
  models: ModelRow[];
  modelOrigin: ModelOrigin;
  modelExportTotal?: number;
  clients: ClientSummary[];
  daily: DailyPoint[];
  sessions: SessionRow[];
  monthly: MonthlyRow[];
  monthlyOrigin: MonthlyOrigin;
  hourly: HourlyRow[];
  hasGraph: boolean;
  hasModels: boolean;
  hasMonthly: boolean;
  hasHourly: boolean;
  hasSessions: boolean;
}

export const EMPTY_BREAKDOWN: TokenBreakdown = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  reasoning: 0,
};

export type ParsedImport =
  | { kind: 'graph'; data: GraphData }
  | { kind: 'models'; models: ModelRow[]; totals: ModelTotals }
  | { kind: 'monthly'; rows: MonthlyRow[]; totalCost: number }
  | { kind: 'hourly'; rows: HourlyRow[]; totalCost: number }
  | { kind: 'sessions'; rows: SessionRow[]; totalCost: number };

export interface LocalReportFile {
  kind: SourceKind;
  name: string;
  size?: number;
  mtimeMs?: number;
  raw: unknown;
}

export interface LocalApiResponse {
  live: true;
  scannedAt?: string | null;
  cliVersion?: string;
  dataDir?: string;
  files: LocalReportFile[];
  warnings: string[];
  emptyKinds?: SourceKind[];
}

export interface LocalMeta {
  scannedAt?: string;
  cliVersion?: string;
  dataDir?: string;
  warnings: string[];
}
