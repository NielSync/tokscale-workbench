import { CalendarDays, RefreshCw, Upload } from 'lucide-react';
import type { DerivedData, ViewId, WorkbenchMode } from '../types';
import { formatDateRange } from '../lib/format';

const VIEW_LABEL: Record<ViewId, string> = {
  overview: 'Overview',
  models: 'Models',
  activity: 'Activity',
  sessions: 'Sessions',
};

interface TopbarProps {
  view: ViewId;
  derived: DerivedData;
  mode: WorkbenchMode;
  scanning: boolean;
  onImport: () => void;
  onRescan: () => void;
}

export function Topbar({ view, derived, mode, scanning, onImport, onRescan }: TopbarProps) {
  return (
    <header className="topbar">
      <div className="topbar-context">
        <span className="topbar-section">Workbench</span>
        <span className="topbar-slash" aria-hidden="true">/</span>
        <span className="topbar-view">{VIEW_LABEL[view]}</span>
      </div>
      <div className="topbar-actions">
        {derived.dateStart || derived.dateEnd ? (
          <span className="topbar-range">
            <CalendarDays size={15} aria-hidden="true" />
            {formatDateRange(derived.dateStart, derived.dateEnd)}
          </span>
        ) : null}
        {mode === 'live' ? (
          <>
            <button
              type="button"
              className="btn btn-outline btn-sm topbar-import topbar-import-secondary"
              onClick={onImport}
              aria-label="Import JSON files"
              title="Import JSON files"
            >
              <Upload size={15} aria-hidden="true" />
              <span className="btn-label">Import</span>
            </button>
            <button
              type="button"
              className="btn btn-dark btn-sm topbar-scan"
              onClick={onRescan}
              disabled={scanning}
              aria-label="Rescan this PC"
            >
              <RefreshCw size={15} className={scanning ? 'is-spinning' : undefined} aria-hidden="true" />
              <span>{scanning ? 'Scanning…' : 'Rescan this PC'}</span>
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-dark btn-sm topbar-import" onClick={onImport}>
            <Upload size={15} aria-hidden="true" />
            Import data
          </button>
        )}
      </div>
    </header>
  );
}
