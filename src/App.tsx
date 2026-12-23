import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Asterisk, CheckCircle2, LoaderCircle } from 'lucide-react';
import type {
  DataOrigin,
  LocalApiResponse,
  LocalMeta,
  SessionRow,
  ViewId,
  WorkbenchData,
  WorkbenchMode,
} from './types';
import {
  deriveData,
  emptyWorkbench,
  mergeImport,
  parseExport,
} from './data/normalize';
import { fetchLocalData, refreshLocalData, resolveLocalPayload } from './data/local';
import { DEMO_WORKBENCH } from './data/demo';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { ImportModal } from './components/ImportModal';
import { SessionDrawer } from './components/SessionDrawer';
import { LiveEmptyState } from './components/LiveEmptyState';
import { OverviewView } from './views/OverviewView';
import { ModelsView } from './views/ModelsView';
import { ActivityView } from './views/ActivityView';
import { SessionsView } from './views/SessionsView';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

const MAX_FILE_BYTES = 50 * 1024 * 1024;

export default function App() {
  const [dataset, setDataset] = useState<WorkbenchData>(DEMO_WORKBENCH);
  const [mode, setMode] = useState<WorkbenchMode>('checking');
  const [dataOrigin, setDataOrigin] = useState<DataOrigin>('demo');
  const [localInfo, setLocalInfo] = useState<LocalMeta | null>(null);
  const [scanning, setScanning] = useState(false);
  const [view, setView] = useState<ViewId>('overview');
  const [importOpen, setImportOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<SessionRow | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const derived = useMemo(() => deriveData(dataset), [dataset]);

  const showToast = useCallback((message: string, tone: ToastState['tone']) => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const locked = importOpen || Boolean(selectedSession);
    if (!locked) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [importOpen, selectedSession]);

  const applyLocalPayload = useCallback((payload: LocalApiResponse) => {
    const resolved = resolveLocalPayload(payload);
    setDataset(resolved.dataset);
    setDataOrigin('pc');
    setSelectedSession(null);
    setLocalInfo({
      scannedAt: typeof payload.scannedAt === 'string' ? payload.scannedAt : undefined,
      cliVersion: payload.cliVersion,
      dataDir: payload.dataDir,
      warnings: resolved.warnings,
    });
    return resolved;
  }, []);

  // On first load, ask the local launcher for reports from this PC. When the
  // page is not served by the launcher, keep the sample workspace available.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const payload = await fetchLocalData();
      if (cancelled) return;
      if (!payload) {
        setMode('browser');
        return;
      }
      const resolved = applyLocalPayload(payload);
      setMode('live');
      if (resolved.warnings.length > 0) {
        showToast(
          `Scan finished with ${resolved.warnings.length} ${resolved.warnings.length === 1 ? 'warning' : 'warnings'}. Check the terminal window for details.`,
          'error',
        );
      }
    })().catch(() => {
      if (!cancelled) setMode('browser');
    });
    return () => {
      cancelled = true;
    };
  }, [applyLocalPayload, showToast]);

  const navigate = useCallback((next: ViewId) => {
    setView(next);
    setSelectedSession(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const closeImport = useCallback(() => setImportOpen(false), []);
  const closeSession = useCallback(() => setSelectedSession(null), []);

  const handleRescan = useCallback(async () => {
    if (scanning) return;
    if (mode !== 'live') {
      setImportOpen(true);
      return;
    }
    setScanning(true);
    try {
      const payload = await refreshLocalData();
      const resolved = applyLocalPayload(payload);
      setImportOpen(false);
      if (resolved.warnings.length > 0) {
        showToast(
          `Scan finished with ${resolved.warnings.length} ${resolved.warnings.length === 1 ? 'warning' : 'warnings'}. Check the terminal window for details.`,
          'error',
        );
      } else if (resolved.loaded === 0) {
        showToast('Scan finished. No Tokscale usage was found on this PC.', 'success');
      } else {
        showToast(
          `Scanned this PC. ${resolved.loaded} ${resolved.loaded === 1 ? 'report' : 'reports'} loaded.`,
          'success',
        );
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not rescan this PC.', 'error');
    } finally {
      setScanning(false);
    }
  }, [applyLocalPayload, mode, scanning, showToast]);

  const requestRescan = useCallback(() => {
    void handleRescan();
  }, [handleRescan]);

  const handleFiles = useCallback(
    async (files: File[]): Promise<{ imported: number; errors: string[] }> => {
      let next = dataset.isDemo ? emptyWorkbench() : dataset;
      const errors: string[] = [];
      let imported = 0;

      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) {
          errors.push(`${file.name}: Larger than 50 MB. Export a narrower date range.`);
          continue;
        }
        try {
          const text = await file.text();
          let raw: unknown;
          try {
            raw = JSON.parse(text);
          } catch {
            throw new Error('This file is not valid JSON.');
          }
          const parsed = parseExport(raw);
          next = mergeImport(next, parsed, { kind: parsed.kind, name: file.name, size: file.size });
          imported += 1;
        } catch (error) {
          errors.push(`${file.name}: ${error instanceof Error ? error.message : 'Could not read this file.'}`);
        }
      }

      if (imported > 0) {
        setDataset({ ...next, isDemo: false });
        setDataOrigin('import');
        setSelectedSession(null);
      }

      if (imported > 0 && errors.length === 0) {
        showToast(`Imported ${imported} ${imported === 1 ? 'report' : 'reports'}. Your dashboard is updated.`, 'success');
      } else if (imported > 0) {
        showToast(`Imported ${imported} ${imported === 1 ? 'report' : 'reports'}; ${errors.length} failed.`, 'error');
      } else if (errors.length > 0) {
        showToast('No reports were imported. Check the file messages.', 'error');
      }

      return { imported, errors };
    },
    [dataset, showToast],
  );

  const useDemo = useCallback(() => {
    setDataset(DEMO_WORKBENCH);
    setDataOrigin('demo');
    setSelectedSession(null);
    setImportOpen(false);
    showToast('Sample data restored.', 'success');
  }, [showToast]);

  if (mode === 'checking') {
    return (
      <div className="boot-screen" role="status" aria-live="polite">
        <div className="boot-card">
          <span className="brand-mark boot-mark" aria-hidden="true">
            <Asterisk size={24} strokeWidth={2.6} />
          </span>
          <strong>Tokscale Workbench</strong>
          <p>
            <LoaderCircle size={15} className="is-spinning" aria-hidden="true" />
            Looking for Tokscale on this PC…
          </p>
        </div>
      </div>
    );
  }

  const live = mode === 'live';
  const showLiveEmpty = live && derived.isEmpty;

  return (
    <div className="app-shell">
      <Sidebar
        view={view}
        onNavigate={navigate}
        onImport={() => setImportOpen(true)}
        onRescan={requestRescan}
        scanning={scanning}
        mode={mode}
        dataOrigin={dataOrigin}
        derived={derived}
      />
      <div className="main-area">
        <Topbar
          view={view}
          derived={derived}
          mode={mode}
          scanning={scanning}
          onImport={() => setImportOpen(true)}
          onRescan={requestRescan}
        />
        <main className="page" id="main">
          {showLiveEmpty ? (
            <LiveEmptyState
              view={view}
              scanning={scanning}
              scannedAt={localInfo?.scannedAt}
              warnings={localInfo?.warnings ?? []}
              onRescan={requestRescan}
              onImport={() => setImportOpen(true)}
            />
          ) : null}
          {!showLiveEmpty && view === 'overview' ? (
            <OverviewView
              derived={derived}
              onNavigate={navigate}
              onSelectSession={setSelectedSession}
              onImport={() => setImportOpen(true)}
              mode={mode}
              dataOrigin={dataOrigin}
              scanning={scanning}
              lastScannedAt={localInfo?.scannedAt}
              cliVersion={localInfo?.cliVersion}
              onRescan={requestRescan}
            />
          ) : null}
          {!showLiveEmpty && view === 'models' ? (
            <ModelsView
              key="models"
              derived={derived}
              onImport={() => setImportOpen(true)}
              mode={mode}
              scanning={scanning}
              onRescan={requestRescan}
            />
          ) : null}
          {!showLiveEmpty && view === 'activity' ? (
            <ActivityView
              key="activity"
              derived={derived}
              onImport={() => setImportOpen(true)}
              mode={mode}
              scanning={scanning}
              onRescan={requestRescan}
            />
          ) : null}
          {!showLiveEmpty && view === 'sessions' ? (
            <SessionsView
              key="sessions"
              derived={derived}
              onSelectSession={setSelectedSession}
              onImport={() => setImportOpen(true)}
              mode={mode}
              scanning={scanning}
              onRescan={requestRescan}
            />
          ) : null}
        </main>
        <footer className="page-footer">
          <span>Tokscale Workbench</span>
          <span>
            {live
              ? 'Reads your local Tokscale reports. No uploads.'
              : 'An unofficial local viewer for Tokscale JSON exports.'}
          </span>
          <a href="https://github.com/junhoyeo/tokscale" target="_blank" rel="noreferrer">
            Review the Tokscale project
          </a>
        </footer>
      </div>

      <ImportModal
        open={importOpen}
        sources={derived.sources}
        isDemo={derived.isDemo}
        mode={mode}
        scanning={scanning}
        lastScannedAt={localInfo?.scannedAt}
        dataDir={localInfo?.dataDir}
        scanWarnings={localInfo?.warnings ?? []}
        onClose={closeImport}
        onFiles={handleFiles}
        onUseDemo={useDemo}
        onRescan={requestRescan}
      />
      <SessionDrawer session={selectedSession} onClose={closeSession} />

      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast ? (
          <div className={`toast toast-${toast.tone}`.trim()} role="status">
            {toast.tone === 'success' ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}
            <span>{toast.message}</span>
            <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss notification">
              ×
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
