import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Coins, Folder, MessageSquare, Timer, X } from 'lucide-react';
import type { SessionRow } from '../types';
import {
  formatClock,
  formatCost,
  formatDuration,
  formatNumber,
  formatPercent,
  formatSessionDay,
  formatTimestamp,
  formatTokens,
  titleCase,
} from '../lib/format';
import { clientColor, softColor, TOKEN_PARTS } from '../lib/palette';
import { ClientBadge } from './ui';
import { MixBar } from './MixBar';

interface SessionDrawerProps {
  session: SessionRow | null;
  onClose: () => void;
}

export function SessionDrawer({ session, onClose }: SessionDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!session) return undefined;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus?.();
    };
  }, [session, onClose]);

  if (!session) return null;

  const title = session.title || session.workspace || 'Untitled session';
  const color = clientColor(session.client);
  const duration = Math.max(0, session.lastActiveMs - session.firstActiveMs);
  const tokenTotal = session.totalTokens;

  return createPortal(
    <div
      className="drawer-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="detail-drawer" role="dialog" aria-modal="true" aria-labelledby="session-drawer-title">
        <div className="drawer-head">
          <div className="drawer-identity">
            <span className="drawer-avatar" style={{ backgroundColor: softColor(color, '1f'), color }} aria-hidden="true">
              {titleCase(session.client).slice(0, 1)}
            </span>
            <div>
              <p className="card-eyebrow">SESSION DETAIL</p>
              <h2 id="session-drawer-title">{title}</h2>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Close session details">
            <X size={19} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-badges">
            <ClientBadge client={session.client} />
            {session.workspace ? (
              <span className="workspace-pill">
                <Folder size={13} aria-hidden="true" />
                {session.workspace}
              </span>
            ) : null}
            {session.models.map((model) => (
              <span className="model-chip" key={model} title={model}>
                {model}
              </span>
            ))}
          </div>

          <div className="drawer-stat-grid">
            <div className="drawer-stat">
              <span className="drawer-stat-icon" aria-hidden="true">
                <Coins size={16} />
              </span>
              <span className="drawer-stat-label">Total tokens</span>
              <strong>{formatTokens(tokenTotal)}</strong>
              <small>{formatNumber(tokenTotal)} exact</small>
            </div>
            <div className="drawer-stat drawer-stat-accent">
              <span className="drawer-stat-icon" aria-hidden="true">
                <span className="drawer-coin" />
              </span>
              <span className="drawer-stat-label">Estimated cost</span>
              <strong>{formatCost(session.cost)}</strong>
              <small>From Tokscale pricing</small>
            </div>
            <div className="drawer-stat">
              <span className="drawer-stat-icon" aria-hidden="true">
                <Timer size={16} />
              </span>
              <span className="drawer-stat-label">Active window</span>
              <strong>{duration > 0 ? formatDuration(duration) : '—'}</strong>
              <small>First to last activity</small>
            </div>
            <div className="drawer-stat">
              <span className="drawer-stat-icon" aria-hidden="true">
                <MessageSquare size={16} />
              </span>
              <span className="drawer-stat-label">Messages</span>
              <strong>{formatNumber(session.messages)}</strong>
              <small>{formatNumber(session.turns)} turns{session.subagentCount > 0 ? ` · ${session.subagentCount} subagents` : ''}</small>
            </div>
          </div>

          <section className="drawer-section" aria-labelledby="drawer-mix-title">
            <div className="drawer-section-head">
              <h3 id="drawer-mix-title">Token composition</h3>
              <span>{formatTokens(tokenTotal)} total</span>
            </div>
            <MixBar tokens={session.tokens} total={tokenTotal} className="is-wide" />
            <ul className="drawer-mix-list">
              {TOKEN_PARTS.map((part) => (
                <li key={part.key}>
                  <span className="drawer-mix-label">
                    <i style={{ backgroundColor: part.color }} />
                    {part.label}
                  </span>
                  <span className="drawer-mix-value">
                    <strong>{formatPercent(session.tokens[part.key], tokenTotal, 1)}</strong>
                    <small>{formatTokens(session.tokens[part.key])}</small>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="drawer-section" aria-labelledby="drawer-info-title">
            <div className="drawer-section-head">
              <h3 id="drawer-info-title">Session record</h3>
              <span className="drawer-utc">
                <Clock size={13} aria-hidden="true" />
                UTC
              </span>
            </div>
            <dl className="drawer-details">
              <div>
                <dt>First active</dt>
                <dd>
                  {formatSessionDay(session.firstActiveMs)} · {formatClock(session.firstActiveMs)}
                  <small>{formatTimestamp(session.firstActiveMs, true)}</small>
                </dd>
              </div>
              <div>
                <dt>Last active</dt>
                <dd>
                  {formatSessionDay(session.lastActiveMs)} · {formatClock(session.lastActiveMs)}
                  <small>{formatTimestamp(session.lastActiveMs, true)}</small>
                </dd>
              </div>
              <div>
                <dt>Workspace path</dt>
                <dd className="drawer-path">{session.workspacePath ?? 'Not reported in this export'}</dd>
              </div>
              <div>
                <dt>Session ID</dt>
                <dd className="drawer-path">{session.sessionId || 'Not reported'}</dd>
              </div>
            </dl>
          </section>
        </div>

        <div className="drawer-foot">
          <p>Session rows match <code>tokscale sessions --json</code>. Subagent sessions are already rolled into their parent.</p>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
