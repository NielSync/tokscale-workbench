import { ArrowUpRight, Asterisk, Boxes, CalendarDays, LayoutDashboard, MessageSquare, RefreshCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DataOrigin, DerivedData, ViewId, WorkbenchMode } from '../types';

const NAV: { id: ViewId; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'models', label: 'Models', icon: Boxes },
  { id: 'activity', label: 'Activity', icon: CalendarDays },
  { id: 'sessions', label: 'Sessions', icon: MessageSquare },
];

interface SidebarProps {
  view: ViewId;
  onNavigate: (view: ViewId) => void;
  onImport: () => void;
  onRescan: () => void;
  scanning: boolean;
  mode: WorkbenchMode;
  dataOrigin: DataOrigin;
  derived: DerivedData;
}

export function Sidebar({ view, onNavigate, onImport, onRescan, scanning, mode, dataOrigin, derived }: SidebarProps) {
  const live = mode === 'live';
  const fromPc = dataOrigin === 'pc';
  const pulseClass = fromPc ? '' : dataOrigin === 'demo' ? 'is-demo' : 'is-import';
  const sourceLabel = fromPc ? 'This PC' : dataOrigin === 'demo' ? 'Sample workspace' : 'Local files';
  const sourceStrong =
    derived.sources.length > 0
      ? `${derived.sources.length} ${derived.sources.length === 1 ? 'report' : 'reports'} loaded`
      : fromPc
        ? 'No usage found yet'
        : 'No reports loaded';

  return (
    <aside className="sidebar">
      <button type="button" className="brand" onClick={() => onNavigate('overview')} aria-label="Tokscale Workbench home">
        <span className="brand-mark" aria-hidden="true">
          <Asterisk size={22} strokeWidth={2.6} />
        </span>
        <span className="brand-text">
          <strong>tokscale</strong>
          <span>workbench</span>
        </span>
      </button>

      <div className="sidebar-dataset">
        <span className={`dataset-pulse ${pulseClass}`.trim()} aria-hidden="true" />
        <div>
          <span>{sourceLabel}</span>
          <strong>{sourceStrong}</strong>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Main views">
        {NAV.map((item, index) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${active ? 'is-active' : ''}`.trim()}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              title={item.label}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
              <span className="nav-label">{item.label}</span>
              <span className="nav-index" aria-hidden="true">
                0{index + 1}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="privacy-note">
          <span className="privacy-dot" aria-hidden="true" />
          <p>
            <strong>Private by default.</strong>
            {live ? ' Data stays on this PC.' : ' Reports stay in this browser.'}
          </p>
        </div>
        {live ? (
          <>
            <button
              type="button"
              className="sidebar-import"
              onClick={onRescan}
              disabled={scanning}
              aria-label="Rescan this PC"
            >
              {scanning ? 'Scanning this PC…' : 'Rescan this PC'}
              <RefreshCw size={16} className={scanning ? 'is-spinning' : undefined} aria-hidden="true" />
            </button>
            <button type="button" className="sidebar-link" onClick={onImport}>
              Import JSON files instead
            </button>
          </>
        ) : (
          <button type="button" className="sidebar-import" onClick={onImport}>
            Import your exports
            <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </aside>
  );
}
