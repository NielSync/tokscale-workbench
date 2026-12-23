import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  ChevronRight,
  Coins,
  Trophy,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DataOrigin, DerivedData, SessionRow, ViewId, WorkbenchMode } from '../types';
import {
  formatCost,
  formatDateTime,
  formatDay,
  formatPercent,
  formatSessionDay,
  formatTokens,
  shortModelName,
  titleCase,
} from '../lib/format';
import { clientColor, softColor } from '../lib/palette';
import { ClientBadge, EmptyState, Card, CardHeader } from '../components/ui';
import { TokenFlowChart } from '../components/charts/TokenFlowChart';
import { TokenMixCard } from '../components/charts/TokenMixCard';

interface OverviewViewProps {
  derived: DerivedData;
  onNavigate: (view: ViewId) => void;
  onSelectSession: (session: SessionRow) => void;
  onImport: () => void;
  mode: WorkbenchMode;
  dataOrigin: DataOrigin;
  scanning: boolean;
  lastScannedAt?: string;
  cliVersion?: string;
  onRescan: () => void;
}

function KpiCard({
  label,
  value,
  foot,
  icon: Icon,
  tone = '',
  valueClassName = '',
}: {
  label: string;
  value: string;
  foot: string;
  icon: LucideIcon;
  tone?: string;
  valueClassName?: string;
}) {
  return (
    <article className={`kpi-card ${tone}`.trim()}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        <span className="kpi-icon" aria-hidden="true">
          <Icon size={18} strokeWidth={1.8} />
        </span>
      </div>
      <div className={`kpi-value ${valueClassName}`.trim()} title={value}>
        {value}
      </div>
      <p className="kpi-foot">{foot}</p>
    </article>
  );
}

export function OverviewView({
  derived,
  onNavigate,
  onSelectSession,
  onImport,
  mode,
  dataOrigin,
  scanning,
  lastScannedAt,
  cliVersion,
  onRescan,
}: OverviewViewProps) {
  if (derived.isEmpty) {
    return (
      <div className="page-heading">
        <div>
          <p className="eyebrow">EMPTY WORKSPACE</p>
          <h1>
            Bring your own <em>usage.</em>
          </h1>
          <p className="lede">Import a Tokscale JSON export to turn your local token data into this dashboard.</p>
          <button type="button" className="btn btn-dark" onClick={onImport}>
            Import data
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  const isLive = mode === 'live';
  const version = derived.version ?? cliVersion;
  const sourceKicker = dataOrigin === 'pc' ? 'THIS PC' : dataOrigin === 'demo' ? 'SAMPLE DATA' : 'LOCAL REPORTS';
  const pillLabel =
    dataOrigin === 'pc' ? 'Live from this PC' : dataOrigin === 'demo' ? 'Sample dataset' : 'Manual import';
  const ledeText =
    dataOrigin === 'pc'
      ? 'A clear view of AI coding usage across agents and models, collected by Tokscale on this PC.'
      : 'A clear view of AI coding usage across agents and models, read from your Tokscale exports.';
  const metaNote =
    dataOrigin === 'pc'
      ? lastScannedAt
        ? `Updated ${formatDateTime(lastScannedAt)}${version ? ` · Tokscale v${version}` : ''}`
        : derived.generatedAt
          ? `Scanned ${formatDay(derived.generatedAt.slice(0, 10), 'long')}${version ? ` · Tokscale v${version}` : ''}`
          : null
      : derived.generatedAt
        ? `Generated ${formatDay(derived.generatedAt.slice(0, 10), 'long')}${version ? ` · Tokscale v${version}` : ''}`
        : null;
  const emptyAction = isLive
    ? { actionLabel: scanning ? 'Scanning…' : 'Rescan this PC', onAction: onRescan }
    : { actionLabel: 'Import data', onAction: onImport };

  const topModel = derived.models[0];
  const modelSpend = derived.models.reduce((sum, row) => sum + row.cost, 0) || derived.totalCost;
  const maxModelCost = Math.max(1, ...derived.models.map((row) => row.cost));
  const clientSpend = derived.clients.reduce((sum, row) => sum + row.cost, 0) || derived.totalCost;
  const clientMax = Math.max(1, ...derived.clients.map((row) => row.cost));
  const recentSessions = derived.sessions.slice(0, 4);
  const hasActivity = derived.activityKnown;

  return (
    <div className="view-stack">
      <header className="page-heading overview-heading">
        <div className="heading-copy">
          <p className="eyebrow">
            USAGE OVERVIEW <span className="eyebrow-sep">/</span> {sourceKicker}
          </p>
          <h1>
            Where your <em>tokens</em> went.
          </h1>
          <p className="lede">{ledeText}</p>
        </div>
        <div className="heading-meta">
          <span className="meta-pill">
            <span className="meta-pulse" aria-hidden="true" />
            {pillLabel}
          </span>
          {metaNote ? <span className="meta-note">{metaNote}</span> : null}
        </div>
      </header>

      <section className="kpi-grid" aria-label="Headline metrics">
        <KpiCard
          label="Total tokens"
          value={formatTokens(derived.totalTokens)}
          foot={`${formatTokens(derived.breakdown.input)} input · ${formatTokens(derived.breakdown.output)} output`}
          icon={Coins}
        />
        <KpiCard
          label="Estimated cost"
          value={formatCost(derived.totalCost)}
          foot={hasActivity && derived.totalDays > 0 ? `${formatCost(derived.averageCostPerDay)} per day across the period` : 'Reported by Tokscale pricing'}
          icon={Wallet}
          tone="kpi-dark"
        />
        <KpiCard
          label="Active days"
          value={hasActivity ? derived.activeDays.toLocaleString('en-US') : '—'}
          foot={
            hasActivity && derived.totalDays > 0
              ? `of ${derived.totalDays.toLocaleString('en-US')} days in range`
              : hasActivity
                ? 'Days with recorded usage'
                : 'Needs a graph or sessions export'
          }
          icon={CalendarCheck}
        />
        <KpiCard
          label="Top model"
          value={topModel ? shortModelName(topModel.model) : '—'}
          foot={
            topModel
              ? `${formatPercent(topModel.cost, modelSpend)} of spend · ${titleCase(topModel.provider)}`
              : 'Needs a models or graph export'
          }
          icon={Trophy}
          valueClassName="kpi-value-small"
        />
      </section>

      <section className="overview-main-grid" aria-label="Usage trends">
        <TokenFlowChart daily={derived.daily} />
        <TokenMixCard breakdown={derived.breakdown} totalTokens={derived.totalTokens} totalCost={derived.totalCost} />
      </section>

      <section className="overview-split-grid" aria-label="Models and agents">
        <Card className="rank-card">
          <CardHeader
            eyebrow="RANKED BY COST"
            title="Top models"
            subtitle="The models that account for most of your estimated spend."
            action={
              derived.models.length > 0 ? (
                <button type="button" className="text-link" onClick={() => onNavigate('models')}>
                  All models
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : undefined
            }
          />
          {derived.models.length === 0 ? (
            <EmptyState
              title="No model breakdown yet"
              text={
                isLive
                  ? 'Rescan this PC after using an AI coding agent to rank models by cost.'
                  : 'Import a models or graph export to rank models by cost.'
              }
              command={isLive ? undefined : 'tokscale models --json > models.json'}
              actionLabel={emptyAction.actionLabel}
              onAction={emptyAction.onAction}
            />
          ) : (
            <ol className="rank-list">
              {derived.models.slice(0, 5).map((model, index) => (
                <li key={model.key}>
                  <button type="button" className="rank-row" onClick={() => onNavigate('models')}>
                    <span className="rank-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="rank-main">
                      <span className="rank-name-row">
                        <strong title={model.model}>{shortModelName(model.model)}</strong>
                        <span>{titleCase(model.provider)}</span>
                      </span>
                      <span className="rank-track" aria-hidden="true">
                        <span
                          className="rank-fill"
                          style={{ width: `${Math.max(3, (model.cost / maxModelCost) * 100)}%`, backgroundColor: index === 0 ? '#ff7547' : '#172019' }}
                        />
                      </span>
                      <span className="rank-agents">
                        {model.clients.slice(0, 2).map((client) => titleCase(client)).join(' · ')}
                        {model.clients.length > 2 ? ` +${model.clients.length - 2}` : ''}
                      </span>
                    </span>
                    <span className="rank-numbers">
                      <strong>{formatCost(model.cost)}</strong>
                      <small>{formatPercent(model.cost, modelSpend)} of spend</small>
                    </span>
                    <ChevronRight size={16} className="rank-arrow" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card className="agent-card">
          <CardHeader
            eyebrow="BY CODING AGENT"
            title="Where you work"
            subtitle="Estimated spend split across the agents Tokscale found."
          />
          {derived.clients.length === 0 ? (
            <EmptyState
              title="No agent split yet"
              text={
                isLive
                  ? 'Rescan this PC after using an AI coding agent to see which agents you use.'
                  : 'Import a graph, models or sessions export to see which agents you use.'
              }
              actionLabel={emptyAction.actionLabel}
              onAction={emptyAction.onAction}
            />
          ) : (
            <div className="agent-split">
              <div className="agent-stack" role="img" aria-label="Share of estimated cost by coding agent">
                {derived.clients.map((client) => (
                  <span
                    key={client.client}
                    style={{
                      width: `${Math.max(2, (client.cost / clientSpend) * 100)}%`,
                      backgroundColor: clientColor(client.client),
                    }}
                    title={`${titleCase(client.client)}: ${formatPercent(client.cost, clientSpend)}`}
                  />
                ))}
              </div>
              <ul className="agent-list">
                {derived.clients.slice(0, 5).map((client) => (
                  <li key={client.client}>
                    <div className="agent-row-head">
                      <ClientBadge client={client.client} />
                      <span className="agent-cost">
                        {formatCost(client.cost)}
                        <small>{formatPercent(client.cost, clientSpend)}</small>
                      </span>
                    </div>
                    <div className="agent-row-meta">
                      <span className="agent-track" aria-hidden="true">
                        <span
                          style={{
                            width: `${Math.max(3, (client.cost / clientMax) * 100)}%`,
                            backgroundColor: softColor(clientColor(client.client), 'cc'),
                          }}
                        />
                      </span>
                      <span>{formatTokens(client.tokens)} tokens</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </section>

      <Card className="recent-card">
        <CardHeader
          eyebrow="LATEST ACTIVITY"
          title="Recent sessions"
          subtitle="The newest sessions from your sessions export."
          action={
            derived.sessions.length > 0 ? (
              <button type="button" className="text-link" onClick={() => onNavigate('sessions')}>
                View all
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : undefined
          }
        />
        {recentSessions.length === 0 ? (
          <EmptyState
            title="No sessions loaded"
            text={
              isLive
                ? 'Rescan this PC after using an AI coding agent to see recent work, workspaces and individual costs.'
                : 'Import a sessions export to see recent work, workspaces and individual costs.'
            }
            command={isLive ? undefined : 'tokscale sessions --json > sessions.json'}
            actionLabel={emptyAction.actionLabel}
            onAction={emptyAction.onAction}
          />
        ) : (
          <div className="session-list">
            {recentSessions.map((session) => {
              const color = clientColor(session.client);
              const title = session.title || session.workspace || 'Untitled session';
              return (
                <button
                  key={session.sessionId}
                  type="button"
                  className="session-row"
                  onClick={() => onSelectSession(session)}
                  aria-label={`Open session details for ${title}`}
                >
                  <span className="session-avatar" style={{ backgroundColor: softColor(color, '1f'), color }} aria-hidden="true">
                    {titleCase(session.client).slice(0, 1)}
                  </span>
                  <span className="session-main">
                    <strong>{title}</strong>
                    <span className="session-sub">
                      <ClientBadge client={session.client} muted />
                      {session.workspace ? <span className="session-workspace">{session.workspace}</span> : null}
                    </span>
                  </span>
                  <span className="session-model" title={session.models.join(', ')}>
                    {shortModelName(session.models[0] ?? 'Unknown model')}
                    {session.models.length > 1 ? ` +${session.models.length - 1}` : ''}
                  </span>
                  <span className="session-when">{formatSessionDay(session.lastActiveMs)}</span>
                  <span className="session-tokens">{formatTokens(session.totalTokens)}</span>
                  <span className="session-cost">{formatCost(session.cost)}</span>
                  <ArrowUpRight size={16} className="session-arrow" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
