import { useMemo, useState } from 'react';
import { ArrowUpRight, Clock, MessageSquare, Search, SearchX, Wallet, X } from 'lucide-react';
import type { DerivedData, SessionRow, WorkbenchMode } from '../types';
import {
  formatCost,
  formatDuration,
  formatNumber,
  formatSessionDay,
  formatClock,
  formatTokens,
  shortModelName,
  titleCase,
} from '../lib/format';
import { ClientBadge, Card, EmptyState } from '../components/ui';

type SortKey = 'recent' | 'cost' | 'tokens' | 'messages' | 'duration';

interface SessionsViewProps {
  derived: DerivedData;
  onSelectSession: (session: SessionRow) => void;
  onImport: () => void;
  mode: WorkbenchMode;
  scanning: boolean;
  onRescan: () => void;
}

function durationOf(session: SessionRow): number {
  return Math.max(0, session.lastActiveMs - session.firstActiveMs);
}

const MAX_VISIBLE = 80;

export function SessionsView({ derived, onSelectSession, onImport, mode, scanning, onRescan }: SessionsViewProps) {
  const [search, setSearch] = useState('');
  const [client, setClient] = useState('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const isLive = mode === 'live';
  const emptyAction = isLive
    ? { actionLabel: scanning ? 'Scanning…' : 'Rescan this PC', onAction: onRescan }
    : { actionLabel: 'Import data', onAction: onImport };
  const sessions = derived.sessions;
  const clients = useMemo(
    () => [...new Set(sessions.map((session) => session.client))].sort((a, b) => a.localeCompare(b)),
    [sessions],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sessions
      .filter((session) => {
        if (client !== 'all' && session.client !== client) return false;
        if (!query) return true;
        return `${session.title ?? ''} ${session.workspace ?? ''} ${session.models.join(' ')} ${session.client} ${session.sessionId}`
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        if (sort === 'cost') return b.cost - a.cost;
        if (sort === 'tokens') return b.totalTokens - a.totalTokens;
        if (sort === 'messages') return b.messages - a.messages;
        if (sort === 'duration') return durationOf(b) - durationOf(a);
        return b.lastActiveMs - a.lastActiveMs;
      });
  }, [sessions, search, client, sort]);

  const visible = filtered.slice(0, MAX_VISIBLE);
  const filteredCost = filtered.reduce((sum, session) => sum + session.cost, 0);
  const filteredTokens = filtered.reduce((sum, session) => sum + session.totalTokens, 0);
  const filteredDuration = filtered.reduce((sum, session) => sum + durationOf(session), 0);

  const clearFilters = () => {
    setSearch('');
    setClient('all');
  };

  const header = (
    <header className="page-heading compact-heading">
      <div className="heading-copy">
        <p className="eyebrow">SESSION JOURNAL</p>
        <h1>
          Session by <em>session.</em>
        </h1>
        <p className="lede">Open any session to see its cost, token mix, workspace and active window.</p>
      </div>
    </header>
  );

  if (sessions.length === 0) {
    return (
      <div className="view-stack">
        {header}
        <Card>
          <EmptyState
            icon={MessageSquare}
            title="No sessions loaded"
            text={
              isLive
                ? 'Rescan this PC after using an AI coding agent to browse sessions, workspaces and models.'
                : 'Import a sessions export to browse individual sessions, workspaces and models.'
            }
            command={isLive ? undefined : 'tokscale sessions --json > sessions.json'}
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

      <Card className="session-summary-card">
        <div className="summary-metric">
          <span className="summary-icon" aria-hidden="true">
            <MessageSquare size={16} />
          </span>
          <div>
            <span>Matching sessions</span>
            <strong>
              {filtered.length.toLocaleString('en-US')}
              <small>of {sessions.length.toLocaleString('en-US')} loaded</small>
            </strong>
          </div>
        </div>
        <div className="summary-metric">
          <span className="summary-icon" aria-hidden="true">
            <Wallet size={16} />
          </span>
          <div>
            <span>Session spend</span>
            <strong>{formatCost(filteredCost)}</strong>
          </div>
        </div>
        <div className="summary-metric">
          <span className="summary-icon" aria-hidden="true">
            <MessageSquare size={16} />
          </span>
          <div>
            <span>Tokens</span>
            <strong>{formatTokens(filteredTokens)}</strong>
          </div>
        </div>
        <div className="summary-metric">
          <span className="summary-icon" aria-hidden="true">
            <Clock size={16} />
          </span>
          <div>
            <span>Active time</span>
            <strong>{filteredDuration > 0 ? formatDuration(filteredDuration) : '—'}</strong>
          </div>
        </div>
      </Card>

      <Card className="table-card">
        <div className="table-toolbar session-toolbar">
          <label className="search-field">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search sessions</span>
            <input
              type="search"
              placeholder="Search title, workspace or model"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search ? (
              <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="Clear session search">
                <X size={14} />
              </button>
            ) : null}
          </label>
          <div className="filter-chips" role="group" aria-label="Filter sessions by agent">
            <button
              type="button"
              className={`filter-chip ${client === 'all' ? 'is-active' : ''}`.trim()}
              aria-pressed={client === 'all'}
              onClick={() => setClient('all')}
            >
              All agents
            </button>
            {clients.map((item) => (
              <button
                key={item}
                type="button"
                className={`filter-chip ${client === item ? 'is-active' : ''}`.trim()}
                aria-pressed={client === item}
                onClick={() => setClient(item)}
              >
                {titleCase(item)}
              </button>
            ))}
          </div>
          <label className="select-field">
            <span className="sr-only">Sort sessions</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} aria-label="Sort sessions">
              <option value="recent">Most recent</option>
              <option value="cost">Highest cost</option>
              <option value="tokens">Most tokens</option>
              <option value="messages">Most messages</option>
              <option value="duration">Longest</option>
            </select>
          </label>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No sessions match"
            text="Try a different search, or clear the agent filter."
            actionLabel="Clear filters"
            onAction={clearFilters}
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table sessions-table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th className="col-mobile-hide">Agent</th>
                    <th className="col-mobile-hide">Models</th>
                    <th className="num">Tokens</th>
                    <th className="num">Cost</th>
                    <th className="num col-optional">Duration</th>
                    <th className="col-mobile-hide">Last active</th>
                    <th aria-label="Open details" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((session) => {
                    const title = session.title || session.workspace || 'Untitled session';
                    const duration = durationOf(session);
                    return (
                      <tr key={session.sessionId} className="session-data-row" onClick={() => onSelectSession(session)}>
                        <td>
                          <button
                            type="button"
                            className="session-title-button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectSession(session);
                            }}
                          >
                            <strong>{title}</strong>
                            <span>{session.workspace ?? session.workspacePath ?? 'No workspace'}</span>
                          </button>
                        </td>
                        <td className="col-mobile-hide">
                          <ClientBadge client={session.client} muted />
                        </td>
                        <td className="col-mobile-hide">
                          <div className="session-models-cell" title={session.models.join(', ')}>
                            <span>{shortModelName(session.models[0] ?? 'Unknown model')}</span>
                            {session.models.length > 1 ? <small>+{session.models.length - 1}</small> : null}
                          </div>
                        </td>
                        <td className="num strong">{formatTokens(session.totalTokens)}</td>
                        <td className="num strong">{formatCost(session.cost)}</td>
                        <td className="num col-optional">{duration > 0 ? formatDuration(duration) : '—'}</td>
                        <td className="col-mobile-hide">
                          <span className="session-date">
                            {formatSessionDay(session.lastActiveMs)}
                            <small>{formatClock(session.lastActiveMs)}</small>
                          </span>
                        </td>
                        <td className="col-open">
                          <button
                            type="button"
                            className="row-open-button"
                            aria-label={`Open details for ${title}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectSession(session);
                            }}
                          >
                            <ArrowUpRight size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="table-note">
              {filtered.length > MAX_VISIBLE
                ? `Showing the first ${MAX_VISIBLE} of ${formatNumber(filtered.length)} matching sessions. Narrow the filters to see more.`
                : `${filtered.length} ${filtered.length === 1 ? 'session' : 'sessions'} shown. Select a row to open its full breakdown.`}
              <span className="table-note-sep">Times are shown in UTC.</span>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
