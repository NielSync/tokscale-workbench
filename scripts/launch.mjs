#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { checkNode, PROJECT_ROOT } from './lib.mjs';
import { DEFAULT_DATA_DIR, loadReports, toApiPayload } from '../server/tokscale.mjs';
import { createWorkbenchServer, listenOnAvailablePort } from '../server/index.mjs';
import { ensureBackend, ensureUi } from './setup.mjs';

const HELP = `
Tokscale Workbench launcher

Usage: node scripts/launch.mjs [options]

Options:
  --port <number>     Port to use (default: 4173; picks the next free port if busy)
  --host <address>    Address to listen on (default: 127.0.0.1, this computer only)
  --data-dir <path>   Folder for the report JSON files (default: ./data)
  --no-scan           Only read existing JSON reports; do not run Tokscale
  --no-open           Do not open the browser automatically
  -h, --help          Show this help

Environment variables:
  PORT, HOST, TOKSCALE_WORKBENCH_DATA_DIR, TOKSCALE_WORKBENCH_NO_SCAN, NO_OPEN
  TOKSCALE_SCAN_TIMEOUT_MS (per-report timeout, default 300000)

Examples:
  ./start.sh                                  Scan this PC, then open the dashboard
  ./start.sh --no-scan --data-dir ./exports   Read existing JSON reports without scanning
  npm start -- --port 5000 --no-open          Start without opening a browser
`;

function envFlag(name) {
  return /^(1|true|yes)$/i.test(process.env[name] || '');
}

function parsePort(value, source) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${source} must be a whole number from 1 to 65535.`);
  }
  return port;
}

function parseArgs(argv) {
  const options = {
    port: process.env.PORT ? parsePort(process.env.PORT, 'PORT') : 4173,
    strictPort: Boolean(process.env.PORT),
    host: process.env.HOST || '127.0.0.1',
    open: !envFlag('NO_OPEN'),
    scan: !envFlag('TOKSCALE_WORKBENCH_NO_SCAN'),
    dataDir: process.env.TOKSCALE_WORKBENCH_DATA_DIR
      ? path.resolve(process.cwd(), process.env.TOKSCALE_WORKBENCH_DATA_DIR)
      : DEFAULT_DATA_DIR,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--no-open') {
      options.open = false;
    } else if (arg === '--no-scan') {
      options.scan = false;
    } else if (arg === '--port' || arg === '-p') {
      const value = argv[index + 1];
      if (!value) throw new Error(`${arg} needs a port number.`);
      options.port = parsePort(value, arg);
      options.strictPort = true;
      index += 1;
    } else if (arg.startsWith('--port=')) {
      options.port = parsePort(arg.slice('--port='.length), '--port');
      options.strictPort = true;
    } else if (arg === '--host') {
      const value = argv[index + 1];
      if (!value) throw new Error('--host needs an address.');
      options.host = value;
      index += 1;
    } else if (arg.startsWith('--host=')) {
      options.host = arg.slice('--host='.length);
    } else if (arg === '--data-dir') {
      const value = argv[index + 1];
      if (!value) throw new Error('--data-dir needs a folder path.');
      options.dataDir = path.resolve(process.cwd(), value);
      index += 1;
    } else if (arg.startsWith('--data-dir=')) {
      options.dataDir = path.resolve(process.cwd(), arg.slice('--data-dir='.length));
    } else {
      throw new Error(`Unknown option: ${arg}. Run with --help to see the options.`);
    }
  }
  return options;
}

function formatSummary(state) {
  const loaded = state.files.filter((file) => !file.empty).length;
  const lines = [];
  if (loaded > 0) {
    lines.push(`Loaded ${loaded} ${loaded === 1 ? 'report' : 'reports'} from ${state.dataDir}.`);
  } else {
    lines.push('No usage records were found. The dashboard will show an empty state with next steps.');
  }
  if (state.warnings.length > 0) {
    lines.push(`${state.warnings.length} ${state.warnings.length === 1 ? 'warning' : 'warnings'}:`);
    for (const warning of state.warnings) lines.push(`  - ${warning}`);
  }
  return lines.join('\n');
}

function indentBlock(text) {
  return text
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n');
}

function openBrowser(url) {
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    console.log(`  Open this address in your browser: ${url}`);
    return;
  }

  let command;
  let args;
  if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else if (process.platform === 'win32') {
    command = 'cmd.exe';
    args = ['/c', 'start', '', url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  try {
    const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.on('error', () => {
      console.log(`  Could not open the browser automatically. Open this address: ${url}`);
    });
    child.unref();
  } catch {
    console.log(`  Could not open the browser automatically. Open this address: ${url}`);
  }
}

async function ensureSetup(log) {
  const cli = await ensureBackend({ log });
  await ensureUi({ log });
  return cli;
}

async function main() {
  checkNode();
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(HELP);
    return;
  }

  const log = (message = '') => console.log(message);
  const cli = await ensureSetup((message) => console.log(`  ${message}`));

  log('');
  log('  Tokscale Workbench');
  log(`  Backend: Tokscale CLI ${cli.version} is ready.`);
  log('  Web UI: dashboard and local server are ready.');
  log('');
  if (!options.scan) log('  Scan skipped (--no-scan). Reading existing JSON reports only.');

  const runScan = () =>
    loadReports({
      dataDir: options.dataDir,
      scan: options.scan,
      log: (message) => console.log(`  ${message}`),
    });

  const initialState = await runScan();
  const initialPayload = toApiPayload(initialState);

  const refresh = async () => {
    console.log('');
    console.log('  Rescan requested from the dashboard...');
    const nextState = await runScan();
    console.log(indentBlock(formatSummary(nextState)));
    return toApiPayload(nextState);
  };

  const server = createWorkbenchServer({
    distDir: path.join(PROJECT_ROOT, 'dist'),
    initialPayload,
    refresh,
  });

  let port;
  try {
    port = await listenOnAvailablePort(server, {
      port: options.port,
      host: options.host,
      strictPort: options.strictPort,
    });
  } catch (error) {
    if (error && error.code === 'EADDRINUSE') {
      throw new Error(`Port ${options.port} is already in use. Stop the other program or start with --port <number>.`);
    }
    if (error && error.code === 'EACCES') {
      throw new Error(`Port ${options.port} needs special permission. Start with --port 4174 or another port above 1024.`);
    }
    throw error;
  }

  if (port !== options.port) {
    log(`  Port ${options.port} is busy. Using port ${port} instead.`);
  }

  const urlHost =
    options.host === '0.0.0.0' || options.host === '::' || options.host === '127.0.0.1'
      ? 'localhost'
      : options.host.includes(':')
        ? `[${options.host}]`
        : options.host;
  const url = `http://${urlHost}:${port}`;

  log(indentBlock(formatSummary(initialState)));
  log('');
  log(`  Tokscale Workbench is running at ${url}`);

  const localOnly = options.host === '127.0.0.1' || options.host === 'localhost' || options.host === '::1';
  if (localOnly) {
    log('  Open to this computer only. Press Ctrl+C to stop.');
  } else {
    log(`  Listening on ${options.host}. Other devices on this network can open the dashboard while it runs. Press Ctrl+C to stop.`);
  }
  log('');

  if (options.open) openBrowser(url);

  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    console.log('\nStopping Tokscale Workbench...');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(`\nTokscale Workbench could not start: ${error instanceof Error ? error.message : String(error)}`);
  console.error('For help, run: ./start.sh --help');
  process.exitCode = 1;
});
