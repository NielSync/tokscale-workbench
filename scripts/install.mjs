#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { checkNode, PROJECT_ROOT } from './lib.mjs';
import { ensureBackend, ensureUi, installPackages } from './setup.mjs';

const HELP = `
Tokscale Workbench installer

Usage: node scripts/install.mjs [--launch] [launcher options]

What it does:
  1. Installs the latest Tokscale backend (the official CLI and its native core)
     and the web UI packages into this folder.
  2. Checks that the Tokscale backend starts. If it is broken, installs the latest release again.
  3. Builds the web UI.

Options:
  --launch      Start the launcher after setup finishes.
                All options after --launch are passed to the launcher.
  -h, --help    Show this help.

Examples:
  ./install.sh
  ./install.sh --launch
  ./install.sh --launch --no-open --port 5000
`;

function parseArgs(argv) {
  const launchIndex = argv.indexOf('--launch');
  if (argv.includes('--help') || argv.includes('-h')) return { help: true, launch: false, passthrough: [] };
  if (launchIndex === -1) {
    const unknown = argv.filter((arg) => arg !== '--launch');
    if (unknown.length > 0) throw new Error(`Unknown option: ${unknown[0]}. Put launcher options after --launch.`);
    return { help: false, launch: false, passthrough: [] };
  }
  const before = argv.slice(0, launchIndex);
  if (before.length > 0) throw new Error(`Unknown option: ${before[0]}. Put launcher options after --launch.`);
  return { help: false, launch: true, passthrough: argv.slice(launchIndex + 1) };
}

function runLauncher(passthrough) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(PROJECT_ROOT, 'scripts', 'launch.mjs'), ...passthrough], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      env: process.env,
    });
    child.on('error', (error) => reject(new Error(`Could not start the launcher: ${error.message}`)));
    child.on('close', (code) => resolve(code ?? 0));
  });
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

async function main() {
  checkNode();
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(HELP);
    return;
  }

  console.log('');
  console.log('  Tokscale Workbench setup');
  console.log('');
  console.log('  [1/3] Installing the latest Tokscale backend and web UI packages...');
  try {
    await installPackages();
  } catch (error) {
    console.error(`\nSetup stopped: ${errorText(error)}`);
    process.exitCode = 1;
    return;
  }

  console.log('');
  console.log('  [2/3] Checking the Tokscale backend...');
  let cli;
  try {
    cli = await ensureBackend({ log: (message) => console.log(`        ${message}`) });
  } catch (error) {
    console.error(`\nSetup stopped: ${errorText(error)}`);
    process.exitCode = 1;
    return;
  }
  console.log(`        tokscale ${cli.version}`);

  console.log('');
  console.log('  [3/3] Building the web UI...');
  try {
    await ensureUi({ log: (message) => console.log(`        ${message}`), forceBuild: true });
  } catch (error) {
    console.error(`\nSetup stopped: ${errorText(error)}`);
    process.exitCode = 1;
    return;
  }

  console.log('');
  console.log('  Setup complete. The Tokscale backend and web UI are ready.');
  console.log('');
  console.log('  Start Tokscale Workbench with:');
  console.log(process.platform === 'win32' ? '    start.cmd            (or .\\start.ps1)' : '    ./start.sh');
  console.log('    npm start            (any platform)');
  console.log('');
  console.log('  The first start checks the backend, scans this PC, opens the web UI, and can rescan from the page.');
  console.log('');

  if (options.launch) {
    console.log('  Starting Tokscale Workbench...');
    console.log('');
    const code = await runLauncher(options.passthrough);
    process.exitCode = code;
  }
}

main().catch((error) => {
  console.error(`\nSetup failed: ${errorText(error)}`);
  process.exitCode = 1;
});
