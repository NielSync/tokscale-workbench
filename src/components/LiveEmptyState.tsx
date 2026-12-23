import { AlertCircle, FolderOpen, RefreshCw, Upload } from 'lucide-react';
import type { ViewId } from '../types';
import { formatDateTime } from '../lib/format';

const VIEW_LABEL: Record<ViewId, string> = {
  overview: 'Overview',
  models: 'Models',
  activity: 'Activity',
  sessions: 'Sessions',
};

interface LiveEmptyStateProps {
  view: ViewId;
  scanning: boolean;
  scannedAt?: string;
  warnings: string[];
  onRescan: () => void;
  onImport: () => void;
}

export function LiveEmptyState({ view, scanning, scannedAt, warnings, onRescan, onImport }: LiveEmptyStateProps) {
  return (
    <div className="view-stack live-empty-view">
      <header className="page-heading">
        <div className="heading-copy">
          <p className="eyebrow">
            THIS PC <span className="eyebrow-sep">/</span> {VIEW_LABEL[view].toUpperCase()}
          </p>
          <h1>
            No usage on this <em>PC</em> yet.
          </h1>
          <p className="lede">
            Tokscale found no AI coding session logs on this computer. Use an AI coding agent here, then rescan. If you
            already have JSON exports, you can import them by hand.
          </p>
          <div className="live-empty-actions">
            <button type="button" className="btn btn-dark" onClick={onRescan} disabled={scanning}>
              <RefreshCw size={16} className={scanning ? 'is-spinning' : undefined} aria-hidden="true" />
              {scanning ? 'Scanning this PC…' : 'Rescan this PC'}
            </button>
            <button type="button" className="btn btn-outline" onClick={onImport}>
              <Upload size={16} aria-hidden="true" />
              Import JSON files
            </button>
          </div>
        </div>
        <div className="heading-meta">
          <span className="meta-pill">
            <span className="meta-pulse" aria-hidden="true" />
            Live from this PC
          </span>
          {scannedAt ? <span className="meta-note">Checked {formatDateTime(scannedAt)}</span> : null}
        </div>
      </header>

      {warnings.length > 0 ? (
        <div className="import-message is-error live-empty-warnings" role="alert">
          <span className="import-message-icon" aria-hidden="true">
            <AlertCircle size={15} />
          </span>
          <div>
            <strong>Some reports could not be collected</strong>
            <ul>
              {warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="live-empty-grid">
        <section className="card live-step">
          <span className="live-step-index">01</span>
          <h3>Use an agent here</h3>
          <p>Claude Code, Codex, OpenCode, Gemini CLI and other supported tools keep session logs on this computer.</p>
        </section>
        <section className="card live-step">
          <span className="live-step-index">02</span>
          <h3>Rescan this PC</h3>
          <p>Tokscale reads those local logs and builds the report files in the dashboard data folder automatically.</p>
        </section>
        <section className="card live-step">
          <span className="live-step-index">03</span>
          <h3>Keep it local</h3>
          <p>The dashboard runs on this computer. Reports stay here and are not uploaded or shared.</p>
        </section>
      </div>

      <p className="live-empty-foot">
        <FolderOpen size={14} aria-hidden="true" />
        Scan progress and warnings also appear in the terminal window where you started Tokscale Workbench.
      </p>
    </div>
  );
}
