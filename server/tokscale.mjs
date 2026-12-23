import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatBytes } from '../scripts/lib.mjs';

export const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DEFAULT_DATA_DIR = path.join(PROJECT_ROOT, 'data');
export const MAX_REPORT_BYTES = 50 * 1024 * 1024;
export const REPORT_KINDS = ['graph', 'models', 'monthly', 'hourly', 'sessions'];

export const REPORTS = [
  { kind: 'graph', file: 'graph.json', args: ['graph', '--no-spinner'], title: 'Usage graph' },
  { kind: 'models', file: 'models.json', args: ['models', '--json', '--no-spinner'], title: 'Models' },
  { kind: 'monthly', file: 'monthly.json', args: ['monthly', '--json', '--no-spinner'], title: 'Monthly' },
  { kind: 'hourly', file: 'hourly.json', args: ['hourly', '--json', '--no-spinner'], title: 'Hourly' },
  { kind: 'sessions', file: 'sessions.json', args: ['sessions', '--json', '--no-spinner'], title: 'Sessions' },
];

const MAX_OUTPUT_BYTES = 100 * 1024 * 1024;
const KINDS = new Set(REPORT_KINDS);

/** Find the Tokscale CLI that the installer placed in this project. */
export function findTokscaleCli() {
  const script = path.join(PROJECT_ROOT, 'node_modules', 'tokscale', 'bin.js');
  if (!existsSync(script)) {
    throw new Error('Tokscale is not installed in this project. Run ./install.sh (or npm run setup) first.');
  }
  let version = 'unknown';
  try {
    const pkg = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'node_modules', 'tokscale', 'package.json'), 'utf8'));
    if (typeof pkg.version === 'string') version = pkg.version;
  } catch {
    // Keep the fallback version label.
  }
  return { script, version };
}

/** Return CLI info without throwing when Tokscale is not installed yet. */
export function getCliInfo() {
  try {
    return findTokscaleCli();
  } catch {
    return null;
  }
}

function scanTimeoutMs() {
  const custom = Number(process.env.TOKSCALE_SCAN_TIMEOUT_MS);
  if (Number.isFinite(custom) && custom >= 5000) return custom;
  const native = Number(process.env.TOKSCALE_NATIVE_TIMEOUT_MS);
  if (Number.isFinite(native) && native >= 5000) return native + 60_000;
  return 300_000;
}

function stripAnsi(text) {
  return text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\u001b[@-_]/g, '');
}

function errorSummary(stderr, stdout, fallback) {
  const text = stripAnsi(`${stderr}\n${stdout}`)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (text.length === 0) return fallback;
  return text.slice(-8).join(' | ').slice(0, 700);
}

/** Run the local Tokscale CLI and capture its output. */
export function runTokscale(args, { timeoutMs = scanTimeoutMs() } = {}) {
  const cli = findTokscaleCli();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli.script, ...args], {
      cwd: PROJECT_ROOT,
      env: {
        ...process.env,
        NO_COLOR: '1',
        FORCE_COLOR: '0',
        TOKSCALE_NATIVE_TIMEOUT_MS: process.env.TOKSCALE_NATIVE_TIMEOUT_MS || String(timeoutMs),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let outputBytes = 0;
    let settled = false;

    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };

    const timer = setTimeout(() => {
      finish(new Error(`timed out after ${Math.round(timeoutMs / 1000)} seconds. For very large histories, set TOKSCALE_SCAN_TIMEOUT_MS to a larger value.`));
      child.kill();
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      outputBytes += chunk.length;
      if (outputBytes > MAX_OUTPUT_BYTES) {
        finish(new Error('produced more than 100 MB of output. Export a narrower date range or use --data-dir with smaller reports.'));
        child.kill();
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-8000);
    });

    child.on('error', (error) => {
      finish(new Error(`could not run Tokscale: ${error.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      if (code !== 0) {
        finish(new Error(errorSummary(stderr, stdout, `Tokscale exited with code ${code}.`)));
        return;
      }
      finish(null, { stdout, stderr });
    });
  });
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function parseJsonOutput(text) {
  const clean = stripAnsi(text).replace(/^\uFEFF/, '').trim();
  try {
    return JSON.parse(clean);
  } catch (initialError) {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(clean.slice(start, end + 1));
      } catch {
        // Fall through to the original parse error.
      }
    }
    throw initialError;
  }
}

/** Detect a Tokscale report by its shape, with the file name as a fallback. */
export function detectKind(raw, filename = '') {
  if (!isObject(raw)) return null;
  if (Array.isArray(raw.sessions)) return 'sessions';
  if (Array.isArray(raw.contributions) && isObject(raw.summary)) return 'graph';
  if (Array.isArray(raw.entries)) {
    const first = raw.entries.find(isObject);
    if (first && 'month' in first) return 'monthly';
    if (first && 'hour' in first) return 'hourly';
    if (first || 'groupBy' in raw || 'totalInput' in raw || 'totalMessages' in raw) return 'models';
  }
  const base = path
    .basename(filename)
    .replace(/\.json$/i, '')
    .toLowerCase();
  if (KINDS.has(base)) {
    if (base === 'graph' && Array.isArray(raw.contributions)) return 'graph';
    if (base === 'sessions' && Array.isArray(raw.sessions)) return 'sessions';
    if (Array.isArray(raw.entries)) return base;
  }
  return null;
}

/** An empty report is valid output from Tokscale when no matching usage exists. */
export function reportIsEmpty(raw, kind) {
  if (!isObject(raw)) return true;
  if (kind === 'graph') return !Array.isArray(raw.contributions) || raw.contributions.length === 0;
  if (kind === 'sessions') return !Array.isArray(raw.sessions) || raw.sessions.length === 0;
  return !Array.isArray(raw.entries) || raw.entries.length === 0;
}

async function writeReportFile(filePath, raw) {
  const content = `${JSON.stringify(raw, null, 2)}\n`;
  const tempPath = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, content, 'utf8');
  await fs.rename(tempPath, filePath);
  return Buffer.byteLength(content);
}

/**
 * Run each Tokscale report command against this computer's agent logs
 * and write the JSON files into dataDir.
 */
export async function collectReports({ dataDir = DEFAULT_DATA_DIR, log = () => {}, timeoutMs } = {}) {
  const cli = findTokscaleCli();
  await fs.mkdir(dataDir, { recursive: true });

  const warnings = [];
  const results = [];
  log(`Tokscale ${cli.version}: collecting reports from this PC`);

  for (let index = 0; index < REPORTS.length; index += 1) {
    const report = REPORTS[index];
    const prefix = `[${index + 1}/${REPORTS.length}] ${report.kind}`;
    try {
      const { stdout } = await runTokscale(report.args, timeoutMs ? { timeoutMs } : undefined);
      let raw;
      try {
        raw = parseJsonOutput(stdout);
      } catch {
        throw new Error('Tokscale returned output that is not valid JSON.');
      }
      const detected = detectKind(raw, report.file);
      if (detected && detected !== report.kind) {
        throw new Error(`expected ${report.kind} data but received ${detected}.`);
      }
      const target = path.join(dataDir, report.file);
      const bytes = await writeReportFile(target, raw);
      if (reportIsEmpty(raw, report.kind)) {
        results.push({ kind: report.kind, file: report.file, empty: true });
        log(`${prefix}: no records found`);
      } else {
        results.push({ kind: report.kind, file: report.file, empty: false, bytes });
        log(`${prefix}: wrote ${report.file} (${formatBytes(bytes)})`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      warnings.push(`${report.kind}: ${message}`);
      log(`${prefix}: failed - ${message}`);
    }
  }

  return { cliVersion: cli.version, results, warnings };
}

/**
 * Read every recognized Tokscale JSON report in dataDir.
 * When two files have the same report type, the newest file wins.
 */
export async function readReports({ dataDir = DEFAULT_DATA_DIR } = {}) {
  const warnings = [];
  let entries;
  try {
    entries = await fs.readdir(dataDir, { withFileTypes: true });
  } catch (error) {
    if (error && error.code === 'ENOENT') return { files: [], warnings };
    throw error;
  }

  const candidates = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.json')) continue;
    const filePath = path.join(dataDir, entry.name);
    try {
      const stat = await fs.stat(filePath);
      candidates.push({ name: entry.name, filePath, size: stat.size, mtimeMs: stat.mtimeMs });
    } catch {
      warnings.push(`${entry.name}: could not read this file. Skipped.`);
    }
  }

  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));

  const chosen = new Map();
  for (const file of candidates) {
    if (file.size > MAX_REPORT_BYTES) {
      warnings.push(`${file.name}: skipped because it is larger than 50 MB.`);
      continue;
    }
    let raw;
    try {
      raw = JSON.parse((await fs.readFile(file.filePath, 'utf8')).replace(/^\uFEFF/, ''));
    } catch {
      warnings.push(`${file.name}: not valid JSON. Skipped.`);
      continue;
    }
    const kind = detectKind(raw, file.name);
    if (!kind) {
      warnings.push(`${file.name}: not a recognized Tokscale report. Skipped.`);
      continue;
    }
    if (chosen.has(kind)) continue;
    chosen.set(kind, {
      kind,
      name: file.name,
      size: file.size,
      mtimeMs: file.mtimeMs,
      empty: reportIsEmpty(raw, kind),
      raw,
    });
  }

  const files = [...chosen.values()].sort((a, b) => REPORT_KINDS.indexOf(a.kind) - REPORT_KINDS.indexOf(b.kind));
  return { files, warnings };
}

function cliVersion() {
  const cli = getCliInfo();
  return cli ? cli.version : undefined;
}

/**
 * Load reports into server memory. With scan=true, Tokscale refreshes the
 * files in dataDir first; with scan=false, only existing JSON files are read.
 */
export async function loadReports({ dataDir = DEFAULT_DATA_DIR, scan = true, log = () => {}, timeoutMs } = {}) {
  let collected = { cliVersion: cliVersion(), warnings: [] };
  if (scan) {
    log('Reading local agent logs with Tokscale...');
    collected = await collectReports({ dataDir, log, timeoutMs });
  } else {
    log(`Reading JSON reports from ${dataDir}...`);
  }

  const read = await readReports({ dataDir });
  return {
    scannedAt: new Date().toISOString(),
    dataDir,
    cliVersion: collected.cliVersion ?? cliVersion(),
    warnings: [...new Set([...collected.warnings, ...read.warnings])],
    files: read.files,
  };
}

/** Shape the in-memory state for the browser API. Empty reports are omitted. */
export function toApiPayload(state) {
  const files = state.files
    .filter((file) => !file.empty)
    .map(({ kind, name, size, mtimeMs, raw }) => ({ kind, name, size, mtimeMs, raw }));
  const emptyKinds = state.files.filter((file) => file.empty).map((file) => file.kind);
  return {
    live: true,
    scannedAt: state.scannedAt,
    cliVersion: state.cliVersion,
    dataDir: state.dataDir,
    files,
    warnings: state.warnings,
    emptyKinds,
  };
}
