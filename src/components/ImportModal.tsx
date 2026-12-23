import { useEffect, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Copy,
  FileJson,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { SourceInfo, SourceKind, WorkbenchMode } from '../types';
import { formatDateTime } from '../lib/format';

interface ImportOutcome {
  imported: number;
  errors: string[];
}

interface ImportModalProps {
  open: boolean;
  sources: SourceInfo[];
  isDemo: boolean;
  mode: WorkbenchMode;
  scanning: boolean;
  lastScannedAt?: string;
  dataDir?: string;
  scanWarnings: string[];
  onClose: () => void;
  onFiles: (files: File[]) => Promise<ImportOutcome>;
  onUseDemo: () => void;
  onRescan: () => void;
}

const KIND_LABEL: Record<SourceKind, string> = {
  graph: 'Graph',
  models: 'Models',
  monthly: 'Monthly',
  hourly: 'Hourly',
  sessions: 'Sessions',
};

const KIND_CLASS: Record<SourceKind, string> = {
  graph: 'kind-graph',
  models: 'kind-models',
  monthly: 'kind-monthly',
  hourly: 'kind-hourly',
  sessions: 'kind-sessions',
};

const COMMANDS: { kind: SourceKind; label: string; command: string; unlocks: string }[] = [
  { kind: 'graph', label: 'Graph', command: 'tokscale graph --output graph.json', unlocks: 'Overview totals, token flow, token mix, calendar, weekday and month rollups' },
  { kind: 'models', label: 'Models', command: 'tokscale models --json > models.json', unlocks: 'Model ranking, search, filters and token composition table' },
  { kind: 'sessions', label: 'Sessions', command: 'tokscale sessions --json > sessions.json', unlocks: 'Recent sessions, searchable journal and session detail panel' },
  { kind: 'monthly', label: 'Monthly', command: 'tokscale monthly --json > monthly.json', unlocks: 'A direct month-by-month report instead of the graph rollup' },
  { kind: 'hourly', label: 'Hourly', command: 'tokscale hourly --json > hourly.json', unlocks: 'The time-of-day rhythm chart' },
];

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportModal({
  open,
  sources,
  isDemo,
  mode,
  scanning,
  lastScannedAt,
  dataDir,
  scanWarnings,
  onClose,
  onFiles,
  onUseDemo,
  onRescan,
}: ImportModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState<SourceKind | null>(null);
  const live = mode === 'live';

  useEffect(() => {
    if (!open) return undefined;
    setErrors([]);
    setResult(null);
    setDragOver(false);
    setCopied(null);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleIncoming = async (incoming: FileList | File[] | null) => {
    const all = Array.from(incoming ?? []);
    const jsonFiles = all.filter((file) => file.name.toLowerCase().endsWith('.json') || file.type === 'application/json');
    if (jsonFiles.length === 0) {
      setResult(null);
      setErrors(['Choose one or more JSON files exported by Tokscale.']);
      return;
    }
    setBusy(true);
    setErrors([]);
    setResult(null);
    try {
      const outcome = await onFiles(jsonFiles);
      setErrors(outcome.errors);
      if (outcome.imported > 0) {
        setResult(`${outcome.imported} ${outcome.imported === 1 ? 'report' : 'reports'} imported. The dashboard is up to date.`);
      }
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Could not import these files.']);
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (busy) return;
    void handleIncoming(event.dataTransfer.files);
  };

  const handleDropzoneKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!busy) inputRef.current?.click();
    }
  };

  const copyCommand = async (item: (typeof COMMANDS)[number]) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(item.command);
      setCopied(item.kind);
      window.setTimeout(() => setCopied((current) => (current === item.kind ? null : current)), 1600);
    } catch {
      setErrors(['Clipboard access is blocked here. Select the command and copy it manually.']);
    }
  };

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <div className="import-head">
          <div>
            <p className="card-eyebrow">{live ? 'LOCAL DATA SOURCE' : 'YOUR DATA, YOUR BROWSER'}</p>
            <h2 id="import-title">{live ? 'Data & import' : 'Bring your own usage'}</h2>
            <p>
              {live
                ? 'Workbench reads Tokscale reports from this PC automatically. Rescan below, or drop JSON files to override the loaded reports for this session.'
                : 'Drop in reports from the Tokscale CLI. Workbench detects each file type, keeps the data local and updates the views that the file supports.'}
            </p>
          </div>
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Close import dialog" disabled={busy}>
            <X size={19} />
          </button>
        </div>

        {live ? (
          <div className="import-live-strip">
            <span className="import-live-dot" aria-hidden="true" />
            <p
              title={[dataDir ? `Data folder: ${dataDir}` : '', ...scanWarnings].filter(Boolean).join('\n') || undefined}
            >
              <strong>Connected to this PC.</strong>{' '}
              {lastScannedAt ? `Updated ${formatDateTime(lastScannedAt)}.` : 'Waiting for the first scan.'}
              {scanWarnings.length > 0
                ? ` ${scanWarnings.length} scan ${scanWarnings.length === 1 ? 'warning' : 'warnings'}.`
                : ''}
            </p>
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={onRescan}
              disabled={scanning || busy}
              aria-label="Rescan this PC"
            >
              <RefreshCw size={14} className={scanning ? 'is-spinning' : undefined} aria-hidden="true" />
              {scanning ? 'Scanning…' : 'Rescan this PC'}
            </button>
          </div>
        ) : null}

        <div className="import-body" ref={bodyRef}>
          <div className="import-left">
            <div
              className={`dropzone ${dragOver ? 'is-over' : ''} ${busy ? 'is-busy' : ''}`.trim()}
              role="button"
              tabIndex={0}
              aria-label="Choose or drop Tokscale JSON exports"
              aria-busy={busy}
              onClick={() => {
                if (!busy) inputRef.current?.click();
              }}
              onKeyDown={handleDropzoneKey}
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy) setDragOver(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
              }}
              onDrop={handleDrop}
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".json,application/json"
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => {
                  const files = event.target.files;
                  void handleIncoming(files);
                  event.target.value = '';
                }}
              />
              <span className="dropzone-icon" aria-hidden="true">
                <Upload size={22} />
              </span>
              <strong>
                {busy
                  ? 'Reading your reports…'
                  : dragOver
                    ? 'Release to import'
                    : live
                      ? 'Drop JSON files to override'
                      : 'Drop your JSON exports here'}
              </strong>
              <span>{busy ? 'Parsing files in this browser.' : 'or click to choose one or more files'}</span>
              <span className="btn btn-dark btn-sm dropzone-button" aria-hidden="true">
                {busy ? 'Working…' : 'Choose files'}
              </span>
            </div>

            {result ? (
              <div className="import-message is-success" role="status">
                <span className="import-message-icon" aria-hidden="true">
                  <Check size={15} />
                </span>
                <p>{result}</p>
              </div>
            ) : null}
            {errors.length > 0 ? (
              <div className="import-message is-error" role="alert">
                <span className="import-message-icon" aria-hidden="true">
                  <AlertCircle size={15} />
                </span>
                <div>
                  <strong>{errors.length === 1 ? 'One file needs attention' : `${errors.length} files need attention`}</strong>
                  <ul>
                    {errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            <div className="loaded-sources">
              <div className="loaded-head">
                <span>IN THIS WORKSPACE</span>
                <span>{sources.length} {sources.length === 1 ? 'report' : 'reports'}</span>
              </div>
              {sources.length === 0 ? (
                <p className="loaded-empty">No reports loaded yet. Start with a graph export for the fullest overview.</p>
              ) : (
                <ul className="sources-list">
                  {sources.map((source) => (
                    <li key={`${source.kind}-${source.name}`}>
                      <span className={`source-kind ${KIND_CLASS[source.kind]}`} aria-hidden="true">
                        <FileJson size={16} />
                      </span>
                      <span className="source-text">
                        <strong>{source.name}</strong>
                        <small>
                          {KIND_LABEL[source.kind]} report{source.size ? ` · ${formatBytes(source.size)}` : ''}
                        </small>
                      </span>
                      {isDemo ? <span className="source-sample">Sample</span> : null}
                      <span className="source-check" aria-label="Loaded">
                        <Check size={14} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="import-tip">
              You can import just one report. Missing views show the exact command that fills them.
            </p>
          </div>

          <div className="import-right">
            <div className="guide-head">
              <span className="card-eyebrow">{live ? 'MANUAL FALLBACK' : 'EXPORT IN THE TERMINAL'}</span>
              <h3>{live ? 'Or import a report file' : 'One command per report'}</h3>
              <p>
                {live
                  ? 'Manual files override the matching report type for this session. Use Rescan to return to the PC data.'
                  : 'Run these where you use Tokscale. Each command writes a file you can drop on the left.'}
              </p>
            </div>
            <ol className="command-list">
              {COMMANDS.map((item) => (
                <li key={item.kind}>
                  <div className="command-head">
                    <span className="command-label">
                      <span className={`kind-dot ${KIND_CLASS[item.kind]}`} aria-hidden="true" />
                      {item.label}
                    </span>
                    <button
                      type="button"
                      className={`copy-button ${copied === item.kind ? 'is-copied' : ''}`.trim()}
                      onClick={() => void copyCommand(item)}
                      aria-label={`Copy ${item.label} command`}
                    >
                      {copied === item.kind ? <Check size={13} /> : <Copy size={13} />}
                      {copied === item.kind ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <code className="command-code">{item.command}</code>
                  <p className="command-unlocks">{item.unlocks}</p>
                </li>
              ))}
            </ol>
            <p className="guide-note">
              Format support follows the Tokscale <strong>v4</strong> JSON format: camelCase JSON exports, with snake_case graph
              keys accepted too. Very large files over 50 MB are skipped.
            </p>
          </div>
        </div>

        <div className="import-foot">
          <p className="privacy-line">
            <ShieldCheck size={16} aria-hidden="true" />
            {live
              ? 'Reports stay on this PC. No uploads, accounts or tracking.'
              : 'Everything runs in this browser. No uploads, accounts or tracking.'}
          </p>
          <div className="import-foot-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={onUseDemo} disabled={busy || isDemo}>
              <RotateCcw size={15} aria-hidden="true" />
              {isDemo ? 'Sample data loaded' : 'Use sample data'}
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={onClose} disabled={busy}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
